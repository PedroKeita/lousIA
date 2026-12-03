import { describe, expect, it } from 'vitest'
import { estiloDaCelula, temColunaDeRotulos } from '../../../web/src/board/tables.ts'

describe('estilo das células da tabela', () => {
  it('cabeçalho preenchido; coluna de rótulos destacada; demais só com borda', () => {
    expect(estiloDaCelula(0, 1, true)).toEqual({ color: 'light-violet', fill: 'solid' })
    expect(estiloDaCelula(2, 0, true)).toEqual({ color: 'violet', fill: 'semi' })
    expect(estiloDaCelula(2, 0, false)).toEqual({ color: 'grey', fill: 'none' })
    expect(estiloDaCelula(1, 2, true)).toEqual({ color: 'grey', fill: 'none' })
  })

  it('cabeçalho da 1ª coluna vazio = coluna de rótulos das linhas', () => {
    expect(temColunaDeRotulos({ colunas: ['', 'A', 'B'] })).toBe(true)
    expect(temColunaDeRotulos({ colunas: ['Nome', 'Idade'] })).toBe(false)
  })
})
