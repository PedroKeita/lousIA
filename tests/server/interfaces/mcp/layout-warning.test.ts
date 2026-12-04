import { describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { EMPTY_BOARD } from '../../../../server/src/domain/board/lesson.ts'
import { registerTools } from '../../../../server/src/interfaces/mcp/tools.ts'
import { formatOverlaps } from '../../../../server/src/interfaces/mcp/tools/layout-warning.ts'

type Text = { isError?: boolean; content: { text: string }[] }

/** Board + MCP client; `page` simulates an open page that measures every snapshot it receives. */
async function setup(page: ((store: BoardStore) => void) | null) {
  const store = new BoardStore()
  await store.replace({ ...EMPTY_BOARD, lessonId: '1', title: 'Aula' })
  if (page) {
    store.setPageReporting(true)
    store.subscribe(() => setTimeout(() => page(store), 20))
  }
  const mcp = new McpServer({ name: 't', version: '0' })
  registerTools(mcp, store, () => 'x', undefined, undefined, null, { exportsDir: null })
  const [a, b] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 't', version: '0' })
  await Promise.all([mcp.connect(a), client.connect(b)])
  const call = async (name: string, args: Record<string, unknown>) => (await client.callTool({ name, arguments: args })) as Text
  return { store, call }
}

const step = { nodes: [{ id: 'sol', label: 'Sol', kind: 'external' }], notes: [{ id: 'dica', text: 'luz', style: 'keyword' }] }

describe('Claude learns about overlaps from the page', () => {
  it('after a step, the answer warns which elements cover each other', async () => {
    const { call } = await setup((store) =>
      store.reportLayout('1', [
        { id: 'sol', x: 0, y: 0, w: 100, h: 80 },
        { id: 'dica', x: 40, y: 10, w: 100, h: 40 },
      ]),
    )
    const r = await call('board_step', step)
    expect(r.content[0].text).toMatch(/Warning, overlap on the board: 'sol' and 'dica' \(\d+%\)/)
  })

  it('no warning when nothing overlaps', async () => {
    const { call } = await setup((store) =>
      store.reportLayout('1', [
        { id: 'sol', x: 0, y: 0, w: 100, h: 80 },
        { id: 'dica', x: 300, y: 0, w: 100, h: 40 },
      ]),
    )
    expect((await call('board_step', step)).content[0].text).not.toMatch(/sobreposição/)
  })

  it('without an open page the tool answers right away, with no warning', async () => {
    const { call } = await setup(null)
    const started = Date.now()
    const r = await call('board_step', step)
    expect(r.content[0].text).not.toMatch(/sobreposição/)
    expect(Date.now() - started).toBeLessThan(500)
  })

  it('board_read also lists the overlaps of the last measurement', async () => {
    const { store, call } = await setup(null)
    await call('board_step', step)
    store.reportLayout('1', [
      { id: 'sol', x: 0, y: 0, w: 100, h: 80 },
      { id: 'dica', x: 0, y: 0, w: 100, h: 80 },
    ])
    expect((await call('board_read', {})).content[0].text).toMatch(/overlap on the board: 'sol' and 'dica' \(100%\)/)
  })

  it('a report for another lesson is ignored', async () => {
    const { store } = await setup(null)
    store.reportLayout('99', [{ id: 'x', x: 0, y: 0, w: 1, h: 1 }])
    expect(store.lastLayout()).toBeNull()
  })

  it('lists at most 3 overlaps and says how many more there are', () => {
    const overlaps = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ a: id, b: 'z', ratio: 0.5 }))
    expect(formatOverlaps(overlaps)).toMatch(/'c' and 'z' \(50%\) and 2 more\./)
  })
})
