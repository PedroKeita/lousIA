/**
 * Bridge: the process Claude Desktop starts for EACH conversation (stdio).
 * It keeps no state: it forwards each JSON-RPC message to the primary board (POST /mcp on port 5175).
 * If the board is not up, it starts `dist/server.js` in the background, which outlives the chat.
 * Logs go only to stderr: stdout is the MCP protocol channel.
 */
import { spawn } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { dataDir } from '../../infrastructure/storage/persistence.ts'

const PORT = Number(process.env.LOUSA_PORT ?? 5175)
const URL_MCP = `http://127.0.0.1:${PORT}/mcp`
const STARTUP_WAIT_MS = 15_000

const log = (...a: unknown[]) => process.stderr.write(`[puente] ${a.map(String).join(' ')}\n`)

/**
 * This process's diary, on disk: one line per step (start, messages received, answers, exit).
 * Used to find out, when a chat does not connect, whether Desktop's first message ever got here.
 */
const DIARY = `${dataDir()}/puente.log`
const diary = (diaryEvent: string) => {
  try {
    appendFileSync(DIARY, `${new Date().toISOString()} pid=${process.pid} ${diaryEvent}\n`)
  } catch {
    /* the diary is optional: it must never bring the bridge down */
  }
}

type Msg = { jsonrpc: '2.0'; id?: number | string | null; method?: string; params?: unknown; result?: unknown; error?: unknown }

let session: string | undefined
/** initialize and the "initialized" notification, kept to redo the session if the board restarts. */
let initialRequest: Msg | undefined
let initialNotification: Msg | undefined

const emit = (m: unknown) => process.stdout.write(`${JSON.stringify(m)}\n`)

async function isBoardAvailable(): Promise<boolean> {
  try {
    // a GET on the endpoint answers (405/400) when the server is up; connection refused = down
    await fetch(URL_MCP, { method: 'GET', signal: AbortSignal.timeout(1500) })
    return true
  } catch {
    return false
  }
}

/** Starts the board in the background (no window, not tied to this process) and waits for it to answer. */
async function ensureBoard(): Promise<void> {
  if (await isBoardAvailable()) return
  log('lousa não está de pé; iniciando em segundo plano')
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
    if (await isBoardAvailable()) return
    await new Promise((r) => setTimeout(r, 300))
  }
  throw new Error(`a lousa não respondeu em ${STARTUP_WAIT_MS / 1000}s`)
}

/** Sends a message to the board. Returns the answer (or undefined for accepted notifications). */
async function send(msg: Msg): Promise<{ status: number; corpo: Msg[]; sessao?: string }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }
  if (session) headers['mcp-session-id'] = session
  const res = await fetch(URL_MCP, { method: 'POST', headers: headers, body: JSON.stringify(msg), signal: AbortSignal.timeout(60_000) })
  const newSession = res.headers.get('mcp-session-id') ?? undefined
  const kind = res.headers.get('content-type') ?? ''
  const text = await res.text()
  let body: Msg[] = []
  if (text.trim()) {
    if (kind.includes('text/event-stream')) {
      // SSE answers: each "data: {...}" line is a message
      body = text
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => JSON.parse(l.slice(5).trim()) as Msg)
    } else if (!kind.includes('application/json')) {
      // the port answers with HTML: an old board version without the /mcp endpoint
      throw new Error('a lousa que está na porta é de uma versão antiga; reinicie a LousIA (npm run build e reabrir o Claude Desktop)')
    } else {
      const j = JSON.parse(text) as Msg | Msg[]
      body = Array.isArray(j) ? j : [j]
    }
  }
  return { status: res.status, corpo: body, sessao: newSession }
}

/** Redoes the session from scratch (the board restarted and no longer knows the old session). */
async function restartSession(): Promise<void> {
  session = undefined
  if (!initialRequest) return
  const r = await send(initialRequest)
  session = r.sessao ?? session
  if (initialNotification) await send(initialNotification)
}

async function handle(msg: Msg): Promise<void> {
  if (msg.method === 'initialize') {
    initialRequest = msg
    session = undefined
  }
  if (msg.method === 'notifications/initialized') initialNotification = msg

  try {
    let r = await send(msg)
    if (r.status === 404 && msg.method !== 'initialize') {
      // session lost (the board restarted): redo it and try again, once
      log('sessão perdida; refazendo a conexão com a lousa')
      await restartSession()
      r = await send(msg)
    }
    if (msg.method === 'initialize') session = r.sessao ?? session
    diary(`respondido ${msg.method ?? `resposta ${msg.id}`} status=${r.status} mensagens=${r.corpo.length}`)
    for (const m of r.corpo) emit(m)
    if (r.status >= 400 && msg.id !== undefined && r.corpo.length === 0) {
      emit({ jsonrpc: '2.0', id: msg.id, error: { code: -32000, message: `A lousa respondeu ${r.status}.` } })
    }
  } catch (err) {
    log('falha ao falar com a lousa:', err instanceof Error ? err.message : err)
    if (msg.id !== undefined)
      emit({ jsonrpc: '2.0', id: msg.id, error: { code: -32000, message: 'A lousa não respondeu. Ela está rodando?' } })
  }
}

/** Bridge mode: links this process's stdio (Desktop) to the primary board. Keeps no state of its own. */
export async function runBridge(): Promise<void> {
  diary(`inicio argv=${process.argv.slice(2).join(' ')} porta=${PORT}`)
  try {
    await ensureBoard()
    diary('lousa disponivel')
  } catch (err) {
    diary(`lousa indisponivel: ${err instanceof Error ? err.message : String(err)}`)
    log(err instanceof Error ? err.message : String(err))
    // still answers the client: each request will get the error explaining it
  }
  // messages are processed in order, one at a time
  let queue: Promise<void> = Promise.resolve()
  createInterface({ input: process.stdin }).on('line', (line) => {
    if (!line.trim()) return
    diary(`recebido: ${line.slice(0, 160)}`)
    let msg: Msg
    try {
      msg = JSON.parse(line) as Msg
    } catch {
      log('linha inválida ignorada')
      return
    }
    queue = queue.then(() => handle(msg))
  })
  // stdin closed (Claude closed the chat): wait for what is pending and exit without forcing shutdown
  process.stdin.on('close', () => {
    diary('stdin fechou (o Desktop encerrou esta conexao)')
    void queue.finally(() => {
      process.exitCode = 0
    })
  })
}
