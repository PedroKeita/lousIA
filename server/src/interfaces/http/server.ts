import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { WebSocket, WebSocketServer } from 'ws'
import {
  InboundMsgSchema,
  SnapshotMsgSchema,
  WS_PATH,
  type BoardView,
  type Comando,
  type PublishMsg,
  type RelayCmdMsg,
  type ServerMsg,
} from '../../../../shared/board.ts'
import { apagarPeloUsuario, type BoardStore } from '../../application/board-store.ts'
import { log } from '../../infrastructure/log.ts'
import { tratarApi, type OpcoesApi } from './api.ts'
import { MCP_PATH, criarRotaMcp } from './mcp-http.ts'
import type { Deck } from '../../infrastructure/flashcards/deck.ts'
import { BoardStateSchema } from '../../domain/board/schema.ts'
import { NOME_CACHE, pastaCache } from '../../infrastructure/images/cache.ts'
import { FORMATOS, type Ext } from '../../infrastructure/images/image-type.ts'

const HOST = '127.0.0.1'
/** Quanto o relay espera o eco da própria publicação antes de voltar a seguir o principal. */
const ECO_MAX_MS = 3000
/** Depois de tentar (sem sucesso) assumir a porta, quanto esperar para reconectar como relay. */
const ASSUMIR_RETRY_MS = 500

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
}

export type BoardServerMode = { mode: 'principal'; url: string } | { mode: 'relay'; url: string }

/**
 * Sobe HTTP (página) + WebSocket (atualizações) em 127.0.0.1:port.
 * Se a porta já estiver ocupada por outra instância da LousIA, vira "relay":
 * publica a lousa desta instância no servidor principal, que repassa para a página.
 */
export async function startBoardServer(
  store: BoardStore,
  port: number,
  staticDir: string | null,
  deck: Deck | null = null,
  opcoes: OpcoesApi = { pastaExportes: null },
  /** Chamado se esta instância começar como relay e depois assumir a porta (o principal fechou). */
  aoVirarPrincipal: () => void = () => {},
): Promise<BoardServerMode> {
  const url = `http://localhost:${port}`
  try {
    await listenPrincipal(store, port, staticDir, deck, opcoes)
    log(`lousa em ${url}`)
    return { mode: 'principal', url }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw err
    log(`porta ${port} ocupada: outra instância já serve a lousa; esta vai publicar nela (relay)`)
    // se o principal fechar, este relay tenta ASSUMIR a porta (senão a lousa ficaria fora do ar)
    const assumir = async (): Promise<boolean> => {
      try {
        await listenPrincipal(store, port, staticDir, deck, opcoes)
      } catch {
        return false // outro relay assumiu primeiro: continua como relay dele
      }
      log(`o principal fechou: esta instância assumiu a lousa em ${url}`)
      aoVirarPrincipal()
      return true
    }
    startRelay(store, port, HOST, assumir)
    return { mode: 'relay', url }
  }
}

function listenPrincipal(store: BoardStore, port: number, staticDir: string | null, deck: Deck | null, opcoes: OpcoesApi): Promise<void> {
  const tratarMcp = opcoes.criarMcp ? criarRotaMcp(opcoes.criarMcp) : null
  const http = createServer((req, res) => {
    const handler = async () => {
      if (tratarMcp && (req.url ?? '').split('?')[0] === MCP_PATH) return tratarMcp(req, res)
      if (await tratarApi(req, res, deck, port, opcoes)) return
      return (req.url ?? '').startsWith(IMAGENS_PREFIX) ? serveImagem(req, res) : serveStatic(req, res, staticDir)
    }
    handler().catch((err) => {
      log('erro servindo arquivo', err)
      if (!res.headersSent) res.writeHead(500).end()
    })
  })
  const wss = new WebSocketServer({ server: http, path: WS_PATH })

  let version = 0
  let latest: BoardView = store.getView()
  const broadcast = (board: BoardView) => {
    latest = board
    version += 1
    const msg = JSON.stringify({ type: 'snapshot', version, board, state: store.getState() } satisfies ServerMsg)
    for (const client of wss.clients) if (client.readyState === WebSocket.OPEN) client.send(msg)
  }

  const sendAll = (msg: ServerMsg) => {
    const raw = JSON.stringify(msg)
    for (const client of wss.clients) if (client.readyState === WebSocket.OPEN) client.send(raw)
  }

  wss.on('connection', (ws) => {
    ws.send(JSON.stringify({ type: 'snapshot', version, board: latest, state: store.getState() } satisfies ServerMsg))
    ws.on('message', (data) => {
      const parsed = InboundMsgSchema.safeParse(safeJson(String(data)))
      if (!parsed.success) return log('mensagem WS ignorada (formato inválido)')
      if (parsed.data.type === 'relay') return sendAll(parsed.data.comando)
      if (parsed.data.type === 'marcacoes') return void store.definirMarcacoes(parsed.data.aulaId, parsed.data.itens)
      if (parsed.data.type === 'apagar') return void apagarPeloUsuario(store, parsed.data.aulaId, parsed.data.ids)
      // o principal ADOTA o estado do relay (fonte da verdade única, salva em disco); sem estado, só repassa a vista
      const estado = BoardStateSchema.safeParse(parsed.data.state)
      if (estado.success) void store.replace(estado.data)
      else broadcast(parsed.data.board)
    })
  })

  return new Promise((resolveListen, reject) => {
    http.once('error', reject)
    wss.once('error', () => {}) // o erro real chega pelo http
    http.listen(port, HOST, () => {
      http.off('error', reject)
      http.on('error', (err) => log('erro HTTP', err))
      // só depois de conseguir a porta: tentativas frustradas (relay tentando assumir) não deixam ouvintes sobrando
      latest = store.getView()
      store.subscribe(broadcast)
      store.onComando(sendAll)
      resolveListen()
    })
  })
}

/**
 * Relay: o PRINCIPAL é a fonte da verdade. O relay adota o estado de cada snapshot do principal
 * (inclusive as marcações do usuário) e só publica o que ELE mudou depois disso.
 * Assim um relay iniciado com uma lousa velha nunca atropela a aula mais nova do principal.
 */
export function startRelay(store: BoardStore, port: number, host = HOST, assumir: () => Promise<boolean> = async () => false): () => void {
  let socket: WebSocket | null = null
  let parado = false
  /** Último estado recebido do principal: igual a ele = nada novo para publicar. */
  let recebido: string | null = null
  /**
   * Depois de publicar, o principal ainda pode mandar snapshots ATRASADOS (de estados anteriores).
   * Até o eco da nossa última publicação chegar, esses snapshots são ignorados — senão o relay
   * voltaria a um estado velho e perderia o que acabou de fazer.
   */
  let aguardandoEco: { json: string; desde: number } | null = null
  /** Principal de uma versão antiga (não manda o estado): publica como antes, sem esperar eco. */
  let principalLegado = false

  /** JSON canônico (mesma ordem de chaves do schema) para comparar estados de forma estável. */
  const canonico = (estado: unknown) => JSON.stringify(BoardStateSchema.parse(estado))

  const publish = (board: BoardView) => {
    const estado = canonico(store.getState())
    if (recebido === null || estado === recebido) return // ainda não sincronizou, ou a mudança veio do principal
    if (socket?.readyState !== WebSocket.OPEN) return
    if (!principalLegado) aguardandoEco = { json: estado, desde: Date.now() }
    socket.send(JSON.stringify({ type: 'publish', board, state: store.getState() } satisfies PublishMsg))
  }

  const connect = () => {
    socket = new WebSocket(`ws://${host}:${port}${WS_PATH}`)
    socket.on('open', () => log('relay conectado ao servidor principal (aguardando o estado dele)'))
    socket.on('message', (data) => {
      const msg = SnapshotMsgSchema.safeParse(safeJson(String(data)))
      if (!msg.success) return
      if (msg.data.state === undefined) {
        // principal antigo: não dá para sincronizar o estado, mas publicar ainda funciona
        if (!principalLegado) log('o principal é de uma versão antiga da LousIA; reinicie-o para sincronizar tudo')
        principalLegado = true
        recebido ??= 'principal-legado'
        return
      }
      principalLegado = false
      const estado = BoardStateSchema.safeParse(msg.data.state)
      if (!estado.success) return
      const json = JSON.stringify(estado.data)
      if (aguardandoEco) {
        if (json === aguardandoEco.json) {
          // eco da nossa publicação: o principal está em dia. NÃO adota: o relay já está nesse estado
          // ou num mais novo (uma operação local pode estar no meio do layout).
          aguardandoEco = null
          recebido = json
          return
        }
        if (Date.now() - aguardandoEco.desde < ECO_MAX_MS) return // eco atrasado de um estado anterior
        aguardandoEco = null // o principal mudou por outra fonte: ele é a fonte da verdade
      }
      if (json === recebido) return
      recebido = json
      if (json !== canonico(store.getState())) void store.replace(estado.data)
    })
    socket.on('close', () => {
      aguardandoEco = null
      recebido = null // reconectando: espera o estado do principal de novo antes de publicar
      if (parado) return
      void assumir().then((virou) => {
        if (virou) encerrar()
        else if (!parado) setTimeout(connect, ASSUMIR_RETRY_MS)
      })
    })
    socket.on('error', () => {}) // 'close' vem em seguida e reconecta
  }

  const relayComando = (comando: Comando) => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'relay', comando } satisfies RelayCmdMsg))
  }

  // as ferramentas só respondem depois que o principal confirmou (eco) a mudança — assim nada se perde
  // se esta instância for encerrada logo depois, e o Claude só segue quando a lousa já mostra a mudança
  store.definirEsperaPublicacao(async () => {
    const fim = Date.now() + ECO_MAX_MS / 2
    while (aguardandoEco && socket?.readyState === WebSocket.OPEN && Date.now() < fim) await new Promise((r) => setTimeout(r, 20))
  })
  const soltar = store.subscribe(publish)
  const soltarComando = store.onComando(relayComando)
  const encerrar = () => {
    parado = true
    soltar()
    soltarComando()
    store.definirEsperaPublicacao(async () => {})
    socket?.close()
  }
  connect()
  return encerrar
}

const IMAGENS_PREFIX = '/imagens/'

/** Serve SÓ arquivos do cache, por nome exato sha256.ext. SVG vai com CSP que bloqueia tudo. */
async function serveImagem(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const nome = (req.url ?? '').slice(IMAGENS_PREFIX.length).split('?')[0]
  if (!NOME_CACHE.test(nome)) {
    res.writeHead(404).end()
    return
  }
  try {
    const body = await readFile(join(pastaCache(), nome))
    const ext = extname(nome).slice(1) as Ext
    res
      .writeHead(200, {
        'Content-Type': FORMATOS[ext],
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      })
      .end(body)
  } catch {
    res.writeHead(404).end()
  }
}

async function serveStatic(req: IncomingMessage, res: ServerResponse, staticDir: string | null): Promise<void> {
  if (!staticDir) {
    res
      .writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
      .end('Página não compilada. Rode `npm run build` (ou use `npm run dev`).')
    return
  }
  const root = resolve(staticDir)
  const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)
  const target = resolve(join(root, normalize(pathname)))
  const insideRoot = target === root || target.startsWith(root + sep)
  const file = insideRoot && extname(target) ? target : join(root, 'index.html')
  try {
    const body = await readFile(file)
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' }).end(body)
  } catch {
    res.writeHead(404).end()
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}
