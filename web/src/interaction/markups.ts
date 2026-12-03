import type { Editor, TLShape, TLShapeId } from 'tldraw'
import { MAX_MARKUP_BYTES, MAX_MARKUPS, type Markup } from '../../../shared/board.ts'

const BOARD_PREFIX = 'shape:lousa_'
const DEBOUNCE_MS = 400
/** How far a stroke "next to" an element still points at it (page units). */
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
  caixa: Rect
  /** Stroke points in page coordinates (for closed loops). */
  pontos?: readonly Point[]
}
export interface Classification {
  cobre: string[]
  toca: string[]
  perto: string[]
}

/** LousIA shapes → board element id (node, image through its caption, note). Edges/title/temporary: null. */
export function elementOfShape(shapeId: string): string | null {
  const m = /^shape:lousa_(no|nota|leg|voc|cor|pv|tab)_([a-z0-9_]+)(?:~[a-z0-9]+)?$/.exec(shapeId)
  return m ? m[2] : null
}

export const isBoardShape = (shapeId: string) => shapeId.startsWith(BOARD_PREFIX)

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
 * covers = whole element inside the stroke's box, OR the stroke is a closed loop with the element's centre inside
 *          (holds even if the loop is a little smaller than the element);
 * touches = the stroke crosses the element without covering it;
 * near    = if it covers or touches nothing: the nearest element within `limit`.
 */
export function classify(stroke: Stroke, elements: readonly { id: string; caixa: Rect }[], limit = NEAR_DISTANCE): Classification {
  const loop = isClosedLoop(stroke.pontos) ? stroke.pontos! : null
  const covers = new Set<string>()
  const touches = new Set<string>()
  for (const { id, caixa } of elements) {
    if (contains(stroke.caixa, caixa) || (loop && pointInPolygon(center(caixa), loop))) covers.add(id)
    else if (crosses(stroke.caixa, caixa)) touches.add(id)
  }
  for (const id of covers) touches.delete(id) // image + caption: if one part is covered, it counts as covered
  let near: string[] = []
  if (covers.size === 0 && touches.size === 0) {
    const nearest = elements
      .map(({ id, caixa }) => ({ id, d: distance(stroke.caixa, caixa) }))
      .filter((e) => e.d <= limit)
      .sort((a, b) => a.d - b.d)[0]
    if (nearest) near = [nearest.id]
  }
  return { cobre: [...covers], toca: [...touches], perto: near }
}

function kindOf(shape: TLShape): Markup['tipo'] {
  if (shape.type === 'draw' || shape.type === 'highlight') return 'desenho'
  if (shape.type === 'text' || shape.type === 'note') return 'texto'
  if (shape.type === 'geo' || shape.type === 'frame') return 'forma'
  if (shape.type === 'arrow' || shape.type === 'line') return 'seta'
  return 'outro'
}

/** Stroke points in page coordinates (tldraw geometry). */
function shapePoints(editor: Editor, shape: TLShape): Point[] | undefined {
  try {
    const vertices = editor.getShapeGeometry(shape).vertices
    return editor
      .getShapePageTransform(shape.id)
      .applyToPoints(vertices)
      .map((p) => ({ x: p.x, y: p.y }))
  } catch {
    return undefined
  }
}

function boardElements(editor: Editor): { id: string; caixa: Rect }[] {
  return editor.getCurrentPageShapes().flatMap((s) => {
    const id = elementOfShape(s.id)
    const b = id ? editor.getShapePageBounds(s.id) : undefined
    return id && b ? [{ id, caixa: b }] : []
  })
}

const userShapes = (editor: Editor) => editor.getCurrentPageShapes().filter((s) => !isBoardShape(s.id))

/**
 * Reads the user's shapes from tldraw and builds the markups.
 * `previous` keeps the anchor and the creation time: the anchor is fixed at the FIRST moment the
 * stroke links to some element, and is not lost when the layout moves the elements later.
 */
export function collectMarkups(editor: Editor, previous: readonly Markup[] = [], now: () => number = Date.now): Markup[] {
  const elements = boardElements(editor)
  const before = new Map(previous.map((m) => [m.id, m]))
  const markups: Markup[] = []
  for (const s of userShapes(editor)) {
    if (markups.length >= MAX_MARKUPS) break
    const box = editor.getShapePageBounds(s.id)
    // the index (layer) is not stored: when restored, the markup always goes on top
    const { index: _index, ...registro } = JSON.parse(JSON.stringify(s)) as Record<string, unknown>
    if (!box || JSON.stringify(registro).length > MAX_MARKUP_BYTES) continue
    const text = editor.getShapeUtil(s).getText?.(s)?.trim()
    const c = classify({ caixa: box, pontos: shapePoints(editor, s) }, elements)
    const previousMarkup = before.get(s.id)
    const linked = [...c.cobre, ...c.toca, ...c.perto]
    markups.push({
      id: s.id,
      tipo: kindOf(s),
      ...(text ? { texto: text.slice(0, 500) } : {}),
      ...c,
      ancora: previousMarkup?.ancora.length ? previousMarkup.ancora : linked,
      criadaEm: previousMarkup?.criadaEm || now(),
      shape: registro,
    })
  }
  return markups
}

/** Same classification/anchor? (ignores the shape record). */
function sameMarkups(a: readonly Markup[], b: readonly Markup[]): boolean {
  const summary = (ms: readonly Markup[]) => JSON.stringify(ms.map((m) => [m.id, m.cobre, m.toca, m.perto, m.ancora]))
  return summary(a) === summary(b)
}

/**
 * Watches ONLY what the user changes (source "user") and sends the full markup list, debounced.
 * Shapes recreated from the server come in through mergeRemoteChanges (source "remote") and trigger no send.
 */
export function watchMarkups(editor: Editor, send: (items: Markup[]) => void, previous: () => readonly Markup[]): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const stopListening = editor.store.listen(
    (entry) => {
      const changed = [...Object.keys(entry.changes.added), ...Object.keys(entry.changes.updated), ...Object.keys(entry.changes.removed)]
      if (!changed.some((id) => id.startsWith('shape:') && !isBoardShape(id))) return
      clearTimeout(timer)
      timer = setTimeout(() => send(collectMarkups(editor, previous())), DEBOUNCE_MS)
    },
    { source: 'user', scope: 'document' },
  )
  return () => {
    clearTimeout(timer)
    stopListening()
  }
}

/** User markups ALWAYS above everything LousIA draws (without triggering the observer). */
export function bringMarkupsToFront(editor: Editor): void {
  const ids = userShapes(editor).map((s) => s.id)
  if (ids.length === 0) return
  editor.store.mergeRemoteChanges(() => editor.bringToFront(ids))
}

/** Recreates (on reload) the markups the server kept that are not on the page yet, already on top. */
export function restoreMarkups(editor: Editor, markups: readonly Markup[]): void {
  const missing = markups.filter((m) => !editor.getShape(m.id as TLShapeId))
  if (missing.length === 0) return
  editor.store.mergeRemoteChanges(() => {
    for (const m of missing) {
      try {
        const { typeName: _t, index: _i, ...registro } = m.shape as Record<string, unknown>
        editor.createShapes([{ ...registro, parentId: editor.getCurrentPageId() } as never])
      } catch (err) {
        console.warn('[lousa] não consegui restaurar uma marcação', m.id, err)
      }
    }
  })
}

/**
 * After a snapshot (the layout may have moved the elements): recomputes covers/touches/near
 * keeping the anchor. Returns the new list only if it changed (so the page resends it to the server).
 */
export function reclassify(editor: Editor, current: readonly Markup[]): Markup[] | null {
  if (current.length === 0 && userShapes(editor).length === 0) return null
  const fresh = collectMarkups(editor, current)
  return sameMarkups(fresh, current) ? null : fresh
}
