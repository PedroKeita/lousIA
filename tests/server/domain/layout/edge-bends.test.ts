import { describe, expect, it } from 'vitest'
import { arcMiddle, chooseBend } from '../../../../server/src/domain/layout/edge-bends.ts'

const box = (id: string, x: number, y: number) => ({ id, x, y, w: 150, h: 80 })

describe('chooseBend', () => {
  it('linha livre continua reta', () => {
    expect(chooseBend(box('a', 0, 0), box('b', 400, 0), [box('c', 200, 300)])).toBe(0)
  })
  it('curves when the straight line would cross another node (the REST API case)', () => {
    const from = box('api', 900, 0)
    const to = box('routes', 0, 0)
    const blocker = box('db', 400, 10)
    const bend = chooseBend(from, to, [blocker])
    expect(bend).not.toBe(0)
    const mid = arcMiddle({ x: 975, y: 40 }, { x: 75, y: 40 }, bend)
    const insideBlocker = mid.x > 390 && mid.x < 560 && mid.y > 0 && mid.y < 100
    expect(insideBlocker).toBe(false)
  })
  it('arcMiddle follows the tldraw convention (med + per(u) * -bend)', () => {
    // u = (1,0) → per(u) = (0,-1) → middle = med + (0, bend)
    expect(arcMiddle({ x: 0, y: 0 }, { x: 100, y: 0 }, 30)).toEqual({ x: 50, y: 30 })
  })
})
