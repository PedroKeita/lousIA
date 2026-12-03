import { describe, expect, it, vi } from 'vitest'
import { BoardCamera, PAUSE_MS } from '../../../web/src/interaction/camera.ts'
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
  const editor = {
    zoomToBounds: vi.fn(),
    getCurrentPageBounds: () => undefined,
    getShapePageBounds: (id: string) => (id === 'shape:a' ? { x: 0, y: 0, w: 10, h: 10, minX: 0, minY: 0, maxX: 10, maxY: 10 } : undefined),
  }
  const camera = new BoardCamera(editor as never, () => now)
  return { editor, camera, advance: (ms: number) => (now += ms) }
}

describe('BoardCamera', () => {
  it('frames on every snapshot', () => {
    const { editor, camera } = setup()
    camera.afterSnapshot(board, true)
    camera.afterSnapshot(board, true)
    expect(editor.zoomToBounds).toHaveBeenCalledTimes(2)
  })

  it('pauses 15 s when the user moves it, and comes back later', () => {
    const { editor, camera, advance } = setup()
    camera.pause()
    camera.afterSnapshot(board, true)
    expect(editor.zoomToBounds).not.toHaveBeenCalled()
    advance(PAUSE_MS + 1)
    camera.afterSnapshot(board, true)
    expect(editor.zoomToBounds).toHaveBeenCalledTimes(1)
  })

  it('"all" cancels the pause and frames right away', () => {
    const { editor, camera } = setup()
    camera.afterSnapshot(board, true)
    camera.pause()
    expect(camera.goTo('all', [])).toBe(true)
    expect(camera.paused).toBe(false)
    expect(editor.zoomToBounds).toHaveBeenCalledTimes(2)
  })

  it('zoom num elemento aproxima e pausa o auto-enquadramento', () => {
    const { editor, camera } = setup()
    expect(camera.goTo('a', ['shape:a' as never])).toBe(true)
    expect(editor.zoomToBounds).toHaveBeenCalledTimes(1)
    expect(camera.paused).toBe(true)
  })

  it('an element without a shape on the page returns false', () => {
    const { camera } = setup()
    expect(camera.goTo('x', [])).toBe(false)
  })
})
