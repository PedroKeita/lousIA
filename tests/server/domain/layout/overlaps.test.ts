import { describe, expect, it } from 'vitest'
import { findOverlaps } from '../../../../server/src/domain/layout/overlaps.ts'

const box = (id: string, x: number, y: number, w = 100, h = 50) => ({ id, x, y, w, h })

describe('findOverlaps', () => {
  it('reports two elements that cover each other, with the share of the smaller one', () => {
    const [o] = findOverlaps([box('note_1', 0, 0), box('table', 50, 0)])
    expect(o).toMatchObject({ a: 'note_1', b: 'table' })
    expect(o.ratio).toBeCloseTo(0.5)
  })

  it('ignores elements that only touch or graze each other', () => {
    expect(findOverlaps([box('a', 0, 0), box('b', 100, 0)])).toEqual([]) // side by side
    expect(findOverlaps([box('a', 0, 0), box('b', 95, 0)])).toEqual([]) // 5% grazing
  })

  it('a small element fully inside a big one counts as fully covered', () => {
    const [o] = findOverlaps([box('big', 0, 0, 500, 500), box('small', 10, 10, 20, 20)])
    expect(o.ratio).toBe(1)
  })

  it('lists the worst overlap first and skips empty boxes', () => {
    const r = findOverlaps([box('a', 0, 0), box('b', 80, 0), box('c', 10, 0), box('empty', 0, 0, 0, 0)])
    expect(r.map((o) => `${o.a}-${o.b}`)).toEqual(['a-c', 'b-c', 'a-b'])
  })
})
