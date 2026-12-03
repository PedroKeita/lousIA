import { describe, expect, it } from 'vitest'
import { EMPTY_BOARD, todosOsIds, type BoardState } from '../../../../server/src/domain/board/lesson.ts'
import { apagar } from '../../../../server/src/domain/board/editing.ts'
import { definirTabela } from '../../../../server/src/domain/board/tables.ts'

const base: BoardState = { ...EMPTY_BOARD, aulaId: '1', notas: [{ id: 'n1', texto: 'x', estilo: 'lista', tamanho: 'medio' }] }
const tabela = {
  id: 'tempos',
  titulo: 'Present perfect × Past simple',
  colunas: ['', 'Present perfect', 'Past simple'],
  linhas: [['Estrutura', 'have/has + particípio', 'verbo no passado']],
}

describe('definirTabela', () => {
  it('cria a tabela e o id entra no espaço comum da lousa', () => {
    const r = definirTabela(base, tabela)
    expect(r.ok && r.value.tabelas).toHaveLength(1)
    expect(r.ok && todosOsIds(r.value)).toContain('tempos')
  })

  it('mesmo id substitui (acrescentar linha = reenviar a tabela)', () => {
    const r1 = definirTabela(base, tabela)
    if (!r1.ok) throw new Error(r1.error)
    const r2 = definirTabela(r1.value, { ...tabela, linhas: [...tabela.linhas, ['Quando', 'importa agora', 'momento terminado']] })
    expect(r2.ok && r2.value.tabelas).toHaveLength(1)
    expect(r2.ok && r2.value.tabelas[0].linhas).toHaveLength(2)
  })

  it('linha curta ganha células vazias; linha longa é recusada', () => {
    const curta = definirTabela(base, { ...tabela, linhas: [['Só o rótulo']] })
    expect(curta.ok && curta.value.tabelas[0].linhas[0]).toEqual(['Só o rótulo', '', ''])
    expect(definirTabela(base, { ...tabela, linhas: [['a', 'b', 'c', 'd']] }).ok).toBe(false)
  })

  it('id de outro elemento é recusado', () => {
    expect(definirTabela(base, { ...tabela, id: 'n1' }).ok).toBe(false)
  })

  it('apagar remove a tabela', () => {
    const r = definirTabela(base, tabela)
    if (!r.ok) throw new Error(r.error)
    expect(apagar(r.value, ['tempos']).state.tabelas).toEqual([])
  })
})
