import type { Editor, TLShapeId } from 'tldraw'
import type { BoardView, LayoutMsg } from '../../../shared/board.ts'

/** Wait after the last render: lets the move animation (300 ms) finish so boxes are the final ones. */
const LAYOUT_REPORT_DELAY_MS = 450

type Box = LayoutMsg['boxes'][number]

/** Every lesson element that takes room on the board (edges and the title do not cover anything). */
function elementIds(board: BoardView): string[] {
  return [
    ...board.nodes.map((n) => n.id),
    ...board.notes.map((n) => n.id),
    ...board.tables.map((t) => t.id),
    ...board.corrections.map((c) => c.id),
    ...board.vocabulary.map((v) => v.id),
  ]
}

/**
 * Real box of each element: the union of its shapes (an image + its caption, a correction's
 * three lines, a table's cells). Elements with no shape on the page are skipped.
 */
export function measureBoard(editor: Editor, board: BoardView, shapeIdsFor: (id: string) => TLShapeId[]): Box[] {
  return elementIds(board).flatMap((id) => {
    const bounds = shapeIdsFor(id)
      .map((sid) => editor.getShapePageBounds(sid))
      .filter((b): b is NonNullable<typeof b> => !!b)
    if (bounds.length === 0) return []
    const minX = Math.min(...bounds.map((b) => b.minX))
    const minY = Math.min(...bounds.map((b) => b.minY))
    const maxX = Math.max(...bounds.map((b) => b.maxX))
    const maxY = Math.max(...bounds.map((b) => b.maxY))
    return [{ id, x: minX, y: minY, w: maxX - minX, h: maxY - minY }]
  })
}

/**
 * Debounced reporter: every render reschedules it, so only the settled board is measured and sent.
 * Returns schedule() and cancel().
 */
export function layoutReporter(measure: () => LayoutMsg | null, send: (msg: LayoutMsg) => void, delayMs = LAYOUT_REPORT_DELAY_MS) {
  let timer: ReturnType<typeof setTimeout> | undefined
  return {
    schedule(): void {
      clearTimeout(timer)
      timer = setTimeout(() => {
        const msg = measure()
        if (msg) send(msg)
      }, delayMs)
    },
    cancel(): void {
      clearTimeout(timer)
    },
  }
}
