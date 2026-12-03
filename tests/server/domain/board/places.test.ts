import { describe, expect, it } from 'vitest'
import { PLACES, pointFor } from '../../../../server/src/domain/board/places.ts'

describe('lugares e pontos relativos', () => {
  it('turns a named place into a point between 0 and 1', () => {
    expect(pointFor('top_right', undefined, undefined)).toEqual(PLACES.top_right)
    for (const p of Object.values(PLACES)) {
      expect(p.x).toBeGreaterThanOrEqual(0)
      expect(p.x).toBeLessThanOrEqual(1)
      expect(p.y).toBeGreaterThanOrEqual(0)
      expect(p.y).toBeLessThanOrEqual(1)
    }
  })

  it('uses numeric coordinates when there is no named place', () => {
    expect(pointFor(undefined, 0.86, 0.26)).toEqual({ x: 0.86, y: 0.26 })
  })

  it('has no point without a place or coordinates', () => {
    expect(pointFor(undefined, undefined, undefined)).toBeNull()
  })
})
