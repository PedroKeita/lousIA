import type {
  ColorName,
  Correction,
  NoteStyle,
  ImageAsset,
  Markup,
  Table,
  TextSize,
  NodeType,
  ViewNodeType,
  Vocabulary,
} from '../../../../shared/board.ts'

/** Semantic board state (no positions). Immutable: every operation returns a new state. */
export interface Node {
  readonly id: string
  /** For images, this is the caption. */
  readonly label: string
  readonly kind: NodeType | ViewNodeType
  /** Present when the node is an image (already validated and cached). */
  readonly image?: ImageAsset
  /** Colour chosen with board_edit (otherwise, the type's colour). */
  readonly color?: ColorName
}
export interface Edge {
  readonly from: string
  readonly to: string
  readonly label?: string
}
export interface Note {
  readonly id: string
  readonly text: string
  readonly style: NoteStyle
  readonly size: TextSize
  readonly color?: ColorName
}
export interface BoardState {
  readonly lessonId: string
  readonly title: string | null
  readonly nodes: readonly Node[]
  readonly edges: readonly Edge[]
  readonly notes: readonly Note[]
  /** Languages mode: the lesson's corrected sentences and vocabulary (they become flashcards). */
  readonly corrections: readonly Correction[]
  readonly vocabulary: readonly Vocabulary[]
  /** Exam mode: hidden ids (the layout stays the same; the page shows "?"). */
  readonly hidden: readonly string[]
  /** What the user drew by hand (outside the automatic layout). */
  readonly markups: readonly Markup[]
  /** Positions Claude chose (board_edit with lugar/ao_lado_de/abaixo_de), in page coordinates. Fixed: the automatic layout does not move them. */
  readonly positions: Readonly<Record<string, Position>>
  /** Real tables (grid), e.g. comparisons. */
  readonly tables: readonly Table[]
}

export interface Position {
  readonly x: number
  readonly y: number
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string }

export const EMPTY_BOARD: BoardState = {
  lessonId: '0',
  title: null,
  nodes: [],
  edges: [],
  notes: [],
  corrections: [],
  vocabulary: [],
  hidden: [],
  markups: [],
  positions: {},
  tables: [],
}

export function clearBoard(state: BoardState, title: string): BoardState {
  return { ...EMPTY_BOARD, lessonId: String(Number(state.lessonId) + 1), title }
}

/** Every id on the board (nodes, images and notes) in a single space: no id repeats across types. */
export function allIds(state: BoardState): string[] {
  return [
    ...state.nodes.map((n) => n.id),
    ...state.notes.map((n) => n.id),
    ...state.corrections.map((c) => c.id),
    ...state.vocabulary.map((v) => v.id),
    ...state.tables.map((t) => t.id),
  ]
}

/** Ids present in `after` that were not in `before` (so responses can list what was created). */
export function createdIds(before: BoardState, after: BoardState): string[] {
  if (before.lessonId !== after.lessonId) return allIds(after)
  const old = new Set(allIds(before))
  return allIds(after).filter((id) => !old.has(id))
}

/** Next free id in the form <prefix>_N. */
export function nextId(state: BoardState, prefix: string, n: number): string {
  const used = new Set(allIds(state))
  while (used.has(`${prefix}_${n}`)) n++
  return `${prefix}_${n}`
}

export function ensureIdFree(state: BoardState, id: string | undefined): Result<null> {
  if (id && allIds(state).includes(id))
    return { ok: false, error: `The id '${id}' is already on the board. Choose another id, or leave it out to get one.` }
  return { ok: true, value: null }
}
