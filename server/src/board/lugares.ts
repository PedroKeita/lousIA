/**
 * Lugares descritos em palavras, convertidos para posições relativas (0..1) dentro da caixa de um elemento.
 * Assim o Claude diz "canto superior direito" e a lousa calcula o ponto, sem coordenadas de layout.
 */
export const LUGARES = {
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

export type Lugar = keyof typeof LUGARES

/** Ponto relativo a partir do lugar com nome ou das coordenadas numéricas (x, y entre 0 e 1). */
export function pontoDe(lugar: Lugar | undefined, x: number | undefined, y: number | undefined): { x: number; y: number } | null {
  if (lugar) return LUGARES[lugar]
  if (x !== undefined && y !== undefined) return { x, y }
  return null
}
