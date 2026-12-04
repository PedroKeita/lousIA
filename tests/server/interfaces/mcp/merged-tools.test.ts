import { describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import type { Command } from '../../../../shared/board.ts'
import { registerTools } from '../../../../server/src/interfaces/mcp/tools.ts'

type Text = { isError?: boolean; content: { text: string }[] }

async function setup() {
  const store = new BoardStore()
  const commands: Command[] = []
  store.onCommand((c) => commands.push(c))
  const mcp = new McpServer({ name: 't', version: '0' })
  registerTools(mcp, store, () => 'x', undefined, undefined, null, { exportsDir: null })
  const [a, b] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 't', version: '0' })
  await Promise.all([mcp.connect(a), client.connect(b)])
  const call = async (name: string, args: Record<string, unknown>) => (await client.callTool({ name, arguments: args })) as Text
  return { store, commands, call }
}

describe('merged tools', () => {
  it('board_step adds a table together with nodes and notes, in one operation', async () => {
    const { store, call } = await setup()
    const r = await call('board_step', {
      nodes: [{ id: 'pp', label: 'Present perfect', kind: 'concept' }],
      notes: [{ text: 'have + particípio', style: 'list' }],
      tables: [{ id: 'tempos', columns: ['', 'A', 'B'], rows: [['x', '1', '2']] }],
    })
    expect(r.isError).toBeFalsy()
    expect(r.content[0].text).toMatch(/ids: pp, note_1, tempos/)
    expect(store.getState().tables).toHaveLength(1)
  })

  it('an invalid table rejects the whole step and names it', async () => {
    const { store, call } = await setup()
    const r = await call('board_step', {
      nodes: [{ id: 'a', label: 'A', kind: 'concept' }],
      tables: [{ id: 't', columns: ['', 'A'], rows: [['x', '1', '2', '3']] }],
    })
    expect(r.content[0].text).toMatch(/^Nothing was applied\. tables\[0\]:/)
    expect(store.getState().nodes).toEqual([])
  })

  it('board_highlight circles a point inside the element when given a place or x,y', async () => {
    const { commands, call } = await setup()
    await call('board_step', { nodes: [{ id: 'mapa', label: 'Mapa', kind: 'concept' }] })
    await call('board_highlight', { id: 'mapa' })
    await call('board_highlight', { id: 'mapa', place: 'top_right' })
    await call('board_highlight', { id: 'mapa', x: 0.86, y: 0.26, radius: 0.06 })
    expect(commands).toEqual([
      { type: 'highlight', id: 'mapa', style: 'circle' },
      { type: 'circle', id: 'mapa', x: 0.85, y: 0.15, radius: 0.15 },
      { type: 'circle', id: 'mapa', x: 0.86, y: 0.26, radius: 0.06 },
    ])
  })

  it('board_highlight with only x (no y) explains what is missing', async () => {
    const { call } = await setup()
    await call('board_step', { nodes: [{ id: 'mapa', label: 'Mapa', kind: 'concept' }] })
    const r = await call('board_highlight', { id: 'mapa', x: 0.5 })
    expect(r.isError).toBe(true)
    expect(r.content[0].text).toMatch(/place.*or x and y/)
  })

  it('board_image takes source OR svg, never both or neither', async () => {
    const { call } = await setup()
    const svg = '<svg viewBox="0 0 10 10"><rect width="5" height="5"/></svg>'
    expect((await call('board_image', { id: 'fig', svg, caption: 'Figura' })).isError).toBeFalsy()
    expect((await call('board_image', { id: 'x', caption: 'X' })).content[0].text).toMatch(/source .* OR svg/)
    expect((await call('board_image', { id: 'y', svg, source: 'https://example.com/a.png', caption: 'Y' })).isError).toBe(true)
  })
})
