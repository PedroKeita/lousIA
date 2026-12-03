import { describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { EMPTY_BOARD } from '../../../../server/src/domain/board/lesson.ts'
import { apagar } from '../../../../server/src/domain/board/editing.ts'
import { BoardStateSchema } from '../../../../server/src/domain/board/schema.ts'
import { sanitizarSvg } from '../../../../server/src/infrastructure/images/svg.ts'
import { registerTools } from '../../../../server/src/interfaces/mcp/tools.ts'

async function montar() {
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

describe('mover elementos com lousa_editar', () => {
  it('deixa duas anotações lado a lado (lugar e depois ao_lado_de)', async () => {
    const { store, call } = await montar()
    expect((await call({ id: 'a', lugar: 'canto_inferior_esquerdo' })).isError).toBeFalsy()
    expect((await call({ id: 'b', ao_lado_de: 'a' })).isError).toBeFalsy()
    const [a, b] = store.getView().notas
    expect(a.x).toBeDefined()
    expect(b.y).toBe(a.y)
    expect(b.x!).toBeGreaterThan(a.x!)
  })

  it('nó movido sai do layout automático; automatico devolve', async () => {
    const { store, call } = await montar()
    const antes = store.getView().nos[0]
    await call({ id: 'luz', abaixo_de: 'luz' }).then((r) => expect(r.isError).toBe(true))
    await call({ id: 'luz', lugar: 'canto_inferior_direito' })
    expect(store.getView().nos[0].x).not.toBe(antes.x)
    await call({ id: 'luz', automatico: true })
    expect(store.getView().nos[0]).toMatchObject({ x: antes.x, y: antes.y })
  })

  it('dois destinos ao mesmo tempo são recusados', async () => {
    const { call } = await montar()
    expect((await call({ id: 'a', lugar: 'centro', ao_lado_de: 'luz' })).isError).toBe(true)
  })

  it('apagar remove a posição (id reutilizado não nasce preso)', async () => {
    const { store, call } = await montar()
    await call({ id: 'luz', lugar: 'centro' })
    expect(apagar(store.getState(), ['luz']).state.posicoes).toEqual({})
  })

  it('arquivo salvo antes desta versão (sem posicoes) continua carregando', () => {
    const { posicoes: _sem, ...antigo } = EMPTY_BOARD
    expect(BoardStateSchema.safeParse(antigo).success).toBe(true)
  })

  it('SVG: escape CSS e @import em style são recusados; <style> é removido', () => {
    expect(sanitizarSvg(String.raw`<svg viewBox="0 0 1 1"><rect style="fill:u\72l(https://x)"/></svg>`).ok).toBe(false)
    const r = sanitizarSvg('<svg viewBox="0 0 1 1"><style>@import "https://x/a.css";</style><rect/></svg>')
    expect(r.ok && /<style/.test(r.value)).toBe(false)
  })
})
