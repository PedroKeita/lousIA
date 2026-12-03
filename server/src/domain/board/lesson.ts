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
  readonly rotulo: string
  readonly tipo: NodeType | ViewNodeType
  /** Present when the node is an image (already validated and cached). */
  readonly imagem?: ImageAsset
  /** Colour chosen with lousa_editar (otherwise, the type's colour). */
  readonly cor?: ColorName
}
export interface Edge {
  readonly de: string
  readonly para: string
  readonly rotulo?: string
}
export interface Note {
  readonly id: string
  readonly texto: string
  readonly estilo: NoteStyle
  readonly tamanho: TextSize
  readonly cor?: ColorName
}
export interface BoardState {
  readonly aulaId: string
  readonly titulo: string | null
  readonly nos: readonly Node[]
  readonly ligacoes: readonly Edge[]
  readonly notas: readonly Note[]
  /** Languages mode: the lesson's corrected sentences and vocabulary (they become flashcards). */
  readonly correcoes: readonly Correction[]
  readonly vocabulario: readonly Vocabulary[]
  /** Exam mode: hidden ids (the layout stays the same; the page shows "?"). */
  readonly ocultos: readonly string[]
  /** What the user drew by hand (outside the automatic layout). */
  readonly marcacoes: readonly Markup[]
  /** Positions Claude chose (lousa_editar with lugar/ao_lado_de/abaixo_de), in page coordinates. Fixed: the automatic layout does not move them. */
  readonly posicoes: Readonly<Record<string, Position>>
  /** Real tables (grid), e.g. comparisons. */
  readonly tabelas: readonly Table[]
}

export interface Position {
  readonly x: number
  readonly y: number
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string }

export const EMPTY_BOARD: BoardState = {
  aulaId: '0',
  titulo: null,
  nos: [],
  ligacoes: [],
  notas: [],
  correcoes: [],
  vocabulario: [],
  ocultos: [],
  marcacoes: [],
  posicoes: {},
  tabelas: [],
}

export function clearBoard(state: BoardState, title: string): BoardState {
  return { ...EMPTY_BOARD, aulaId: String(Number(state.aulaId) + 1), titulo: title }
}

/** Every id on the board (nodes, images and notes) in a single space: no id repeats across types. */
export function allIds(state: BoardState): string[] {
  return [
    ...state.nos.map((n) => n.id),
    ...state.notas.map((n) => n.id),
    ...state.correcoes.map((c) => c.id),
    ...state.vocabulario.map((v) => v.id),
    ...state.tabelas.map((t) => t.id),
  ]
}

/** Ids present in `after` that were not in `before` (so responses can list what was created). */
export function createdIds(before: BoardState, after: BoardState): string[] {
  if (before.aulaId !== after.aulaId) return allIds(after)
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
    return { ok: false, error: `O id '${id}' já está em uso na lousa. Escolha outro id ou omita para gerar um.` }
  return { ok: true, value: null }
}
