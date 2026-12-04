import { afterEach, describe, expect, it } from 'vitest'
import { createServer, type Server } from 'node:http'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { registerTools } from '../../../../server/src/interfaces/mcp/tools.ts'
import { startBoardServer } from '../../../../server/src/interfaces/http/server.ts'
import { freeTestPort } from '../../../../server/src/interfaces/http/port.ts'
import { createBridge, parseAnswer, type Msg } from '../../../../server/src/interfaces/bridge/bridge.ts'

const INIT: Msg = {
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '0' } },
}

describe('parseAnswer', () => {
  it('reads JSON, JSON arrays and SSE data lines; empty means no message', () => {
    expect(parseAnswer('application/json', '{"jsonrpc":"2.0","id":1,"result":{}}')).toEqual([{ jsonrpc: '2.0', id: 1, result: {} }])
    expect(parseAnswer('application/json', '[{"jsonrpc":"2.0","id":1},{"jsonrpc":"2.0","id":2}]')).toHaveLength(2)
    expect(parseAnswer('text/event-stream', 'event: message\ndata: {"jsonrpc":"2.0","id":3}\n\n')).toEqual([{ jsonrpc: '2.0', id: 3 }])
    expect(parseAnswer('application/json', '  ')).toEqual([])
  })

  it('an HTML answer means an old board without /mcp', () => {
    expect(() => parseAnswer('text/html', '<html>')).toThrow(/old version/)
  })
})

describe('bridge → real board server', () => {
  it('initialize, tools/list and a tool call go through and change the shared board', async () => {
    const port = await freeTestPort()
    const store = new BoardStore()
    const createMcp = () => {
      const s = new McpServer({ name: 'lousia', version: '0' })
      registerTools(s, store, () => 'http://localhost', undefined, undefined, null, { exportsDir: null })
      return s
    }
    await startBoardServer(store, port, null, null, { exportsDir: null, createMcp })
    const out: Msg[] = []
    const { handle } = createBridge({ url: `http://127.0.0.1:${port}/mcp`, emit: (m) => out.push(m) })
    await handle(INIT)
    await handle({ jsonrpc: '2.0', method: 'notifications/initialized' })
    await handle({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
    await handle({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'board_clear', arguments: { title: 'Via bridge' } } })
    expect(out.map((m) => m.id)).toEqual([1, 2, 3])
    expect(JSON.stringify(out[1].result)).toContain('board_step')
    expect(store.getState().title).toBe('Via bridge')
  })
})

describe('bridge → fake board', () => {
  let server: Server | undefined
  afterEach(() => new Promise<void>((r) => (server ? server.close(() => r()) : r())))

  /** A fake /mcp that numbers sessions and forgets them when told to (like a restarted board). */
  const fakeBoard = async (opts: { sse?: boolean } = {}) => {
    const state = { sessions: new Set<string>(), next: 1, inits: 0 }
    server = createServer((req, res) => {
      let raw = ''
      req.on('data', (c) => (raw += c))
      req.on('end', () => {
        const msg = JSON.parse(raw) as Msg
        if (msg.method === 'initialize') {
          state.inits += 1
          const id = `s${state.next++}`
          state.sessions.add(id)
          res.writeHead(200, { 'Content-Type': 'application/json', 'mcp-session-id': id })
          return void res.end(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: {} }))
        }
        if (!state.sessions.has(String(req.headers['mcp-session-id']))) return void res.writeHead(404).end()
        if (msg.id === undefined) return void res.writeHead(202).end()
        const reply = JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { ok: true } })
        if (opts.sse) res.writeHead(200, { 'Content-Type': 'text/event-stream' }).end(`event: message\ndata: ${reply}\n\n`)
        else res.writeHead(200, { 'Content-Type': 'application/json' }).end(reply)
      })
    })
    const port = await freeTestPort()
    await new Promise<void>((r) => server!.listen(port, '127.0.0.1', () => r()))
    return { url: `http://127.0.0.1:${port}/mcp`, state }
  }

  it('when the board forgot the session (404), the bridge redoes initialize once and retries', async () => {
    const { url, state } = await fakeBoard()
    const out: Msg[] = []
    const logs: string[] = []
    const { handle } = createBridge({ url, emit: (m) => out.push(m), log: (t) => logs.push(t) })
    await handle(INIT)
    await handle({ jsonrpc: '2.0', method: 'notifications/initialized' })
    state.sessions.clear() // the board restarted
    await handle({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
    expect(state.inits).toBe(2)
    expect(out.at(-1)).toEqual({ jsonrpc: '2.0', id: 2, result: { ok: true } })
    expect(logs).toContain('session lost; reconnecting to the board')
  })

  it('forwards SSE answers as plain messages', async () => {
    const { url } = await fakeBoard({ sse: true })
    const out: Msg[] = []
    const { handle } = createBridge({ url, emit: (m) => out.push(m) })
    await handle(INIT)
    await handle({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
    expect(out.at(-1)).toEqual({ jsonrpc: '2.0', id: 2, result: { ok: true } })
  })

  it('an HTTP error without a body becomes a JSON-RPC error for that request', async () => {
    const { url } = await fakeBoard()
    const out: Msg[] = []
    const { handle } = createBridge({ url, emit: (m) => out.push(m) })
    // never initialized: every retry is still 404
    await handle({ jsonrpc: '2.0', id: 7, method: 'tools/list' })
    expect(out).toEqual([{ jsonrpc: '2.0', id: 7, error: { code: -32000, message: 'The board answered 404.' } }])
  })

  it('with the board down, requests get an error and notifications get nothing', async () => {
    const url = `http://127.0.0.1:${await freeTestPort()}/mcp` // nothing listens there
    const out: Msg[] = []
    const { handle } = createBridge({ url, emit: (m) => out.push(m) })
    await handle({ jsonrpc: '2.0', method: 'notifications/initialized' })
    await handle({ jsonrpc: '2.0', id: 9, method: 'tools/list' })
    expect(out).toEqual([{ jsonrpc: '2.0', id: 9, error: { code: -32000, message: 'The board did not answer. Is it running?' } }])
  })
})
