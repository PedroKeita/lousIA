import { describe, expect, it } from 'vitest'
import { EMPTY_BOARD, type BoardState } from '../../../../server/src/domain/board/lesson.ts'
import { editElement } from '../../../../server/src/domain/board/editing.ts'

const withNote = (size: 'small' | 'medium' | 'large' | 'title'): BoardState => ({
  ...EMPTY_BOARD,
  notes: [{ id: 'n1', text: 'Fotossíntese', style: 'keyword', size: size }],
})

const sizeOf = (state: BoardState) => state.notes[0].size

describe('editElement: growing and shrinking a note text', () => {
  it('aumentar goes one step up (pequeno → medio → grande → titulo)', () => {
    const r = editElement(withNote('small'), 'n1', { adjust: 'increase' })
    expect(r.ok && sizeOf(r.value.state)).toBe('medium')
  })

  it('diminuir goes one step down', () => {
    const r = editElement(withNote('large'), 'n1', { adjust: 'decrease' })
    expect(r.ok && sizeOf(r.value.state)).toBe('medium')
  })

  it('never goes past the largest or smallest size', () => {
    const largest = editElement(withNote('title'), 'n1', { adjust: 'increase' })
    const smallest = editElement(withNote('small'), 'n1', { adjust: 'decrease' })
    expect(largest.ok && sizeOf(largest.value.state)).toBe('title')
    expect(smallest.ok && sizeOf(smallest.value.state)).toBe('small')
  })

  it('tamanho absoluto continua funcionando', () => {
    const r = editElement(withNote('medium'), 'n1', { size: 'large' })
    expect(r.ok && sizeOf(r.value.state)).toBe('large')
  })
})
