import { z } from 'zod'
import {
  MAX_TABLES,
  TableSchema,
  CorrectionSchema,
  VocabularySchema,
  COLORS,
  NOTE_STYLES,
  ImageSchema,
  MAX_MARKUPS,
  MarkupSchema,
  TEXT_SIZES,
  VIEW_NODE_TYPES,
} from '../../../../shared/board.ts'
import type { BoardState } from './lesson.ts'

/**
 * Schema of the semantic state (what goes to disk and what a relay publishes).
 * Validating on input guarantees a corrupted file or a strange message never becomes state.
 */
export const BoardStateSchema = z.object({
  aulaId: z.string().max(32),
  titulo: z.string().max(200).nullable(),
  nos: z
    .array(
      z.object({
        id: z.string().max(32),
        rotulo: z.string().max(200),
        tipo: z.enum(VIEW_NODE_TYPES),
        imagem: ImageSchema.optional(),
        cor: z.enum(COLORS).optional(),
      }),
    )
    .max(50),
  ligacoes: z.array(z.object({ de: z.string().max(32), para: z.string().max(32), rotulo: z.string().max(60).optional() })).max(200),
  notas: z
    .array(
      z.object({
        id: z.string().max(32),
        texto: z.string().max(400),
        estilo: z.enum(NOTE_STYLES),
        tamanho: z.enum(TEXT_SIZES).default('medio'),
        cor: z.enum(COLORS).optional(),
      }),
    )
    .max(100),
  correcoes: z.array(CorrectionSchema).max(50).default([]),
  vocabulario: z.array(VocabularySchema).max(50).default([]),
  ocultos: z.array(z.string().max(32)).max(200).default([]),
  marcacoes: z.array(MarkupSchema).max(MAX_MARKUPS).default([]),
  posicoes: z.record(z.string().max(32), z.object({ x: z.number().finite(), y: z.number().finite() })).default({}),
  tabelas: z.array(TableSchema).max(MAX_TABLES).default([]),
}) satisfies z.ZodType<BoardState, unknown>
