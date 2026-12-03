import { describe, expect, it } from 'vitest'
import { estimateTextHeight, FONT_PX } from '../../../web/src/board/text-height.ts'

describe('alturaEstimadaTexto', () => {
  it('a short line = one line of height', () => {
    expect(estimateTextHeight('• HTTP', 'm', 320)).toBe(Math.ceil(FONT_PX.m * 1.35 + 16))
  })

  it('a wrapping text takes more lines (the case that overlapped in the notes column)', () => {
    const one = estimateTextHeight('x', 'm', 320)
    const long = estimateTextHeight('– Sexuada: 2 pais, gametas, filhos diferentes (variabilidade genética)', 'm', 320)
    expect(long).toBeGreaterThanOrEqual(one * 3)
  })

  it('bigger font → taller; narrower column → more lines', () => {
    const t = 'Sem estado (stateless)'
    expect(estimateTextHeight(t, 'l', 320)).toBeGreaterThan(estimateTextHeight(t, 's', 320))
    expect(estimateTextHeight(t, 'm', 120)).toBeGreaterThan(estimateTextHeight(t, 'm', 600))
  })

  it('a word longer than the line is split; explicit line breaks count', () => {
    expect(estimateTextHeight('a'.repeat(100), 'm', 200)).toBeGreaterThan(estimateTextHeight('a', 'm', 200) * 4)
    expect(estimateTextHeight('a\nb\nc', 'm', 600)).toBe(Math.ceil(3 * FONT_PX.m * 1.35 + 16))
  })
})
