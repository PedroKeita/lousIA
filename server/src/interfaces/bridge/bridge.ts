/**
 * Bridge: the process Claude Desktop starts for EACH conversation (stdio).
 * It keeps no board state: it forwards each JSON-RPC message to the board server (POST /mcp on port 5175).
 * If the board is not up, it starts `dist/server.js` in the background, which outlives the chat.
 * Logs go only to stderr: stdout is the MCP protocol channel.
 */
import { spawn } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { dataDir } from '../../infrastructure/storage/persistence.ts'

const STARTUP_WAIT_MS = 15_000
const PROBE_TIMEOUT_MS = 1500
const REQUEST_TIMEOUT_MS = 60_000
const RPC_SERVER_ERROR = -32000

export type Msg = { jsonrpc: '2.0'; id?: number | string | null; method?: string; params?: unknown; result?: unknown; error?: unknown }

interface Answer {
  status: number
  body: Msg[]
  session?: string
}

/** Pure: the messages in a /mcp answer body (JSON, a JSON array, or SSE "data:" lines). */
export function parseAnswer(contentType: string, text: string): Msg[] {
  if (!text.trim()) return []
  if (contentType.includes('text/event-stream'))
    return text
      .split('\n')
      .filter((l) => l.startsWith('data:'))
      .map((l) => JSON.parse(l.slice(5).trim()) as Msg)
  // the port answers with HTML: an old board version without the /mcp endpoint
  if (!contentType.includes('application/json'))
    throw new Error('the board on this port is an old version; restart LousIA (npm run build, then reopen Claude Desktop)')
  const j = JSON.parse(text) as Msg | Msg[]
  return Array.isArray(j) ? j : [j]
}

export interface BridgeIo {
  /** The board's MCP endpoint, e.g. http://127.0.0.1:5175/mcp. */
  readonly url: string
  /** Writes one message back to the client (stdout in production). */
  readonly emit: (m: Msg) => void
  readonly log?: (text: string) => void
  readonly diary?: (event: string) => void
}

/** The forwarding logic, without stdio: keeps only the MCP session, and redoes it if the board restarted. */
export function createBridge({ url, emit, log = () => {}, diary = () => {} }: BridgeIo): { handle: (msg: Msg) => Promise<void> } {
  let session: string | undefined
  /** initialize and the "initialized" notification, kept to redo the session if the board restarts. */
  let initialRequest: Msg | undefined
  let initialNotification: Msg | undefined

  const send = async (msg: Msg): Promise<Answer> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }
    if (session) headers['mcp-session-id'] = session
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(msg), signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
    const body = parseAnswer(res.headers.get('content-type') ?? '', await res.text())
    return { status: res.status, body, session: res.headers.get('mcp-session-id') ?? undefined }
  }

  const restartSession = async () => {
    session = undefined
    if (!initialRequest) return
    session = (await send(initialRequest)).session
    if (initialNotification) await send(initialNotification)
  }

  const handle = async (msg: Msg): Promise<void> => {
    if (msg.method === 'initialize') {
      initialRequest = msg
      session = undefined
    }
    if (msg.method === 'notifications/initialized') initialNotification = msg
    try {
      let r = await send(msg)
      if (r.status === 404 && msg.method !== 'initialize') {
        // session lost (the board restarted): redo it and try again, once
        log('session lost; reconnecting to the board')
        await restartSession()
        r = await send(msg)
      }
      if (msg.method === 'initialize') session = r.session ?? session
      diary(`answered ${msg.method ?? `response ${msg.id}`} status=${r.status} messages=${r.body.length}`)
      for (const m of r.body) emit(m)
      if (r.status >= 400 && msg.id !== undefined && r.body.length === 0)
        emit({ jsonrpc: '2.0', id: msg.id, error: { code: RPC_SERVER_ERROR, message: `The board answered ${r.status}.` } })
    } catch (err) {
      log(`failed to reach the board: ${err instanceof Error ? err.message : String(err)}`)
      if (msg.id !== undefined)
        emit({ jsonrpc: '2.0', id: msg.id, error: { code: RPC_SERVER_ERROR, message: 'The board did not answer. Is it running?' } })
    }
  }
  return { handle }
}

async function isBoardAvailable(url: string): Promise<boolean> {
  try {
    // a GET on the endpoint answers (405/400) when the server is up; connection refused = down
    await fetch(url, { method: 'GET', signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) })
    return true
  } catch {
    return false
  }
}

/** Starts the board in the background (no window, not tied to this process) and waits for it to answer. */
async function ensureBoard(url: string, log: (t: string) => void): Promise<void> {
  if (await isBoardAvailable(url)) return
  log('the board is not up; starting it in the background')
  const server = fileURLToPath(new URL('./server.js', import.meta.url))
  const child = spawn(process.execPath, [server], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
    env: { ...process.env, LOUSA_KEEPALIVE: '1' }, // does not stop when this bridge closes
  })
  child.unref()
  const end = Date.now() + STARTUP_WAIT_MS
  while (Date.now() < end) {
    if (await isBoardAvailable(url)) return
    await new Promise((r) => setTimeout(r, 300))
  }
  throw new Error(`the board did not answer within ${STARTUP_WAIT_MS / 1000}s`)
}

/** Bridge mode: links this process's stdio (Claude Desktop) to the board server. */
export async function runBridge(): Promise<void> {
  const port = Number(process.env.LOUSA_PORT ?? 5175)
  const url = `http://127.0.0.1:${port}/mcp`
  const log = (text: string) => process.stderr.write(`[bridge] ${text}\n`)
  // this process's diary on disk: when a chat does not connect, it shows whether Desktop's first message got here
  const diaryFile = `${dataDir()}/bridge.log`
  const diary = (event: string) => {
    try {
      appendFileSync(diaryFile, `${new Date().toISOString()} pid=${process.pid} ${event}\n`)
    } catch {
      /* the diary is optional: it must never bring the bridge down */
    }
  }
  diary(`start argv=${process.argv.slice(2).join(' ')} port=${port}`)
  try {
    await ensureBoard(url, log)
    diary('board available')
  } catch (err) {
    diary(`board unavailable: ${err instanceof Error ? err.message : String(err)}`)
    log(err instanceof Error ? err.message : String(err))
    // still answers the client: each request will get the error explaining it
  }
  const { handle } = createBridge({ url, emit: (m) => process.stdout.write(`${JSON.stringify(m)}\n`), log, diary })
  // messages are processed in order, one at a time
  let queue: Promise<void> = Promise.resolve()
  createInterface({ input: process.stdin }).on('line', (line) => {
    if (!line.trim()) return
    diary(`received: ${line.slice(0, 160)}`)
    let msg: Msg
    try {
      msg = JSON.parse(line) as Msg
    } catch {
      log('invalid line ignored')
      return
    }
    queue = queue.then(() => handle(msg))
  })
  // stdin closed (Claude closed the chat): wait for what is pending and exit without forcing shutdown
  process.stdin.on('close', () => {
    diary('stdin closed (Desktop ended this connection)')
    void queue.finally(() => {
      process.exitCode = 0
    })
  })
}
