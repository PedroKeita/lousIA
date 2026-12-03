import { TEXT_SIZES, type ColorName, type TextSize } from '../../../../shared/board.ts'
import { allIds, type BoardState, type Node, type Note, type Position, type Result } from './lesson.ts'

export interface DeleteResult {
  readonly state: BoardState
  readonly deleted: readonly string[]
  readonly missing: readonly string[]
  /** Edges removed together with the deleted nodes. */
  readonly removedEdges: number
}

/** Deletes elements by id (nodes, images, notes). Deleting a node removes its edges. Never fails. */
export function deleteElements(state: BoardState, ids: readonly string[]): DeleteResult {
  const target = new Set(ids)
  const existing = new Set(allIds(state))
  const deleted = [...target].filter((id) => existing.has(id))
  const missing = [...target].filter((id) => !existing.has(id))
  const edges = state.edges.filter((l) => !target.has(l.from) && !target.has(l.to))
  return {
    state: {
      ...state,
      nodes: state.nodes.filter((n) => !target.has(n.id)),
      notes: state.notes.filter((n) => !target.has(n.id)),
      corrections: state.corrections.filter((c) => !target.has(c.id)),
      vocabulary: state.vocabulary.filter((v) => !target.has(v.id)),
      tables: state.tables.filter((t) => !target.has(t.id)),
      hidden: state.hidden.filter((id) => !target.has(id)),
      edges,
      positions: Object.fromEntries(Object.entries(state.positions).filter(([id]) => !target.has(id))),
    },
    deleted,
    missing,
    removedEdges: state.edges.length - edges.length,
  }
}

export interface EditRequest {
  readonly text?: string
  readonly size?: TextSize
  readonly color?: ColorName
  /** Note: goes one size step up or down (pequeno → medio → grande → titulo). */
  readonly adjust?: 'increase' | 'decrease'
  /** New position (already resolved in page coordinates); null = back to the automatic layout. */
  readonly position?: Position | null
}

/** Sets or clears (null) an element's fixed position. Pure function. */
function setPosition(state: BoardState, id: string, position: Position | null): BoardState {
  if (position === null) {
    const { [id]: _removed, ...remaining } = state.positions
    return { ...state, positions: remaining }
  }
  return { ...state, positions: { ...state.positions, [id]: { x: position.x, y: position.y } } }
}

/** One step up or down, never past the ends of the size scale. */
function stepTextSize(current: TextSize, adjust: 'increase' | 'decrease'): TextSize {
  const i = TEXT_SIZES.indexOf(current)
  const j = adjust === 'increase' ? i + 1 : i - 1
  return TEXT_SIZES[Math.min(TEXT_SIZES.length - 1, Math.max(0, j))]
}

export interface EditResult {
  readonly state: BoardState
  readonly changed: 'node' | 'image' | 'note'
  readonly warnings: readonly string[]
}

const LABEL_MAX = 40
const CAPTION_MAX = 80
const words = (s: string) => s.trim().split(/\s+/).length

/** Edits an element (content and/or position). Fails if the id does not exist or the text does not fit. */
export function editElement(state: BoardState, id: string, ed: EditRequest): Result<EditResult> {
  if (ed.position === undefined) return editContent(state, id, ed)
  if (!allIds(state).includes(id)) return unknownIdError(state, id)
  const positionOnly = ed.text === undefined && ed.size === undefined && ed.color === undefined && ed.adjust === undefined
  if (positionOnly)
    return { ok: true, value: { state: setPosition(state, id, ed.position), changed: elementKind(state, id), warnings: [] } }
  const r = editContent(state, id, ed)
  if (!r.ok) return r
  return { ok: true, value: { ...r.value, state: setPosition(r.value.state, id, ed.position) } }
}

const elementKind = (state: BoardState, id: string): EditResult['changed'] => {
  const node = state.nodes.find((n) => n.id === id)
  if (node) return node.image ? 'image' : 'node'
  return 'note'
}

const unknownIdError = (state: BoardState, id: string): Result<EditResult> => ({
  ok: false,
  error: `O id '${id}' não está na lousa. Ids existentes: ${allIds(state).join(', ') || '(nenhum)'}.`,
})

function editContent(state: BoardState, id: string, ed: EditRequest): Result<EditResult> {
  if (ed.text === undefined && ed.size === undefined && ed.color === undefined && ed.adjust === undefined) {
    return { ok: false, error: 'Informe ao menos um de: text, size, color, adjust (increase/decrease).' }
  }
  const node = state.nodes.find((n) => n.id === id)
  if (node) return editNode(state, node, ed)
  const note = state.notes.find((n) => n.id === id)
  if (note) {
    const size = ed.size ?? (ed.adjust ? stepTextSize(note.size, ed.adjust) : undefined)
    const created: Note = {
      ...note,
      ...(ed.text !== undefined ? { text: ed.text } : {}),
      ...(size ? { size } : {}),
      ...(ed.color ? { color: ed.color } : {}),
    }
    return {
      ok: true,
      value: { state: { ...state, notes: state.notes.map((n) => (n.id === id ? created : n)) }, changed: 'note', warnings: [] },
    }
  }
  return { ok: false, error: `O id '${id}' não está na lousa. Ids existentes: ${allIds(state).join(', ') || '(nenhum)'}.` }
}

function editNode(state: BoardState, node: Node, ed: EditRequest): Result<EditResult> {
  const image = !!node.image
  const warnings: string[] = []
  if (ed.size || ed.adjust)
    warnings.push(image ? 'O tamanho de imagens é fixo; tamanho ignorado.' : 'Nós têm tamanho automático; tamanho ignorado.')
  if (image && ed.color) warnings.push('Imagens não têm cor; cor ignorada.')
  if (ed.text !== undefined) {
    const max = image ? CAPTION_MAX : LABEL_MAX
    if (ed.text.length > max)
      return { ok: false, error: `Texto longo demais para ${image ? 'a legenda' : 'o rótulo do nó'} (máx. ${max} caracteres).` }
    if (!image && words(ed.text) > 4) return { ok: false, error: 'Rótulo de nó com no máximo 4 palavras.' }
  }
  const updated: Node = {
    ...node,
    ...(ed.text !== undefined ? { label: ed.text } : {}),
    ...(ed.color && !image ? { color: ed.color } : {}),
  }
  return {
    ok: true,
    value: {
      state: { ...state, nodes: state.nodes.map((n) => (n.id === node.id ? updated : n)) },
      changed: image ? 'image' : 'node',
      warnings,
    },
  }
}

/** A position (and, for images, a size) the user set by hand on the page. */
export interface UserMove {
  readonly id: string
  readonly x: number
  readonly y: number
  readonly w?: number
  readonly h?: number
}

const MIN_IMAGE_SIDE = 40
const MAX_IMAGE_SIDE = 1600
const clampSide = (v: number) => Math.round(Math.min(MAX_IMAGE_SIDE, Math.max(MIN_IMAGE_SIDE, v)))

/**
 * Keeps what the user moved or resized by hand. Unknown ids are ignored (already deleted);
 * a size only applies to images (nodes and texts keep their automatic size). Pure function.
 */
export function moveElements(state: BoardState, moves: readonly UserMove[]): BoardState {
  const existing = new Set(allIds(state))
  const valid = moves.filter((m) => existing.has(m.id))
  if (valid.length === 0) return state
  const sizes = new Map(valid.filter((m) => m.w !== undefined && m.h !== undefined).map((m) => [m.id, m]))
  const positions = { ...state.positions, ...Object.fromEntries(valid.map((m) => [m.id, { x: m.x, y: m.y }])) }
  const nodes = state.nodes.map((n) => {
    const size = sizes.get(n.id)
    return n.image && size ? { ...n, image: { ...n.image, w: clampSide(size.w!), h: clampSide(size.h!) } } : n
  })
  return { ...state, nodes, positions }
}
