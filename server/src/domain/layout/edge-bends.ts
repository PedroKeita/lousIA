import type { PlacedNode } from './elk.ts'

interface Pt {
  x: number
  y: number
}

/** Curvature candidates tried in order (0 = straight). */
const BEND_CANDIDATES = [0, 50, -50, 90, -90, 140, -140, 200, -200]
const SAMPLES = 24
const CLEARANCE = 10

const center = (n: PlacedNode): Pt => ({ x: n.x + n.w / 2, y: n.y + n.h / 2 })

/** Midpoint of the arc, convention shared with the page (build-edges): med + per(u) * -bend, per(x,y) = (y,-x). */
export function arcMiddle(a: Pt, b: Pt, bend: number): Pt {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
  const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len }
  return { x: (a.x + b.x) / 2 - u.y * bend, y: (a.y + b.y) / 2 + u.x * bend }
}

/** Samples the arc (approximate quadratic bezier through `mid`). */
function sampleArc(a: Pt, b: Pt, bend: number): Pt[] {
  const mid = arcMiddle(a, b, bend)
  const ctrl = { x: 2 * mid.x - (a.x + b.x) / 2, y: 2 * mid.y - (a.y + b.y) / 2 }
  const pts: Pt[] = []
  for (let i = 1; i < SAMPLES; i++) {
    const t = i / SAMPLES
    const k = 1 - t
    pts.push({ x: k * k * a.x + 2 * k * t * ctrl.x + t * t * b.x, y: k * k * a.y + 2 * k * t * ctrl.y + t * t * b.y })
  }
  return pts
}

const inside = (p: Pt, n: PlacedNode) =>
  p.x > n.x - CLEARANCE && p.x < n.x + n.w + CLEARANCE && p.y > n.y - CLEARANCE && p.y < n.y + n.h + CLEARANCE

/**
 * The page draws arrows as lines/arcs between centres; they do not follow ELK's routing.
 * For each edge, picks the smallest curvature whose arc does not cross other nodes.
 */
export function chooseBend(from: PlacedNode, to: PlacedNode, others: readonly PlacedNode[]): number {
  const a = center(from)
  const b = center(to)
  let best = { bend: 0, hits: Infinity }
  for (const bend of BEND_CANDIDATES) {
    const hits = sampleArc(a, b, bend).filter((p) => others.some((n) => inside(p, n))).length
    if (hits === 0) return bend
    if (hits < best.hits) best = { bend, hits }
  }
  return best.bend
}
