import { describe, expect, it, vi } from 'vitest'
import { layoutReporter, measureBoard } from '../../../web/src/interaction/layout-report.ts'
import type { BoardView } from '../../../shared/board.ts'

const box = { x: 0, y: 0, w: 100, h: 100 }
const board = {
  lessonId: '1',
  title: 'T',
  nodes: [{ id: 'img', label: 'Foto', kind: 'image', x: 0, y: 0, w: 10, h: 10 }],
  edges: [],
  notes: [{ id: 'n1', text: 'x', style: 'list', size: 'medium' }],
  corrections: [],
  vocabulary: [],
  hidden: [],
  areas: { title: box, diagram: box, notes: box },
  markups: [],
  tables: [],
} as unknown as BoardView

const bounds: Record<string, { minX: number; minY: number; maxX: number; maxY: number }> = {
  'shape:img': { minX: 0, minY: 0, maxX: 100, maxY: 80 },
  'shape:img-caption': { minX: 0, minY: 80, maxX: 120, maxY: 100 },
}
const editor = { getShapePageBounds: (id: string) => bounds[id] } as never

describe('measureBoard', () => {
  it('unions the shapes of one element (image + caption) and skips elements not on the page', () => {
    const ids = (id: string) => (id === 'img' ? ['shape:img', 'shape:img-caption'] : ['shape:missing']) as never
    expect(measureBoard(editor, board, ids)).toEqual([{ id: 'img', x: 0, y: 0, w: 120, h: 100 }])
  })
})

describe('layoutReporter', () => {
  it('sends once, after renders stop', () => {
    vi.useFakeTimers()
    const send = vi.fn<(msg: unknown) => void>()
    const reporter = layoutReporter(() => ({ type: 'layout', lessonId: '1', boxes: [] }), send, 100)
    reporter.schedule()
    vi.advanceTimersByTime(50)
    reporter.schedule()
    vi.advanceTimersByTime(99)
    expect(send).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(send).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })
})
