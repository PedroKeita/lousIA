import { z } from 'zod'
import { CORES, ESTILOS_NOTA, TAMANHOS_IMAGEM, TAMANHOS_TEXTO, TIPOS_NO } from '../../../../../shared/board.ts'
import { LUGARES, type Lugar } from '../../../domain/board/places.ts'

/** Server-side validation through refine: the rule is NOT sent to Claude in the schema (saves tokens; the instructions explain it). */
export const ID = z
  .string()
  .refine((v) => /^[a-z0-9_]{1,32}$/.test(v), 'use snake_case: só letras minúsculas, números e _ (até 32 caracteres)')

const palavras = (max: number) => (s: string) => s.trim().split(/\s+/).length <= max

export const TAMANHO_TEXTO = z.enum(TAMANHOS_TEXTO)
export const COR = z.enum(CORES)
export const NO = z.object({
  id: ID,
  rotulo: z.string().trim().min(1).max(40).refine(palavras(4), 'rótulo com no máximo 4 palavras').describe('até 4 palavras'),
  tipo: z.enum(TIPOS_NO),
})
export const LIGACAO = z.object({
  de: ID,
  para: ID,
  rotulo: z.string().trim().max(30).refine(palavras(3), 'rótulo da ligação com no máximo 3 palavras').optional().describe('verbo curto'),
})
export const NOTA = z.object({
  id: ID.optional(),
  texto: z.string().trim().min(1).max(200),
  estilo: z.enum(ESTILOS_NOTA),
  tamanho: z.enum(TAMANHOS_TEXTO).optional(),
  cor: z.enum(CORES).optional(),
})
export const TAMANHO = z.enum(TAMANHOS_IMAGEM).default('media')
export const LEGENDA = z.string().trim().min(1).max(80)
/** Reference to an element already on the board (validated against the board, not the snake_case rule). */
export const ELEMENT_ID = z.string().trim().min(1).max(32)
export const IDS = z.array(ELEMENT_ID).min(1).max(20)
export const LUGAR = z.enum(Object.keys(LUGARES) as [Lugar, ...Lugar[]])

/** Error for an id that is not on the board, listing the ones that are. */
export const idInexistente = (id: string, ids: readonly string[]): string =>
  `O id '${id}' não está na lousa. Ids existentes: ${ids.join(', ') || '(nenhum)'}.`
