import { z } from 'zod'
import {
  MAX_TABELAS,
  TabelaSchema,
  CorrecaoSchema,
  VocabularioSchema,
  CORES,
  ESTILOS_NOTA,
  ImagemSchema,
  MAX_MARCACOES,
  MarcacaoSchema,
  TAMANHOS_TEXTO,
  TIPOS_NO_VIEW,
} from '../../../../shared/board.ts'
import type { BoardState } from './lesson.ts'

/**
 * Schema do estado semântico (o que vai para o disco e o que um relay publica).
 * Validar na entrada garante que um arquivo corrompido ou uma mensagem estranha nunca vira estado.
 */
export const BoardStateSchema = z.object({
  aulaId: z.string().max(32),
  titulo: z.string().max(200).nullable(),
  nos: z
    .array(
      z.object({
        id: z.string().max(32),
        rotulo: z.string().max(200),
        tipo: z.enum(TIPOS_NO_VIEW),
        imagem: ImagemSchema.optional(),
        cor: z.enum(CORES).optional(),
      }),
    )
    .max(50),
  ligacoes: z.array(z.object({ de: z.string().max(32), para: z.string().max(32), rotulo: z.string().max(60).optional() })).max(200),
  notas: z
    .array(
      z.object({
        id: z.string().max(32),
        texto: z.string().max(400),
        estilo: z.enum(ESTILOS_NOTA),
        tamanho: z.enum(TAMANHOS_TEXTO).default('medio'),
        cor: z.enum(CORES).optional(),
      }),
    )
    .max(100),
  correcoes: z.array(CorrecaoSchema).max(50).default([]),
  vocabulario: z.array(VocabularioSchema).max(50).default([]),
  ocultos: z.array(z.string().max(32)).max(200).default([]),
  marcacoes: z.array(MarcacaoSchema).max(MAX_MARCACOES).default([]),
  posicoes: z.record(z.string().max(32), z.object({ x: z.number().finite(), y: z.number().finite() })).default({}),
  tabelas: z.array(TabelaSchema).max(MAX_TABELAS).default([]),
}) satisfies z.ZodType<BoardState, unknown>
