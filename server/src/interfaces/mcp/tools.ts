import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { BoardStore } from '../../application/board-store.ts'
import type { BoardState, Result } from '../../domain/board/lesson.ts'
import type { Deck } from '../../infrastructure/flashcards/deck.ts'
import { dependenciasPadrao, type Dependencias } from '../../infrastructure/images/load.ts'
import { abrirCofre } from '../../infrastructure/obsidian/vault.ts'
import { MODOS, type Modo } from './instructions.ts'
import { registrarHistorico, type Historico } from './tools/archive-tool.ts'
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
  imagens: Dependencias = dependenciasPadrao(),
  /** Archives the lesson before lousa_limpar (Persistencia.arquivar). */
  arquivar: (s: BoardState) => Promise<string | null> = async () => null,
  deck: Deck | null = null,
  obsidian: {
    pastaExportes: string | null
    cofre?: () => Promise<Result<string>>
    esperaPngMs?: number
    agora?: () => Date
    modos?: ReadonlySet<Modo>
  } = {
    pastaExportes: null,
  },
  /** Archived lessons (list and delete); without it, lousa_historico is not registered. */
  historico: Historico | null = null,
): void {
  /** Modes that are off (LOUSA_MODOS) do not register their tools: fewer tokens in every message. */
  const modos = obsidian.modos ?? new Set(MODOS)
  const nada = (() => undefined) as unknown as McpServer['registerTool']
  const ctx: ToolContext = {
    server,
    store,
    boardUrl,
    images: imagens,
    archive: arquivar,
    deck,
    exportsDir: obsidian.pastaExportes,
    openVault: obsidian.cofre ?? (() => abrirCofre()),
    pngWaitMs: obsidian.esperaPngMs,
    now: obsidian.agora ?? (() => new Date()),
    register: (modo) => (modos.has(modo) ? server.registerTool.bind(server) : nada),
  }

  if (historico) registrarHistorico(server, historico)
  registerLessonTools(ctx)
  registerViewTools(ctx)
  registerImageTools(ctx)
  registerStudyTools(ctx)
  registerObsidianTools(ctx)
}
