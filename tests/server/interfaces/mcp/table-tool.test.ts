import { describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { EMPTY_BOARD } from '../../../../server/src/domain/board/lesson.ts'
import { summarizeBoard as resumir } from '../../../../server/src/domain/board/summary.ts'
import { registerTools } from '../../../../server/src/interfaces/mcp/tools.ts'

async function setup(withNodes: boolean) {
  const store = new BoardStore()
  await store.replace({
    ...EMPTY_BOARD,
    lessonId: '1',
    title: 'Sala de inglês',
    nodes: withNodes ? [{ id: 'ps', label: 'Past simple', kind: 'concept' }] : [],
  })
  const mcp = new McpServer({ name: 't', version: '0' })
  registerTools(mcp, store, () => 'x', undefined, undefined, null, { exportsDir: null })
  const [a, b] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 't', version: '0' })
  await Promise.all([mcp.connect(a), client.connect(b)])
  const call = async (name: string, args: Record<string, unknown>) =>
    (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { text: string }[] }
  return { store, call }
}

const comparison = {
  id: 'tempos',
  title: 'Present perfect × Past simple',
  columns: ['', 'Present perfect', 'Past simple'],
  rows: [
    ['Estrutura', 'have/has + particípio', 'verbo no passado (saw)'],
    ['Quando', 'ação que importa agora', 'ação terminada em momento claro'],
    ['Sinais', 'already, yet, ever, never', 'yesterday, last week, ago'],
  ],
}

describe('tables in board_step', () => {
  it('desenha a grade: a view traz a tabela medida e posicionada', async () => {
    const { store, call } = await setup(false)
    const r = await call('board_step', { tables: [comparison] })
    expect(r.isError).toBeFalsy()
    const [t] = store.getView().tables
    expect(t.widths).toHaveLength(3)
    expect(t.heights).toHaveLength(4) // header + 3 rows
  })

  it('with a diagram, the table sits below it and the notes column to its right', async () => {
    const { store, call } = await setup(true)
    await call('board_step', { tables: [comparison] })
    const v = store.getView()
    const node = v.nodes[0]
    const t = v.tables[0]
    expect(t.y).toBeGreaterThan(node.y + node.h)
    expect(v.areas.notes.x).toBeGreaterThanOrEqual(t.x + t.widths.reduce((a, b) => a + b, 0))
  })

  it('sending again with the same id replaces it (e.g. adding a row)', async () => {
    const { store, call } = await setup(false)
    await call('board_step', { tables: [comparison] })
    await call('board_step', {
      tables: [{ ...comparison, rows: [...comparison.rows, ['Exemplo', 'I have seen it', 'I saw it yesterday']] }],
    })
    expect(store.getState().tables).toHaveLength(1)
    expect(store.getView().tables[0].heights).toHaveLength(5)
  })

  it('board_read mostra a tabela (resumo e completo)', async () => {
    const { store, call } = await setup(false)
    await call('board_step', { tables: [comparison] })
    expect(resumir(store.getState(), 'summary')).toMatch(/Tabelas: tempos \(3×3/)
    expect(resumir(store.getState(), 'full')).toMatch(/\| Estrutura \| have\/has \+ particípio \| verbo no passado \(saw\) \|/)
  })

  it('can be moved and serve as a reference for other elements', async () => {
    const { store, call } = await setup(true)
    await call('board_step', { tables: [comparison] })
    expect((await call('board_edit', { id: 'ps', below: 'tempos' })).isError).toBeFalsy()
    const t = store.getView().tables[0]
    expect(store.getView().nodes[0].y).toBeGreaterThan(t.y + t.heights.reduce((a, b) => a + b, 0))
  })
})
