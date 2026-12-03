import { describe, expect, it } from 'vitest'
import { EMPTY_BOARD, type BoardState } from '../../../../server/src/domain/board/lesson.ts'
import { editar } from '../../../../server/src/domain/board/editing.ts'

const comNota = (tamanho: 'pequeno' | 'medio' | 'grande' | 'titulo'): BoardState => ({
  ...EMPTY_BOARD,
  notas: [{ id: 'n1', texto: 'Fotossíntese', estilo: 'palavra-chave', tamanho }],
})

const tamanhoDe = (estado: BoardState) => estado.notas[0].tamanho

describe('editar: aumentar e diminuir o texto de uma anotação', () => {
  it('aumentar sobe um degrau (pequeno → medio → grande → titulo)', () => {
    const r = editar(comNota('pequeno'), 'n1', { ajuste: 'aumentar' })
    expect(r.ok && tamanhoDe(r.value.state)).toBe('medio')
  })

  it('diminuir desce um degrau', () => {
    const r = editar(comNota('grande'), 'n1', { ajuste: 'diminuir' })
    expect(r.ok && tamanhoDe(r.value.state)).toBe('medio')
  })

  it('não passa do maior nem do menor tamanho', () => {
    const maior = editar(comNota('titulo'), 'n1', { ajuste: 'aumentar' })
    const menor = editar(comNota('pequeno'), 'n1', { ajuste: 'diminuir' })
    expect(maior.ok && tamanhoDe(maior.value.state)).toBe('titulo')
    expect(menor.ok && tamanhoDe(menor.value.state)).toBe('pequeno')
  })

  it('tamanho absoluto continua funcionando', () => {
    const r = editar(comNota('medio'), 'n1', { tamanho: 'grande' })
    expect(r.ok && tamanhoDe(r.value.state)).toBe('grande')
  })
})
