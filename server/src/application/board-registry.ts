import { BoardStore } from './board-store.ts'
import type { BoardState } from '../domain/board/lesson.ts'

/** Where an extra board is kept (main.ts passes the file storage; tests pass nothing). Application depends only on
 *  domain, so the storage and the log come in from outside. */
export interface BoardStorage {
  load(): Promise<BoardState | null>
  save(state: BoardState): void
}
export type Logger = (message: string, error?: unknown) => void

/** A board id: letters, digits, "_" and "-", up to 64 characters (e.g. a Keita task id). */
export const BOARD_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/i
export const MAIN_BOARD = 'main'
/** Boards kept in memory besides the main one; the least recently used is dropped (its file stays on disk). */
export const MAX_BOARDS = 50

export interface Board {
  readonly id: string
  readonly store: BoardStore
  /** Resolves once the saved board (if any) is loaded. */
  readonly ready: Promise<void>
}

/** Normalizes a board id from a URL or a tool; empty means the main board. Invalid → null. */
export function boardIdOf(raw: string | null | undefined): string | null {
  const id = (raw ?? '').trim()
  if (!id) return MAIN_BOARD
  return BOARD_ID.test(id) ? id.toLowerCase() : null
}

/**
 * Several boards side by side (one per task, one per agent team): each has its own state, file and page,
 * so agents drawing at the same time never overwrite each other. The main board is the classic one.
 */
export class BoardRegistry {
  private readonly boards = new Map<string, Board>()
  private readonly createdListeners = new Set<(board: Board) => void>()

  constructor(
    main: BoardStore,
    /** Storage of an extra board (null = memory only, e.g. in tests). */
    private readonly storageOf: (id: string) => BoardStorage | null = () => null,
    private readonly log: Logger = () => {},
  ) {
    this.boards.set(MAIN_BOARD, { id: MAIN_BOARD, store: main, ready: Promise.resolve() })
  }

  main(): Board {
    return this.boards.get(MAIN_BOARD) as Board
  }

  /** The board with this id, created (and loaded from disk) on first use. */
  get(id: string): Board {
    const known = this.boards.get(id)
    if (known) {
      // most recently used goes last
      this.boards.delete(id)
      this.boards.set(id, known)
      return known
    }
    if (!BOARD_ID.test(id)) throw new Error(`invalid board id: ${id}`)
    const store = new BoardStore()
    const storage = this.storageOf(id)
    const ready = (async () => {
      if (!storage) return
      const saved = await storage.load()
      if (saved) await store.replace(saved)
      store.subscribe(() => storage.save(store.getState()))
    })().catch((err) => this.log(`board ${id}: could not load`, err))
    const board: Board = { id, store, ready }
    this.boards.set(id, board)
    this.evict()
    for (const l of this.createdListeners) l(board)
    this.log(`board ${id} opened (${this.boards.size} in memory)`)
    return board
  }

  /** Boards in memory, main first. */
  list(): Board[] {
    return [...this.boards.values()]
  }

  onCreate(listener: (board: Board) => void): () => void {
    this.createdListeners.add(listener)
    return () => this.createdListeners.delete(listener)
  }

  private evict(): void {
    for (const id of this.boards.keys()) {
      if (this.boards.size <= MAX_BOARDS + 1) return
      if (id !== MAIN_BOARD) this.boards.delete(id)
    }
  }
}
