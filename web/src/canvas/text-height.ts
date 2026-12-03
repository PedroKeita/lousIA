import { FONT_PX, type Size } from './palette.ts'

/**
 * Estimate of a text's height, without the DOM: used to stack notes before the browser measures them.
 * Generous on purpose (handwriting font), so stacked texts never overlap.
 */

/** Average character width relative to the font size. */
const LETTER_WIDTH = 0.62
const LINE_HEIGHT = 1.35
/** Inner margin (top + bottom). */
const PADDING = 16

export function estimateTextHeight(text: string, size: Size, width: number): number {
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

/** Width of a single-line text (for the line that strikes a wrong answer through). */
export function estimateTextWidth(text: string, size: Size): number {
  return Math.ceil(text.length * FONT_PX[size] * 0.55 + PADDING)
}
