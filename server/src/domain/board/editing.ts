import { TEXT_SIZES, type ColorName, type TextSize } from '../../../../shared/board.ts'
import { allIds, type BoardState, type Node, type Note, type Position, type Result } from './lesson.ts'

export interface DeleteResult {
  readonly state: BoardState
  readonly apagados: readonly string[]
  readonly inexistentes: readonly string[]
  /** Edges removed together with the deleted nodes. */
  readonly ligacoesRemovidas: number
}

/** Deletes elements by id (nodes, images, notes). Deleting a node removes its edges. Never fails. */
export function deleteElements(state: BoardState, ids: readonly string[]): DeleteResult {
  const target = new Set(ids)
  const existing = new Set(allIds(state))
  const deleted = [...target].filter((id) => existing.has(id))
  const missing = [...target].filter((id) => !existing.has(id))
  const edges = state.ligacoes.filter((l) => !target.has(l.de) && !target.has(l.para))
  return {
    state: {
      ...state,
      nos: state.nos.filter((n) => !target.has(n.id)),
      notas: state.notas.filter((n) => !target.has(n.id)),
      correcoes: state.correcoes.filter((c) => !target.has(c.id)),
      vocabulario: state.vocabulario.filter((v) => !target.has(v.id)),
      tabelas: state.tabelas.filter((t) => !target.has(t.id)),
      ocultos: state.ocultos.filter((id) => !target.has(id)),
      ligacoes: edges,
      posicoes: Object.fromEntries(Object.entries(state.posicoes).filter(([id]) => !target.has(id))),
    },
    apagados: deleted,
    inexistentes: missing,
    ligacoesRemovidas: state.ligacoes.length - edges.length,
  }
}

export interface EditRequest {
  readonly texto?: string
  readonly tamanho?: TextSize
  readonly cor?: ColorName
  /** Note: goes one size step up or down (pequeno → medio → grande → titulo). */
  readonly ajuste?: 'aumentar' | 'diminuir'
  /** New position (already resolved in page coordinates); null = back to the automatic layout. */
  readonly posicao?: Position | null
}

/** Sets or clears (null) an element's fixed position. Pure function. */
function setPosition(state: BoardState, id: string, position: Position | null): BoardState {
  if (position === null) {
    const { [id]: _removida, ...restantes } = state.posicoes
    return { ...state, posicoes: restantes }
  }
  return { ...state, posicoes: { ...state.posicoes, [id]: { x: position.x, y: position.y } } }
}

/** One step up or down, never past the ends of the size scale. */
function stepTextSize(current: TextSize, adjust: 'aumentar' | 'diminuir'): TextSize {
  const i = TEXT_SIZES.indexOf(current)
  const j = adjust === 'aumentar' ? i + 1 : i - 1
  return TEXT_SIZES[Math.min(TEXT_SIZES.length - 1, Math.max(0, j))]
}

export interface EditResult {
  readonly state: BoardState
  readonly alterado: 'no' | 'imagem' | 'nota'
  readonly avisos: readonly string[]
}

const LABEL_MAX = 40
const CAPTION_MAX = 80
const words = (s: string) => s.trim().split(/\s+/).length

/** Edits an element (content and/or position). Fails if the id does not exist or the text does not fit. */
export function editElement(state: BoardState, id: string, ed: EditRequest): Result<EditResult> {
  if (ed.posicao === undefined) return editContent(state, id, ed)
  if (!allIds(state).includes(id)) return unknownIdError(state, id)
  const positionOnly = ed.texto === undefined && ed.tamanho === undefined && ed.cor === undefined && ed.ajuste === undefined
  if (positionOnly) return { ok: true, value: { state: setPosition(state, id, ed.posicao), alterado: elementKind(state, id), avisos: [] } }
  const r = editContent(state, id, ed)
  if (!r.ok) return r
  return { ok: true, value: { ...r.value, state: setPosition(r.value.state, id, ed.posicao) } }
}

const elementKind = (state: BoardState, id: string): EditResult['alterado'] => {
  const node = state.nos.find((n) => n.id === id)
  if (node) return node.imagem ? 'imagem' : 'no'
  return 'nota'
}

const unknownIdError = (state: BoardState, id: string): Result<EditResult> => ({
  ok: false,
  error: `O id '${id}' não está na lousa. Ids existentes: ${allIds(state).join(', ') || '(nenhum)'}.`,
})

function editContent(state: BoardState, id: string, ed: EditRequest): Result<EditResult> {
  if (ed.texto === undefined && ed.tamanho === undefined && ed.cor === undefined && ed.ajuste === undefined) {
    return { ok: false, error: 'Informe ao menos um de: texto, tamanho, cor, ajuste (aumentar/diminuir).' }
  }
  const node = state.nos.find((n) => n.id === id)
  if (node) return editNode(state, node, ed)
  const note = state.notas.find((n) => n.id === id)
  if (note) {
    const size = ed.tamanho ?? (ed.ajuste ? stepTextSize(note.tamanho, ed.ajuste) : undefined)
    const created: Note = {
      ...note,
      ...(ed.texto !== undefined ? { texto: ed.texto } : {}),
      ...(size ? { tamanho: size } : {}),
      ...(ed.cor ? { cor: ed.cor } : {}),
    }
    return {
      ok: true,
      value: { state: { ...state, notas: state.notas.map((n) => (n.id === id ? created : n)) }, alterado: 'nota', avisos: [] },
    }
  }
  return { ok: false, error: `O id '${id}' não está na lousa. Ids existentes: ${allIds(state).join(', ') || '(nenhum)'}.` }
}

function editNode(state: BoardState, node: Node, ed: EditRequest): Result<EditResult> {
  const image = !!node.imagem
  const warnings: string[] = []
  if (ed.tamanho || ed.ajuste)
    warnings.push(image ? 'O tamanho de imagens é fixo; tamanho ignorado.' : 'Nós têm tamanho automático; tamanho ignorado.')
  if (image && ed.cor) warnings.push('Imagens não têm cor; cor ignorada.')
  if (ed.texto !== undefined) {
    const max = image ? CAPTION_MAX : LABEL_MAX
    if (ed.texto.length > max)
      return { ok: false, error: `Texto longo demais para ${image ? 'a legenda' : 'o rótulo do nó'} (máx. ${max} caracteres).` }
    if (!image && words(ed.texto) > 4) return { ok: false, error: 'Rótulo de nó com no máximo 4 palavras.' }
  }
  const updated: Node = { ...node, ...(ed.texto !== undefined ? { rotulo: ed.texto } : {}), ...(ed.cor && !image ? { cor: ed.cor } : {}) }
  return {
    ok: true,
    value: {
      state: { ...state, nos: state.nos.map((n) => (n.id === node.id ? updated : n)) },
      alterado: image ? 'imagem' : 'no',
      avisos: warnings,
    },
  }
}
