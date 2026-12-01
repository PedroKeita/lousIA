import { describe, expect, it } from 'vitest'
import { EMPTY_BOARD, MAX_NOTAS, acrescentarDiagrama, escrever, limpar, type BoardState, type No } from './state.ts'

const no = (id: string): No => ({ id, rotulo: id, tipo: 'conceito' })
const ok = (r: { ok: boolean; value?: BoardState; error?: string }): BoardState => {
  if (!r.ok) throw new Error(r.error)
  return r.value!
}

describe('limpar', () => {
  it('zera tudo, define o título e troca o aulaId', () => {
    const s1 = ok(acrescentarDiagrama(EMPTY_BOARD, [no('a')], []))
    const s2 = limpar(s1, 'Nova aula')
    expect(s2.titulo).toBe('Nova aula')
    expect(s2.nos).toHaveLength(0)
    expect(s2.aulaId).not.toBe(s1.aulaId)
  })
})

describe('acrescentarDiagrama', () => {
  it('acrescenta entre chamadas e permite ligar a ids anteriores', () => {
    const s1 = ok(acrescentarDiagrama(EMPTY_BOARD, [no('a')], []))
    const s2 = ok(acrescentarDiagrama(s1, [no('b')], [{ de: 'a', para: 'b' }]))
    expect(s2.nos.map((n) => n.id)).toEqual(['a', 'b'])
    expect(s2.ligacoes).toEqual([{ de: 'a', para: 'b' }])
    expect(s1.nos).toHaveLength(1) // imutável
  })

  it('ignora nós repetidos, ligações repetidas e laços', () => {
    const s = ok(acrescentarDiagrama(EMPTY_BOARD, [no('a'), no('a'), no('b')], [{ de: 'a', para: 'b' }, { de: 'a', para: 'b' }, { de: 'a', para: 'a' }]))
    expect(s.nos).toHaveLength(2)
    expect(s.ligacoes).toHaveLength(1)
  })

  it('recusa passar de 12 nós, sem alterar o estado, com mensagem que pede para resumir', () => {
    const s = ok(acrescentarDiagrama(EMPTY_BOARD, Array.from({ length: 11 }, (_, i) => no(`n${i}`)), []))
    const r = acrescentarDiagrama(s, [no('x'), no('y'), no('z')], [])
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/11 nós.*14.*limite 12.*Resuma/s)
  })

  it('recusa ligação para id inexistente e lista os ids válidos', () => {
    const r = acrescentarDiagrama(EMPTY_BOARD, [no('api')], [{ de: 'api', para: 'banco' }])
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain("o id 'banco' não existe. Ids existentes: api")
  })
})

describe('escrever', () => {
  it('empilha notas com ids sequenciais', () => {
    const s = ok(escrever(ok(escrever(EMPTY_BOARD, 'HTTP', 'palavra-chave')), 'E = mc²', 'formula'))
    expect(s.notas.map((n) => [n.id, n.estilo])).toEqual([['n1', 'palavra-chave'], ['n2', 'formula']])
  })

  it('recusa passar do limite de anotações', () => {
    let s = EMPTY_BOARD
    for (let i = 0; i < MAX_NOTAS; i++) s = ok(escrever(s, `t${i}`, 'lista'))
    expect(escrever(s, 'mais uma', 'lista').ok).toBe(false)
  })
})
