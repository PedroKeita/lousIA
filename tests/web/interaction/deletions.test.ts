import { describe, expect, it } from 'vitest'
import { idsDeletedByUser } from '../../../web/src/interaction/deletions.ts'

describe('idsDeletedByUser', () => {
  it('node, note, vocabulary and correction become the element id (parts not repeated)', () => {
    expect(
      idsDeletedByUser(['board_node_luz', 'board_note_n1', 'board_vocab_v1', 'board_correction_c1~a', 'board_correction_c1~b']),
    ).toEqual(['luz', 'n1', 'v1', 'c1'])
  })

  it('deleting a cell or the title of a table deletes the table (otherwise it would come back)', () => {
    expect(idsDeletedByUser(['board_table_tempos~1x2', 'board_table_tempos~t'])).toEqual(['tempos'])
  })

  it('ignores user strokes, temporary shapes, captions and exam cards', () => {
    expect(idsDeletedByUser(['abc', 'board_tmp_1_0', 'board_caption_img', 'board_exam_x', 'board_title'])).toEqual([])
  })
})
