import type { HighlightStyle } from '../../../shared/board.ts'
import { TMP_PREFIX } from '../canvas/ids.ts'
import { COLOR_HEX, TRANSPARENT } from '../canvas/palette.ts'
import type { Box } from '../canvas/scene-diff.ts'
import { BASE, line, type Skeleton } from '../canvas/skeleton.ts'

export const HIGHLIGHT_MS = 3000
export const BLINK_MS = 250
const MARGIN = 14
/** Hand-drawn stroke: almost one and a half turns, with a slight radius variation (not a perfect circle). */
const STROKE_TURNS = 1.15
const STROKE_STEPS = 48
const JITTER = 0.04

let counter = 0
const tmpId = () => `${TMP_PREFIX}${Date.now()}_${counter++}`

/** Union of boxes, or null. */
export function unionBox(boxes: readonly Box[]): Box | null {
  if (boxes.length === 0) return null
  const minX = Math.min(...boxes.map((b) => b.x))
  const minY = Math.min(...boxes.map((b) => b.y))
  const maxX = Math.max(...boxes.map((b) => b.x + b.w))
  const maxY = Math.max(...boxes.map((b) => b.y + b.h))
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
}

/** Points of a hand-drawn circle, relative to its centre. */
function handDrawnCirclePoints(r: number): [number, number][] {
  return Array.from({ length: STROKE_STEPS + 1 }, (_, i) => {
    const t = (i / STROKE_STEPS) * STROKE_TURNS * 2 * Math.PI
    const localRadius = r * (1 + JITTER * Math.sin(3 * t))
    return [localRadius * Math.cos(t), localRadius * Math.sin(t)] as [number, number]
  })
}

/** Temporary circle or underline around the target (blink is done by changing opacity, see App). */
export function highlightSkeletons(target: Box, style: Exclude<HighlightStyle, 'blink'>): Skeleton[] {
  const x = target.x - MARGIN
  const y = target.y - MARGIN
  const w = target.w + MARGIN * 2
  const h = target.h + MARGIN * 2
  if (style === 'underline')
    return [
      line(
        tmpId(),
        x,
        y + h,
        [
          [0, 0],
          [w, 0],
        ],
        'red',
        4,
      ),
    ]
  return [
    {
      ...BASE,
      type: 'ellipse',
      id: tmpId(),
      x: x - MARGIN,
      y: y - MARGIN,
      width: w + MARGIN * 2,
      height: h + MARGIN * 2,
      strokeColor: COLOR_HEX.red,
      backgroundColor: TRANSPARENT,
    } as Skeleton,
  ]
}

/**
 * Hand-drawn circle at a point INSIDE an element (e.g. a state on a map).
 * (x, y) and radius are relative to the element's box (0..1).
 */
export function circleInside(target: Box, x: number, y: number, radius: number): Skeleton[] {
  const cx = target.x + x * target.w
  const cy = target.y + y * target.h
  const r = radius * Math.max(target.w, target.h)
  // Excalidraw lines start at their own origin: shift the points so the first one is (0, 0)
  const points = handDrawnCirclePoints(r)
  const [fx, fy] = points[0]
  return [
    line(
      tmpId(),
      cx + fx,
      cy + fy,
      points.map(([px, py]) => [px - fx, py - fy] as [number, number]),
      'red',
      3,
    ),
  ]
}
