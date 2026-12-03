import { describe, expect, it } from 'vitest'
import { idsApagadosPeloUsuario } from '../../../web/src/interaction/deletions.ts'

describe('idsApagadosPeloUsuario', () => {
  it('nó, anotação, vocabulário e correção viram o id do elemento (sem repetir partes)', () => {
    expect(
      idsApagadosPeloUsuario([
        'shape:lousa_no_luz',
        'shape:lousa_nota_n1',
        'shape:lousa_voc_v1',
        'shape:lousa_cor_c1~a',
        'shape:lousa_cor_c1~b',
      ]),
    ).toEqual(['luz', 'n1', 'v1', 'c1'])
  })

  it('apagar uma célula ou o título de uma tabela apaga a tabela (senão ela voltaria)', () => {
    expect(idsApagadosPeloUsuario(['shape:lousa_tab_tempos~1x2', 'shape:lousa_tab_tempos~t'])).toEqual(['tempos'])
  })

  it('ignora traços do usuário, formas temporárias, legendas e cartões da prova', () => {
    expect(
      idsApagadosPeloUsuario(['shape:abc', 'shape:lousa_tmp_1_0', 'shape:lousa_leg_img', 'shape:lousa_pv_x', 'shape:lousa_titulo']),
    ).toEqual([])
  })
})
