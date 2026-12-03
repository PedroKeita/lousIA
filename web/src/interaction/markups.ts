import { MAX_MARKUP_BYTES, MAX_MARKUPS, type Markup } from '../../../shared/board.ts'
import { elementOfId } from '../canvas/ids.ts'
import { elementBox, userElements, type SceneElement } from '../canvas/scene-diff.ts'

/** How far a stroke "next to" an element still points at it (scene units). */
const NEAR_DISTANCE = 120
/** A stroke is a closed loop if its ends are closer than this (or ≤ 25% of the stroke size). */
const MIN_CLOSING = 30

export interface Rect {
  minX: number
  minY: number
  maxX: number
  maxY: number
}
export interface Point {
  x: number
  y: number
}
export interface Stroke {
  box: Rect
  /** Stroke points in scene coordinates (for closed loops). */
  points?: readonly Point[]
}
export interface Classification {
  covers: string[]
  touches: string[]
  near: string[]
}

const center = (c: Rect): Point => ({ x: (c.minX + c.maxX) / 2, y: (c.minY + c.maxY) / 2 })
const crosses = (a: Rect, b: Rect) => a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY
const contains = (outside: Rect, isInside: Rect) =>
  isInside.minX >= outside.minX && isInside.maxX <= outside.maxX && isInside.minY >= outside.minY && isInside.maxY <= outside.maxY

/** Distance between two boxes (0 when they touch). */
function distance(a: Rect, b: Rect): number {
  const dx = Math.max(0, a.minX - b.maxX, b.minX - a.maxX)
  const dy = Math.max(0, a.minY - b.maxY, b.minY - a.maxY)
  return Math.hypot(dx, dy)
}

/** Does the stroke come back close to where it started? */
export function isClosedLoop(points: readonly Point[] | undefined): boolean {
  if (!points || points.length < 8) return false
  const a = points[0]
  const b = points[points.length - 1]
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const size = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
  return Math.hypot(a.x - b.x, a.y - b.y) <= Math.max(MIN_CLOSING, size * 0.25)
}

/** Point inside the polygon (ray casting). */
export function pointInPolygon(p: Point, polygon: readonly Point[]): boolean {
  let isInside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]
    const b = polygon[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) isInside = !isInside
  }
  return isInside
}

/**
 * covers = whole element inside the stroke's box, OR the stroke is a closed loop with the element's centre inside;
 * touches = the stroke crosses the element without covering it;
 * near    = if it covers or touches nothing: the nearest element within `limit`.
 */
export function classify(stroke: Stroke, elements: readonly { id: string; box: Rect }[], limit = NEAR_DISTANCE): Classification {
  const loop = isClosedLoop(stroke.points) ? stroke.points! : null
  const covers = new Set<string>()
  const touches = new Set<string>()
  for (const { id, box } of elements) {
    if (contains(stroke.box, box) || (loop && pointInPolygon(center(box), loop))) covers.add(id)
    else if (crosses(stroke.box, box)) touches.add(id)
  }
  for (const id of covers) touches.delete(id) // image + caption: if one part is covered, it counts as covered
  let near: string[] = []
  if (covers.size === 0 && touches.size === 0) {
    const nearest = elements
      .map(({ id, box }) => ({ id, d: distance(stroke.box, box) }))
      .filter((e) => e.d <= limit)
      .sort((a, b) => a.d - b.d)[0]
    if (nearest) near = [nearest.id]
  }
  return { covers: [...covers], touches: [...touches], near }
}

function kindOf(e: SceneElement): Markup['kind'] {
  if (e.type === 'freedraw') return 'drawing'
  if (e.type === 'text') return 'text'
  if (e.type === 'rectangle' || e.type === 'ellipse' || e.type === 'diamond' || e.type === 'frame') return 'shape'
  if (e.type === 'arrow' || e.type === 'line') return 'arrow'
  return 'other'
}

const toRect = (e: SceneElement): Rect => {
  const b = elementBox(e)
  return { minX: b.x, minY: b.y, maxX: b.x + b.w, maxY: b.y + b.h }
}

const strokePoints = (e: SceneElement): Point[] | undefined => e.points?.map(([x, y]) => ({ x: e.x + x, y: e.y + y }))

/** Lesson elements and their boxes (an element made of several parts appears once per part). */
function lessonElements(scene: readonly SceneElement[]): { id: string; box: Rect }[] {
  return scene.flatMap((e) => {
    const owner = e.isDeleted ? null : elementOfId(e.id)
    return owner ? [{ id: owner.element, box: toRect(e) }] : []
  })
}

/**
 * Builds the markups from the user's elements.
 * `previous` keeps the anchor and the creation time: the anchor is fixed at the FIRST moment the
 * stroke links to some element, and is not lost when the layout moves the elements later.
 */
export function collectMarkups(scene: readonly SceneElement[], previous: readonly Markup[] = [], now: () => number = Date.now): Markup[] {
  const elements = lessonElements(scene)
  const before = new Map(previous.map((m) => [m.id, m]))
  const markups: Markup[] = []
  for (const e of userElements(scene)) {
    if (markups.length >= MAX_MARKUPS) break
    const record = JSON.parse(JSON.stringify(e)) as Record<string, unknown>
    if (JSON.stringify(record).length > MAX_MARKUP_BYTES) continue
    const c = classify({ box: toRect(e), points: strokePoints(e) }, elements)
    const previousMarkup = before.get(e.id)
    const linked = [...c.covers, ...c.touches, ...c.near]
    const text = e.type === 'text' ? e.text?.trim() : undefined
    markups.push({
      id: e.id,
      kind: kindOf(e),
      ...(text ? { text: text.slice(0, 500) } : {}),
      ...c,
      anchor: previousMarkup?.anchor.length ? previousMarkup.anchor : linked,
      createdAt: previousMarkup?.createdAt || now(),
      shape: record,
    })
  }
  return markups
}

/** Same set of markups with the same position and classification? */
export function sameMarkups(a: readonly Markup[], b: readonly Markup[]): boolean {
  const summary = (ms: readonly Markup[]) =>
    JSON.stringify(ms.map((m) => [m.id, m.covers, m.touches, m.near, m.anchor, (m.shape as { version?: number }).version]))
  return summary(a) === summary(b)
}
