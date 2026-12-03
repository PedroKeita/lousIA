import { b64Vecs, createShapeId, type Editor, type TLShapeId } from 'tldraw'
import type { HighlightStyle } from '../../../shared/board.ts'

const DURATION_MS = 3000
const BLINK_MS = 250
const MARGIN = 14
/** Hand-drawn stroke: almost one and a half turns, with a slight radius variation (does not look like a perfect circle). */
const STROKE_TURNS = 1.15
const STROKE_STEPS = 48
const JITTER = 0.04

/**
 * Points of a hand-drawn circle, in the stroke's local coordinates (centre at (r, r)).
 * A tldraw `draw` stroke: the same brush the user uses.
 */
function handDrawnCirclePoints(r: number): { x: number; y: number }[] {
  return Array.from({ length: STROKE_STEPS + 1 }, (_, i) => {
    const t = (i / STROKE_STEPS) * STROKE_TURNS * 2 * Math.PI
    const localRadius = r * (1 + JITTER * Math.sin(3 * t))
    return { x: r + localRadius * Math.cos(t), y: r + localRadius * Math.sin(t) }
  })
}

/**
 * Temporary hand-drawn circle (tldraw `draw`) at a point INSIDE the element `targets[0]`
 * (e.g. a state on a map). (x, y) and radius are relative to the element's box (0..1).
 */
export function circleAt(editor: Editor, targets: TLShapeId[], x: number, y: number, radius: number, duration = DURATION_MS): boolean {
  const box = targets.map((id) => editor.getShapePageBounds(id)).find((b) => !!b)
  if (!box) return false
  const cx = box.minX + x * box.w
  const cy = box.minY + y * box.h
  const r = radius * Math.max(box.w, box.h)
  const id = tmpId()
  editor.createShape({
    id,
    type: 'draw',
    x: cx - r,
    y: cy - r,
    props: {
      color: 'red',
      size: 'm',
      dash: 'draw',
      fill: 'none',
      isComplete: true,
      isClosed: false,
      isPen: false,
      segments: [{ type: 'free', path: b64Vecs.encodePoints2D(handDrawnCirclePoints(r)) }],
    },
  })
  setTimeout(() => {
    if (editor.getShape(id)) editor.deleteShapes([id])
  }, duration)
  return true
}

let counter = 0
const tmpId = () => createShapeId(`lousa_tmp_${Date.now()}_${counter++}`)

/**
 * Temporary highlight (~3 s) drawn only on the page: it does not change the board state.
 * Temporary shapes use the `lousa_tmp_` prefix (they never become user markups).
 */
export function highlight(editor: Editor, targets: TLShapeId[], style: HighlightStyle, duration = DURATION_MS): boolean {
  const bounds = targets.map((id) => editor.getShapePageBounds(id)).filter((b) => !!b)
  if (bounds.length === 0) return false
  const minX = Math.min(...bounds.map((b) => b.minX)) - MARGIN
  const minY = Math.min(...bounds.map((b) => b.minY)) - MARGIN
  const maxX = Math.max(...bounds.map((b) => b.maxX)) + MARGIN
  const maxY = Math.max(...bounds.map((b) => b.maxY)) + MARGIN

  if (style === 'piscar') {
    blink(editor, targets, duration)
    return true
  }

  const id = tmpId()
  if (style === 'circular') {
    editor.createShape({
      id,
      type: 'geo',
      x: minX - MARGIN,
      y: minY - MARGIN,
      props: {
        geo: 'ellipse',
        w: maxX - minX + MARGIN * 2,
        h: maxY - minY + MARGIN * 2,
        color: 'red',
        dash: 'draw',
        fill: 'none',
        size: 'm',
      },
    })
  } else {
    editor.createShape({
      id,
      type: 'line',
      x: minX,
      y: maxY,
      props: {
        color: 'red',
        dash: 'draw',
        size: 'l',
        points: {
          a1: { id: 'a1', index: 'a1' as never, x: 0, y: 0 },
          a2: { id: 'a2', index: 'a2' as never, x: maxX - minX, y: 0 },
        },
      },
    })
  }
  setTimeout(() => {
    if (editor.getShape(id)) editor.deleteShapes([id])
  }, duration)
  return true
}

function blink(editor: Editor, targets: TLShapeId[], duration: number): void {
  let visible = true
  const timer = setInterval(() => {
    visible = !visible
    const existing = targets.filter((id) => editor.getShape(id))
    editor.updateShapes(existing.map((id) => ({ id, type: editor.getShape(id)!.type, opacity: visible ? 1 : 0.15 })))
  }, BLINK_MS)
  setTimeout(() => {
    clearInterval(timer)
    const existing = targets.filter((id) => editor.getShape(id))
    editor.updateShapes(existing.map((id) => ({ id, type: editor.getShape(id)!.type, opacity: 1 })))
  }, duration)
}
