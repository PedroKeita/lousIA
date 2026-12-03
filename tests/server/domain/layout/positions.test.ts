import { describe, expect, it } from 'vitest'
import type { BoardView } from '../../../../shared/board.ts'
import { boardBox, resolvePosition } from '../../../../server/src/domain/layout/positions.ts'
import { GAP, NOTES_W } from '../../../../server/src/domain/layout/regions.ts'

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
      notas: { x: 864, y: 110, w: NOTES_W, h: 500 },
    },
    marcacoes: [],
    tabelas: [],
    ...over,
  }) as BoardView

describe('resolverPosicao', () => {
  it('lugar: the element is centred on the place point inside the board', () => {
    const r = resolvePosition(view(), 'luz', { lugar: 'centro' })
    // board = 900 x 610 (title to notes); center = (450, 305); 150x84 node → corner (375, 263)
    expect(r).toEqual({ ok: true, value: { x: 375, y: 263 } })
  })

  it('ao_lado_de: sits to the right of the target, at the same height, with a GAP', () => {
    const r = resolvePosition(view(), 'luz', { lugar: 'canto_superior_direito' })
    expect(r.ok).toBe(true)
    const v = view({ notas: [{ id: 'a', texto: 'Um', estilo: 'lista', tamanho: 'medio', x: 10, y: 20 }] as BoardView['notas'] })
    const side = resolvePosition(v, 'luz', { ao_lado_de: 'a' })
    expect(side).toEqual({ ok: true, value: { x: 10 + NOTES_W + GAP, y: 20 } })
  })

  it('abaixo_de: sits below the target, left-aligned with it', () => {
    const r = resolvePosition(view(), 'n1', { abaixo_de: 'luz' })
    expect(r).toEqual({ ok: true, value: { x: 100, y: 200 + 84 + GAP } })
  })

  it('a note in the automatic stack cannot be a reference: asks for a place first', () => {
    const r = resolvePosition(view(), 'luz', { ao_lado_de: 'n1' })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/empilhamento automático/)
  })

  it('refuses an unknown id and an element relative to itself', () => {
    expect(resolvePosition(view(), 'nada', { lugar: 'centro' }).ok).toBe(false)
    expect(resolvePosition(view(), 'luz', { ao_lado_de: 'luz' }).ok).toBe(false)
  })

  it('boardBox covers the title and the notes column', () => {
    expect(boardBox(view())).toEqual({ x: 0, y: 0, w: 900, h: 610 })
  })
})
