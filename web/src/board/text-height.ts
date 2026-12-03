/**
 * Estimate of a tldraw text height, without depending on the DOM.
 * tldraw's real measure can come out small if the handwriting font has not loaded yet
 * (and it does not re-measure later); using the LARGER of the measure and this estimate avoids overlap.
 */

/** tldraw font sizes (FONT_SIZES, in px): s, m, l, xl. */
export const FONT_PX = { s: 18, m: 24, l: 36, xl: 44 } as const
export type FontSize = keyof typeof FONT_PX

/** Average character width relative to the font size (generous for the handwriting font). */
const LETTER_WIDTH = 0.62
const LINE_HEIGHT = 1.35
/** tldraw text inner margin (top + bottom). */
const PADDING = 16

export function estimateTextHeight(text: string, size: FontSize, width: number): number {
  const px = FONT_PX[size]
  const perLine = Math.max(1, Math.floor((width - PADDING) / (px * LETTER_WIDTH)))
  // wraps by words: a word that does not fit at the end of the line goes whole to the next one
  let lines = 0
  for (const paragraph of text.split('\n')) {
    let current = 0
    lines += 1
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const n = word.length
      if (current === 0) current = n
      else if (current + 1 + n <= perLine) current += 1 + n
      else {
        lines += 1
        current = n
      }
      while (current > perLine) {
        lines += 1
        current -= perLine
      }
    }
  }
  return Math.ceil(lines * px * LINE_HEIGHT + PADDING)
}
