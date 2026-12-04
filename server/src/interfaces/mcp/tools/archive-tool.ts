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
  `${i + 1}. ${item.title ?? 'untitled'} (saved ${item.savedAt.slice(0, 10)}) — file: ${item.name}`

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
        return ok(items.length ? items.map(itemLine).join('\n') : 'No archived lessons.')
      }
      if (all) return ok(`Deleted ${await archive.deleteAll()} archived lessons. This cannot be undone.`)
      if (!file) return error('Give the file (see action "list") or all: true. Nothing was deleted.')
      try {
        if (!(await archive.delete(file))) return error(`'${file}' is not in the archive. Use action "list" to see the names.`)
      } catch (err) {
        return error(`Could not delete '${file}' (${err instanceof Error ? err.message : String(err)}). The file is still in the archive.`)
      }
      return ok(`Archived lesson '${file}' permanently deleted.`)
    },
  )
}
