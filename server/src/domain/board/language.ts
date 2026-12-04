import type { Correction, Vocabulary } from '../../../../shared/board.ts'
import { nextId, ensureIdFree, type BoardState, type Result } from './lesson.ts'

const MAX_CORRECTIONS = 30
const MAX_VOCABULARY = 30

export function addCorrection(state: BoardState, created: Omit<Correction, 'id'> & { id?: string }): Result<BoardState> {
  if (state.corrections.length >= MAX_CORRECTIONS) {
    return {
      ok: false,
      error: `This lesson already has ${MAX_CORRECTIONS} corrections. Delete old ones (board_delete) or start another lesson.`,
    }
  }
  const free = ensureIdFree(state, created.id)
  if (!free.ok) return free
  if (created.wrong.trim() === created.right.trim()) return { ok: false, error: '"wrong" and "right" are the same: nothing to correct.' }
  const c: Correction = { ...created, id: created.id ?? nextId(state, 'correction', state.corrections.length + 1) }
  return { ok: true, value: { ...state, corrections: [...state.corrections, c] } }
}

export function addVocabulary(state: BoardState, updated: Omit<Vocabulary, 'id'> & { id?: string }): Result<BoardState> {
  if (state.vocabulary.length >= MAX_VOCABULARY) {
    return { ok: false, error: `This lesson already has ${MAX_VOCABULARY} words. Delete some (board_delete) or start another lesson.` }
  }
  const free = ensureIdFree(state, updated.id)
  if (!free.ok) return free
  const repeated = state.vocabulary.find((v) => v.language === updated.language && v.word.toLowerCase() === updated.word.toLowerCase())
  if (repeated) return { ok: false, error: `The word "${updated.word}" is already on the board (id '${repeated.id}').` }
  const v: Vocabulary = { ...updated, id: updated.id ?? nextId(state, 'vocab', state.vocabulary.length + 1) }
  return { ok: true, value: { ...state, vocabulary: [...state.vocabulary, v] } }
}
