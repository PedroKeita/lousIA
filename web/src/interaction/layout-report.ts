import type { BoardView, LayoutMsg } from '../../../shared/board.ts'
import { elementOfId } from '../canvas/ids.ts'
import { elementBox, type SceneElement } from '../canvas/scene-diff.ts'
import { unionBox } from './highlight.ts'

/** Wait after the last render, so text re-measuring (fonts) has settled. */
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

/** Boxes of the scene elements of each lesson element (an image + caption, a table's cells…). */
export function boxesByElement(scene: readonly SceneElement[]): Map<string, ReturnType<typeof elementBox>[]> {
  const byElement = new Map<string, ReturnType<typeof elementBox>[]>()
  for (const e of scene) {
    const owner = e.isDeleted ? null : elementOfId(e.id)
    // exam cards sit exactly on their image: no need to count them twice
    if (!owner || owner.kind === 'exam') continue
    byElement.set(owner.element, [...(byElement.get(owner.element) ?? []), elementBox(e)])
  }
  return byElement
}

/** Real box of each lesson element: the union of its parts. Elements with nothing on the page are skipped. */
export function measureBoard(scene: readonly SceneElement[], board: BoardView): Box[] {
  const byElement = boxesByElement(scene)
  return elementIds(board).flatMap((id) => {
    const box = unionBox(byElement.get(id) ?? [])
    return box ? [{ id, ...box }] : []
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
