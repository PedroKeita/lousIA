import type { Box } from '../../../shared/board.ts'

/** Áreas fixas da lousa (coordenadas de página do tldraw). */
export const TITULO: Box = { x: 0, y: 0, w: 900, h: 70 }
export const GAP = 64
export const NOTAS_W = 320

/** O diagrama começa logo abaixo do título. */
export const DIAGRAMA_ORIGEM = { x: 0, y: TITULO.h + 40 }

/** Tamanho mínimo da área do diagrama: evita zoom exagerado no começo da aula. */
export const DIAGRAMA_MIN = { w: 760, h: 420 }

/** Monta as três áreas a partir do tamanho real do diagrama. */
export function areas(diagrama: { w: number; h: number }): { titulo: Box; diagrama: Box; notas: Box } {
  const d: Box = {
    ...DIAGRAMA_ORIGEM,
    w: Math.max(DIAGRAMA_MIN.w, diagrama.w),
    h: Math.max(DIAGRAMA_MIN.h, diagrama.h),
  }
  const notas: Box = { x: d.x + d.w + GAP, y: d.y, w: NOTAS_W, h: d.h }
  return { titulo: { ...TITULO, w: Math.max(TITULO.w, notas.x + notas.w) }, diagrama: d, notas }
}
