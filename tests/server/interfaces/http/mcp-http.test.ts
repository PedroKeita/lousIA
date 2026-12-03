import { describe, expect, it } from 'vitest'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { registerTools } from '../../../../server/src/interfaces/mcp/tools.ts'
import { startBoardServer } from '../../../../server/src/interfaces/http/server.ts'
import { freeTestPort } from '../../../../server/src/interfaces/http/port.ts'

describe('endpoint /mcp (puente → lousa)', () => {
  it('initialize opens a session; tools/list uses the session; tools/call changes the shared board', async () => {
    const port = await freeTestPort()
    const store = new BoardStore()
    const createMcp = () => {
      const s = new McpServer({ name: 'lousia', version: '0' })
      registerTools(s, store, () => 'http://localhost', undefined, undefined, null, { pastaExportes: null })
      return s
    }
    const mode = await startBoardServer(store, port, null, null, { pastaExportes: null, criarMcp: createMcp })
    expect(mode.mode).toBe('principal')
    const url = `http://127.0.0.1:${port}/mcp`
    const post = (body: unknown, session?: string) =>
      fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          ...(session ? { 'mcp-session-id': session } : {}),
        },
        body: JSON.stringify(body),
      })

    const init = await post({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 't', version: '0' } },
    })
    expect(init.status).toBe(200)
    const session = init.headers.get('mcp-session-id')!
    expect(session).toBeTruthy()
    expect((await init.json()).result.serverInfo.name).toBe('lousia')

    await post({ jsonrpc: '2.0', method: 'notifications/initialized' }, session)
    const list = await (await post({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, session)).json()
    expect(list.result.tools.map((t: { name: string }) => t.name)).toContain('lousa_passo')

    const call = await (
      await post(
        {
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: { name: 'lousa_passo', arguments: { nos: [{ id: 'via_mcp', rotulo: 'Via MCP', tipo: 'conceito' }] } },
        },
        session,
      )
    ).json()
    expect(call.result.content[0].text).toMatch(/ids: via_mcp/)
    expect(store.getState().nos.map((n) => n.id)).toEqual(['via_mcp']) // the same board the page sees

    const noSession = await post({ jsonrpc: '2.0', id: 4, method: 'tools/list' }, 'sessao-inexistente')
    expect(noSession.status).toBe(404)
  })
})
