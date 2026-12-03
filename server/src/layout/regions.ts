import type { Box } from '../../../shared/board.ts'

/** Áreas fixas da lousa (coordenadas de página do tldraw). */
export const TITULO: Box = { x: 0, y: 0, w: 900, h: 70 }
export const GAP = 64
export const NOTAS_W = 320

/** O diagrama começa logo abaixo do título. */
export const DIAGRAMA_ORIGEM = { x: 0, y: TITULO.h + 40 }

/** Tamanho mínimo da área do diagrama: evita zoom exagerado no começo da aula. */
export const DIAGRAMA_MIN = { w: 760, h: 420 }

/** Largura da coluna "Correções" (modo idiomas). */
export const CORRECOES_W = 360

/** Monta as áreas (título, diagrama, anotações e, no modo idiomas, correções) a partir do tamanho real do diagrama. */
export function areas(
  diagrama: { w: number; h: number },
  comCorrecoes = false,
): { titulo: Box; diagrama: Box; notas: Box; correcoes?: Box } {
  // aula sem diagrama (ex.: modo idiomas): as colunas começam na esquerda, sem espaço vazio reservado
  const semDiagrama = diagrama.w === 0
  const d: Box = {
    ...DIAGRAMA_ORIGEM,
    w: semDiagrama ? 0 : Math.max(DIAGRAMA_MIN.w, diagrama.w),
    h: Math.max(DIAGRAMA_MIN.h, diagrama.h),
  }
  const notas: Box = { x: semDiagrama ? d.x : d.x + d.w + GAP, y: d.y, w: NOTAS_W, h: d.h }
  // modo idiomas: coluna "Correções" à direita das anotações (só existe quando há correções)
  const correcoes: Box | undefined = comCorrecoes ? { x: notas.x + notas.w + GAP, y: d.y, w: CORRECOES_W, h: d.h } : undefined
  const direita = correcoes ? correcoes.x + correcoes.w : notas.x + notas.w
  return { titulo: { ...TITULO, w: Math.max(TITULO.w, direita) }, diagrama: d, notas, ...(correcoes ? { correcoes } : {}) }
}
