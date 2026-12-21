import { randomUUID } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { log } from '../../infrastructure/log.ts'
import { boardIdOf } from '../../application/board-registry.ts'

export const MCP_PATH = '/mcp'
const MAX_BODY = 1024 * 1024

/** Reads the JSON body of an MCP request (size-capped). */
async function readJson(req: IncomingMessage): Promise<unknown> {
  let total = 0
  const parts: Buffer[] = []
  for await (const chunk of req) {
    total += (chunk as Buffer).length
    if (total > MAX_BODY) throw new Error('body too large')
    parts.push(chunk as Buffer)
  }
  return parts.length ? JSON.parse(Buffer.concat(parts).toString('utf8')) : undefined
}

/**
 * MCP endpoint (Streamable HTTP) on the primary board itself.
 * Each client connection gets its own session, but ALL share the same board state:
 * that is why `create` builds the tools on top of the same store/storage.
 * This way a new chat connecting through the bridge does not depend on the process Desktop started.
 */
/**
 * `/mcp?board=<id>` opens the session on that board (one board per task: agents drawing at the same
 * time don't collide); `&mode=diagram` gives short instructions and only the diagram tools.
 */
export function createMcpRoute(create: (opts?: { board?: string; mode?: 'diagram' | null }) => McpServer) {
  const sessions = new Map<string, StreamableHTTPServerTransport>()

  return async function tratar(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const sessionId = req.headers['mcp-session-id']
    const existing = typeof sessionId === 'string' ? sessions.get(sessionId) : undefined

    if (req.method === 'DELETE' && existing) {
      sessions.delete(sessionId as string)
      await existing.close()
      res.writeHead(200).end()
      return
    }

    // body: read once and handed to the transport (already parsed)
    const body = req.method === 'POST' ? await readJson(req) : undefined

    if (existing) {
      await existing.handleRequest(req, res, body)
      return
    }
    // no valid session: only an "initialize" opens a new one
    const isStart = (body as { method?: string } | undefined)?.method === 'initialize'
    if (!isStart) {
      res.writeHead(sessionId ? 404 : 400, { 'Content-Type': 'application/json' }).end(
        JSON.stringify({
          jsonrpc: '2.0',
          error: { code: -32000, message: sessionId ? 'Session expired; reconnect.' : 'Send initialize first.' },
          id: null,
        }),
      )
      return
    }

    const query = new URL(req.url ?? '/', 'http://x').searchParams
    const board = boardIdOf(query.get('board'))
    if (!board) {
      res
        .writeHead(400, { 'Content-Type': 'application/json' })
        .end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32602, message: 'Invalid board id.' }, id: null }))
      return
    }
    const mode = query.get('mode') === 'diagram' ? 'diagram' : null
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID(),
      enableJsonResponse: true, // plain JSON answers (the bridge does not need streaming)
      onsessioninitialized: (id) => {
        sessions.set(id, transport)
        log(`MCP client connected over HTTP (session ${id.slice(0, 8)}; ${sessions.size} active)`)
      },
    })
    transport.onclose = () => {
      if (transport.sessionId) sessions.delete(transport.sessionId)
    }
    await create({ board, mode }).connect(transport)
    await transport.handleRequest(req, res, body)
  }
}
