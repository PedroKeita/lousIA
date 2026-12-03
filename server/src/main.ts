import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { DEFAULT_PORT } from '../../shared/board.ts'
import { BoardStore } from './application/board-store.ts'
import { startBoardServer } from './interfaces/http/server.ts'
import { registerTools } from './interfaces/mcp/tools.ts'
import { MODOS, instrucoes, lerModos } from './interfaces/mcp/instructions.ts'
import { log, protectStdout } from './infrastructure/log.ts'
import { Persistencia } from './infrastructure/storage/persistence.ts'
import { Deck } from './infrastructure/flashcards/deck.ts'
import { lookup } from 'node:dns'
import { executarPuente } from './interfaces/bridge/bridge.ts'

const HOSTS_IMAGENS_RECOMENDADOS = ['upload.wikimedia.org', 'commons.wikimedia.org'] // imagens e busca da Wikimedia

protectStdout()

const port = Number(process.env.LOUSA_PORT ?? DEFAULT_PORT)
if (!Number.isInteger(port) || port <= 0 || port > 65535) {
  log(`LOUSA_PORT inválida: ${process.env.LOUSA_PORT}`)
  process.exit(1)
}

/** Página compilada: <raiz>/web/dist (funciona tanto de dist/server.js quanto de server/src/index.ts). */
function findStaticDir(): string | null {
  const here = dirname(fileURLToPath(import.meta.url))
  for (const candidate of [join(here, '..', 'web', 'dist'), join(here, '..', '..', 'web', 'dist')]) {
    if (existsSync(join(candidate, 'index.html'))) return candidate
  }
  return null
}

/**
 * Este processo é iniciado pelo Claude Desktop (sem LOUSA_KEEPALIVE): só faz a ponte para a lousa principal.
 * Como o Desktop encerra e relança este processo a cada conversa, a lousa principal roda em segundo plano
 * (processo separado, com LOUSA_KEEPALIVE=1) e sobrevive a isso.
 */
async function main(): Promise<void> {
  if (process.env.LOUSA_KEEPALIVE !== '1') return executarPuente()
  const store = new BoardStore()
  const persistencia = new Persistencia()
  const salvo = await persistencia.carregar()
  if (salvo) {
    await store.replace(salvo)
    log(`lousa restaurada de ${persistencia.arquivo}`)
  }
  // o manual do professor vai UMA vez nas instruções do servidor (não em cada descrição de ferramenta)
  const { modos, invalidos } = lerModos(process.env.LOUSA_MODOS)
  if (invalidos.length) log(`LOUSA_MODOS: ignorando modos desconhecidos (${invalidos.join(', ')}). Válidos: ${MODOS.join(', ')}, tudo`)
  log(`modos ligados: ${[...modos].join(', ')}`)
  let boardUrl = `http://localhost:${port}`
  const deck = new Deck(persistencia.pasta)
  const pastaExportes = join(persistencia.pasta, 'exportes')
  // uma fábrica: o stdio (Desktop, direto) e o endpoint /mcp (puente) usam as mesmas ferramentas e o mesmo estado
  const criarMcp = () => {
    const servidor = new McpServer({ name: 'lousia', version: '0.1.0' }, { instructions: instrucoes(modos) })
    registerTools(
      servidor,
      store,
      () => boardUrl,
      undefined,
      (s) => persistencia.arquivar(s),
      deck,
      { pastaExportes, modos },
      {
        listar: () => persistencia.listarHistorico(),
        apagar: (nome) => persistencia.apagarHistorico(nome),
        apagarTudo: () => persistencia.apagarTodoHistorico(),
      },
    )
    return servidor
  }
  const mcp = criarMcp()

  // MCP primeiro: o Claude não pode esperar pela lousa para listar as ferramentas.
  await mcp.connect(new StdioServerTransport())
  log('MCP conectado via stdio')

  // Quando o Claude fecha, o stdin fecha: encerra para não deixar a porta presa.
  // Em `npm run dev` não há cliente MCP no stdin, então LOUSA_KEEPALIVE=1 mantém a lousa no ar.
  if (process.env.LOUSA_KEEPALIVE !== '1') {
    process.stdin.on('close', () => {
      log('cliente MCP desconectou; encerrando')
      void Promise.all([store.publicado(), persistencia.flush()]).finally(() => process.exit(0))
    })
  }

  // Em algumas máquinas a PRIMEIRA resolução DNS de um processo leva vários segundos (depois o SO guarda em cache).
  // Pré-aquece a fonte de imagens recomendada para a primeira lousa_imagem não estourar o prazo de 10 s.
  for (const host of HOSTS_IMAGENS_RECOMENDADOS) lookup(host, { all: true }, () => {})

  try {
    // só o principal grava o arquivo: o relay publica o estado e o principal o adota
    const gravarEmDisco = () => {
      store.subscribe(() => persistencia.salvar(store.getState()))
      persistencia.salvar(store.getState())
    }
    const mode = await startBoardServer(store, port, findStaticDir(), deck, { pastaExportes, criarMcp }, gravarEmDisco)
    boardUrl = mode.url
    if (mode.mode === 'principal') store.subscribe(() => persistencia.salvar(store.getState()))
  } catch (err) {
    log('não foi possível subir a lousa (as ferramentas seguem funcionando)', err)
  }
}

main().catch((err) => {
  log('falha fatal', err)
  process.exit(1)
})
