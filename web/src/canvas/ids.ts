/**
 * Ids of the Excalidraw elements the board draws. Every one starts with `board_` (user drawings never do),
 * and they are derived from the lesson element, so the page can tell what the user changed.
 */
const PREFIX = 'board_'
/** Temporary highlight elements: drawn by the page only, never part of the lesson nor a user markup. */
export const TMP_PREFIX = `${PREFIX}tmp_`

export const nodeId = (id: string) => `${PREFIX}node_${id}`
export const captionId = (id: string) => `${PREFIX}caption_${id}`
/** "?" card over a hidden image in exam mode. */
export const examCardId = (id: string) => `${PREFIX}exam_${id}`
export const edgeId = (from: string, to: string) => `${PREFIX}edge_${from}__${to}`
export const noteId = (id: string) => `${PREFIX}note_${id}`
export const vocabId = (id: string) => `${PREFIX}vocab_${id}`
/** A correction is up to 3 texts: ~e (wrong), ~c (right), ~x (explanation), plus ~s (the line striking the wrong one). */
export const correctionId = (id: string, part: 'e' | 'c' | 'x' | 's') => `${PREFIX}correction_${id}~${part}`
/** One rectangle per cell: `~<row>x<column>` (row 0 = header); the title is `~t`. */
export const tableCellId = (table: string, row: number, column: number) => `${PREFIX}table_${table}~${row}x${column}`
export const tableTitleId = (table: string) => `${PREFIX}table_${table}~t`
/** The text bound inside a container (node label, cell text…). */
export const labelId = (containerId: string) => `${containerId}~label`

export const TITLE_ID = `${PREFIX}title`
export const NOTES_HEADER_ID = `${PREFIX}notes_header`
export const CORRECTIONS_HEADER_ID = `${PREFIX}corrections_header`

export const isBoardId = (id: string) => id.startsWith(PREFIX)
export const isTemporaryId = (id: string) => id.startsWith(TMP_PREFIX)

const ELEMENT_RE = /^board_(node|note|caption|vocab|correction|exam|table)_([a-z0-9_]+?)(?:~[a-z0-9]+)*$/

/** Board element id (node, note, table…) of an Excalidraw element, or null (edges, title, headers, temporary). */
export function elementOfId(id: string): { kind: string; element: string } | null {
  const m = ELEMENT_RE.exec(id)
  return m ? { kind: m[1], element: m[2] } : null
}
