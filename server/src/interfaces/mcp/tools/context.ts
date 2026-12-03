import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { BoardStore } from '../../../application/board-store.ts'
import { createdIds, type BoardState, type Result } from '../../../domain/board/lesson.ts'
import type { Deck } from '../../../infrastructure/flashcards/deck.ts'
import type { ImageDependencies } from '../../../infrastructure/images/load.ts'
import type { Mode } from '../instructions.ts'
import { layoutWarning } from './layout-warning.ts'

/** Everything a tool group needs: the board, the outside services and the mode-aware registrar. */
export interface ToolContext {
  readonly server: McpServer
  readonly store: BoardStore
  readonly boardUrl: () => string
  readonly images: ImageDependencies
  /** Archives the lesson before board_clear (returns the file path, or null when nothing was archived). */
  readonly archive: (s: BoardState) => Promise<string | null>
  readonly deck: Deck | null
  /** Folder where the page drops PNG exports; null = screenshots unavailable. */
  readonly exportsDir: string | null
  readonly openVault: () => Promise<Result<string>>
  readonly pngWaitMs?: number
  readonly now: () => Date
  /** Registers the tool only when its mode is on (modes that are off cost no tokens). */
  readonly register: (mode: Mode) => McpServer['registerTool']
}

export type ToolResponse = { isError?: boolean; content: { type: 'text'; text: string }[] }

export const error = (text: string): ToolResponse => ({ isError: true, content: [{ type: 'text', text }] })
// short answers: every response stays in Claude's context
export const ok = (text: string): ToolResponse => ({ content: [{ type: 'text', text }] })

/** Applies the operation and answers with a summary plus the ids it created (before/after diff). */
export async function respond(
  store: BoardStore,
  op: (s: BoardState) => Result<BoardState>,
  summary: (s: BoardState) => string,
): Promise<ToolResponse> {
  let before: BoardState = store.getState()
  const since = store.now()
  const result = await store.apply((s) => {
    before = s
    return op(s)
  })
  if (!result.ok) return error(result.error)
  await store.whenPublished()
  const created = createdIds(before, result.value)
  const ids = created.length ? ` Ids criados: ${created.join(', ')}.` : ''
  return ok(`${summary(result.value)}${ids}${await layoutWarning(store, since)}`)
}
