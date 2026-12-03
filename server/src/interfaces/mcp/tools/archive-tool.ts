import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { ArchiveItem } from '../../../infrastructure/storage/persistence.ts'
import { ARCHIVE_DESC } from '../instructions.ts'
import { error, ok } from './context.ts'

/** Access to the archive of lessons (backed by Storage). */
export interface ArchiveAccess {
  listar(): Promise<ArchiveItem[]>
  apagar(name: string): Promise<boolean>
  apagarTudo(): Promise<number>
}

const itemLine = (item: ArchiveItem, i: number) =>
  `${i + 1}. ${item.titulo ?? 'sem título'} (salva em ${item.salvoEm.slice(0, 10)}) — arquivo: ${item.nome}`

/** Lists or permanently deletes archived lessons. Deleting needs a name from the listing, or tudo: true. */
export function registerArchiveTool(server: McpServer, archive: ArchiveAccess): void {
  server.registerTool(
    'lousa_historico',
    {
      description: ARCHIVE_DESC,
      inputSchema: {
        acao: z.enum(['listar', 'apagar']),
        arquivo: z.string().trim().min(1).max(200).optional(),
        tudo: z.boolean().optional(),
      },
    },
    async ({ acao, arquivo, tudo }) => {
      if (acao === 'listar') {
        const items = await archive.listar()
        return ok(items.length ? items.map(itemLine).join('\n') : 'Nenhuma aula arquivada.')
      }
      if (tudo) return ok(`Apagadas ${await archive.apagarTudo()} aulas arquivadas. Não há como desfazer.`)
      if (!arquivo) return error('Informe o arquivo (veja com acao "listar") ou tudo: true. Nada foi apagado.')
      try {
        if (!(await archive.apagar(arquivo))) return error(`Não encontrei '${arquivo}' no histórico. Use acao "listar" para ver os nomes.`)
      } catch (err) {
        return error(
          `Não consegui apagar '${arquivo}' (${err instanceof Error ? err.message : String(err)}). O arquivo continua no histórico.`,
        )
      }
      return ok(`Aula arquivada '${arquivo}' apagada de vez.`)
    },
  )
}
