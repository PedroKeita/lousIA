import { describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { registerTools } from '../../../../server/src/interfaces/mcp/tools.ts'
import type { Command } from '../../../../shared/board.ts'

async function setup() {
  const store = new BoardStore()
  const commands: Command[] = []
  store.onCommand((c) => commands.push(c))
  const mcp = new McpServer({ name: 't', version: '0' })
  registerTools(mcp, store, () => 'x', undefined, undefined, null, { exportsDir: null })
  const [a, b] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 't', version: '0' })
  await Promise.all([mcp.connect(a), client.connect(b)])
  return { client, commands: commands }
}

describe('board_zoom with an exact level', () => {
  it('sends the level together with the target to the page', async () => {
    const { client, commands } = await setup()
    await client.callTool({ name: 'board_zoom', arguments: { target: 'all', level: 2 } })
    expect(commands).toEqual([{ type: 'camera', target: 'all', level: 2 }])
  })

  it('without a level it still just frames (current behaviour)', async () => {
    const { client, commands } = await setup()
    await client.callTool({ name: 'board_zoom', arguments: { target: 'all' } })
    expect(commands).toEqual([{ type: 'camera', target: 'all' }])
  })

  it('refuses a level outside the range (0.25 to 4)', async () => {
    const { client, commands } = await setup()
    const r = (await client.callTool({ name: 'board_zoom', arguments: { target: 'all', level: 50 } })) as { isError?: boolean }
    expect(r.isError).toBe(true)
    expect(commands).toEqual([])
  })
})
