import { describe, expect, it } from 'vitest'
import { LUGARES, pontoDe } from '../../../../server/src/domain/board/places.ts'

describe('lugares e pontos relativos', () => {
  it('lugar com nome vira ponto entre 0 e 1', () => {
    expect(pontoDe('canto_superior_direito', undefined, undefined)).toEqual(LUGARES.canto_superior_direito)
    for (const p of Object.values(LUGARES)) {
      expect(p.x).toBeGreaterThanOrEqual(0)
      expect(p.x).toBeLessThanOrEqual(1)
      expect(p.y).toBeGreaterThanOrEqual(0)
      expect(p.y).toBeLessThanOrEqual(1)
    }
  })

  it('coordenadas numéricas são usadas quando não há lugar com nome', () => {
    expect(pontoDe(undefined, 0.86, 0.26)).toEqual({ x: 0.86, y: 0.26 })
  })

  it('sem lugar nem coordenadas, não há ponto', () => {
    expect(pontoDe(undefined, undefined, undefined)).toBeNull()
  })
})
