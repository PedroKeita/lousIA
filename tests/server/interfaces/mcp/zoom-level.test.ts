import { describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { registerTools } from '../../../../server/src/interfaces/mcp/tools.ts'
import type { Comando } from '../../../../shared/board.ts'

async function montar() {
  const store = new BoardStore()
  const comandos: Comando[] = []
  store.onComando((c) => comandos.push(c))
  const mcp = new McpServer({ name: 't', version: '0' })
  registerTools(mcp, store, () => 'x', undefined, undefined, null, { pastaExportes: null })
  const [a, b] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 't', version: '0' })
  await Promise.all([mcp.connect(a), client.connect(b)])
  return { client, comandos }
}

describe('lousa_zoom com nível exato', () => {
  it('envia o nível junto do alvo para a página', async () => {
    const { client, comandos } = await montar()
    await client.callTool({ name: 'lousa_zoom', arguments: { alvo: 'tudo', nivel: 2 } })
    expect(comandos).toEqual([{ type: 'camera', alvo: 'tudo', nivel: 2 }])
  })

  it('sem nível continua só enquadrando (comportamento atual)', async () => {
    const { client, comandos } = await montar()
    await client.callTool({ name: 'lousa_zoom', arguments: { alvo: 'tudo' } })
    expect(comandos).toEqual([{ type: 'camera', alvo: 'tudo' }])
  })

  it('recusa nível fora da faixa (0,25 a 4)', async () => {
    const { client, comandos } = await montar()
    const r = (await client.callTool({ name: 'lousa_zoom', arguments: { alvo: 'tudo', nivel: 50 } })) as { isError?: boolean }
    expect(r.isError).toBe(true)
    expect(comandos).toEqual([])
  })
})
