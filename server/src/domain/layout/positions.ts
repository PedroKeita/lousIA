import type { BoardView } from '../../../../shared/board.ts'
import { PLACES, type Place } from '../board/places.ts'
import type { Position, Result } from '../board/lesson.ts'
import { GAP, NOTES_W } from './regions.ts'

/** Where to put the element: at a place on the whole board, or next to/below another element. */
export type Destination = { lugar: Place } | { ao_lado_de: string } | { abaixo_de: string }

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** Note: height approximated from the text (the renderer measures it for real; this only positions). */
const CHARS_PER_LINE = 34
const LINE_HEIGHT = 26
const MIN_NOTE_HEIGHT = 40

const noteHeight = (text: string): number => Math.max(MIN_NOTE_HEIGHT, Math.ceil(text.length / CHARS_PER_LINE) * LINE_HEIGHT)

/** Rectangle of the whole board (title + diagram + notes). */
export function boardBox(view: BoardView): Rect {
  const h = Math.max(view.areas.diagrama.y + view.areas.diagrama.h, view.areas.notas.y + view.areas.notas.h)
  return { x: 0, y: 0, w: view.areas.titulo.w, h }
}

/** Size the element takes (node: from the layout; note: estimated from the text). */
function sizeOf(view: BoardView, id: string): Result<{ w: number; h: number }> {
  const node = view.nos.find((n) => n.id === id)
  if (node) return { ok: true, value: { w: node.w, h: node.h } }
  const note = view.notas.find((n) => n.id === id)
  if (note) return { ok: true, value: { w: NOTES_W, h: noteHeight(note.texto) } }
  const table = tableBox(view, id)
  if (table) return { ok: true, value: { w: table.w, h: table.h } }
  return { ok: false, error: `O id '${id}' não está na lousa.` }
}

/** Table: the grid (without the title); its position already comes computed in the view. */
function tableBox(view: BoardView, id: string): Rect | null {
  const t = view.tabelas.find((x) => x.id === id)
  if (!t) return null
  return { x: t.x, y: t.y, w: t.larguras.reduce((a, b) => a + b, 0), h: t.alturas.reduce((a, b) => a + b, 0) }
}

/**
 * Known box of a target. Nodes and notes already placed by hand have a box; notes in the
 * automatic stack do not (the page decides their position), so they need a place first.
 */
function targetBox(view: BoardView, id: string): Result<Rect> {
  const node = view.nos.find((n) => n.id === id)
  if (node) return { ok: true, value: { x: node.x, y: node.y, w: node.w, h: node.h } }
  const note = view.notas.find((n) => n.id === id)
  if (note && note.x !== undefined && note.y !== undefined) {
    const { w, h } = { w: NOTES_W, h: noteHeight(note.texto) }
    return { ok: true, value: { x: note.x, y: note.y, w, h } }
  }
  if (note)
    return {
      ok: false,
      error: `A anotação '${id}' ainda está no empilhamento automático. Mova-a primeiro com lugar, e depois use ela como referência.`,
    }
  const table = tableBox(view, id)
  if (table) return { ok: true, value: table }
  return { ok: false, error: `O alvo '${id}' não está na lousa.` }
}

/** Computes the element's position (top-left corner, in page coordinates) for the destination. */
export function resolvePosition(view: BoardView, id: string, destination: Destination): Result<Position> {
  const size = sizeOf(view, id)
  if (!size.ok) return size
  const { w, h } = size.value
  if ('lugar' in destination) {
    const box = boardBox(view)
    const p = PLACES[destination.lugar]
    return { ok: true, value: { x: Math.round(box.x + p.x * box.w - w / 2), y: Math.round(box.y + p.y * box.h - h / 2) } }
  }
  const targetId = 'ao_lado_de' in destination ? destination.ao_lado_de : destination.abaixo_de
  if (targetId === id) return { ok: false, error: 'Um elemento não pode ficar em relação a ele mesmo.' }
  const target = targetBox(view, targetId)
  if (!target.ok) return target
  const t = target.value
  if ('ao_lado_de' in destination) return { ok: true, value: { x: t.x + t.w + GAP, y: t.y } }
  return { ok: true, value: { x: t.x, y: t.y + t.h + GAP } }
}
