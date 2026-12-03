import type { ColorName, NoteStyle, TextSize } from '../../../../shared/board.ts'
import { allIds, type BoardState, type Note, type Result } from './lesson.ts'

export const MAX_NOTES = 20

export interface NewNote {
  readonly id?: string
  readonly text: string
  readonly style: NoteStyle
  readonly size?: TextSize
  readonly color?: ColorName
}

/** Next free id in the form note_N. */
function nextNoteId(state: BoardState): string {
  const used = new Set(allIds(state))
  let n = state.notes.length + 1
  while (used.has(`note_${n}`)) n++
  return `note_${n}`
}

export function writeNote(state: BoardState, created: NewNote): Result<BoardState> {
  if (state.notes.length >= MAX_NOTES) {
    return {
      ok: false,
      error: `A coluna de anotações já tem ${MAX_NOTES} itens. Apague as que não servem mais (board_delete) ou chame board_clear.`,
    }
  }
  if (created.id && allIds(state).includes(created.id)) {
    return { ok: false, error: `O id '${created.id}' já está em uso na lousa. Escolha outro id ou omita para gerar um.` }
  }
  const note: Note = {
    id: created.id ?? nextNoteId(state),
    text: created.text,
    style: created.style,
    size: created.size ?? 'medium',
    ...(created.color ? { color: created.color } : {}),
  }
  return { ok: true, value: { ...state, notes: [...state.notes, note] } }
}
