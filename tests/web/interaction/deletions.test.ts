import { describe, expect, it } from 'vitest'
import { idsDeletedByUser } from '../../../web/src/interaction/deletions.ts'

describe('idsApagadosPeloUsuario', () => {
  it('node, note, vocabulary and correction become the element id (parts not repeated)', () => {
    expect(
      idsDeletedByUser([
        'shape:board_node_luz',
        'shape:board_note_n1',
        'shape:board_vocab_v1',
        'shape:board_correction_c1~a',
        'shape:board_correction_c1~b',
      ]),
    ).toEqual(['luz', 'n1', 'v1', 'c1'])
  })

  it('deleting a cell or the title of a table deletes the table (otherwise it would come back)', () => {
    expect(idsDeletedByUser(['shape:board_table_tempos~1x2', 'shape:board_table_tempos~t'])).toEqual(['tempos'])
  })

  it('ignores user strokes, temporary shapes, captions and exam cards', () => {
    expect(
      idsDeletedByUser(['shape:abc', 'shape:board_tmp_1_0', 'shape:board_caption_img', 'shape:board_exam_x', 'shape:board_title']),
    ).toEqual([])
  })
})
