import type { BoardView, MoveMsg } from '../../../shared/board.ts'
import { imageBox } from '../canvas/build-nodes.ts'
import { TABLE_TITLE_H } from '../canvas/build-tables.ts'
import { CAPTION_GAP } from '../canvas/palette.ts'
import type { SceneElement } from '../canvas/scene-diff.ts'

/** Below this distance (scene units) a "move" is rounding noise. */
const MIN_DELTA = 1

export type Move = MoveMsg['moves'][number]

/** Containers the user can drag (bound texts `~label` move with them and are ignored). */
const ELEMENT_RE = /^board_(node|note|caption|table)_([a-z0-9_]+?)(?:~([0-9]+x[0-9]+|t))?$/

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)
const changed = (at: { x: number; y: number }, x: number, y: number) => Math.abs(at.x - x) > MIN_DELTA || Math.abs(at.y - y) > MIN_DELTA

/**
 * Pure: turns elements the USER moved into positions the server understands
 * (node corner, note corner, table grid corner; images may also bring a new size).
 * Ignores elements that are where the board already puts them.
 */
export function elementMoves(board: BoardView, elements: readonly SceneElement[]): Move[] {
  const out = new Map<string, Move>()
  for (const e of elements) {
    const m = ELEMENT_RE.exec(e.id)
    if (!m) continue
    const [, kind, id, part] = m
    const move = kind === 'table' ? tableMove(board, id, part, e) : kind === 'note' ? noteMove(board, id, e) : nodeMove(board, kind, id, e)
    if (move && !out.has(id)) out.set(id, move)
  }
  return [...out.values()]
}

function nodeMove(board: BoardView, kind: string, id: string, e: SceneElement): Move | null {
  const n = board.nodes.find((node) => node.id === id)
  if (!n) return null
  if (!n.image) return changed(n, e.x, e.y) ? { id, x: e.x, y: e.y } : null
  if (kind === 'caption') {
    const y = e.y - n.image.h - CAPTION_GAP
    return changed(n, e.x, y) ? { id, x: e.x, y } : null
  }
  // the image sits centred in the node box: back to the box corner
  const x = e.x - (n.w - e.width) / 2
  const resized = Math.abs(e.width - n.image.w) > MIN_DELTA || Math.abs(e.height - n.image.h) > MIN_DELTA
  if (!resized && !changed(imageBox(n, n.image), e.x, e.y)) return null
  return resized ? { id, x, y: e.y, w: Math.round(e.width), h: Math.round(e.height) } : { id, x, y: e.y }
}

function noteMove(board: BoardView, id: string, e: SceneElement): Move | null {
  const note = board.notes.find((n) => n.id === id)
  if (!note) return null
  // notes in the automatic column have no x/y in the view: a user move pins them where they are
  if (note.x !== undefined && note.y !== undefined && !changed({ x: note.x, y: note.y }, e.x, e.y)) return null
  return { id, x: e.x, y: e.y }
}

function tableMove(board: BoardView, id: string, part: string | undefined, e: SceneElement): Move | null {
  const t = board.tables.find((table) => table.id === id)
  if (!t || !part) return null
  let x = e.x
  let y = e.y + TABLE_TITLE_H
  if (part !== 't') {
    const [row, column] = part.split('x').map(Number)
    x = e.x - sum(t.widths.slice(0, column))
    y = e.y - sum(t.heights.slice(0, row))
  }
  return changed(t, x, y) ? { id, x, y } : null
}
