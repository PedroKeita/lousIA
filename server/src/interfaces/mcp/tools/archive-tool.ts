import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { ArchiveItem } from '../../../infrastructure/storage/persistence.ts'
import { ARCHIVE_DESC } from '../instructions.ts'
import { error, ok } from './context.ts'

/** Access to the archive of lessons (backed by Storage). */
export interface ArchiveAccess {
  list(): Promise<ArchiveItem[]>
  delete(name: string): Promise<boolean>
  deleteAll(): Promise<number>
}

const itemLine = (item: ArchiveItem, i: number) =>
  `${i + 1}. ${item.title ?? 'sem título'} (salva em ${item.savedAt.slice(0, 10)}) — arquivo: ${item.name}`

/** Lists or permanently deletes archived lessons. Deleting needs a name from the listing, or all: true. */
export function registerArchiveTool(server: McpServer, archive: ArchiveAccess): void {
  server.registerTool(
    'board_archive',
    {
      description: ARCHIVE_DESC,
      inputSchema: {
        action: z.enum(['list', 'delete']),
        file: z.string().trim().min(1).max(200).optional(),
        all: z.boolean().optional(),
      },
    },
    async ({ action, file, all }) => {
      if (action === 'list') {
        const items = await archive.list()
        return ok(items.length ? items.map(itemLine).join('\n') : 'Nenhuma aula arquivada.')
      }
      if (all) return ok(`Apagadas ${await archive.deleteAll()} aulas arquivadas. Não há como desfazer.`)
      if (!file) return error('Informe o arquivo (veja com action "list") ou all: true. Nada foi apagado.')
      try {
        if (!(await archive.delete(file))) return error(`Não encontrei '${file}' no histórico. Use action "list" para ver os nomes.`)
      } catch (err) {
        return error(
          `Não consegui apagar '${file}' (${err instanceof Error ? err.message : String(err)}). O arquivo continua no histórico.`,
        )
      }
      return ok(`Aula arquivada '${file}' apagada de vez.`)
    },
  )
}
