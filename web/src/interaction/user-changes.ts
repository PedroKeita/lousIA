import type { BoardView, Markup } from '../../../shared/board.ts'
import { boardChanges, type Placement, type SceneElement } from '../canvas/scene-diff.ts'
import { idsDeletedByUser } from './deletions.ts'
import { collectMarkups, sameMarkups } from './markups.ts'
import { elementMoves, type Move } from './moves.ts'

const DEBOUNCE_MS = 350

export interface UserChangesPort {
  /** Every element of the scene (deleted ones included). */
  scene(): readonly SceneElement[]
  /** What the board last drew. */
  produced(): ReadonlyMap<string, Placement>
  /** A gesture is still going on (dragging, resizing, drawing): wait for it to end. */
  busy(): boolean
  board(): BoardView | null
  markups(): readonly Markup[]
  acknowledge(changed: readonly SceneElement[], removed: readonly string[]): void
}

export interface UserChangesSink {
  deleted(ids: string[]): void
  moved(moves: Move[]): void
  markups(items: Markup[]): void
}

/**
 * Pure step: what the user did since the board last drew — deleted lesson elements, moved ones,
 * and the current markups (only when they changed).
 */
export function readUserChanges(port: UserChangesPort): { deleted: string[]; moves: Move[]; markups: Markup[] | null } {
  const scene = port.scene()
  const { removed, changed } = boardChanges(port.produced(), scene)
  const board = port.board()
  const deleted = idsDeletedByUser(removed)
  const moves = board ? elementMoves(board, changed) : []
  port.acknowledge(changed, removed)
  const current = port.markups()
  const fresh = collectMarkups(scene, current)
  return { deleted, moves, markups: sameMarkups(fresh, current) ? null : fresh }
}

/**
 * Excalidraw reports every change without saying who made it. Each change reschedules a check; the check
 * waits for the gesture to end and then sends only what the user did (the board's own redraws match
 * what it produced, so they never show up).
 */
export function watchUserChanges(
  subscribe: (onChange: () => void) => () => void,
  port: UserChangesPort,
  sink: UserChangesSink,
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const check = () => {
    if (port.busy()) {
      timer = setTimeout(check, DEBOUNCE_MS)
      return
    }
    const { deleted, moves, markups } = readUserChanges(port)
    if (deleted.length) sink.deleted(deleted)
    if (moves.length) sink.moved(moves)
    if (markups) sink.markups(markups)
  }
  const unsubscribe = subscribe(() => {
    clearTimeout(timer)
    timer = setTimeout(check, DEBOUNCE_MS)
  })
  return () => {
    clearTimeout(timer)
    unsubscribe()
  }
}
