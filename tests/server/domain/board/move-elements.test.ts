import { describe, expect, it } from 'vitest'
import { EMPTY_BOARD, type BoardState } from '../../../../server/src/domain/board/lesson.ts'
import { moveElements } from '../../../../server/src/domain/board/editing.ts'

const image = { src: `/images/${'a'.repeat(64)}.png`, mime: 'image/png', w: 200, h: 100 }
const base: BoardState = {
  ...EMPTY_BOARD,
  nodes: [
    { id: 'a', label: 'a', kind: 'concept' },
    { id: 'pic', label: 'foto', kind: 'image', image },
  ],
}

describe('moveElements', () => {
  it('pins moved elements and ignores unknown ids', () => {
    const s = moveElements(base, [
      { id: 'a', x: 10, y: 20 },
      { id: 'ghost', x: 1, y: 1 },
    ])
    expect(s.positions).toEqual({ a: { x: 10, y: 20 } })
    expect(base.positions).toEqual({}) // immutable
  })

  it('resizes images only, clamped to sane bounds', () => {
    const s = moveElements(base, [
      { id: 'pic', x: 0, y: 0, w: 5000, h: 10 },
      { id: 'a', x: 0, y: 0, w: 999, h: 999 },
    ])
    expect(s.nodes[1].image).toMatchObject({ w: 1600, h: 40 })
    expect(s.nodes[0]).toEqual(base.nodes[0])
  })

  it('returns the same state when nothing applies', () => {
    expect(moveElements(base, [{ id: 'ghost', x: 0, y: 0 }])).toBe(base)
  })
})
