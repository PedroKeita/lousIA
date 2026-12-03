import type { BoardView, Command, Markup } from '../../../shared/board.ts'
import { layoutDiagram, edgeKey, type Direction } from '../domain/layout/elk.ts'
import { DIAGRAM_ORIGIN, areas } from '../domain/layout/regions.ts'
import { TABLE_GAP, positionTables } from '../domain/layout/tables.ts'
import { EMPTY_BOARD, type BoardState, type Result } from '../domain/board/lesson.ts'
import { deleteElements } from '../domain/board/editing.ts'
import { setMarkups } from '../domain/board/markups.ts'

export type Listener = (view: BoardView) => void
export type CommandListener = (command: Command) => void

/**
 * Holds the current state (source of truth), recomputes the layout on every change
 * and notifies the listeners (WebSocket) with the whole board already positioned.
 * Operations are queued: the layout is asynchronous and must not interleave.
 */
export class BoardStore {
  private state: BoardState = EMPTY_BOARD
  private view: BoardView
  private direction: Direction = 'RIGHT'
  private queue: Promise<unknown> = Promise.resolve()
  private readonly listeners = new Set<Listener>()
  private readonly commandListeners = new Set<CommandListener>()

  constructor() {
    this.view = emptyView(EMPTY_BOARD)
  }

  getState(): BoardState {
    return this.state
  }

  getView(): BoardView {
    return this.view
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** Ephemeral commands (camera, highlight): they change neither the state nor the snapshot. */
  onCommand(listener: CommandListener): () => void {
    this.commandListeners.add(listener)
    return () => this.commandListeners.delete(listener)
  }

  /** Relay instance: waits for the primary to confirm the last publication. Primary: nothing to wait for. */
  private publishWait: () => Promise<void> = async () => {}

  setPublishWait(fn: () => Promise<void>): void {
    this.publishWait = fn
  }

  /** Resolves when the changes already made have reached the primary server (the page shows them). */
  async whenPublished(): Promise<void> {
    await this.queue
    await this.publishWait()
  }

  /** Resolves when the operations already queued have finished. */
  async settle(): Promise<void> {
    await this.queue
  }

  /** Sends the command after the operations already queued (e.g. zoom on a node just created). */
  async sendCommand(c: Command): Promise<void> {
    await this.queue
    for (const l of this.commandListeners) l(c)
  }

  /** Replaces the whole state (loaded from disk, or published by a relay). Recomputes the layout and publishes. */
  replace(state: BoardState): Promise<Result<BoardState>> {
    return this.apply(() => ({ ok: true, value: state }))
  }

  /** Updates only the user's markups; publishes nothing if nothing changed. */
  async replaceMarkups(lessonId: string, items: readonly Markup[]): Promise<void> {
    const run = async () => {
      const updated = setMarkups(this.state, lessonId, items)
      if (updated === this.state) return
      this.state = updated
      this.view = { ...this.view, marcacoes: [...updated.marcacoes] } // the layout does not change
      for (const l of this.listeners) l(this.view)
    }
    const next = this.queue.then(run, run)
    this.queue = next.catch(() => undefined)
    return next
  }

  /** Applies a pure operation; on success, recomputes the layout and publishes. */
  apply(op: (s: BoardState) => Result<BoardState>): Promise<Result<BoardState>> {
    const run = async (): Promise<Result<BoardState>> => {
      const result = op(this.state)
      if (!result.ok) return result
      if (result.value.aulaId !== this.state.aulaId) this.direction = 'RIGHT'
      this.state = result.value
      this.view = await this.buildView(this.state)
      for (const l of this.listeners) l(this.view)
      return result
    }
    const next = this.queue.then(run, run)
    this.queue = next.catch(() => undefined)
    return next
  }

  private async buildView(state: BoardState): Promise<BoardView> {
    const layout = await layoutDiagram(state.nos, state.ligacoes, this.direction)
    this.direction = layout.direction
    const byId = new Map(layout.nodes.map((p) => [p.id, p]))
    return {
      aulaId: state.aulaId,
      titulo: state.titulo,
      nos: state.nos.flatMap((n) => {
        const p = byId.get(n.id)
        if (!p) return []
        // a position chosen by Claude wins over the automatic layout (the size stays the layout's)
        const fixed = state.posicoes[n.id]
        return [{ ...n, x: fixed?.x ?? p.x, y: fixed?.y ?? p.y, w: p.w, h: p.h }]
      }),
      ligacoes: state.ligacoes.map((l) => ({ ...l, bend: layout.bends[edgeKey(l)] ?? 0 })),
      notas: state.notas.map((n) => {
        const fixed = state.posicoes[n.id]
        return fixed ? { ...n, x: fixed.x, y: fixed.y } : { ...n }
      }),
      correcoes: [...state.correcoes],
      vocabulario: [...state.vocabulario],
      ocultos: [...state.ocultos],
      ...withTables(state, layout.size),
      marcacoes: [...state.marcacoes],
    }
  }
}

/**
 * Tables go below the diagram (or in its place when there are no nodes). The diagram area grows to
 * fit the tables, so the notes column always stays to their right without overlapping.
 */
function withTables(state: BoardState, diagram: { w: number; h: number }): Pick<BoardView, 'tabelas' | 'areas'> {
  const hasNodes = diagram.w > 0
  const source = { x: DIAGRAM_ORIGIN.x, y: DIAGRAM_ORIGIN.y + (hasNodes ? diagram.h + TABLE_GAP : 0) }
  const { tabelas, bloco } = positionTables(state.tabelas, source, state.posicoes)
  const size = bloco.h === 0 ? diagram : { w: Math.max(diagram.w, bloco.w), h: source.y - DIAGRAM_ORIGIN.y + bloco.h }
  return { tabelas, areas: areas(size, state.correcoes.length > 0) }
}

function emptyView(state: BoardState): BoardView {
  return {
    aulaId: state.aulaId,
    titulo: null,
    nos: [],
    ligacoes: [],
    notas: [],
    correcoes: [],
    vocabulario: [],
    ocultos: [],
    areas: areas({ w: 0, h: 0 }, false),
    marcacoes: [],
    tabelas: [],
  }
}

/**
 * The user deleted elements by hand on the page: remove them from the state (otherwise the next snapshot recreates them).
 * A message from another lesson (a stale page) is ignored; ids that do not exist are ignored.
 */
export async function deleteByUser(store: BoardStore, lessonId: string, ids: readonly string[]): Promise<void> {
  await store.apply((s) =>
    s.aulaId === lessonId ? { ok: true, value: deleteElements(s, ids).state } : { ok: false, error: 'aula diferente' },
  )
}
