import type { Correcao, Vocabulario } from '../../../../shared/board.ts'
import { gerarId, idLivre, type BoardState, type Result } from './lesson.ts'

const MAX_CORRECOES = 30
const MAX_VOCABULARIO = 30

export function corrigir(state: BoardState, nova: Omit<Correcao, 'id'> & { id?: string }): Result<BoardState> {
  if (state.correcoes.length >= MAX_CORRECOES) {
    return { ok: false, error: `Já há ${MAX_CORRECOES} correções nesta aula. Apague as antigas (lousa_apagar) ou comece outra aula.` }
  }
  const livre = idLivre(state, nova.id)
  if (!livre.ok) return livre
  if (nova.errado.trim() === nova.certo.trim()) return { ok: false, error: 'O "errado" e o "certo" são iguais: não há o que corrigir.' }
  const c: Correcao = { ...nova, id: nova.id ?? gerarId(state, 'correcao', state.correcoes.length + 1) }
  return { ok: true, value: { ...state, correcoes: [...state.correcoes, c] } }
}

export function acrescentarVocabulario(state: BoardState, novo: Omit<Vocabulario, 'id'> & { id?: string }): Result<BoardState> {
  if (state.vocabulario.length >= MAX_VOCABULARIO) {
    return { ok: false, error: `Já há ${MAX_VOCABULARIO} palavras nesta aula. Apague algumas (lousa_apagar) ou comece outra aula.` }
  }
  const livre = idLivre(state, novo.id)
  if (!livre.ok) return livre
  const repetida = state.vocabulario.find((v) => v.idioma === novo.idioma && v.palavra.toLowerCase() === novo.palavra.toLowerCase())
  if (repetida) return { ok: false, error: `A palavra "${novo.palavra}" já está na lousa (id '${repetida.id}').` }
  const v: Vocabulario = { ...novo, id: novo.id ?? gerarId(state, 'vocab', state.vocabulario.length + 1) }
  return { ok: true, value: { ...state, vocabulario: [...state.vocabulario, v] } }
}
