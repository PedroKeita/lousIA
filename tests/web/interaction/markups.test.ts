import { describe, expect, it } from 'vitest'
import {
  classify,
  collectMarkups,
  isClosedLoop,
  pointInPolygon,
  sameMarkups,
  type Rect,
  type Point,
} from '../../../web/src/interaction/markups.ts'
import type { SceneElement } from '../../../web/src/canvas/scene-diff.ts'

const box = (minX: number, minY: number, maxX: number, maxY: number): Rect => ({ minX, minY, maxX, maxY })

/** Ellipse of points (a "circle" drawn by hand). */
function ellipse(cx: number, cy: number, rx: number, ry: number, n = 32): Point[] {
  return Array.from({ length: n + 1 }, (_, i) => ({
    x: cx + rx * Math.cos((2 * Math.PI * i) / n),
    y: cy + ry * Math.sin((2 * Math.PI * i) / n),
  }))
}
const boxOf = (pts: Point[]) =>
  box(
    Math.min(...pts.map((p) => p.x)),
    Math.min(...pts.map((p) => p.y)),
    Math.max(...pts.map((p) => p.x)),
    Math.max(...pts.map((p) => p.y)),
  )

describe('classificar', () => {
  it('covers = whole element inside; touches = only crosses', () => {
    const r = classify({ box: box(0, 0, 100, 100) }, [
      { id: 'dentro', box: box(10, 10, 50, 50) },
      { id: 'cruza', box: box(80, 80, 150, 150) },
      { id: 'longe', box: box(500, 500, 600, 600) },
    ])
    expect(r).toEqual({ covers: ['dentro'], touches: ['cruza'], near: [] })
  })

  it('BUG: a closed circle around the portrait, without touching it → covers', () => {
    const portrait = box(0, 110, 150, 414)
    const loop = ellipse(75, 262, 130, 230)
    expect(isClosedLoop(loop)).toBe(true)
    const r = classify({ box: boxOf(loop), points: loop }, [{ id: 'jesus', box: portrait }])
    expect(r.covers).toEqual(['jesus'])
  })

  it('a closed loop A LITTLE SMALLER than the element still counts as covering (center inside)', () => {
    const portrait = box(0, 0, 150, 300)
    const loop = ellipse(75, 150, 70, 140) // loop box: 5..145 x 10..290, smaller than the portrait
    const r = classify({ box: boxOf(loop), points: loop }, [{ id: 'jesus', box: portrait }])
    expect(r).toEqual({ covers: ['jesus'], touches: [], near: [] })
  })

  it('an open stroke (just a line) next to it: near = the closest one within the limit', () => {
    const risk = [
      { x: 200, y: 0 },
      { x: 210, y: 100 },
    ]
    const r = classify({ box: boxOf(risk), points: risk }, [
      { id: 'a', box: box(0, 0, 150, 100) },
      { id: 'b', box: box(400, 0, 500, 100) },
    ])
    expect(r).toEqual({ covers: [], touches: [], near: ['a'] })
    expect(classify({ box: boxOf(risk) }, [{ id: 'a', box: box(0, 0, 150, 100) }], 10).near).toEqual([])
  })

  it('image with a caption: if one part is covered, it counts as covered', () => {
    const r = classify({ box: box(0, 0, 100, 100) }, [
      { id: 'sol', box: box(10, 10, 90, 90) },
      { id: 'sol', box: box(10, 90, 200, 120) },
    ])
    expect(r).toEqual({ covers: ['sol'], touches: [], near: [] })
  })

  it('pontoNoPoligono', () => {
    const square = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ]
    expect(pointInPolygon({ x: 5, y: 5 }, square)).toBe(true)
    expect(pointInPolygon({ x: 15, y: 5 }, square)).toBe(false)
  })
})

/** A scene with the portrait (a board image) and one user stroke (a closed freedraw loop). */
function scene(portrait: Rect, loop: Point[]): SceneElement[] {
  const [first] = loop
  return [
    {
      id: 'board_node_jesus',
      type: 'image',
      x: portrait.minX,
      y: portrait.minY,
      width: portrait.maxX - portrait.minX,
      height: portrait.maxY - portrait.minY,
    },
    {
      id: 'user1',
      type: 'freedraw',
      x: first.x,
      y: first.y,
      width: 0,
      height: 0,
      points: loop.map((p) => [p.x - first.x, p.y - first.y] as const),
    },
  ]
}

describe('collectMarkups', () => {
  it('ignores board elements and temporary highlights; text markups carry their text', () => {
    const items = collectMarkups(
      [
        { id: 'board_note_a', type: 'rectangle', x: 0, y: 0, width: 10, height: 10 },
        { id: 'board_tmp_1_0', type: 'ellipse', x: 0, y: 0, width: 10, height: 10 },
        { id: 'board_note_a~label', type: 'text', x: 0, y: 0, width: 10, height: 10, containerId: 'board_note_a' },
        { id: 't1', type: 'text', x: 500, y: 500, width: 10, height: 10, text: ' oi ' },
        { id: 'gone', type: 'freedraw', x: 0, y: 0, width: 1, height: 1, isDeleted: true },
      ],
      [],
      () => 1,
    )
    expect(items.map((i) => [i.id, i.kind, i.text])).toEqual([['t1', 'text', 'oi']])
  })

  it('relayout after the stroke: the anchor keeps the target and the reclassification follows', () => {
    const loop = ellipse(75, 262, 130, 230)
    const first = collectMarkups(scene(box(0, 110, 150, 414), loop), [], () => 1000)
    expect(first[0]).toMatchObject({ kind: 'drawing', covers: ['jesus'], anchor: ['jesus'], createdAt: 1000 })

    // the layout moves the portrait away from the stroke
    const after = collectMarkups(scene(box(900, 900, 1050, 1200), loop), first, () => 2000)
    expect(after[0]).toMatchObject({ covers: [], anchor: ['jesus'], createdAt: 1000 })
    expect(sameMarkups(after, first)).toBe(false)
    expect(sameMarkups(after, collectMarkups(scene(box(900, 900, 1050, 1200), loop), after))).toBe(true)
  })
})
