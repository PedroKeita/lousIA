import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { WebSocket, WebSocketServer } from 'ws'
import { InboundMsgSchema, WS_PATH, type BoardView, type ServerMsg } from '../../../../shared/board.ts'
import { deleteByUser, moveByUser, type BoardStore } from '../../application/board-store.ts'
import { health } from './health.ts'
import { isProxied } from './remote-access.ts'
import { isAllowedRequest } from './request-guard.ts'
import { log } from '../../infrastructure/log.ts'
import { handleApi, type ApiOptions } from './api.ts'
import { MCP_PATH, createMcpRoute } from './mcp-http.ts'
import type { Deck } from '../../infrastructure/flashcards/deck.ts'
import { CACHE_FILE_NAME, cacheDir } from '../../infrastructure/images/cache.ts'
import { FORMATS, type Ext } from '../../infrastructure/images/image-type.ts'

const HOST = '127.0.0.1'
const HEALTH_PATH = '/health'
/** Largest WebSocket message (a full board snapshot is far smaller). */
const WS_MAX_PAYLOAD = 2 * 1024 * 1024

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

/** Port taken: another LousIA (or another program) already serves it. */
export class PortInUseError extends Error {
  constructor(readonly port: number) {
    super(`port ${port} is taken: another LousIA (or another program) is already using it. Stop it or set LOUSA_PORT.`)
  }
}

/** Starts HTTP (page, API, /mcp, /health) + WebSocket (updates) on 127.0.0.1:port; returns the board URL. */
export async function startBoardServer(
  store: BoardStore,
  port: number,
  staticDir: string | null,
  deck: Deck | null = null,
  options: ApiOptions = { exportsDir: null },
): Promise<string> {
  const url = `http://localhost:${port}`
  try {
    await listen(store, port, staticDir, deck, options)
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'EADDRINUSE') throw new PortInUseError(port)
    throw err
  }
  log(`board at ${url}`)
  return url
}

function listen(store: BoardStore, port: number, staticDir: string | null, deck: Deck | null, options: ApiOptions): Promise<void> {
  const startedAt = Date.now()
  const handleMcp = options.createMcp ? createMcpRoute(options.createMcp) : null
  const http = createServer((req, res) => {
    const handler = async () => {
      if (!isAllowedRequest(req.headers, port)) return void res.writeHead(403).end('Origin not allowed.')
      if (handleMcp && (req.url ?? '').split('?')[0] === MCP_PATH) {
        if (isProxied(req.headers)) return void res.writeHead(403).end('MCP is only for clients on this machine.')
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
      log('error serving file', err)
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
    const msg = JSON.stringify({ type: 'snapshot', version, board } satisfies ServerMsg)
    for (const client of wss.clients) if (client.readyState === WebSocket.OPEN) client.send(msg)
  }

  const sendAll = (msg: ServerMsg) => {
    const raw = JSON.stringify(msg)
    for (const client of wss.clients) if (client.readyState === WebSocket.OPEN) client.send(raw)
  }

  wss.on('connection', (ws) => {
    ws.send(JSON.stringify({ type: 'snapshot', version, board: latest } satisfies ServerMsg))
    // a socket counts as a page once it reports a layout
    let reportsLayout = false
    ws.on('close', () => {
      if (reportsLayout) store.setPageReporting(false)
    })
    ws.on('message', (data) => {
      const parsed = InboundMsgSchema.safeParse(safeJson(String(data)))
      if (!parsed.success) return log('WS message ignored (invalid format)')
      if (parsed.data.type === 'markups') return void store.replaceMarkups(parsed.data.lessonId, parsed.data.items)
      if (parsed.data.type === 'delete') return void deleteByUser(store, parsed.data.lessonId, parsed.data.ids)
      if (parsed.data.type === 'move') return void moveByUser(store, parsed.data.lessonId, parsed.data.moves)
      if (!reportsLayout) store.setPageReporting(true)
      reportsLayout = true
      store.reportLayout(parsed.data.lessonId, parsed.data.boxes)
    })
  })

  return new Promise((resolveListen, reject) => {
    http.once('error', reject)
    wss.once('error', () => {}) // the real error arrives through http
    http.listen(port, HOST, () => {
      http.off('error', reject)
      http.on('error', (err) => log('HTTP error', err))
      // only after getting the port: a failed attempt leaves no listeners behind
      latest = store.getView()
      store.subscribe(broadcast)
      store.onCommand(sendAll)
      resolveListen()
    })
  })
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
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Page not built. Run `npm run build` (or use `npm run dev`).')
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
