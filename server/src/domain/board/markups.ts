import type { Markup } from '../../../../shared/board.ts'
import type { BoardState } from './lesson.ts'

/**
 * Replaces the user's markups (the page sends the full list).
 * Ignores messages from another lesson. Returns the SAME state if nothing changed (avoids loops and useless writes).
 * Does NOT drop ids the state does not know yet: the page and the server are not in lockstep, so a mark may
 * name an element that is still on its way; the summary (board_read) is what handles ids that no longer exist.
 */
export function setMarkups(state: BoardState, lessonId: string, items: readonly Markup[]): BoardState {
  if (lessonId !== state.lessonId) return state
  if (JSON.stringify(items) === JSON.stringify(state.markups)) return state
  return { ...state, markups: [...items] }
}
