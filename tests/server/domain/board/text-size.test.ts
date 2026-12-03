import { describe, expect, it } from 'vitest'
import { EMPTY_BOARD, type BoardState } from '../../../../server/src/domain/board/lesson.ts'
import { editElement } from '../../../../server/src/domain/board/editing.ts'

const withNote = (size: 'pequeno' | 'medio' | 'grande' | 'titulo'): BoardState => ({
  ...EMPTY_BOARD,
  notas: [{ id: 'n1', texto: 'Fotossíntese', estilo: 'palavra-chave', tamanho: size }],
})

const sizeOf = (state: BoardState) => state.notas[0].tamanho

describe('editElement: growing and shrinking a note text', () => {
  it('aumentar goes one step up (pequeno → medio → grande → titulo)', () => {
    const r = editElement(withNote('pequeno'), 'n1', { ajuste: 'aumentar' })
    expect(r.ok && sizeOf(r.value.state)).toBe('medio')
  })

  it('diminuir goes one step down', () => {
    const r = editElement(withNote('grande'), 'n1', { ajuste: 'diminuir' })
    expect(r.ok && sizeOf(r.value.state)).toBe('medio')
  })

  it('never goes past the largest or smallest size', () => {
    const largest = editElement(withNote('titulo'), 'n1', { ajuste: 'aumentar' })
    const smallest = editElement(withNote('pequeno'), 'n1', { ajuste: 'diminuir' })
    expect(largest.ok && sizeOf(largest.value.state)).toBe('titulo')
    expect(smallest.ok && sizeOf(smallest.value.state)).toBe('pequeno')
  })

  it('tamanho absoluto continua funcionando', () => {
    const r = editElement(withNote('medio'), 'n1', { tamanho: 'grande' })
    expect(r.ok && sizeOf(r.value.state)).toBe('grande')
  })
})
