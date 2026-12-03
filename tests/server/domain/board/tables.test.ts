import { describe, expect, it } from 'vitest'
import { EMPTY_BOARD, allIds, type BoardState } from '../../../../server/src/domain/board/lesson.ts'
import { deleteElements } from '../../../../server/src/domain/board/editing.ts'
import { setTable } from '../../../../server/src/domain/board/tables.ts'

const base: BoardState = { ...EMPTY_BOARD, aulaId: '1', notas: [{ id: 'n1', texto: 'x', estilo: 'lista', tamanho: 'medio' }] }
const table = {
  id: 'tempos',
  titulo: 'Present perfect × Past simple',
  colunas: ['', 'Present perfect', 'Past simple'],
  linhas: [['Estrutura', 'have/has + particípio', 'verbo no passado']],
}

describe('definirTabela', () => {
  it('creates the table and its id joins the board-wide id space', () => {
    const r = setTable(base, table)
    expect(r.ok && r.value.tabelas).toHaveLength(1)
    expect(r.ok && allIds(r.value)).toContain('tempos')
  })

  it('mesmo id substitui (acrescentar linha = reenviar a tabela)', () => {
    const r1 = setTable(base, table)
    if (!r1.ok) throw new Error(r1.error)
    const r2 = setTable(r1.value, { ...table, linhas: [...table.linhas, ['Quando', 'importa agora', 'momento terminado']] })
    expect(r2.ok && r2.value.tabelas).toHaveLength(1)
    expect(r2.ok && r2.value.tabelas[0].linhas).toHaveLength(2)
  })

  it('pads a short row with empty cells and refuses a long one', () => {
    const short = setTable(base, { ...table, linhas: [['Só o rótulo']] })
    expect(short.ok && short.value.tabelas[0].linhas[0]).toEqual(['Só o rótulo', '', ''])
    expect(setTable(base, { ...table, linhas: [['a', 'b', 'c', 'd']] }).ok).toBe(false)
  })

  it('refuses an id that belongs to another element', () => {
    expect(setTable(base, { ...table, id: 'n1' }).ok).toBe(false)
  })

  it('apagar remove a tabela', () => {
    const r = setTable(base, table)
    if (!r.ok) throw new Error(r.error)
    expect(deleteElements(r.value, ['tempos']).state.tabelas).toEqual([])
  })
})
