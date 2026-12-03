/**
 * Places described in words, turned into relative positions (0..1) inside an element's box.
 * So Claude says "top right corner" and the board computes the point, without layout coordinates.
 */
export const PLACES = {
  center: { x: 0.5, y: 0.5 },
  top: { x: 0.5, y: 0.15 },
  bottom: { x: 0.5, y: 0.85 },
  left: { x: 0.15, y: 0.5 },
  right: { x: 0.85, y: 0.5 },
  top_left: { x: 0.15, y: 0.15 },
  top_right: { x: 0.85, y: 0.15 },
  bottom_left: { x: 0.15, y: 0.85 },
  bottom_right: { x: 0.85, y: 0.85 },
} as const

export type Place = keyof typeof PLACES

/** Relative point from a named place or from numeric coordinates (x, y between 0 and 1). */
export function pointFor(place: Place | undefined, x: number | undefined, y: number | undefined): { x: number; y: number } | null {
  if (place) return PLACES[place]
  if (x !== undefined && y !== undefined) return { x, y }
  return null
}
