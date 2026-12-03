import { createShapeId, toRichText, type Editor, type TLShapeId } from 'tldraw'
import type { ColorName, TableView } from '../../../shared/board.ts'

const PREFIX = 'lousa_tab_'
/** Height of the title above the grid (the server reserves the same space: TABLE_TITLE_H). */
const TITLE_H = 44
const QUESTION = '?'

/** One shape per cell: `lousa_tab_<id>~<row>x<column>` (row 0 = header); title: `~t`. */
const cellShapeId = (table: string, line: number, column: number): TLShapeId => createShapeId(`${PREFIX}${table}~${line}x${column}`)
const titleShapeId = (table: string): TLShapeId => createShapeId(`${PREFIX}${table}~t`)

interface CellStyle {
  color: ColorName
  fill: 'solid' | 'semi' | 'none'
}

/** Filled header; first column (row labels) lightly highlighted; the rest only bordered. */
export function cellStyle(line: number, column: number, firstColumnIsLabels: boolean): CellStyle {
  if (line === 0) return { color: 'light-violet', fill: 'solid' }
  if (column === 0 && firstColumnIsLabels) return { color: 'violet', fill: 'semi' }
  return { color: 'grey', fill: 'none' }
}

/** If the 1st column header is empty (e.g. ['', 'A', 'B']), the 1st column holds row labels. */
export const hasRowLabelColumn = (t: Pick<TableView, 'colunas'>): boolean => t.colunas[0].trim() === ''

/**
 * Draws the tables as a grid of rectangles with the text in the middle. Only renders: the server already
 * measured widths and heights. Creates what is missing, updates what changed and deletes tables that went away.
 */
export function renderTables(editor: Editor, tables: readonly TableView[], hiddenIds: ReadonlySet<string>): void {
  const wanted = new Set<TLShapeId>()
  for (const t of tables) {
    const hidden = hiddenIds.has(t.id)
    if (t.titulo) {
      const id = titleShapeId(t.id)
      wanted.add(id)
      upsertTitle(
        editor,
        id,
        t.x,
        t.y - TITLE_H,
        t.titulo,
        t.larguras.reduce((a, b) => a + b, 0),
      )
    }
    const grid = [t.colunas, ...t.linhas]
    const labels = hasRowLabelColumn(t)
    let y = t.y
    grid.forEach((line, l) => {
      let x = t.x
      line.forEach((text, c) => {
        const id = cellShapeId(t.id, l, c)
        wanted.add(id)
        const content = hidden && l > 0 ? QUESTION : text
        upsertCell(editor, id, { x, y, w: t.larguras[c], h: t.alturas[l] }, content, cellStyle(l, c, labels))
        x += t.larguras[c]
      })
      y += t.alturas[l]
    })
  }
  const leftover = [...editor.getCurrentPageShapeIds()].filter((id) => id.startsWith(`shape:${PREFIX}`) && !wanted.has(id))
  if (leftover.length) editor.deleteShapes(leftover)
}

function upsertCell(
  editor: Editor,
  id: TLShapeId,
  box: { x: number; y: number; w: number; h: number },
  text: string,
  style: CellStyle,
): void {
  const props = {
    geo: 'rectangle' as const,
    w: box.w,
    h: box.h,
    color: style.color,
    fill: style.fill,
    dash: 'solid' as const,
    size: 's' as const,
    font: 'draw' as const,
    align: 'middle' as const,
    verticalAlign: 'middle' as const,
    richText: toRichText(text),
  }
  const existing = editor.getShape(id)
  if (!existing) {
    editor.createShape({ id, type: 'geo', x: box.x, y: box.y, props })
    return
  }
  editor.updateShape({ id, type: 'geo', x: box.x, y: box.y, props })
}

function upsertTitle(editor: Editor, id: TLShapeId, x: number, y: number, text: string, w: number): void {
  const props = { richText: toRichText(text), color: 'violet' as const, font: 'draw' as const, size: 'm' as const, autoSize: false, w }
  if (!editor.getShape(id)) editor.createShape({ id, type: 'text', x, y, props })
  else editor.updateShape({ id, type: 'text', x, y, props })
}
