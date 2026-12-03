import type { BoardStore } from '../../../application/board-store.ts'
import { findOverlaps, type Overlap } from '../../../domain/layout/overlaps.ts'

/** How long a tool waits for the page to render the change and report its real layout. */
const LAYOUT_WAIT_MS = 1500
/** At most this many overlaps are listed (the worst ones): enough to act, few tokens. */
const MAX_LISTED = 3

/** One line Claude reads after a change; empty when nothing overlaps. Portuguese on purpose: Claude reads it. */
export function formatOverlaps(overlaps: readonly Overlap[]): string {
  if (overlaps.length === 0) return ''
  const listed = overlaps
    .slice(0, MAX_LISTED)
    .map((o) => `'${o.a}' e '${o.b}' (${Math.round(o.ratio * 100)}%)`)
    .join('; ')
  const more = overlaps.length > MAX_LISTED ? ` e mais ${overlaps.length - MAX_LISTED}` : ''
  return `Atenção, sobreposição na lousa: ${listed}${more}. Mova um deles com board_edit (place, next_to ou below) ou apague o que sobrou.`
}

/**
 * After a change: waits (briefly) for the page's measurement of the new board and returns a warning
 * for elements that cover each other. Without an open page, returns '' immediately (nothing to measure).
 */
export async function layoutWarning(store: BoardStore, since: number, waitMs: number = LAYOUT_WAIT_MS): Promise<string> {
  const report = await store.nextLayout(since, waitMs)
  if (!report) return ''
  const text = formatOverlaps(findOverlaps(report.boxes))
  return text ? ` ${text}` : ''
}
