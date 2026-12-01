import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { ESTILOS_NOTA, MAX_NOS, TIPOS_NO } from '../../../shared/board.ts'
import type { BoardStore } from '../board/store.ts'
import { acrescentarDiagrama, escrever, limpar, type BoardState, type Result } from '../board/state.ts'

/**
 * As descrições abaixo são o "manual do professor" que o Claude lê.
 */

const ID = z
  .string()
  .regex(/^[a-z0-9_]{1,32}$/, 'use snake_case: só letras minúsculas, números e _ (até 32 caracteres)')
  .describe('Identificador curto em snake_case, ex.: "cliente", "banco_dados". Reutilize-o em ligações e em chamadas seguintes.')

const palavras = (max: number) => (s: string) => s.trim().split(/\s+/).length <= max

const LIMPAR_DESC = `Apaga a lousa e começa uma aula nova com este título.
Chame UMA vez no início de cada explicação, antes de desenhar qualquer coisa.
Depois, vá desenhando aos poucos com lousa_diagrama e lousa_escrever enquanto explica.`

const DIAGRAMA_DESC = `ACRESCENTA nós e ligações ao diagrama atual da lousa. O layout é calculado automaticamente: você NUNCA passa coordenadas, tamanhos ou cores.

Como um bom professor, desenhe AOS POUCOS:
1. Explique uma ideia em 1–2 frases.
2. Chame esta ferramenta só com os 1–3 nós (e as ligações) dessa ideia.
3. Continue a explicação e chame de novo para a próxima parte.
Não mande o diagrama inteiro de uma vez.

Regras:
- Máximo de ${MAX_NOS} nós no diagrama inteiro. Se o assunto for maior, agrupe conceitos ou divida em duas aulas (lousa_limpar).
- Ligações podem citar ids criados nesta chamada ou em chamadas anteriores.
- Ids repetidos são ignorados (não duplicam o nó).
- tipo: "ator" (pessoa/sistema que age), "processo" (algo que faz/transforma), "dado" (informação/armazenamento), "conceito" (ideia abstrata), "externo" (serviço de fora).`

const ESCREVER_DESC = `Escreve um item na coluna de anotações à direita do diagrama, abaixo do que já existe.
- "palavra-chave": um termo importante (1–4 palavras).
- "lista": um passo ou item curto (UM item por chamada).
- "formula": uma expressão, ex.: "E = m·c²" ou "status 2xx = sucesso".
Escreva junto com a explicação, não tudo no final.`

export function registerTools(server: McpServer, store: BoardStore, boardUrl: () => string): void {
  const respond = async (op: (s: BoardState) => Result<BoardState>, summary: (s: BoardState) => string) => {
    const result = await store.apply(op)
    if (!result.ok) return { isError: true, content: [{ type: 'text' as const, text: result.error }] }
    return { content: [{ type: 'text' as const, text: `${summary(result.value)} Lousa: ${boardUrl()}` }] }
  }

  server.registerTool(
    'lousa_limpar',
    {
      title: 'Limpar lousa',
      description: LIMPAR_DESC,
      inputSchema: { titulo: z.string().trim().min(1).max(80).describe('Título curto da aula, ex.: "Como funciona uma API REST".') },
    },
    ({ titulo }) => respond((s) => ({ ok: true, value: limpar(s, titulo) }), () => `Lousa limpa. Título: "${titulo}".`),
  )

  server.registerTool(
    'lousa_diagrama',
    {
      title: 'Desenhar parte do diagrama',
      description: DIAGRAMA_DESC,
      inputSchema: {
        nos: z
          .array(
            z.object({
              id: ID,
              rotulo: z.string().trim().min(1).max(40).refine(palavras(4), 'rótulo com no máximo 4 palavras').describe('Texto do nó, até 4 palavras.'),
              tipo: z.enum(TIPOS_NO),
            }),
          )
          .max(MAX_NOS)
          .describe('Nós novos desta parte da explicação (de preferência 1–3).'),
        ligacoes: z
          .array(
            z.object({
              de: ID,
              para: ID,
              rotulo: z.string().trim().max(30).refine(palavras(3), 'rótulo da ligação com no máximo 3 palavras').optional().describe('Verbo curto, ex.: "envia", "consulta".'),
            }),
          )
          .default([])
          .describe('Ligações novas. Podem citar ids de chamadas anteriores.'),
      },
    },
    ({ nos, ligacoes }) =>
      respond(
        (s) => (nos.length === 0 && ligacoes.length === 0 ? { ok: false, error: 'Envie ao menos um nó ou uma ligação.' } : acrescentarDiagrama(s, nos, ligacoes)),
        (s) => `Diagrama: ${s.nos.length}/${MAX_NOS} nós, ${s.ligacoes.length} ligações.`,
      ),
  )

  server.registerTool(
    'lousa_escrever',
    {
      title: 'Escrever anotação',
      description: ESCREVER_DESC,
      inputSchema: {
        texto: z.string().trim().min(1).max(200).describe('O que escrever.'),
        estilo: z.enum(ESTILOS_NOTA),
      },
    },
    ({ texto, estilo }) => respond((s) => escrever(s, texto, estilo), (s) => `Anotação ${s.notas.length} escrita (${estilo}).`),
  )
}
