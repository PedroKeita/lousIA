import { describe, expect, it, vi } from 'vitest'
import { BoardCamera, PAUSE_MS, centreOn, fit } from '../../../web/src/interaction/camera.ts'
import type { BoardView } from '../../../shared/board.ts'

const box = { x: 0, y: 0, w: 100, h: 100 }
const board: BoardView = {
  lessonId: '1',
  title: 'T',
  nodes: [],
  edges: [],
  notes: [],
  areas: { title: box, diagram: box, notes: box },
  markups: [],
  corrections: [],
  vocabulary: [],
  hidden: [],
  tables: [],
}

function setup() {
  let now = 1_000
  const port = {
    viewport: () => ({ w: 1000, h: 800 }),
    set: vi.fn(),
    contentBox: () => null,
    boxesOf: (ids: readonly string[]) => (ids.includes('a') ? [{ x: 0, y: 0, w: 10, h: 10 }] : []),
  }
  const camera = new BoardCamera(port, () => now)
  return { port, camera, advance: (ms: number) => (now += ms) }
}

describe('centreOn / fit', () => {
  it('centres the box: scroll = viewport / (2 zoom) - centre', () => {
    expect(centreOn({ x: 0, y: 0, w: 100, h: 100 }, 2, { w: 1000, h: 800 })).toEqual({ zoom: 2, scrollX: 200, scrollY: 150 })
  })

  it('fits with a margin and never zooms past the cap', () => {
    expect(fit({ x: 0, y: 0, w: 10, h: 10 }, { w: 1000, h: 800 }, 1).zoom).toBe(1)
    expect(fit({ x: 0, y: 0, w: 4000, h: 100 }, { w: 1000, h: 800 }, 1, 100).zoom).toBeCloseTo(0.2)
  })
})

describe('BoardCamera', () => {
  it('frames on every snapshot', () => {
    const { port, camera } = setup()
    camera.afterSnapshot(board)
    camera.afterSnapshot(board)
    expect(port.set).toHaveBeenCalledTimes(2)
  })

  it('pauses 15 s when the user moves it, and comes back later', () => {
    const { port, camera, advance } = setup()
    camera.pause()
    camera.afterSnapshot(board)
    expect(port.set).not.toHaveBeenCalled()
    advance(PAUSE_MS + 1)
    camera.afterSnapshot(board)
    expect(port.set).toHaveBeenCalledTimes(1)
  })

  it('"all" cancels the pause and frames right away', () => {
    const { port, camera } = setup()
    camera.afterSnapshot(board)
    camera.pause()
    expect(camera.goTo('all', [])).toBe(true)
    expect(camera.paused).toBe(false)
    expect(port.set).toHaveBeenCalledTimes(2)
  })

  it('zooming into an element pauses the auto-framing', () => {
    const { port, camera } = setup()
    expect(camera.goTo('a', ['a'])).toBe(true)
    expect(port.set).toHaveBeenCalledTimes(1)
    expect(camera.paused).toBe(true)
  })

  it('an element without a shape on the page returns false', () => {
    const { camera } = setup()
    expect(camera.goTo('x', [])).toBe(false)
  })
})
