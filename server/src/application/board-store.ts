import type { BoardView, Command, Markup } from '../../../shared/board.ts'
import { layoutDiagram, edgeKey, type Direction } from '../domain/layout/elk.ts'
import { DIAGRAM_ORIGIN, areas } from '../domain/layout/regions.ts'
import { TABLE_GAP, positionTables } from '../domain/layout/tables.ts'
import { EMPTY_BOARD, type BoardState, type Result } from '../domain/board/lesson.ts'
import { deleteElements, moveElements, type UserMove } from '../domain/board/editing.ts'
import { setMarkups } from '../domain/board/markups.ts'
import type { ElementBox } from '../domain/layout/overlaps.ts'

export type Listener = (view: BoardView) => void
export type CommandListener = (command: Command) => void

/** Element boxes the page measured, for one lesson, and when they arrived. */
export interface LayoutReport {
  readonly lessonId: string
  readonly boxes: readonly ElementBox[]
  readonly at: number
}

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
  /** Last real layout the page measured (not saved: it describes the screen, not the lesson). */
  private layout: LayoutReport | null = null
  private readonly layoutWaiters = new Set<(report: LayoutReport) => void>()
  /** Open pages that report their layout; without one, nobody waits for a report. */
  private reportingPages = 0

  constructor(private readonly clock: () => number = Date.now) {
    this.view = emptyView(EMPTY_BOARD)
  }

  /** A page started (true) or stopped (false) sending layout reports. */
  setPageReporting(reporting: boolean): void {
    this.reportingPages = Math.max(0, this.reportingPages + (reporting ? 1 : -1))
  }

  /** The page measured the board it is showing. Reports for another lesson are ignored. */
  reportLayout(lessonId: string, boxes: readonly ElementBox[]): void {
    if (lessonId !== this.state.lessonId) return
    const report = { lessonId, boxes: [...boxes], at: this.clock() }
    this.layout = report
    for (const resolve of this.layoutWaiters) resolve(report)
    this.layoutWaiters.clear()
  }

  /** Latest layout of the current lesson, or null when no page has measured it. */
  lastLayout(): LayoutReport | null {
    return this.layout?.lessonId === this.state.lessonId ? this.layout : null
  }

  /**
   * Waits for a layout measured after `since` (the page renders each change and reports back).
   * Returns null right away when no page is open, or after `timeoutMs` without a report.
   */
  async nextLayout(since: number, timeoutMs: number): Promise<LayoutReport | null> {
    if (this.layout && this.layout.at > since && this.layout.lessonId === this.state.lessonId) return this.layout
    if (this.reportingPages === 0) return null
    return new Promise((resolve) => {
      const done = (report: LayoutReport | null) => {
        clearTimeout(timer)
        this.layoutWaiters.delete(done)
        resolve(report)
      }
      const timer = setTimeout(() => done(null), timeoutMs)
      this.layoutWaiters.add(done)
    })
  }

  now(): number {
    return this.clock()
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
      this.view = { ...this.view, markups: [...updated.markups] } // the layout does not change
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
      if (result.value.lessonId !== this.state.lessonId) this.direction = 'RIGHT'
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
    const layout = await layoutDiagram(state.nodes, state.edges, this.direction)
    this.direction = layout.direction
    const byId = new Map(layout.nodes.map((p) => [p.id, p]))
    return {
      lessonId: state.lessonId,
      title: state.title,
      nodes: state.nodes.flatMap((n) => {
        const p = byId.get(n.id)
        if (!p) return []
        // a position chosen by Claude wins over the automatic layout (the size stays the layout's)
        const fixed = state.positions[n.id]
        return [{ ...n, x: fixed?.x ?? p.x, y: fixed?.y ?? p.y, w: p.w, h: p.h }]
      }),
      edges: state.edges.map((l) => ({ ...l, bend: layout.bends[edgeKey(l)] ?? 0 })),
      notes: state.notes.map((n) => {
        const fixed = state.positions[n.id]
        return fixed ? { ...n, x: fixed.x, y: fixed.y } : { ...n }
      }),
      corrections: [...state.corrections],
      vocabulary: [...state.vocabulary],
      hidden: [...state.hidden],
      ...withTables(state, layout.size),
      markups: [...state.markups],
    }
  }
}

/**
 * Tables go below the diagram (or in its place when there are no nodes). The diagram area grows to
 * fit the tables, so the notes column always stays to their right without overlapping.
 */
function withTables(state: BoardState, diagram: { w: number; h: number }): Pick<BoardView, 'tables' | 'areas'> {
  const hasNodes = diagram.w > 0
  const origin = { x: DIAGRAM_ORIGIN.x, y: DIAGRAM_ORIGIN.y + (hasNodes ? diagram.h + TABLE_GAP : 0) }
  const { tables, block } = positionTables(state.tables, origin, state.positions)
  const size = block.h === 0 ? diagram : { w: Math.max(diagram.w, block.w), h: origin.y - DIAGRAM_ORIGIN.y + block.h }
  return { tables, areas: areas(size, state.corrections.length > 0) }
}

function emptyView(state: BoardState): BoardView {
  return {
    lessonId: state.lessonId,
    title: null,
    nodes: [],
    edges: [],
    notes: [],
    corrections: [],
    vocabulary: [],
    hidden: [],
    areas: areas({ w: 0, h: 0 }, false),
    markups: [],
    tables: [],
  }
}

/**
 * The user deleted elements by hand on the page: remove them from the state (otherwise the next snapshot recreates them).
 * A message from another lesson (a stale page) is ignored; ids that do not exist are ignored.
 */
/** The user moved elements (or resized an image) by hand on the page: the state keeps it. */
export async function moveByUser(store: BoardStore, lessonId: string, moves: readonly UserMove[]): Promise<void> {
  await store.apply((s) =>
    s.lessonId === lessonId ? { ok: true, value: moveElements(s, moves) } : { ok: false, error: 'different lesson' },
  )
}

export async function deleteByUser(store: BoardStore, lessonId: string, ids: readonly string[]): Promise<void> {
  await store.apply((s) =>
    s.lessonId === lessonId ? { ok: true, value: deleteElements(s, ids).state } : { ok: false, error: 'different lesson' },
  )
}
