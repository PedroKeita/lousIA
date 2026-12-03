import { describe, expect, it } from 'vitest'
import { EMPTY_BOARD, allIds, type BoardState } from '../../../../server/src/domain/board/lesson.ts'
import { deleteElements } from '../../../../server/src/domain/board/editing.ts'
import { setTable } from '../../../../server/src/domain/board/tables.ts'

const base: BoardState = { ...EMPTY_BOARD, lessonId: '1', notes: [{ id: 'n1', text: 'x', style: 'list', size: 'medium' }] }
const table = {
  id: 'tempos',
  title: 'Present perfect × Past simple',
  columns: ['', 'Present perfect', 'Past simple'],
  rows: [['Estrutura', 'have/has + particípio', 'verbo no passado']],
}

describe('definirTabela', () => {
  it('creates the table and its id joins the board-wide id space', () => {
    const r = setTable(base, table)
    expect(r.ok && r.value.tables).toHaveLength(1)
    expect(r.ok && allIds(r.value)).toContain('tempos')
  })

  it('mesmo id substitui (acrescentar linha = reenviar a tabela)', () => {
    const r1 = setTable(base, table)
    if (!r1.ok) throw new Error(r1.error)
    const r2 = setTable(r1.value, { ...table, rows: [...table.rows, ['Quando', 'importa agora', 'momento terminado']] })
    expect(r2.ok && r2.value.tables).toHaveLength(1)
    expect(r2.ok && r2.value.tables[0].rows).toHaveLength(2)
  })

  it('pads a short row with empty cells and refuses a long one', () => {
    const short = setTable(base, { ...table, rows: [['Só o rótulo']] })
    expect(short.ok && short.value.tables[0].rows[0]).toEqual(['Só o rótulo', '', ''])
    expect(setTable(base, { ...table, rows: [['a', 'b', 'c', 'd']] }).ok).toBe(false)
  })

  it('refuses an id that belongs to another element', () => {
    expect(setTable(base, { ...table, id: 'n1' }).ok).toBe(false)
  })

  it('apagar remove a tabela', () => {
    const r = setTable(base, table)
    if (!r.ok) throw new Error(r.error)
    expect(deleteElements(r.value, ['tempos']).state.tables).toEqual([])
  })
})
