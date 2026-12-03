import type { Correction, Vocabulary } from '../../../../shared/board.ts'
import { nextId, ensureIdFree, type BoardState, type Result } from './lesson.ts'

const MAX_CORRECTIONS = 30
const MAX_VOCABULARY = 30

export function addCorrection(state: BoardState, created: Omit<Correction, 'id'> & { id?: string }): Result<BoardState> {
  if (state.corrections.length >= MAX_CORRECTIONS) {
    return { ok: false, error: `Já há ${MAX_CORRECTIONS} correções nesta aula. Apague as antigas (board_delete) ou comece outra aula.` }
  }
  const free = ensureIdFree(state, created.id)
  if (!free.ok) return free
  if (created.wrong.trim() === created.right.trim())
    return { ok: false, error: 'O "errado" e o "certo" são iguais: não há o que corrigir.' }
  const c: Correction = { ...created, id: created.id ?? nextId(state, 'correction', state.corrections.length + 1) }
  return { ok: true, value: { ...state, corrections: [...state.corrections, c] } }
}

export function addVocabulary(state: BoardState, updated: Omit<Vocabulary, 'id'> & { id?: string }): Result<BoardState> {
  if (state.vocabulary.length >= MAX_VOCABULARY) {
    return { ok: false, error: `Já há ${MAX_VOCABULARY} palavras nesta aula. Apague algumas (board_delete) ou comece outra aula.` }
  }
  const free = ensureIdFree(state, updated.id)
  if (!free.ok) return free
  const repeated = state.vocabulary.find((v) => v.language === updated.language && v.word.toLowerCase() === updated.word.toLowerCase())
  if (repeated) return { ok: false, error: `A palavra "${updated.word}" já está na lousa (id '${repeated.id}').` }
  const v: Vocabulary = { ...updated, id: updated.id ?? nextId(state, 'vocab', state.vocabulary.length + 1) }
  return { ok: true, value: { ...state, vocabulary: [...state.vocabulary, v] } }
}
