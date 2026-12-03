import type { Cor, EstiloNota, TamanhoTexto } from '../../../../shared/board.ts'
import { todosOsIds, type BoardState, type Nota, type Result } from './lesson.ts'

export const MAX_NOTAS = 20

export interface NovaNota {
  readonly id?: string
  readonly texto: string
  readonly estilo: EstiloNota
  readonly tamanho?: TamanhoTexto
  readonly cor?: Cor
}

/** Próximo id livre no formato nota_N. */
function gerarIdNota(state: BoardState): string {
  const usados = new Set(todosOsIds(state))
  let n = state.notas.length + 1
  while (usados.has(`nota_${n}`)) n++
  return `nota_${n}`
}

export function escrever(state: BoardState, nova: NovaNota): Result<BoardState> {
  if (state.notas.length >= MAX_NOTAS) {
    return {
      ok: false,
      error: `A coluna de anotações já tem ${MAX_NOTAS} itens. Apague as que não servem mais (lousa_apagar) ou chame lousa_limpar.`,
    }
  }
  if (nova.id && todosOsIds(state).includes(nova.id)) {
    return { ok: false, error: `O id '${nova.id}' já está em uso na lousa. Escolha outro id ou omita para gerar um.` }
  }
  const nota: Nota = {
    id: nova.id ?? gerarIdNota(state),
    texto: nova.texto,
    estilo: nova.estilo,
    tamanho: nova.tamanho ?? 'medio',
    ...(nova.cor ? { cor: nova.cor } : {}),
  }
  return { ok: true, value: { ...state, notas: [...state.notas, nota] } }
}
