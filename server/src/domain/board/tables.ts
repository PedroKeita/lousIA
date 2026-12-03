import { MAX_TABLES, type Table } from '../../../../shared/board.ts'
import { allIds, type BoardState, type Result } from './lesson.ts'

/**
 * Creates the table, or replaces the one with the same id (so a row can be added by sending the table again).
 * Rows shorter than the header get empty cells; longer ones are rejected.
 */
export function setTable(state: BoardState, table: Table): Result<BoardState> {
  const existing = state.tables.find((t) => t.id === table.id)
  if (!existing && allIds(state).includes(table.id)) {
    return { ok: false, error: `O id '${table.id}' já está em uso por outro elemento. Escolha outro id para a tabela.` }
  }
  if (!existing && state.tables.length >= MAX_TABLES) {
    return { ok: false, error: `Já há ${MAX_TABLES} tabelas nesta aula. Apague uma (board_delete) ou reaproveite o id de uma delas.` }
  }
  const n = table.columns.length
  const long = table.rows.findIndex((l) => l.length > n)
  if (long >= 0)
    return { ok: false, error: `A linha ${long + 1} tem ${table.rows[long].length} células, mas o cabeçalho tem ${n} colunas.` }
  const lines = table.rows.map((l) => [...l, ...Array<string>(n - l.length).fill('')])
  const created: Table = { ...table, columns: [...table.columns], rows: lines }
  const tables = existing ? state.tables.map((t) => (t.id === table.id ? created : t)) : [...state.tables, created]
  return { ok: true, value: { ...state, tables: tables } }
}
