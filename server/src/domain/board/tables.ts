import { MAX_TABLES, type Table } from '../../../../shared/board.ts'
import { allIds, type BoardState, type Result } from './lesson.ts'

/**
 * Creates the table, or replaces the one with the same id (so a row can be added by sending the table again).
 * Rows shorter than the header get empty cells; longer ones are rejected.
 */
export function setTable(state: BoardState, table: Table): Result<BoardState> {
  const existing = state.tables.find((t) => t.id === table.id)
  if (!existing && allIds(state).includes(table.id)) {
    return { ok: false, error: `The id '${table.id}' is already used by another element. Choose another id for the table.` }
  }
  if (!existing && state.tables.length >= MAX_TABLES) {
    return { ok: false, error: `This lesson already has ${MAX_TABLES} tables. Delete one (board_delete) or reuse the id of one of them.` }
  }
  const n = table.columns.length
  const long = table.rows.findIndex((l) => l.length > n)
  if (long >= 0) return { ok: false, error: `Row ${long + 1} has ${table.rows[long].length} cells, but the header has ${n} columns.` }
  const lines = table.rows.map((l) => [...l, ...Array<string>(n - l.length).fill('')])
  const created: Table = { ...table, columns: [...table.columns], rows: lines }
  const tables = existing ? state.tables.map((t) => (t.id === table.id ? created : t)) : [...state.tables, created]
  return { ok: true, value: { ...state, tables } }
}
