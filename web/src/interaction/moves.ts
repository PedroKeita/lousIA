import type { Editor, TLShape } from 'tldraw'
import type { BoardView, MoveMsg } from '../../../shared/board.ts'
import { CAPTION_GAP } from '../board/styles.ts'

const DEBOUNCE_MS = 350
/** Height of a table title above its grid (same as board/tables.ts). */
const TABLE_TITLE_H = 44
/** Below this distance (page units) a "move" is just rounding noise from the animation. */
const MIN_DELTA = 1

type Move = MoveMsg['moves'][number]
type ShapeLike = Pick<TLShape, 'id' | 'type' | 'x' | 'y'> & { props: object }

const SHAPE_RE = /^shape:board_(node|note|caption|table)_([a-z0-9_]+)(?:~([0-9]+x[0-9]+|t))?$/

const sizeOf = (s: ShapeLike): { w?: number; h?: number } => s.props as { w?: number; h?: number }
const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)

/**
 * Pure: turns shapes the USER changed into element positions the server understands
 * (node corner, note corner, table grid corner; images may also bring a new size).
 * Ignores shapes that are where the board already puts them.
 */
export function elementMoves(board: BoardView, shapes: readonly ShapeLike[]): Move[] {
  const out = new Map<string, Move>()
  for (const s of shapes) {
    const m = SHAPE_RE.exec(s.id)
    if (!m) continue
    const [, kind, id, part] = m
    const move = kind === 'table' ? tableMove(board, id, part, s) : kind === 'note' ? noteMove(board, id, s) : nodeMove(board, kind, id, s)
    if (move && !out.has(id)) out.set(id, move)
  }
  return [...out.values()]
}

function nodeMove(board: BoardView, kind: string, id: string, s: ShapeLike): Move | null {
  const n = board.nodes.find((node) => node.id === id)
  if (!n) return null
  if (!n.image) return changed(n, s.x, s.y) ? { id, x: s.x, y: s.y } : null
  if (kind === 'caption') {
    const y = s.y - n.image.h - CAPTION_GAP
    return changed(n, s.x, y) ? { id, x: s.x, y } : null
  }
  const { w = n.image.w, h = n.image.h } = sizeOf(s)
  const x = s.x - (n.w - w) / 2
  const resized = Math.abs(w - n.image.w) > MIN_DELTA || Math.abs(h - n.image.h) > MIN_DELTA
  if (!resized && !changed(n, x, s.y)) return null
  return resized ? { id, x, y: s.y, w: Math.round(w), h: Math.round(h) } : { id, x, y: s.y }
}

function noteMove(board: BoardView, id: string, s: ShapeLike): Move | null {
  const note = board.notes.find((n) => n.id === id)
  if (!note) return null
  // notes in the automatic column have no x/y in the view: any user change pins them where they are
  if (note.x !== undefined && note.y !== undefined && !changed({ x: note.x, y: note.y }, s.x, s.y)) return null
  return { id, x: s.x, y: s.y }
}

function tableMove(board: BoardView, id: string, part: string | undefined, s: ShapeLike): Move | null {
  const t = board.tables.find((table) => table.id === id)
  if (!t || !part) return null
  let x = s.x
  let y = s.y + TABLE_TITLE_H
  if (part !== 't') {
    const [line, column] = part.split('x').map(Number)
    x = s.x - sum(t.widths.slice(0, column))
    y = s.y - sum(t.heights.slice(0, line))
  }
  return changed(t, x, y) ? { id, x, y } : null
}

const changed = (at: { x: number; y: number }, x: number, y: number) => Math.abs(at.x - x) > MIN_DELTA || Math.abs(at.y - y) > MIN_DELTA

/**
 * Watches what the USER moves or resizes (server snapshots enter as "remote" and are ignored) and,
 * once the gesture ends, sends the new positions so the next snapshot keeps them.
 */
export function watchMoves(editor: Editor, board: () => BoardView | null, send: (moves: Move[]) => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const pending = new Set<string>()
  const flush = () => {
    if (editor.inputs.isDragging) {
      timer = setTimeout(flush, DEBOUNCE_MS)
      return
    }
    const view = board()
    const shapes = [...pending].flatMap((id) => {
      const s = editor.getShape(id as TLShape['id'])
      return s ? [s] : []
    })
    pending.clear()
    if (!view) return
    const moves = elementMoves(view, shapes)
    if (moves.length) send(moves)
  }
  const stop = editor.store.listen(
    (entry) => {
      for (const [id, [from, to]] of Object.entries(entry.changes.updated)) {
        if (!id.startsWith('shape:board_') || !('x' in from) || !('x' in to)) continue
        const a = sizeOf(from as ShapeLike)
        const b = sizeOf(to as ShapeLike)
        const sizeChanged = a.w !== b.w || a.h !== b.h
        if (from.x !== to.x || from.y !== to.y || sizeChanged) pending.add(id)
      }
      if (pending.size === 0) return
      clearTimeout(timer)
      timer = setTimeout(flush, DEBOUNCE_MS)
    },
    { source: 'user', scope: 'document' },
  )
  return () => {
    clearTimeout(timer)
    stop()
  }
}
