import { describe, expect, it } from 'vitest'
import type { BoardView } from '../../../../shared/board.ts'
import { caixaDaLousa, resolverPosicao } from '../../../../server/src/domain/layout/positions.ts'
import { GAP, NOTAS_W } from '../../../../server/src/domain/layout/regions.ts'

const view = (over: Partial<BoardView> = {}): BoardView =>
  ({
    aulaId: '1',
    titulo: 'T',
    nos: [{ id: 'luz', rotulo: 'Luz', tipo: 'externo', x: 100, y: 200, w: 150, h: 84 }],
    ligacoes: [],
    notas: [{ id: 'n1', texto: 'Clorofila', estilo: 'palavra-chave', tamanho: 'medio' }],
    correcoes: [],
    vocabulario: [],
    ocultos: [],
    areas: {
      titulo: { x: 0, y: 0, w: 900, h: 70 },
      diagrama: { x: 0, y: 110, w: 800, h: 500 },
      notas: { x: 864, y: 110, w: NOTAS_W, h: 500 },
    },
    marcacoes: [],
    tabelas: [],
    ...over,
  }) as BoardView

describe('resolverPosicao', () => {
  it('lugar: o elemento fica centralizado no ponto do lugar dentro da lousa', () => {
    const r = resolverPosicao(view(), 'luz', { lugar: 'centro' })
    // lousa = 900 x 610 (título até notas); centro = (450, 305); nó 150x84 → canto (375, 263)
    expect(r).toEqual({ ok: true, value: { x: 375, y: 263 } })
  })

  it('ao_lado_de: fica à direita do alvo, na mesma altura, com espaço GAP', () => {
    const r = resolverPosicao(view(), 'luz', { lugar: 'canto_superior_direito' })
    expect(r.ok).toBe(true)
    const v = view({ notas: [{ id: 'a', texto: 'Um', estilo: 'lista', tamanho: 'medio', x: 10, y: 20 }] as BoardView['notas'] })
    const lado = resolverPosicao(v, 'luz', { ao_lado_de: 'a' })
    expect(lado).toEqual({ ok: true, value: { x: 10 + NOTAS_W + GAP, y: 20 } })
  })

  it('abaixo_de: fica embaixo do alvo, alinhado à esquerda dele', () => {
    const r = resolverPosicao(view(), 'n1', { abaixo_de: 'luz' })
    expect(r).toEqual({ ok: true, value: { x: 100, y: 200 + 84 + GAP } })
  })

  it('anotação do empilhamento automático não serve de referência: pede um lugar antes', () => {
    const r = resolverPosicao(view(), 'luz', { ao_lado_de: 'n1' })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/empilhamento automático/)
  })

  it('id inexistente e elemento em relação a si mesmo são recusados', () => {
    expect(resolverPosicao(view(), 'nada', { lugar: 'centro' }).ok).toBe(false)
    expect(resolverPosicao(view(), 'luz', { ao_lado_de: 'luz' }).ok).toBe(false)
  })

  it('caixaDaLousa cobre o título e a coluna de anotações', () => {
    expect(caixaDaLousa(view())).toEqual({ x: 0, y: 0, w: 900, h: 610 })
  })
})
