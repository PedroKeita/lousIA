import { describe, expect, it } from 'vitest'
import { alturaEstimadaTexto, FONTE_PX } from '../../../web/src/board/text-height.ts'

describe('alturaEstimadaTexto', () => {
  it('uma linha curta = uma linha de altura', () => {
    expect(alturaEstimadaTexto('• HTTP', 'm', 320)).toBe(Math.ceil(FONTE_PX.m * 1.35 + 16))
  })

  it('texto que quebra ocupa mais linhas (o caso que sobrepunha na coluna de anotações)', () => {
    const uma = alturaEstimadaTexto('x', 'm', 320)
    const longa = alturaEstimadaTexto('– Sexuada: 2 pais, gametas, filhos diferentes (variabilidade genética)', 'm', 320)
    expect(longa).toBeGreaterThanOrEqual(uma * 3)
  })

  it('fonte maior → mais alto; coluna mais estreita → mais linhas', () => {
    const t = 'Sem estado (stateless)'
    expect(alturaEstimadaTexto(t, 'l', 320)).toBeGreaterThan(alturaEstimadaTexto(t, 's', 320))
    expect(alturaEstimadaTexto(t, 'm', 120)).toBeGreaterThan(alturaEstimadaTexto(t, 'm', 600))
  })

  it('palavra maior que a linha é partida; quebras de linha explícitas contam', () => {
    expect(alturaEstimadaTexto('a'.repeat(100), 'm', 200)).toBeGreaterThan(alturaEstimadaTexto('a', 'm', 200) * 4)
    expect(alturaEstimadaTexto('a\nb\nc', 'm', 600)).toBe(Math.ceil(3 * FONTE_PX.m * 1.35 + 16))
  })
})
