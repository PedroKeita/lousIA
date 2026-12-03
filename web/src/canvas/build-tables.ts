import type { ColorName, TableView } from '../../../shared/board.ts'
import { tableCellId, tableTitleId } from './ids.ts'
import { COLOR_HEX, FILL_HEX, FONT, FONT_PX, QUESTION, TRANSPARENT } from './palette.ts'
import { BASE, textBox, type Skeleton } from './skeleton.ts'

/** Height of the title above the grid (the server reserves the same space: TABLE_TITLE_H). */
export const TABLE_TITLE_H = 44

interface CellStyle {
  color: ColorName
  fill: 'solid' | 'semi' | 'none'
}

/** Filled header; first column (row labels) lightly highlighted; the rest only bordered. */
function cellStyle(line: number, column: number, firstColumnIsLabels: boolean): CellStyle {
  if (line === 0) return { color: 'light-violet', fill: 'solid' }
  if (column === 0 && firstColumnIsLabels) return { color: 'violet', fill: 'semi' }
  return { color: 'grey', fill: 'none' }
}

/** If the 1st column header is empty (e.g. ['', 'A', 'B']), the 1st column holds row labels. */
const hasRowLabelColumn = (t: Pick<TableView, 'columns'>): boolean => t.columns[0].trim() === ''

const background = (s: CellStyle) => (s.fill === 'none' ? TRANSPARENT : s.fill === 'solid' ? COLOR_HEX[s.color] : FILL_HEX[s.color])

/** A table is a grid of rectangles with the text in the middle; the server already measured every cell. */
export function buildTables(tables: readonly TableView[], hidden: ReadonlySet<string>): Skeleton[] {
  return tables.flatMap((t) => {
    const out: Skeleton[] = []
    const width = t.widths.reduce((a, b) => a + b, 0)
    if (t.title) {
      out.push(
        textBox(tableTitleId(t.id), { x: t.x, y: t.y - TABLE_TITLE_H, w: width, h: TABLE_TITLE_H }, t.title, {
          color: 'violet',
          font: 'draw',
          size: 'm',
        }),
      )
    }
    const labels = hasRowLabelColumn(t)
    let y = t.y
    ;[t.columns, ...t.rows].forEach((row, l) => {
      let x = t.x
      row.forEach((text, c) => {
        const style = cellStyle(l, c, labels)
        out.push({
          ...BASE,
          type: 'rectangle',
          id: tableCellId(t.id, l, c),
          x,
          y,
          width: t.widths[c],
          height: t.heights[l],
          strokeColor: COLOR_HEX[style.color === 'light-violet' ? 'violet' : style.color],
          backgroundColor: background(style),
          fillStyle: 'solid',
          roughness: 0,
          strokeWidth: 1,
          label: {
            text: hidden.has(t.id) && l > 0 ? QUESTION : text,
            fontSize: FONT_PX.s,
            fontFamily: FONT.draw,
            strokeColor: COLOR_HEX.black,
          },
        } as Skeleton)
        x += t.widths[c]
      })
      y += t.heights[l]
    })
    return out
  })
}
