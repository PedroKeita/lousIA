import { describe, expect, it } from 'vitest'
import { layoutDiagram } from './elk.ts'
import { DIAGRAMA_ORIGEM } from './regions.ts'
import type { Ligacao, No } from '../board/state.ts'

const nos = (n: number): No[] => Array.from({ length: n }, (_, i) => ({ id: `n${i}`, rotulo: `Conceito número ${i}`, tipo: 'conceito' }))

const overlaps = (a: { x: number; y: number; w: number; h: number }, b: typeof a) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

describe('layoutDiagram', () => {
  it('12 nós: sem sobreposição e tudo dentro do tamanho informado', async () => {
    const ns = nos(12)
    const ls: Ligacao[] = ns.slice(1).map((n, i) => ({ de: i < 5 ? 'n0' : `n${i}`, para: n.id, rotulo: 'liga' }))
    const { nodes: placed, size } = await layoutDiagram(ns, ls)
    expect(placed).toHaveLength(12)
    for (let i = 0; i < placed.length; i++) {
      const p = placed[i]
      expect(p.x).toBeGreaterThanOrEqual(DIAGRAMA_ORIGEM.x)
      expect(p.y).toBeGreaterThanOrEqual(DIAGRAMA_ORIGEM.y)
      expect(p.x + p.w).toBeLessThanOrEqual(DIAGRAMA_ORIGEM.x + size.w + 0.001)
      expect(p.y + p.h).toBeLessThanOrEqual(DIAGRAMA_ORIGEM.y + size.h + 0.001)
      for (let j = i + 1; j < placed.length; j++) expect(overlaps(p, placed[j])).toBe(false)
    }
  })

  it('respeita a ordem de declaração mesmo com ciclo', async () => {
    const ls: Ligacao[] = [
      { de: 'n0', para: 'n1' },
      { de: 'n1', para: 'n2' },
      { de: 'n2', para: 'n3' },
      { de: 'n3', para: 'n0' },
    ]
    const { nodes: placed } = await layoutDiagram(nos(4), ls)
    const pos = Object.fromEntries(placed.map((p) => [p.id, p.x + p.y]))
    expect(pos.n0).toBeLessThan(pos.n3)
  })

  it('cadeia curta fica na horizontal (direção padrão)', async () => {
    const r = await layoutDiagram(nos(3), [{ de: 'n0', para: 'n1' }, { de: 'n1', para: 'n2' }])
    expect(r.direction).toBe('RIGHT')
  })

  it('mantém a direção anterior quando a outra não é muito melhor', async () => {
    const r = await layoutDiagram(nos(2), [{ de: 'n0', para: 'n1' }], 'DOWN')
    expect(r.direction).toBe('DOWN')
  })

  it('sem nós devolve vazio', async () => {
    expect((await layoutDiagram([], [])).nodes).toEqual([])
  })
})
