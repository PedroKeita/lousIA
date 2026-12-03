import { describe, expect, it } from 'vitest'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { registerTools } from '../../../../server/src/interfaces/mcp/tools.ts'
import { startBoardServer } from '../../../../server/src/interfaces/http/server.ts'
import { portaLivreTeste } from '../../../../server/src/interfaces/http/port.ts'

describe('endpoint /mcp (puente → lousa)', () => {
  it('initialize abre sessão; tools/list usa a sessão; tools/call altera a lousa compartilhada', async () => {
    const porta = await portaLivreTeste()
    const store = new BoardStore()
    const criarMcp = () => {
      const s = new McpServer({ name: 'lousia', version: '0' })
      registerTools(s, store, () => 'http://localhost', undefined, undefined, null, { pastaExportes: null })
      return s
    }
    const modo = await startBoardServer(store, porta, null, null, { pastaExportes: null, criarMcp })
    expect(modo.mode).toBe('principal')
    const url = `http://127.0.0.1:${porta}/mcp`
    const post = (body: unknown, sessao?: string) =>
      fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          ...(sessao ? { 'mcp-session-id': sessao } : {}),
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
    const sessao = init.headers.get('mcp-session-id')!
    expect(sessao).toBeTruthy()
    expect((await init.json()).result.serverInfo.name).toBe('lousia')

    await post({ jsonrpc: '2.0', method: 'notifications/initialized' }, sessao)
    const lista = await (await post({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, sessao)).json()
    expect(lista.result.tools.map((t: { name: string }) => t.name)).toContain('lousa_passo')

    const chamada = await (
      await post(
        {
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: { name: 'lousa_passo', arguments: { nos: [{ id: 'via_mcp', rotulo: 'Via MCP', tipo: 'conceito' }] } },
        },
        sessao,
      )
    ).json()
    expect(chamada.result.content[0].text).toMatch(/ids: via_mcp/)
    expect(store.getState().nos.map((n) => n.id)).toEqual(['via_mcp']) // a mesma lousa que a página vê

    const semSessao = await post({ jsonrpc: '2.0', id: 4, method: 'tools/list' }, 'sessao-inexistente')
    expect(semSessao.status).toBe(404)
  })
})
