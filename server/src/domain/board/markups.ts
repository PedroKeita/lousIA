import type { Marcacao } from '../../../../shared/board.ts'
import type { BoardState } from './lesson.ts'

/**
 * Troca as marcações do usuário (a página manda a lista completa).
 * Ignora mensagens de outra aula. Devolve o MESMO estado se nada mudou (evita loops e gravações inúteis).
 * NÃO descarta ids que esta instância ainda não conhece: com várias instâncias (relay), o elemento pode
 * ter acabado de ser criado em outra; o resumo (lousa_ler) é quem lida com ids que não existem mais.
 */
export function definirMarcacoes(state: BoardState, aulaId: string, itens: readonly Marcacao[]): BoardState {
  if (aulaId !== state.aulaId) return state
  if (JSON.stringify(itens) === JSON.stringify(state.marcacoes)) return state
  return { ...state, marcacoes: [...itens] }
}
