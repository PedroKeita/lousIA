/** Real box of one board element as the page measured it (page coordinates). */
export interface ElementBox {
  readonly id: string
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

export interface Overlap {
  readonly a: string
  readonly b: string
  /** Shared area as a fraction of the SMALLER box (1 = the smaller one is fully covered). */
  readonly ratio: number
}

/** Below this, two boxes only graze each other (borders, a word touching an edge): not worth a warning. */
const MIN_OVERLAP_RATIO = 0.15

const area = (b: ElementBox): number => Math.max(0, b.w) * Math.max(0, b.h)

function sharedArea(a: ElementBox, b: ElementBox): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  return w > 0 && h > 0 ? w * h : 0
}

/** Pairs of elements that really cover each other, worst first. Pure function. */
export function findOverlaps(boxes: readonly ElementBox[], minRatio: number = MIN_OVERLAP_RATIO): Overlap[] {
  const overlaps: Overlap[] = []
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const smaller = Math.min(area(boxes[i]), area(boxes[j]))
      if (smaller === 0) continue
      const ratio = sharedArea(boxes[i], boxes[j]) / smaller
      if (ratio >= minRatio) overlaps.push({ a: boxes[i].id, b: boxes[j].id, ratio })
    }
  }
  return [...overlaps].sort((x, y) => y.ratio - x.ratio)
}
