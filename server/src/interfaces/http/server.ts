import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { WebSocket, WebSocketServer } from 'ws'
import {
  InboundMsgSchema,
  SnapshotMsgSchema,
  WS_PATH,
  type BoardView,
  type Command,
  type PublishMsg,
  type RelayCmdMsg,
  type ServerMsg,
} from '../../../../shared/board.ts'
import { deleteByUser, moveByUser, type BoardStore } from '../../application/board-store.ts'
import { health } from './health.ts'
import { isProxied } from './remote-access.ts'
import { isAllowedRequest } from './request-guard.ts'
import { log } from '../../infrastructure/log.ts'
import { handleApi, type ApiOptions } from './api.ts'
import { MCP_PATH, createMcpRoute } from './mcp-http.ts'
import type { Deck } from '../../infrastructure/flashcards/deck.ts'
import { BoardStateSchema } from '../../domain/board/schema.ts'
import { CACHE_FILE_NAME, cacheDir } from '../../infrastructure/images/cache.ts'
import { FORMATS, type Ext } from '../../infrastructure/images/image-type.ts'

const HOST = '127.0.0.1'
const HEALTH_PATH = '/health'
/** Largest WebSocket message (a full board snapshot is far smaller). */
const WS_MAX_PAYLOAD = 2 * 1024 * 1024
/** How long the relay waits for the echo of its own publication before following the primary again. */
const MAX_ECHO_MS = 3000
/** After failing to take over the port, how long to wait before reconnecting as a relay. */
const TAKEOVER_RETRY_MS = 500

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
 * Starts HTTP (page) + WebSocket (updates) on 127.0.0.1:port.
 * If the port is already taken by another LousIA instance, becomes a "relay":
 * publishes this instance's board to the primary server, which forwards it to the page.
 */
export async function startBoardServer(
  store: BoardStore,
  port: number,
  staticDir: string | null,
  deck: Deck | null = null,
  options: ApiOptions = { exportsDir: null },
  /** Called if this instance started as a relay and later took over the port (the primary closed). */
  onBecomePrimary: () => void = () => {},
): Promise<BoardServerMode> {
  const url = `http://localhost:${port}`
  try {
    await listenAsPrimary(store, port, staticDir, deck, options)
    log(`lousa em ${url}`)
    return { mode: 'principal', url }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw err
    log(`porta ${port} ocupada: outra instância já serve a lousa; esta vai publicar nela (relay)`)
    // if the primary closes, this relay tries to TAKE OVER the port (otherwise the board would go down)
    const take = async (): Promise<boolean> => {
      try {
        await listenAsPrimary(store, port, staticDir, deck, options)
      } catch {
        return false // outro relay assumiu primeiro: continua como relay dele
      }
      log(`o principal fechou: esta instância assumiu a lousa em ${url}`)
      onBecomePrimary()
      return true
    }
    startRelay(store, port, HOST, take)
    return { mode: 'relay', url }
  }
}

function listenAsPrimary(store: BoardStore, port: number, staticDir: string | null, deck: Deck | null, options: ApiOptions): Promise<void> {
  const startedAt = Date.now()
  const handleMcp = options.createMcp ? createMcpRoute(options.createMcp) : null
  const http = createServer((req, res) => {
    const handler = async () => {
      if (!isAllowedRequest(req.headers, port)) return void res.writeHead(403).end('Origem não permitida.')
      if (handleMcp && (req.url ?? '').split('?')[0] === MCP_PATH) {
        if (isProxied(req.headers)) return void res.writeHead(403).end('MCP só para clientes desta máquina.')
        return handleMcp(req, res)
      }
      if (req.method === 'GET' && (req.url ?? '').split('?')[0] === HEALTH_PATH) {
        const body = health(store.getState(), startedAt, Date.now(), wss.clients.size)
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(body))
        return
      }
      if (await handleApi(req, res, deck, port, options)) return
      return (req.url ?? '').startsWith(IMAGES_PREFIX) ? serveImage(req, res) : serveStatic(req, res, staticDir)
    }
    handler().catch((err) => {
      log('erro servindo arquivo', err)
      if (!res.headersSent) res.writeHead(500).end()
    })
  })
  const wss = new WebSocketServer({
    server: http,
    path: WS_PATH,
    maxPayload: WS_MAX_PAYLOAD,
    // without this any website could open ws://localhost:5175/ws, read the board and replace it
    verifyClient: ({ req }: { req: IncomingMessage }) => isAllowedRequest(req.headers, port),
  })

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
    // a socket counts as a page once it reports a layout (relays connect here too, but never report)
    let reportsLayout = false
    ws.on('close', () => {
      if (reportsLayout) store.setPageReporting(false)
    })
    ws.on('message', (data) => {
      const parsed = InboundMsgSchema.safeParse(safeJson(String(data)))
      if (!parsed.success) return log('mensagem WS ignorada (formato inválido)')
      if (parsed.data.type === 'relay') return sendAll(parsed.data.command)
      if (parsed.data.type === 'markups') return void store.replaceMarkups(parsed.data.lessonId, parsed.data.items)
      if (parsed.data.type === 'delete') return void deleteByUser(store, parsed.data.lessonId, parsed.data.ids)
      if (parsed.data.type === 'move') return void moveByUser(store, parsed.data.lessonId, parsed.data.moves)
      if (parsed.data.type === 'layout') {
        if (!reportsLayout) store.setPageReporting(true)
        reportsLayout = true
        return store.reportLayout(parsed.data.lessonId, parsed.data.boxes)
      }
      // the primary ADOPTS the relay's state (single source of truth, saved to disk); without state, it only forwards the view
      const state = BoardStateSchema.safeParse(parsed.data.state)
      if (state.success) void store.replace(state.data)
      else broadcast(parsed.data.board)
    })
  })

  return new Promise((resolveListen, reject) => {
    http.once('error', reject)
    wss.once('error', () => {}) // the real error arrives through http
    http.listen(port, HOST, () => {
      http.off('error', reject)
      http.on('error', (err) => log('erro HTTP', err))
      // only after getting the port: failed attempts (a relay trying to take over) leave no listeners behind
      latest = store.getView()
      store.subscribe(broadcast)
      store.onCommand(sendAll)
      resolveListen()
    })
  })
}

/**
 * Relay: the PRIMARY is the source of truth. The relay adopts the state of every snapshot from the primary
 * (including the user's markups) and only publishes what IT changed after that.
 * So a relay started with an old board never overwrites the primary's newer lesson.
 */
export function startRelay(store: BoardStore, port: number, host = HOST, take: () => Promise<boolean> = async () => false): () => void {
  let socket: WebSocket | null = null
  let stopped = false
  /** Last state received from the primary: equal to it = nothing new to publish. */
  let received: string | null = null
  /**
   * After publishing, the primary may still send LATE snapshots (of earlier states).
   * Until the echo of our last publication arrives, those snapshots are ignored — otherwise the relay
   * would go back to an old state and lose what it just did.
   */
  let awaitingEcho: { json: string; since: number } | null = null
  /** Primary from an old version (does not send the state): publish as before, without waiting for an echo. */
  let legacyPrimary = false

  /** Canonical JSON (same key order as the schema) to compare states reliably. */
  const canonical = (state: unknown) => JSON.stringify(BoardStateSchema.parse(state))

  const publish = (board: BoardView) => {
    const state = canonical(store.getState())
    if (received === null || state === received) return // not synced yet, or the change came from the primary
    if (socket?.readyState !== WebSocket.OPEN) return
    if (!legacyPrimary) awaitingEcho = { json: state, since: Date.now() }
    socket.send(JSON.stringify({ type: 'publish', board, state: store.getState() } satisfies PublishMsg))
  }

  const connect = () => {
    socket = new WebSocket(`ws://${host}:${port}${WS_PATH}`)
    socket.on('open', () => log('relay conectado ao servidor principal (aguardando o estado dele)'))
    socket.on('message', (data) => {
      const msg = SnapshotMsgSchema.safeParse(safeJson(String(data)))
      if (!msg.success) return
      if (msg.data.state === undefined) {
        // old primary: the state cannot be synced, but publishing still works
        if (!legacyPrimary) log('o principal é de uma versão antiga da LousIA; reinicie-o para sincronizar tudo')
        legacyPrimary = true
        received ??= 'principal-legado'
        return
      }
      legacyPrimary = false
      const state = BoardStateSchema.safeParse(msg.data.state)
      if (!state.success) return
      const json = JSON.stringify(state.data)
      if (awaitingEcho) {
        if (json === awaitingEcho.json) {
          // echo of our publication: the primary is up to date. Do NOT adopt: the relay is already in this state
          // or a newer one (a local operation may be in the middle of the layout).
          awaitingEcho = null
          received = json
          return
        }
        if (Date.now() - awaitingEcho.since < MAX_ECHO_MS) return // late echo of an earlier state
        awaitingEcho = null // the primary changed through another source: it is the source of truth
      }
      if (json === received) return
      received = json
      if (json !== canonical(store.getState())) void store.replace(state.data)
    })
    socket.on('close', () => {
      awaitingEcho = null
      received = null // reconnecting: wait for the primary's state again before publishing
      if (stopped) return
      void take().then((became) => {
        if (became) shutdown()
        else if (!stopped) setTimeout(connect, TAKEOVER_RETRY_MS)
      })
    })
    socket.on('error', () => {}) // 'close' vem em seguida e reconecta
  }

  const relayCommand = (command: Command) => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'relay', command: command } satisfies RelayCmdMsg))
  }

  // tools only answer after the primary confirmed (echoed) the change — so nothing is lost
  // if this instance is shut down right after, and Claude only moves on once the board shows the change
  store.setPublishWait(async () => {
    const end = Date.now() + MAX_ECHO_MS / 2
    while (awaitingEcho && socket?.readyState === WebSocket.OPEN && Date.now() < end) await new Promise((r) => setTimeout(r, 20))
  })
  const unsubscribe = store.subscribe(publish)
  const unsubscribeCommands = store.onCommand(relayCommand)
  const shutdown = () => {
    stopped = true
    unsubscribe()
    unsubscribeCommands()
    store.setPublishWait(async () => {})
    socket?.close()
  }
  connect()
  return shutdown
}

const IMAGES_PREFIX = '/images/'

/** Serves ONLY cache files, by the exact name sha256.ext. SVG goes out with a CSP that blocks everything. */
async function serveImage(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const name = (req.url ?? '').slice(IMAGES_PREFIX.length).split('?')[0]
  if (!CACHE_FILE_NAME.test(name)) {
    res.writeHead(404).end()
    return
  }
  try {
    const body = await readFile(join(cacheDir(), name))
    const ext = extname(name).slice(1) as Ext
    res
      .writeHead(200, {
        'Content-Type': FORMATS[ext],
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
