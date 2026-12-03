import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { BoardStore } from '../../application/board-store.ts'
import type { BoardState, Result } from '../../domain/board/lesson.ts'
import type { Deck } from '../../infrastructure/flashcards/deck.ts'
import { defaultDependencies, type ImageDependencies } from '../../infrastructure/images/load.ts'
import { openVault } from '../../infrastructure/obsidian/vault.ts'
import { MODES, type Mode } from './instructions.ts'
import { registerArchiveTool, type ArchiveAccess } from './tools/archive-tool.ts'
import type { ToolContext } from './tools/context.ts'
import { registerImageTools } from './tools/image-tools.ts'
import { registerLessonTools } from './tools/lesson-tools.ts'
import { registerObsidianTools } from './tools/obsidian-tools.ts'
import { registerStudyTools } from './tools/study-tools.ts'
import { registerViewTools } from './tools/view-tools.ts'

/**
 * Registers every MCP tool on the server. Each group lives in ./tools/; the teacher's
 * instructions (tool descriptions) live in instructions.ts.
 */
export function registerTools(
  server: McpServer,
  store: BoardStore,
  boardUrl: () => string,
  images: ImageDependencies = defaultDependencies(),
  /** Archives the lesson before board_clear (Persistencia.arquivar). */
  archive: (s: BoardState) => Promise<string | null> = async () => null,
  deck: Deck | null = null,
  obsidian: {
    exportsDir: string | null
    vault?: () => Promise<Result<string>>
    pngWaitMs?: number
    now?: () => Date
    modes?: ReadonlySet<Mode>
  } = {
    exportsDir: null,
  },
  /** Archived lessons (list and delete); without it, board_archive is not registered. */
  archiveAccess: ArchiveAccess | null = null,
): void {
  /** Modes that are off (LOUSA_MODOS) do not register their tools: fewer tokens in every message. */
  const modes = obsidian.modes ?? new Set(MODES)
  const nothing = (() => undefined) as unknown as McpServer['registerTool']
  const ctx: ToolContext = {
    server,
    store,
    boardUrl,
    images: images,
    archive: archive,
    deck,
    exportsDir: obsidian.exportsDir,
    openVault: obsidian.vault ?? (() => openVault()),
    pngWaitMs: obsidian.pngWaitMs,
    now: obsidian.now ?? (() => new Date()),
    register: (mode) => (modes.has(mode) ? server.registerTool.bind(server) : nothing),
  }

  if (archiveAccess) registerArchiveTool(server, archiveAccess)
  registerLessonTools(ctx)
  registerViewTools(ctx)
  registerImageTools(ctx)
  registerStudyTools(ctx)
  registerObsidianTools(ctx)
}
