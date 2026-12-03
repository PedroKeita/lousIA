import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { ItemHistorico } from '../../infrastructure/storage/persistence.ts'
import { HISTORICO_DESC } from './instructions.ts'

/** Acesso ao histórico de aulas arquivadas (feito pela Persistencia). */
export interface Historico {
  listar(): Promise<ItemHistorico[]>
  apagar(nome: string): Promise<boolean>
  apagarTudo(): Promise<number>
}

const erro = (text: string) => ({ isError: true, content: [{ type: 'text' as const, text }] })
const ok = (text: string) => ({ content: [{ type: 'text' as const, text }] })

const linhaDoItem = (item: ItemHistorico, i: number) =>
  `${i + 1}. ${item.titulo ?? 'sem título'} (salva em ${item.salvoEm.slice(0, 10)}) — arquivo: ${item.nome}`

/** Lista ou apaga de vez aulas arquivadas. Apagar exige um nome da listagem, ou tudo: true. */
export function registrarHistorico(server: McpServer, historico: Historico): void {
  server.registerTool(
    'lousa_historico',
    {
      description: HISTORICO_DESC,
      inputSchema: {
        acao: z.enum(['listar', 'apagar']),
        arquivo: z.string().trim().min(1).max(200).optional(),
        tudo: z.boolean().optional(),
      },
    },
    async ({ acao, arquivo, tudo }) => {
      if (acao === 'listar') {
        const itens = await historico.listar()
        return ok(itens.length ? itens.map(linhaDoItem).join('\n') : 'Nenhuma aula arquivada.')
      }
      if (tudo) return ok(`Apagadas ${await historico.apagarTudo()} aulas arquivadas. Não há como desfazer.`)
      if (!arquivo) return erro('Informe o arquivo (veja com acao "listar") ou tudo: true. Nada foi apagado.')
      try {
        if (!(await historico.apagar(arquivo))) return erro(`Não encontrei '${arquivo}' no histórico. Use acao "listar" para ver os nomes.`)
      } catch (err) {
        return erro(
          `Não consegui apagar '${arquivo}' (${err instanceof Error ? err.message : String(err)}). O arquivo continua no histórico.`,
        )
      }
      return ok(`Aula arquivada '${arquivo}' apagada de vez.`)
    },
  )
}
