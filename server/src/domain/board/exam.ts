import { todosOsIds, type BoardState } from './lesson.ts'

export interface ResultadoProva {
  readonly state: BoardState
  readonly alterados: readonly string[]
  readonly inexistentes: readonly string[]
}

/** Modo prova: esconde elementos (nós, imagens, anotações, correções, vocabulário). Nunca falha. */
export function esconder(state: BoardState, ids: readonly string[]): ResultadoProva {
  const existentes = new Set(todosOsIds(state))
  const ocultos = new Set(state.ocultos)
  const alterados = [...new Set(ids)].filter((id) => existentes.has(id) && !ocultos.has(id))
  const inexistentes = [...new Set(ids)].filter((id) => !existentes.has(id))
  return { state: { ...state, ocultos: [...state.ocultos, ...alterados] }, alterados, inexistentes }
}

/** Revela elementos escondidos (ou todos). */
export function revelar(state: BoardState, ids: readonly string[] | 'tudo'): ResultadoProva {
  if (ids === 'tudo') return { state: { ...state, ocultos: [] }, alterados: [...state.ocultos], inexistentes: [] }
  const alvo = new Set(ids)
  const existentes = new Set(todosOsIds(state))
  return {
    state: { ...state, ocultos: state.ocultos.filter((id) => !alvo.has(id)) },
    alterados: state.ocultos.filter((id) => alvo.has(id)),
    inexistentes: [...alvo].filter((id) => !existentes.has(id)),
  }
}
