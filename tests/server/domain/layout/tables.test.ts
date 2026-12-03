import { describe, expect, it } from 'vitest'
import { GAP_TABELAS, TITULO_TABELA_H, medirTabela, posicionarTabelas } from '../../../../server/src/domain/layout/tables.ts'

const t = {
  id: 't',
  colunas: ['', 'Present perfect', 'Past simple'],
  linhas: [['Estrutura', 'have/has + particípio', 'verbo no passado (saw)']],
}

describe('medirTabela', () => {
  it('uma largura por coluna e uma altura por linha (cabeçalho incluso)', () => {
    const m = medirTabela(t)
    expect(m.larguras).toHaveLength(3)
    expect(m.alturas).toHaveLength(2)
    expect(m.w).toBe(m.larguras.reduce((a, b) => a + b, 0))
  })

  it('texto longo quebra em mais linhas: a linha fica mais alta', () => {
    const curta = medirTabela(t).alturas[1]
    const longa = medirTabela({ ...t, linhas: [['Sinais', 'already, yet, ever, never, for, since, just, so far, recently', 'yesterday']] })
      .alturas[1]
    expect(longa).toBeGreaterThan(curta)
  })
})

describe('posicionarTabelas', () => {
  it('empilha a partir da origem, reservando o título; posição fixa não ocupa o bloco', () => {
    const a = { ...t, id: 'a', titulo: 'Tempos' }
    const b = { ...t, id: 'b' }
    const c = { ...t, id: 'c' }
    const r = posicionarTabelas([a, b, c], { x: 0, y: 100 }, { c: { x: 900, y: 50 } })
    expect(r.tabelas[0]).toMatchObject({ x: 0, y: 100 + TITULO_TABELA_H })
    const alturaA = medirTabela(a).h
    expect(r.tabelas[1]).toMatchObject({ x: 0, y: 100 + alturaA + GAP_TABELAS })
    expect(r.tabelas[2]).toMatchObject({ x: 900, y: 50 })
    expect(r.bloco.h).toBe(alturaA + GAP_TABELAS + medirTabela(b).h)
  })

  it('sem tabelas: bloco vazio', () => {
    expect(posicionarTabelas([], { x: 0, y: 0 }, {}).bloco).toEqual({ w: 0, h: 0 })
  })
})
