import { allIds, type BoardState } from './lesson.ts'

export interface ExamResult {
  readonly state: BoardState
  readonly alterados: readonly string[]
  readonly inexistentes: readonly string[]
}

/** Exam mode: hides elements (nodes, images, notes, corrections, vocabulary). Never fails. */
export function hideElements(state: BoardState, ids: readonly string[]): ExamResult {
  const existing = new Set(allIds(state))
  const hidden = new Set(state.ocultos)
  const changed = [...new Set(ids)].filter((id) => existing.has(id) && !hidden.has(id))
  const missing = [...new Set(ids)].filter((id) => !existing.has(id))
  return { state: { ...state, ocultos: [...state.ocultos, ...changed] }, alterados: changed, inexistentes: missing }
}

/** Reveals hidden elements (or all of them). */
export function revealElements(state: BoardState, ids: readonly string[] | 'tudo'): ExamResult {
  if (ids === 'tudo') return { state: { ...state, ocultos: [] }, alterados: [...state.ocultos], inexistentes: [] }
  const target = new Set(ids)
  const existing = new Set(allIds(state))
  return {
    state: { ...state, ocultos: state.ocultos.filter((id) => !target.has(id)) },
    alterados: state.ocultos.filter((id) => target.has(id)),
    inexistentes: [...target].filter((id) => !existing.has(id)),
  }
}
