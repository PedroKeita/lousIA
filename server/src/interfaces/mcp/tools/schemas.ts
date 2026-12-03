import { z } from 'zod'
import { COLORS, NOTE_STYLES, IMAGE_SIZES, TEXT_SIZES, NODE_TYPES } from '../../../../../shared/board.ts'
import { PLACES, type Place } from '../../../domain/board/places.ts'

/** Server-side validation through refine: the rule is NOT sent to Claude in the schema (saves tokens; the instructions explain it). */
export const ID = z
  .string()
  .refine((v) => /^[a-z0-9_]{1,32}$/.test(v), 'use snake_case: só letras minúsculas, números e _ (até 32 caracteres)')

const words = (max: number) => (s: string) => s.trim().split(/\s+/).length <= max

export const TEXT_SIZE = z.enum(TEXT_SIZES)
export const COLOR = z.enum(COLORS)
export const NODE = z.object({
  id: ID,
  rotulo: z.string().trim().min(1).max(40).refine(words(4), 'rótulo com no máximo 4 palavras').describe('até 4 palavras'),
  tipo: z.enum(NODE_TYPES),
})
export const EDGE = z.object({
  de: ID,
  para: ID,
  rotulo: z.string().trim().max(30).refine(words(3), 'rótulo da ligação com no máximo 3 palavras').optional().describe('verbo curto'),
})
export const NOTE = z.object({
  id: ID.optional(),
  texto: z.string().trim().min(1).max(200),
  estilo: z.enum(NOTE_STYLES),
  tamanho: z.enum(TEXT_SIZES).optional(),
  cor: z.enum(COLORS).optional(),
})
export const SIZE = z.enum(IMAGE_SIZES).default('media')
export const CAPTION = z.string().trim().min(1).max(80)
/** Reference to an element already on the board (validated against the board, not the snake_case rule). */
export const ELEMENT_ID = z.string().trim().min(1).max(32)
export const IDS = z.array(ELEMENT_ID).min(1).max(20)
export const PLACE = z.enum(Object.keys(PLACES) as [Place, ...Place[]])

/** Error for an id that is not on the board, listing the ones that are. */
export const unknownIdError = (id: string, ids: readonly string[]): string =>
  `O id '${id}' não está na lousa. Ids existentes: ${ids.join(', ') || '(nenhum)'}.`
