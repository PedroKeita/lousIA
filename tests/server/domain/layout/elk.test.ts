import { describe, expect, it } from 'vitest'
import { layoutDiagram } from '../../../../server/src/domain/layout/elk.ts'
import { DIAGRAMA_ORIGEM } from '../../../../server/src/domain/layout/regions.ts'
import type { Ligacao, No } from '../../../../server/src/domain/board/lesson.ts'
import { LEGENDA_H } from '../../../../shared/board.ts'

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
    const r = await layoutDiagram(nos(3), [
      { de: 'n0', para: 'n1' },
      { de: 'n1', para: 'n2' },
    ])
    expect(r.direction).toBe('RIGHT')
  })

  it('mantém a direção anterior quando a outra não é muito melhor', async () => {
    const r = await layoutDiagram(nos(2), [{ de: 'n0', para: 'n1' }], 'DOWN')
    expect(r.direction).toBe('DOWN')
  })

  it('imagens + nós: sem sobreposição e a imagem recebe o tamanho dela (+ legenda)', async () => {
    const img = (id: string, w: number, h: number): No => ({
      id,
      rotulo: 'legenda',
      tipo: 'imagem',
      imagem: { src: `/imagens/${'a'.repeat(64)}.png`, mime: 'image/png', w, h },
    })
    const ns: No[] = [...nos(5), img('sol', 380, 380), img('mapa', 260, 130)]
    const ls: Ligacao[] = [
      { de: 'sol', para: 'n0' },
      { de: 'n0', para: 'n1' },
      { de: 'mapa', para: 'n2' },
      { de: 'n2', para: 'n3' },
      { de: 'n3', para: 'n4' },
    ]
    const { nodes: placed } = await layoutDiagram(ns, ls)
    const sol = placed.find((p) => p.id === 'sol')!
    expect(sol.w).toBe(380)
    expect(sol.h).toBe(380 + LEGENDA_H)
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) expect(overlaps(placed[i], placed[j]), `${placed[i].id} x ${placed[j].id}`).toBe(false)
    }
  })

  it('sem nós devolve vazio', async () => {
    expect((await layoutDiagram([], [])).nodes).toEqual([])
  })
})

describe('areas', () => {
  it('sem diagrama, as colunas começam na esquerda; com diagrama, ficam à direita dele', async () => {
    const { areas } = await import('../../../../server/src/domain/layout/regions.ts')
    const vazio = areas({ w: 0, h: 0 }, true)
    expect(vazio.notas.x).toBe(DIAGRAMA_ORIGEM.x)
    expect(vazio.correcoes!.x).toBeGreaterThan(vazio.notas.x + vazio.notas.w)
    const cheio = areas({ w: 900, h: 300 }, false)
    expect(cheio.notas.x).toBeGreaterThan(900)
    expect(cheio.correcoes).toBeUndefined()
  })
})
