import { MAX_NODES, type ImageAsset } from '../../../../shared/board.ts'
import { allIds, type BoardState, type Edge, type Node, type Result } from './lesson.ts'

const edgeKey = (l: { de: string; para: string }) => `${l.de}->${l.para}`

const isNoteId = (state: BoardState, id: string) => state.notas.some((n) => n.id === id)

/**
 * Adds nodes and edges. Repeated node ids are ignored.
 * Fails (changing nothing) if it goes over the limit or an edge names an id that does not exist.
 */
export function addDiagram(state: BoardState, nodes: readonly Node[], edges: readonly Edge[]): Result<BoardState> {
  const existing = new Set(state.nos.map((n) => n.id))
  const added: Node[] = []
  for (const n of nodes) {
    if (isNoteId(state, n.id)) {
      return { ok: false, error: `O id '${n.id}' já é usado por uma anotação. Escolha outro id para o nó.` }
    }
    if (existing.has(n.id)) continue
    existing.add(n.id)
    added.push(n)
  }

  const total = state.nos.length + added.length
  if (total > MAX_NODES) {
    return {
      ok: false,
      error:
        `O diagrama já tem ${state.nos.length} nós; esta chamada levaria a ${total} (limite ${MAX_NODES}). ` +
        'Resuma agrupando conceitos em menos nós, ou chame lousa_limpar e divida a explicação em duas partes.',
    }
  }

  for (const l of edges) {
    const missing = [l.de, l.para].filter((id) => !existing.has(id))
    if (missing.length) {
      return {
        ok: false,
        error:
          `Ligação '${l.de}'→'${l.para}': ${missing.map((id) => `o id '${id}'`).join(' e ')} não existe. ` +
          `Ids existentes: ${[...existing].join(', ') || '(nenhum)'}. Crie o nó antes (na mesma chamada ou numa anterior).`,
      }
    }
  }

  const seen = new Set(state.ligacoes.map(edgeKey))
  const newEdges = edges.filter((l) => {
    if (l.de === l.para || seen.has(edgeKey(l))) return false
    seen.add(edgeKey(l))
    return true
  })

  return { ok: true, value: { ...state, nos: [...state.nos, ...added], ligacoes: [...state.ligacoes, ...newEdges] } }
}

/** Adds an image as a diagram node (counts towards the limit of 12; can be linked by id). */
export function addImage(state: BoardState, id: string, caption: string, image: ImageAsset): Result<BoardState> {
  if (allIds(state).includes(id)) {
    return { ok: false, error: `O id '${id}' já está em uso na lousa. Escolha outro id para a imagem (ex.: '${id}_img').` }
  }
  return addDiagram(state, [{ id, rotulo: caption, tipo: 'imagem', imagem: image }], [])
}

/** Friendly error before downloading the image (avoids a useless download). */
export function checkRoomForImage(state: BoardState, id: string): Result<null> {
  if (allIds(state).includes(id)) return { ok: false, error: `O id '${id}' já está em uso na lousa. Escolha outro id para a imagem.` }
  if (state.nos.length >= MAX_NODES) {
    return {
      ok: false,
      error: `O diagrama já tem ${MAX_NODES} nós (limite, imagens contam). Resuma ou chame lousa_limpar e divida a aula.`,
    }
  }
  return { ok: true, value: null }
}
