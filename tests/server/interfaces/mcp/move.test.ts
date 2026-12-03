import { describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { EMPTY_BOARD } from '../../../../server/src/domain/board/lesson.ts'
import { deleteElements } from '../../../../server/src/domain/board/editing.ts'
import { BoardStateSchema } from '../../../../server/src/domain/board/schema.ts'
import { sanitizeSvg } from '../../../../server/src/infrastructure/images/svg.ts'
import { registerTools } from '../../../../server/src/interfaces/mcp/tools.ts'

async function setup() {
  const store = new BoardStore()
  await store.replace({
    ...EMPTY_BOARD,
    lessonId: '1',
    title: 'Aula',
    nodes: [{ id: 'luz', label: 'Luz', kind: 'external' }],
    notes: [
      { id: 'a', text: 'Primeira', style: 'list', size: 'medium' },
      { id: 'b', text: 'Segunda', style: 'list', size: 'medium' },
    ],
  })
  const mcp = new McpServer({ name: 't', version: '0' })
  registerTools(mcp, store, () => 'x', undefined, undefined, null, { exportsDir: null })
  const [x, y] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 't', version: '0' })
  await Promise.all([mcp.connect(x), client.connect(y)])
  const call = async (args: Record<string, unknown>) =>
    (await client.callTool({ name: 'board_edit', arguments: args })) as { isError?: boolean; content: { text: string }[] }
  return { store, call }
}

describe('moving elements with board_edit', () => {
  it('puts two notes side by side (lugar, then ao_lado_de)', async () => {
    const { store, call } = await setup()
    expect((await call({ id: 'a', place: 'bottom_left' })).isError).toBeFalsy()
    expect((await call({ id: 'b', next_to: 'a' })).isError).toBeFalsy()
    const [a, b] = store.getView().notes
    expect(a.x).toBeDefined()
    expect(b.y).toBe(a.y)
    expect(b.x!).toBeGreaterThan(a.x!)
  })

  it('a moved node leaves the automatic layout; automatico brings it back', async () => {
    const { store, call } = await setup()
    const before = store.getView().nodes[0]
    await call({ id: 'luz', below: 'luz' }).then((r) => expect(r.isError).toBe(true))
    await call({ id: 'luz', place: 'bottom_right' })
    expect(store.getView().nodes[0].x).not.toBe(before.x)
    await call({ id: 'luz', auto: true })
    expect(store.getView().nodes[0]).toMatchObject({ x: before.x, y: before.y })
  })

  it('refuses two destinations at once', async () => {
    const { call } = await setup()
    expect((await call({ id: 'a', place: 'center', next_to: 'luz' })).isError).toBe(true)
  })

  it('deleting removes the position (a reused id is not born pinned)', async () => {
    const { store, call } = await setup()
    await call({ id: 'luz', place: 'center' })
    expect(deleteElements(store.getState(), ['luz']).state.positions).toEqual({})
  })

  it('a file saved before this version (without posicoes) still loads', () => {
    const { positions: _sem, ...previous } = EMPTY_BOARD
    expect(BoardStateSchema.safeParse(previous).success).toBe(true)
  })

  it('SVG: CSS escapes and @import in style are refused; <style> is removed', () => {
    expect(sanitizeSvg(String.raw`<svg viewBox="0 0 1 1"><rect style="fill:u\72l(https://x)"/></svg>`).ok).toBe(false)
    const r = sanitizeSvg('<svg viewBox="0 0 1 1"><style>@import "https://x/a.css";</style><rect/></svg>')
    expect(r.ok && /<style/.test(r.value)).toBe(false)
  })
})
