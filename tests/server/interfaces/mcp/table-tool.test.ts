import { describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { EMPTY_BOARD } from '../../../../server/src/domain/board/lesson.ts'
import { resumirLousa as resumir } from '../../../../server/src/domain/board/summary.ts'
import { registerTools } from '../../../../server/src/interfaces/mcp/tools.ts'

async function montar(comNos: boolean) {
  const store = new BoardStore()
  await store.replace({
    ...EMPTY_BOARD,
    aulaId: '1',
    titulo: 'Sala de inglês',
    nos: comNos ? [{ id: 'ps', rotulo: 'Past simple', tipo: 'conceito' }] : [],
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

const comparacao = {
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
    const { store, call } = await montar(false)
    const r = await call('lousa_tabela', comparacao)
    expect(r.isError).toBeFalsy()
    const [t] = store.getView().tabelas
    expect(t.larguras).toHaveLength(3)
    expect(t.alturas).toHaveLength(4) // cabeçalho + 3 linhas
  })

  it('com diagrama, a tabela fica embaixo dele e a coluna de anotações à direita dela', async () => {
    const { store, call } = await montar(true)
    await call('lousa_tabela', comparacao)
    const v = store.getView()
    const no = v.nos[0]
    const t = v.tabelas[0]
    expect(t.y).toBeGreaterThan(no.y + no.h)
    expect(v.areas.notas.x).toBeGreaterThanOrEqual(t.x + t.larguras.reduce((a, b) => a + b, 0))
  })

  it('reenviar com o mesmo id substitui (ex.: acrescentar uma linha)', async () => {
    const { store, call } = await montar(false)
    await call('lousa_tabela', comparacao)
    await call('lousa_tabela', { ...comparacao, linhas: [...comparacao.linhas, ['Exemplo', 'I have seen it', 'I saw it yesterday']] })
    expect(store.getState().tabelas).toHaveLength(1)
    expect(store.getView().tabelas[0].alturas).toHaveLength(5)
  })

  it('lousa_ler mostra a tabela (resumo e completo)', async () => {
    const { store, call } = await montar(false)
    await call('lousa_tabela', comparacao)
    expect(resumir(store.getState(), 'resumo')).toMatch(/Tabelas: tempos \(3×3/)
    expect(resumir(store.getState(), 'completo')).toMatch(/\| Estrutura \| have\/has \+ particípio \| verbo no passado \(saw\) \|/)
  })

  it('pode ser movida e servir de referência para outros elementos', async () => {
    const { store, call } = await montar(true)
    await call('lousa_tabela', comparacao)
    expect((await call('lousa_editar', { id: 'ps', abaixo_de: 'tempos' })).isError).toBeFalsy()
    const t = store.getView().tabelas[0]
    expect(store.getView().nos[0].y).toBeGreaterThan(t.y + t.alturas.reduce((a, b) => a + b, 0))
  })
})
