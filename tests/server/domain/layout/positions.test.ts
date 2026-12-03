import { describe, expect, it } from 'vitest'
import type { BoardView } from '../../../../shared/board.ts'
import { boardBox, resolvePosition } from '../../../../server/src/domain/layout/positions.ts'
import { GAP, NOTES_W } from '../../../../server/src/domain/layout/regions.ts'

const view = (over: Partial<BoardView> = {}): BoardView =>
  ({
    lessonId: '1',
    title: 'T',
    nodes: [{ id: 'luz', label: 'Luz', kind: 'external', x: 100, y: 200, w: 150, h: 84 }],
    edges: [],
    notes: [{ id: 'n1', text: 'Clorofila', style: 'keyword', size: 'medium' }],
    corrections: [],
    vocabulary: [],
    hidden: [],
    areas: {
      title: { x: 0, y: 0, w: 900, h: 70 },
      diagram: { x: 0, y: 110, w: 800, h: 500 },
      notes: { x: 864, y: 110, w: NOTES_W, h: 500 },
    },
    markups: [],
    tables: [],
    ...over,
  }) as BoardView

describe('resolverPosicao', () => {
  it('lugar: the element is centred on the place point inside the board', () => {
    const r = resolvePosition(view(), 'luz', { place: 'center' })
    // board = 900 x 610 (title to notes); center = (450, 305); 150x84 node → corner (375, 263)
    expect(r).toEqual({ ok: true, value: { x: 375, y: 263 } })
  })

  it('ao_lado_de: sits to the right of the target, at the same height, with a GAP', () => {
    const r = resolvePosition(view(), 'luz', { place: 'top_right' })
    expect(r.ok).toBe(true)
    const v = view({ notes: [{ id: 'a', text: 'Um', style: 'list', size: 'medium', x: 10, y: 20 }] as BoardView['notes'] })
    const side = resolvePosition(v, 'luz', { next_to: 'a' })
    expect(side).toEqual({ ok: true, value: { x: 10 + NOTES_W + GAP, y: 20 } })
  })

  it('abaixo_de: sits below the target, left-aligned with it', () => {
    const r = resolvePosition(view(), 'n1', { below: 'luz' })
    expect(r).toEqual({ ok: true, value: { x: 100, y: 200 + 84 + GAP } })
  })

  it('a note in the automatic stack cannot be a reference: asks for a place first', () => {
    const r = resolvePosition(view(), 'luz', { next_to: 'n1' })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/empilhamento automático/)
  })

  it('refuses an unknown id and an element relative to itself', () => {
    expect(resolvePosition(view(), 'nada', { place: 'center' }).ok).toBe(false)
    expect(resolvePosition(view(), 'luz', { next_to: 'luz' }).ok).toBe(false)
  })

  it('boardBox covers the title and the notes column', () => {
    expect(boardBox(view())).toEqual({ x: 0, y: 0, w: 900, h: 610 })
  })
})
