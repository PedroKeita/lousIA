import { describe, expect, it } from 'vitest'
import type { BoardView } from '../../../shared/board.ts'
import { elementMoves } from '../../../web/src/interaction/moves.ts'

const image = { src: `/images/${'a'.repeat(64)}.png`, mime: 'image/png', w: 100, h: 50 }
const board = {
  nodes: [
    { id: 'a', label: 'a', kind: 'concept', x: 0, y: 0, w: 120, h: 60 },
    { id: 'pic', label: 'p', kind: 'image', image, x: 300, y: 0, w: 140, h: 80 },
  ],
  notes: [
    { id: 'auto', text: 't', style: 'keyword', size: 'm' },
    { id: 'pinned', text: 't', style: 'keyword', size: 'm', x: 5, y: 5 },
  ],
  tables: [{ id: 'tb', columns: ['', 'A'], rows: [['r', '1']], x: 0, y: 400, widths: [80, 90], heights: [30, 40] }],
} as unknown as BoardView

const shape = (id: string, x: number, y: number, size: { w?: number; h?: number } = {}) =>
  ({ id, type: 'rectangle', x, y, width: size.w ?? 0, height: size.h ?? 0, isDeleted: false }) as never

describe('elementMoves', () => {
  it('maps a moved node and ignores one that did not move', () => {
    expect(elementMoves(board, [shape('board_node_a', 50, 70)])).toEqual([{ id: 'a', x: 50, y: 70 }])
    expect(elementMoves(board, [shape('board_node_a', 0.4, 0)])).toEqual([])
  })

  it('pins an auto-column note wherever it is, and a pinned note only when it moved', () => {
    expect(elementMoves(board, [shape('board_note_auto', 900, 10)])).toEqual([{ id: 'auto', x: 900, y: 10 }])
    expect(elementMoves(board, [shape('board_note_pinned', 5, 5)])).toEqual([])
  })

  it('turns an image shape or its caption into the node corner, with the new size on resize', () => {
    // image shape sits centred: x = node.x + (node.w - img.w) / 2 = 320
    expect(elementMoves(board, [shape('board_node_pic', 330, 0, { w: 100, h: 50 })])).toEqual([{ id: 'pic', x: 310, y: 0 }])
    expect(elementMoves(board, [shape('board_node_pic', 320, 0, { w: 140, h: 70 })])).toEqual([{ id: 'pic', x: 320, y: 0, w: 140, h: 70 }])
    expect(elementMoves(board, [shape('board_caption_pic', 300, 106)])).toEqual([{ id: 'pic', x: 300, y: 50 }])
  })

  it('turns any table cell or title into the grid corner, once per table', () => {
    const moves = elementMoves(board, [shape('board_table_tb~1x1', 90, 430), shape('board_table_tb~0x0', 10, 400)])
    expect(moves).toEqual([{ id: 'tb', x: 10, y: 400 }])
    expect(elementMoves(board, [shape('board_table_tb~t', 0, 300)])).toEqual([{ id: 'tb', x: 0, y: 344 }])
  })

  it('ignores corrections, vocabulary and unknown shapes', () => {
    expect(elementMoves(board, [shape('board_correction_x~e', 1, 1), shape('board_vocab_v', 1, 1), shape('draw:1', 1, 1)])).toEqual([])
  })
})
