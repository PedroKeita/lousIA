import { describe, expect, it, vi } from 'vitest'
import {
  classify,
  collectMarkups,
  isBoardShape,
  isClosedLoop,
  elementOfShape,
  bringMarkupsToFront,
  pointInPolygon,
  reclassify,
  type Rect,
  type Point,
} from '../../../web/src/interaction/markups.ts'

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

describe('ids e prefixos', () => {
  it('maps LousIA shapes to element ids', () => {
    expect(elementOfShape('shape:lousa_no_api')).toBe('api')
    expect(elementOfShape('shape:lousa_nota_nota_1')).toBe('nota_1')
    expect(elementOfShape('shape:lousa_leg_sol')).toBe('sol')
    expect(elementOfShape('shape:lousa_lig_a__b')).toBeNull()
    expect(elementOfShape('shape:lousa_tmp_123')).toBeNull()
    expect(isBoardShape('shape:lousa_tmp_1')).toBe(true)
    expect(isBoardShape('shape:xyz')).toBe(false)
  })
})

describe('classificar', () => {
  it('covers = whole element inside; touches = only crosses', () => {
    const r = classify({ caixa: box(0, 0, 100, 100) }, [
      { id: 'dentro', caixa: box(10, 10, 50, 50) },
      { id: 'cruza', caixa: box(80, 80, 150, 150) },
      { id: 'longe', caixa: box(500, 500, 600, 600) },
    ])
    expect(r).toEqual({ cobre: ['dentro'], toca: ['cruza'], perto: [] })
  })

  it('BUG: a closed circle around the portrait, without touching it → covers', () => {
    const portrait = box(0, 110, 150, 414)
    const loop = ellipse(75, 262, 130, 230)
    expect(isClosedLoop(loop)).toBe(true)
    const r = classify({ caixa: boxOf(loop), pontos: loop }, [{ id: 'jesus', caixa: portrait }])
    expect(r.cobre).toEqual(['jesus'])
  })

  it('a closed loop A LITTLE SMALLER than the element still counts as covering (center inside)', () => {
    const portrait = box(0, 0, 150, 300)
    const loop = ellipse(75, 150, 70, 140) // loop box: 5..145 x 10..290, smaller than the portrait
    const r = classify({ caixa: boxOf(loop), pontos: loop }, [{ id: 'jesus', caixa: portrait }])
    expect(r).toEqual({ cobre: ['jesus'], toca: [], perto: [] })
  })

  it('an open stroke (just a line) next to it: near = the closest one within the limit', () => {
    const risk = [
      { x: 200, y: 0 },
      { x: 210, y: 100 },
    ]
    const r = classify({ caixa: boxOf(risk), pontos: risk }, [
      { id: 'a', caixa: box(0, 0, 150, 100) },
      { id: 'b', caixa: box(400, 0, 500, 100) },
    ])
    expect(r).toEqual({ cobre: [], toca: [], perto: ['a'] })
    expect(classify({ caixa: boxOf(risk) }, [{ id: 'a', caixa: box(0, 0, 150, 100) }], 10).perto).toEqual([])
  })

  it('image with a caption: if one part is covered, it counts as covered', () => {
    const r = classify({ caixa: box(0, 0, 100, 100) }, [
      { id: 'sol', caixa: box(10, 10, 90, 90) },
      { id: 'sol', caixa: box(10, 90, 200, 120) },
    ])
    expect(r).toEqual({ cobre: ['sol'], toca: [], perto: [] })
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

/** Fake editor with board shapes (boxes) and one user stroke (points). */
function fakeEditor(portrait: Rect, loop: Point[]) {
  const shapes = [
    { id: 'shape:lousa_no_jesus', type: 'image' },
    { id: 'shape:user1', type: 'draw', index: 'a5', props: {} },
  ]
  const bounds: Record<string, Rect> = { 'shape:lousa_no_jesus': portrait, 'shape:user1': boxOf(loop) }
  return {
    bounds,
    shapes,
    bringToFront: vi.fn(),
    store: { mergeRemoteChanges: vi.fn((fn: () => void) => fn()) },
    getCurrentPageShapes: () => shapes,
    getShapePageBounds: (id: string) => bounds[id],
    getShapeUtil: () => ({ getText: () => undefined }),
    getShapeGeometry: () => ({ vertices: loop }),
    getShapePageTransform: () => ({ applyToPoints: (p: Point[]) => p }),
  }
}

describe('bug scenarios', () => {
  it('an image rendered after the stroke: the stroke comes back to the front without triggering the observer', () => {
    const ed = fakeEditor(box(0, 0, 10, 10), ellipse(5, 5, 20, 20))
    bringMarkupsToFront(ed as never)
    expect(ed.store.mergeRemoteChanges).toHaveBeenCalled()
    expect(ed.bringToFront).toHaveBeenCalledWith(['shape:user1'])
  })

  it('relayout after the stroke: the anchor keeps the target and the reclassification follows', () => {
    const loop = ellipse(75, 262, 130, 230)
    const ed = fakeEditor(box(0, 110, 150, 414), loop)
    const first = collectMarkups(ed as never, [], () => 1000)
    expect(first[0]).toMatchObject({ cobre: ['jesus'], ancora: ['jesus'], criadaEm: 1000 })
    expect(first[0].shape).not.toHaveProperty('index') // the layer is not stored: always restored on top

    // the layout moves the portrait away from the stroke
    ed.bounds['shape:lousa_no_jesus'] = box(900, 900, 1050, 1200)
    const after = reclassify(ed as never, first)
    expect(after).not.toBeNull()
    expect(after![0]).toMatchObject({ cobre: [], ancora: ['jesus'], criadaEm: 1000 })

    // nothing changed → does not resend
    expect(reclassify(ed as never, after!)).toBeNull()
  })
})
