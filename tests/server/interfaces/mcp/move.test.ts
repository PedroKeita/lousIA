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
    aulaId: '1',
    titulo: 'Aula',
    nos: [{ id: 'luz', rotulo: 'Luz', tipo: 'externo' }],
    notas: [
      { id: 'a', texto: 'Primeira', estilo: 'lista', tamanho: 'medio' },
      { id: 'b', texto: 'Segunda', estilo: 'lista', tamanho: 'medio' },
    ],
  })
  const mcp = new McpServer({ name: 't', version: '0' })
  registerTools(mcp, store, () => 'x', undefined, undefined, null, { pastaExportes: null })
  const [x, y] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 't', version: '0' })
  await Promise.all([mcp.connect(x), client.connect(y)])
  const call = async (args: Record<string, unknown>) =>
    (await client.callTool({ name: 'lousa_editar', arguments: args })) as { isError?: boolean; content: { text: string }[] }
  return { store, call }
}

describe('moving elements with lousa_editar', () => {
  it('puts two notes side by side (lugar, then ao_lado_de)', async () => {
    const { store, call } = await setup()
    expect((await call({ id: 'a', lugar: 'canto_inferior_esquerdo' })).isError).toBeFalsy()
    expect((await call({ id: 'b', ao_lado_de: 'a' })).isError).toBeFalsy()
    const [a, b] = store.getView().notas
    expect(a.x).toBeDefined()
    expect(b.y).toBe(a.y)
    expect(b.x!).toBeGreaterThan(a.x!)
  })

  it('a moved node leaves the automatic layout; automatico brings it back', async () => {
    const { store, call } = await setup()
    const before = store.getView().nos[0]
    await call({ id: 'luz', abaixo_de: 'luz' }).then((r) => expect(r.isError).toBe(true))
    await call({ id: 'luz', lugar: 'canto_inferior_direito' })
    expect(store.getView().nos[0].x).not.toBe(before.x)
    await call({ id: 'luz', automatico: true })
    expect(store.getView().nos[0]).toMatchObject({ x: before.x, y: before.y })
  })

  it('refuses two destinations at once', async () => {
    const { call } = await setup()
    expect((await call({ id: 'a', lugar: 'centro', ao_lado_de: 'luz' })).isError).toBe(true)
  })

  it('deleting removes the position (a reused id is not born pinned)', async () => {
    const { store, call } = await setup()
    await call({ id: 'luz', lugar: 'centro' })
    expect(deleteElements(store.getState(), ['luz']).state.posicoes).toEqual({})
  })

  it('a file saved before this version (without posicoes) still loads', () => {
    const { posicoes: _sem, ...antigo } = EMPTY_BOARD
    expect(BoardStateSchema.safeParse(antigo).success).toBe(true)
  })

  it('SVG: CSS escapes and @import in style are refused; <style> is removed', () => {
    expect(sanitizeSvg(String.raw`<svg viewBox="0 0 1 1"><rect style="fill:u\72l(https://x)"/></svg>`).ok).toBe(false)
    const r = sanitizeSvg('<svg viewBox="0 0 1 1"><style>@import "https://x/a.css";</style><rect/></svg>')
    expect(r.ok && /<style/.test(r.value)).toBe(false)
  })
})
