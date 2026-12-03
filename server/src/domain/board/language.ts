import type { Correction, Vocabulary } from '../../../../shared/board.ts'
import { nextId, ensureIdFree, type BoardState, type Result } from './lesson.ts'

const MAX_CORRECTIONS = 30
const MAX_VOCABULARY = 30

export function addCorrection(state: BoardState, created: Omit<Correction, 'id'> & { id?: string }): Result<BoardState> {
  if (state.correcoes.length >= MAX_CORRECTIONS) {
    return { ok: false, error: `Já há ${MAX_CORRECTIONS} correções nesta aula. Apague as antigas (lousa_apagar) ou comece outra aula.` }
  }
  const free = ensureIdFree(state, created.id)
  if (!free.ok) return free
  if (created.errado.trim() === created.certo.trim())
    return { ok: false, error: 'O "errado" e o "certo" são iguais: não há o que corrigir.' }
  const c: Correction = { ...created, id: created.id ?? nextId(state, 'correcao', state.correcoes.length + 1) }
  return { ok: true, value: { ...state, correcoes: [...state.correcoes, c] } }
}

export function addVocabulary(state: BoardState, updated: Omit<Vocabulary, 'id'> & { id?: string }): Result<BoardState> {
  if (state.vocabulario.length >= MAX_VOCABULARY) {
    return { ok: false, error: `Já há ${MAX_VOCABULARY} palavras nesta aula. Apague algumas (lousa_apagar) ou comece outra aula.` }
  }
  const free = ensureIdFree(state, updated.id)
  if (!free.ok) return free
  const repeated = state.vocabulario.find((v) => v.idioma === updated.idioma && v.palavra.toLowerCase() === updated.palavra.toLowerCase())
  if (repeated) return { ok: false, error: `A palavra "${updated.palavra}" já está na lousa (id '${repeated.id}').` }
  const v: Vocabulary = { ...updated, id: updated.id ?? nextId(state, 'vocab', state.vocabulario.length + 1) }
  return { ok: true, value: { ...state, vocabulario: [...state.vocabulario, v] } }
}
