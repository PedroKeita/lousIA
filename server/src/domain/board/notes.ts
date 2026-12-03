import type { ColorName, NoteStyle, TextSize } from '../../../../shared/board.ts'
import { allIds, type BoardState, type Note, type Result } from './lesson.ts'

export const MAX_NOTES = 20

export interface NewNote {
  readonly id?: string
  readonly texto: string
  readonly estilo: NoteStyle
  readonly tamanho?: TextSize
  readonly cor?: ColorName
}

/** Next free id in the form nota_N. */
function nextNoteId(state: BoardState): string {
  const used = new Set(allIds(state))
  let n = state.notas.length + 1
  while (used.has(`nota_${n}`)) n++
  return `nota_${n}`
}

export function writeNote(state: BoardState, created: NewNote): Result<BoardState> {
  if (state.notas.length >= MAX_NOTES) {
    return {
      ok: false,
      error: `A coluna de anotações já tem ${MAX_NOTES} itens. Apague as que não servem mais (lousa_apagar) ou chame lousa_limpar.`,
    }
  }
  if (created.id && allIds(state).includes(created.id)) {
    return { ok: false, error: `O id '${created.id}' já está em uso na lousa. Escolha outro id ou omita para gerar um.` }
  }
  const note: Note = {
    id: created.id ?? nextNoteId(state),
    texto: created.texto,
    estilo: created.estilo,
    tamanho: created.tamanho ?? 'medio',
    ...(created.cor ? { cor: created.cor } : {}),
  }
  return { ok: true, value: { ...state, notas: [...state.notas, note] } }
}
