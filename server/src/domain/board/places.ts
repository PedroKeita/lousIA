/**
 * Places described in words, turned into relative positions (0..1) inside an element's box.
 * So Claude says "top right corner" and the board computes the point, without layout coordinates.
 */
export const PLACES = {
  centro: { x: 0.5, y: 0.5 },
  cima: { x: 0.5, y: 0.15 },
  baixo: { x: 0.5, y: 0.85 },
  esquerda: { x: 0.15, y: 0.5 },
  direita: { x: 0.85, y: 0.5 },
  canto_superior_esquerdo: { x: 0.15, y: 0.15 },
  canto_superior_direito: { x: 0.85, y: 0.15 },
  canto_inferior_esquerdo: { x: 0.15, y: 0.85 },
  canto_inferior_direito: { x: 0.85, y: 0.85 },
} as const

export type Place = keyof typeof PLACES

/** Relative point from a named place or from numeric coordinates (x, y between 0 and 1). */
export function pointFor(place: Place | undefined, x: number | undefined, y: number | undefined): { x: number; y: number } | null {
  if (place) return PLACES[place]
  if (x !== undefined && y !== undefined) return { x, y }
  return null
}
