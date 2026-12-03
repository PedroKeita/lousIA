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

describe('measureBoard', () => {
  it('unions the parts of one element (image + caption), skips exam cards and elements not on the page', () => {
    const scene = [
      { id: 'board_node_img', type: 'image', x: 0, y: 0, width: 100, height: 80 },
      { id: 'board_caption_img', type: 'rectangle', x: 0, y: 80, width: 120, height: 20 },
      { id: 'board_exam_img', type: 'rectangle', x: -50, y: -50, width: 500, height: 500 },
      { id: 'board_note_n1', type: 'rectangle', x: 0, y: 0, width: 5, height: 5, isDeleted: true },
      { id: 'user', type: 'freedraw', x: 0, y: 0, width: 999, height: 999 },
    ]
    expect(measureBoard(scene, board)).toEqual([{ id: 'img', x: 0, y: 0, w: 120, h: 100 }])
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
