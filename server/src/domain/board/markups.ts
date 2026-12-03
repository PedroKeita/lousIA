import type { Markup } from '../../../../shared/board.ts'
import type { BoardState } from './lesson.ts'

/**
 * Replaces the user's markups (the page sends the full list).
 * Ignores messages from another lesson. Returns the SAME state if nothing changed (avoids loops and useless writes).
 * Does NOT drop ids this instance does not know yet: with several instances (relay), the element may
 * have just been created in another one; the summary (lousa_ler) is what handles ids that no longer exist.
 */
export function setMarkups(state: BoardState, lessonId: string, items: readonly Markup[]): BoardState {
  if (lessonId !== state.aulaId) return state
  if (JSON.stringify(items) === JSON.stringify(state.marcacoes)) return state
  return { ...state, marcacoes: [...items] }
}
