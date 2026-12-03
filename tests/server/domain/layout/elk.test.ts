import { describe, expect, it } from 'vitest'
import { layoutDiagram } from '../../../../server/src/domain/layout/elk.ts'
import { DIAGRAM_ORIGIN } from '../../../../server/src/domain/layout/regions.ts'
import type { Edge, Node } from '../../../../server/src/domain/board/lesson.ts'
import { CAPTION_H } from '../../../../shared/board.ts'

const nodes = (n: number): Node[] =>
  Array.from({ length: n }, (_, i) => ({ id: `n${i}`, rotulo: `Conceito número ${i}`, tipo: 'conceito' }))

const overlaps = (a: { x: number; y: number; w: number; h: number }, b: typeof a) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

describe('layoutDiagram', () => {
  it('12 nodes: no overlap and everything inside the reported size', async () => {
    const ns = nodes(12)
    const ls: Edge[] = ns.slice(1).map((n, i) => ({ de: i < 5 ? 'n0' : `n${i}`, para: n.id, rotulo: 'liga' }))
    const { nodes: placed, size } = await layoutDiagram(ns, ls)
    expect(placed).toHaveLength(12)
    for (let i = 0; i < placed.length; i++) {
      const p = placed[i]
      expect(p.x).toBeGreaterThanOrEqual(DIAGRAM_ORIGIN.x)
      expect(p.y).toBeGreaterThanOrEqual(DIAGRAM_ORIGIN.y)
      expect(p.x + p.w).toBeLessThanOrEqual(DIAGRAM_ORIGIN.x + size.w + 0.001)
      expect(p.y + p.h).toBeLessThanOrEqual(DIAGRAM_ORIGIN.y + size.h + 0.001)
      for (let j = i + 1; j < placed.length; j++) expect(overlaps(p, placed[j])).toBe(false)
    }
  })

  it('respects the declaration order even with a cycle', async () => {
    const ls: Edge[] = [
      { de: 'n0', para: 'n1' },
      { de: 'n1', para: 'n2' },
      { de: 'n2', para: 'n3' },
      { de: 'n3', para: 'n0' },
    ]
    const { nodes: placed } = await layoutDiagram(nodes(4), ls)
    const pos = Object.fromEntries(placed.map((p) => [p.id, p.x + p.y]))
    expect(pos.n0).toBeLessThan(pos.n3)
  })

  it('lays out a short chain horizontally (default direction)', async () => {
    const r = await layoutDiagram(nodes(3), [
      { de: 'n0', para: 'n1' },
      { de: 'n1', para: 'n2' },
    ])
    expect(r.direction).toBe('RIGHT')
  })

  it('keeps the previous direction when the other one is not much better', async () => {
    const r = await layoutDiagram(nodes(2), [{ de: 'n0', para: 'n1' }], 'DOWN')
    expect(r.direction).toBe('DOWN')
  })

  it('images + nodes: no overlap and the image gets its own size (+ caption)', async () => {
    const img = (id: string, w: number, h: number): Node => ({
      id,
      rotulo: 'legenda',
      tipo: 'imagem',
      imagem: { src: `/imagens/${'a'.repeat(64)}.png`, mime: 'image/png', w, h },
    })
    const ns: Node[] = [...nodes(5), img('sol', 380, 380), img('mapa', 260, 130)]
    const ls: Edge[] = [
      { de: 'sol', para: 'n0' },
      { de: 'n0', para: 'n1' },
      { de: 'mapa', para: 'n2' },
      { de: 'n2', para: 'n3' },
      { de: 'n3', para: 'n4' },
    ]
    const { nodes: placed } = await layoutDiagram(ns, ls)
    const sun = placed.find((p) => p.id === 'sol')!
    expect(sun.w).toBe(380)
    expect(sun.h).toBe(380 + CAPTION_H)
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) expect(overlaps(placed[i], placed[j]), `${placed[i].id} x ${placed[j].id}`).toBe(false)
    }
  })

  it('returns empty without nodes', async () => {
    expect((await layoutDiagram([], [])).nodes).toEqual([])
  })
})

describe('areas', () => {
  it('starts the columns on the left without a diagram; with a diagram they sit to its right', async () => {
    const { areas } = await import('../../../../server/src/domain/layout/regions.ts')
    const empty = areas({ w: 0, h: 0 }, true)
    expect(empty.notas.x).toBe(DIAGRAM_ORIGIN.x)
    expect(empty.correcoes!.x).toBeGreaterThan(empty.notas.x + empty.notas.w)
    const full = areas({ w: 900, h: 300 }, false)
    expect(full.notas.x).toBeGreaterThan(900)
    expect(full.correcoes).toBeUndefined()
  })
})
