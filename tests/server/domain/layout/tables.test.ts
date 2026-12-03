import { describe, expect, it } from 'vitest'
import { TABLE_GAP, TABLE_TITLE_H, measureTable, positionTables } from '../../../../server/src/domain/layout/tables.ts'

const t = {
  id: 't',
  columns: ['', 'Present perfect', 'Past simple'],
  rows: [['Estrutura', 'have/has + particípio', 'verbo no passado (saw)']],
}

describe('medirTabela', () => {
  it('one width per column and one height per row (header included)', () => {
    const m = measureTable(t)
    expect(m.widths).toHaveLength(3)
    expect(m.heights).toHaveLength(2)
    expect(m.w).toBe(m.widths.reduce((a, b) => a + b, 0))
  })

  it('wraps long text into more lines: the row gets taller', () => {
    const short = measureTable(t).heights[1]
    const long = measureTable({ ...t, rows: [['Sinais', 'already, yet, ever, never, for, since, just, so far, recently', 'yesterday']] })
      .heights[1]
    expect(long).toBeGreaterThan(short)
  })
})

describe('posicionarTabelas', () => {
  it('stacks from the origin, reserving the title; a fixed position takes no room in the block', () => {
    const a = { ...t, id: 'a', title: 'Tempos' }
    const b = { ...t, id: 'b' }
    const c = { ...t, id: 'c' }
    const r = positionTables([a, b, c], { x: 0, y: 100 }, { c: { x: 900, y: 50 } })
    expect(r.tables[0]).toMatchObject({ x: 0, y: 100 + TABLE_TITLE_H })
    const heightA = measureTable(a).h
    expect(r.tables[1]).toMatchObject({ x: 0, y: 100 + heightA + TABLE_GAP })
    expect(r.tables[2]).toMatchObject({ x: 900, y: 50 })
    expect(r.block.h).toBe(heightA + TABLE_GAP + measureTable(b).h)
  })

  it('returns an empty block without tables', () => {
    expect(positionTables([], { x: 0, y: 0 }, {}).block).toEqual({ w: 0, h: 0 })
  })
})
