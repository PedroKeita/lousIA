import type { Table, TableView } from '../../../../shared/board.ts'

/** Approximate measures of tldraw's "draw" font at size "s" (the page draws each cell with these boxes). */
const LETTER_W = 9
const PADDING_X = 32
const LINE_H = 26
const PADDING_Y = 22
const COLUMN_MIN = 140
const COLUMN_MAX = 300
/** Space reserved for the title above the grid. */
export const TABLE_TITLE_H = 44
/** Vertical space between tables (and between the diagram and the first table). */
export const TABLE_GAP = 48

const lineCount = (text: string, width: number): number => {
  const perLine = Math.max(1, Math.floor((width - PADDING_X) / LETTER_W))
  return Math.max(1, ...text.split('\n').map((p) => Math.ceil(p.length / perLine) || 1))
}

/** Widths per column (from the longest text, capped) and heights per row (header = row 0, from the tallest cell). */
export function measureTable(t: Table): { larguras: number[]; alturas: number[]; w: number; h: number } {
  const grid = [t.colunas, ...t.linhas]
  const widths = t.colunas.map((_, c) => {
    const largest = Math.max(...grid.map((line) => Math.max(0, ...(line[c] ?? '').split('\n').map((p) => p.length))))
    return Math.min(COLUMN_MAX, Math.max(COLUMN_MIN, largest * LETTER_W + PADDING_X))
  })
  const heights = grid.map((line) => Math.max(...line.map((text, c) => lineCount(text, widths[c]))) * LINE_H + PADDING_Y)
  const title = t.titulo ? TABLE_TITLE_H : 0
  return { larguras: widths, alturas: heights, w: widths.reduce((a, b) => a + b, 0), h: title + heights.reduce((a, b) => a + b, 0) }
}

/**
 * Stacks the tables from `origin` (one below the other). A fixed position (lousa_editar) wins.
 * Returns the positioned tables and the size of the automatic block (so the diagram area grows).
 */
export function positionTables(
  tables: readonly Table[],
  source: { x: number; y: number },
  fixed: Readonly<Record<string, { x: number; y: number }>>,
): { tabelas: TableView[]; bloco: { w: number; h: number } } {
  let y = source.y
  let w = 0
  const positioned = tables.map((t) => {
    const m = measureTable(t)
    const pinned = fixed[t.id]
    const top = pinned ?? { x: source.x, y }
    if (!pinned) {
      y += m.h + TABLE_GAP
      w = Math.max(w, m.w)
    }
    // a fixed position is already the grid's corner (the resolver measures the grid without the title)
    const gridY = pinned ? pinned.y : top.y + (t.titulo ? TABLE_TITLE_H : 0)
    return { ...t, x: top.x, y: gridY, larguras: m.larguras, alturas: m.alturas }
  })
  const h = y > source.y ? y - source.y - TABLE_GAP : 0
  return { tabelas: positioned, bloco: { w, h } }
}
