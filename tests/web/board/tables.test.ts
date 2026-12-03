import { describe, expect, it } from 'vitest'
import { cellStyle, hasRowLabelColumn } from '../../../web/src/board/tables.ts'

describe('table cell styles', () => {
  it('filled header; highlighted label column; the rest only bordered', () => {
    expect(cellStyle(0, 1, true)).toEqual({ color: 'light-violet', fill: 'solid' })
    expect(cellStyle(2, 0, true)).toEqual({ color: 'violet', fill: 'semi' })
    expect(cellStyle(2, 0, false)).toEqual({ color: 'grey', fill: 'none' })
    expect(cellStyle(1, 2, true)).toEqual({ color: 'grey', fill: 'none' })
  })

  it('an empty header in the 1st column = a column of row labels', () => {
    expect(hasRowLabelColumn({ columns: ['', 'A', 'B'] })).toBe(true)
    expect(hasRowLabelColumn({ columns: ['Nome', 'Idade'] })).toBe(false)
  })
})
