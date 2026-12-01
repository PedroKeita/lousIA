import { z } from 'zod'

/**
 * Contrato entre servidor e página.
 * O servidor é a fonte da verdade e manda SEMPRE a lousa inteira, já posicionada.
 */

export const MAX_NOS = 12

export const TIPOS_NO = ['ator', 'processo', 'dado', 'conceito', 'externo'] as const
export const ESTILOS_NOTA = ['palavra-chave', 'lista', 'formula'] as const

export type TipoNo = (typeof TIPOS_NO)[number]
export type EstiloNota = (typeof ESTILOS_NOTA)[number]

const BoxSchema = z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() })
export type Box = z.infer<typeof BoxSchema>

export const BoardViewSchema = z.object({
  /** Muda a cada `lousa_limpar`: a página apaga tudo quando ele muda. */
  aulaId: z.string(),
  titulo: z.string().nullable(),
  nos: z.array(
    z.object({ id: z.string(), rotulo: z.string(), tipo: z.enum(TIPOS_NO), x: z.number(), y: z.number(), w: z.number(), h: z.number() }),
  ),
  ligacoes: z.array(z.object({ de: z.string(), para: z.string(), rotulo: z.string().optional(), bend: z.number() })),
  notas: z.array(z.object({ id: z.string(), texto: z.string(), estilo: z.enum(ESTILOS_NOTA) })),
  areas: z.object({ titulo: BoxSchema, diagrama: BoxSchema, notas: BoxSchema }),
})
export type BoardView = z.infer<typeof BoardViewSchema>

/** Servidor → página. */
export const ServerMsgSchema = z.object({ type: z.literal('snapshot'), version: z.number(), board: BoardViewSchema })
export type ServerMsg = z.infer<typeof ServerMsgSchema>

/** Outra instância do servidor (porta ocupada) → servidor principal. */
export const PublishMsgSchema = z.object({ type: z.literal('publish'), board: BoardViewSchema })
export type PublishMsg = z.infer<typeof PublishMsgSchema>

export const WS_PATH = '/ws'
export const DEFAULT_PORT = 5175
