import { MAX_NODES, type ImageAsset } from '../../../../shared/board.ts'
import { allIds, type BoardState, type Edge, type Node, type Result } from './lesson.ts'

const edgeKey = (l: { from: string; to: string }) => `${l.from}->${l.to}`

const isNoteId = (state: BoardState, id: string) => state.notes.some((n) => n.id === id)

/**
 * Adds nodes and edges. Repeated node ids are ignored.
 * Fails (changing nothing) if it goes over the limit or an edge names an id that does not exist.
 */
export function addDiagram(state: BoardState, nodes: readonly Node[], edges: readonly Edge[]): Result<BoardState> {
  const existing = new Set(state.nodes.map((n) => n.id))
  const added: Node[] = []
  for (const n of nodes) {
    if (isNoteId(state, n.id)) {
      return { ok: false, error: `O id '${n.id}' já é usado por uma anotação. Escolha outro id para o nó.` }
    }
    if (existing.has(n.id)) continue
    existing.add(n.id)
    added.push(n)
  }

  const total = state.nodes.length + added.length
  if (total > MAX_NODES) {
    return {
      ok: false,
      error:
        `O diagrama já tem ${state.nodes.length} nós; esta chamada levaria a ${total} (limite ${MAX_NODES}). ` +
        'Resuma agrupando conceitos em menos nós, ou chame board_clear e divida a explicação em duas partes.',
    }
  }

  for (const l of edges) {
    const missing = [l.from, l.to].filter((id) => !existing.has(id))
    if (missing.length) {
      return {
        ok: false,
        error:
          `Ligação '${l.from}'→'${l.to}': ${missing.map((id) => `o id '${id}'`).join(' e ')} não existe. ` +
          `Ids existentes: ${[...existing].join(', ') || '(nenhum)'}. Crie o nó antes (na mesma chamada ou numa anterior).`,
      }
    }
  }

  const seen = new Set(state.edges.map(edgeKey))
  const newEdges = edges.filter((l) => {
    if (l.from === l.to || seen.has(edgeKey(l))) return false
    seen.add(edgeKey(l))
    return true
  })

  return { ok: true, value: { ...state, nodes: [...state.nodes, ...added], edges: [...state.edges, ...newEdges] } }
}

/** Adds an image as a diagram node (counts towards the limit of 12; can be linked by id). */
export function addImage(state: BoardState, id: string, caption: string, image: ImageAsset): Result<BoardState> {
  if (allIds(state).includes(id)) {
    return { ok: false, error: `O id '${id}' já está em uso na lousa. Escolha outro id para a imagem (ex.: '${id}_img').` }
  }
  return addDiagram(state, [{ id, label: caption, kind: 'image', image: image }], [])
}

/** Friendly error before downloading the image (avoids a useless download). */
export function checkRoomForImage(state: BoardState, id: string): Result<null> {
  if (allIds(state).includes(id)) return { ok: false, error: `O id '${id}' já está em uso na lousa. Escolha outro id para a imagem.` }
  if (state.nodes.length >= MAX_NODES) {
    return {
      ok: false,
      error: `O diagrama já tem ${MAX_NODES} nós (limite, imagens contam). Resuma ou chame board_clear e divida a aula.`,
    }
  }
  return { ok: true, value: null }
}
