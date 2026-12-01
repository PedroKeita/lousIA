import { describe, expect, it } from 'vitest'
import { classificar, elementoDaForma, ehDaLousa } from './marcacoes.ts'

const caixa = (minX: number, minY: number, maxX: number, maxY: number) => ({ minX, minY, maxX, maxY })

describe('marcações', () => {
  it('mapeia formas da LousIA para ids de elementos', () => {
    expect(elementoDaForma('shape:lousa_no_api')).toBe('api')
    expect(elementoDaForma('shape:lousa_nota_nota_1')).toBe('nota_1')
    expect(elementoDaForma('shape:lousa_leg_sol')).toBe('sol')
    expect(elementoDaForma('shape:lousa_lig_a__b')).toBeNull()
    expect(elementoDaForma('shape:lousa_tmp_123')).toBeNull()
    expect(elementoDaForma('shape:abc')).toBeNull()
    expect(ehDaLousa('shape:lousa_tmp_1')).toBe(true)
    expect(ehDaLousa('shape:xyz')).toBe(false)
  })

  it('cobre = elemento inteiro dentro; toca = só cruza; longe = nada', () => {
    const r = classificar(caixa(0, 0, 100, 100), [
      { id: 'dentro', caixa: caixa(10, 10, 50, 50) },
      { id: 'cruza', caixa: caixa(80, 80, 150, 150) },
      { id: 'longe', caixa: caixa(200, 200, 300, 300) },
    ])
    expect(r).toEqual({ cobre: ['dentro'], toca: ['cruza'] })
  })

  it('imagem com legenda: se uma parte está dentro, conta como coberta (não repete em toca)', () => {
    const r = classificar(caixa(0, 0, 100, 100), [
      { id: 'sol', caixa: caixa(10, 10, 90, 90) },
      { id: 'sol', caixa: caixa(10, 90, 200, 120) },
    ])
    expect(r).toEqual({ cobre: ['sol'], toca: [] })
  })
})
