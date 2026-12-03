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
  lessonId: z.string().max(32),
  title: z.string().max(200).nullable(),
  nodes: z
    .array(
      z.object({
        id: z.string().max(32),
        label: z.string().max(200),
        kind: z.enum(VIEW_NODE_TYPES),
        image: ImageSchema.optional(),
        color: z.enum(COLORS).optional(),
      }),
    )
    .max(50),
  edges: z.array(z.object({ from: z.string().max(32), to: z.string().max(32), label: z.string().max(60).optional() })).max(200),
  notes: z
    .array(
      z.object({
        id: z.string().max(32),
        text: z.string().max(400),
        style: z.enum(NOTE_STYLES),
        size: z.enum(TEXT_SIZES).default('medium'),
        color: z.enum(COLORS).optional(),
      }),
    )
    .max(100),
  corrections: z.array(CorrectionSchema).max(50).default([]),
  vocabulary: z.array(VocabularySchema).max(50).default([]),
  hidden: z.array(z.string().max(32)).max(200).default([]),
  markups: z.array(MarkupSchema).max(MAX_MARKUPS).default([]),
  positions: z.record(z.string().max(32), z.object({ x: z.number().finite(), y: z.number().finite() })).default({}),
  tables: z.array(TableSchema).max(MAX_TABLES).default([]),
}) satisfies z.ZodType<BoardState, unknown>
