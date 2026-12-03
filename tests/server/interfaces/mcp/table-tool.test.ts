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
    aulaId: '1',
    titulo: 'Sala de inglês',
    nos: withNodes ? [{ id: 'ps', rotulo: 'Past simple', tipo: 'conceito' }] : [],
  })
  const mcp = new McpServer({ name: 't', version: '0' })
  registerTools(mcp, store, () => 'x', undefined, undefined, null, { pastaExportes: null })
  const [a, b] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 't', version: '0' })
  await Promise.all([mcp.connect(a), client.connect(b)])
  const call = async (name: string, args: Record<string, unknown>) =>
    (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { text: string }[] }
  return { store, call }
}

const comparison = {
  id: 'tempos',
  titulo: 'Present perfect × Past simple',
  colunas: ['', 'Present perfect', 'Past simple'],
  linhas: [
    ['Estrutura', 'have/has + particípio', 'verbo no passado (saw)'],
    ['Quando', 'ação que importa agora', 'ação terminada em momento claro'],
    ['Sinais', 'already, yet, ever, never', 'yesterday, last week, ago'],
  ],
}

describe('lousa_tabela', () => {
  it('desenha a grade: a view traz a tabela medida e posicionada', async () => {
    const { store, call } = await setup(false)
    const r = await call('lousa_tabela', comparison)
    expect(r.isError).toBeFalsy()
    const [t] = store.getView().tabelas
    expect(t.larguras).toHaveLength(3)
    expect(t.alturas).toHaveLength(4) // header + 3 rows
  })

  it('with a diagram, the table sits below it and the notes column to its right', async () => {
    const { store, call } = await setup(true)
    await call('lousa_tabela', comparison)
    const v = store.getView()
    const node = v.nos[0]
    const t = v.tabelas[0]
    expect(t.y).toBeGreaterThan(node.y + node.h)
    expect(v.areas.notas.x).toBeGreaterThanOrEqual(t.x + t.larguras.reduce((a, b) => a + b, 0))
  })

  it('sending again with the same id replaces it (e.g. adding a row)', async () => {
    const { store, call } = await setup(false)
    await call('lousa_tabela', comparison)
    await call('lousa_tabela', { ...comparison, linhas: [...comparison.linhas, ['Exemplo', 'I have seen it', 'I saw it yesterday']] })
    expect(store.getState().tabelas).toHaveLength(1)
    expect(store.getView().tabelas[0].alturas).toHaveLength(5)
  })

  it('lousa_ler mostra a tabela (resumo e completo)', async () => {
    const { store, call } = await setup(false)
    await call('lousa_tabela', comparison)
    expect(resumir(store.getState(), 'resumo')).toMatch(/Tabelas: tempos \(3×3/)
    expect(resumir(store.getState(), 'completo')).toMatch(/\| Estrutura \| have\/has \+ particípio \| verbo no passado \(saw\) \|/)
  })

  it('can be moved and serve as a reference for other elements', async () => {
    const { store, call } = await setup(true)
    await call('lousa_tabela', comparison)
    expect((await call('lousa_editar', { id: 'ps', abaixo_de: 'tempos' })).isError).toBeFalsy()
    const t = store.getView().tabelas[0]
    expect(store.getView().nos[0].y).toBeGreaterThan(t.y + t.alturas.reduce((a, b) => a + b, 0))
  })
})
