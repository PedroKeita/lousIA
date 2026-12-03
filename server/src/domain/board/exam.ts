import { allIds, type BoardState } from './lesson.ts'

export interface ExamResult {
  readonly state: BoardState
  readonly changed: readonly string[]
  readonly missing: readonly string[]
}

/** Exam mode: hides elements (nodes, images, notes, corrections, vocabulary). Never fails. */
export function hideElements(state: BoardState, ids: readonly string[]): ExamResult {
  const existing = new Set(allIds(state))
  const hidden = new Set(state.hidden)
  const changed = [...new Set(ids)].filter((id) => existing.has(id) && !hidden.has(id))
  const missing = [...new Set(ids)].filter((id) => !existing.has(id))
  return { state: { ...state, hidden: [...state.hidden, ...changed] }, changed: changed, missing: missing }
}

/** Reveals hidden elements (or all of them). */
export function revealElements(state: BoardState, ids: readonly string[] | 'all'): ExamResult {
  if (ids === 'all') return { state: { ...state, hidden: [] }, changed: [...state.hidden], missing: [] }
  const target = new Set(ids)
  const existing = new Set(allIds(state))
  return {
    state: { ...state, hidden: state.hidden.filter((id) => !target.has(id)) },
    changed: state.hidden.filter((id) => target.has(id)),
    missing: [...target].filter((id) => !existing.has(id)),
  }
}
