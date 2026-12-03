import { describe, expect, it } from 'vitest'
import { idsDeletedByUser } from '../../../web/src/interaction/deletions.ts'

describe('idsApagadosPeloUsuario', () => {
  it('node, note, vocabulary and correction become the element id (parts not repeated)', () => {
    expect(
      idsDeletedByUser(['shape:lousa_no_luz', 'shape:lousa_nota_n1', 'shape:lousa_voc_v1', 'shape:lousa_cor_c1~a', 'shape:lousa_cor_c1~b']),
    ).toEqual(['luz', 'n1', 'v1', 'c1'])
  })

  it('deleting a cell or the title of a table deletes the table (otherwise it would come back)', () => {
    expect(idsDeletedByUser(['shape:lousa_tab_tempos~1x2', 'shape:lousa_tab_tempos~t'])).toEqual(['tempos'])
  })

  it('ignores user strokes, temporary shapes, captions and exam cards', () => {
    expect(idsDeletedByUser(['shape:abc', 'shape:lousa_tmp_1_0', 'shape:lousa_leg_img', 'shape:lousa_pv_x', 'shape:lousa_titulo'])).toEqual(
      [],
    )
  })
})
