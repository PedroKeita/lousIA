import { describe, expect, it } from 'vitest'
import { EMPTY_BOARD, idsCriados, limpar, type BoardState, type No } from '../../../../server/src/domain/board/lesson.ts'
import { MAX_NOTAS, escrever } from '../../../../server/src/domain/board/notes.ts'
import { acrescentarDiagrama } from '../../../../server/src/domain/board/diagram.ts'
import { apagar } from '../../../../server/src/domain/board/editing.ts'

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
    const s = ok(
      acrescentarDiagrama(
        EMPTY_BOARD,
        [no('a'), no('a'), no('b')],
        [
          { de: 'a', para: 'b' },
          { de: 'a', para: 'b' },
          { de: 'a', para: 'a' },
        ],
      ),
    )
    expect(s.nos).toHaveLength(2)
    expect(s.ligacoes).toHaveLength(1)
  })

  it('recusa passar de 12 nós, sem alterar o estado, com mensagem que pede para resumir', () => {
    const s = ok(
      acrescentarDiagrama(
        EMPTY_BOARD,
        Array.from({ length: 11 }, (_, i) => no(`n${i}`)),
        [],
      ),
    )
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
  it('gera ids nota_N quando não vêm, e usa o id informado', () => {
    const s1 = ok(escrever(EMPTY_BOARD, { texto: 'HTTP', estilo: 'palavra-chave' }))
    const s2 = ok(escrever(s1, { id: 'formula_energia', texto: 'E = mc²', estilo: 'formula' }))
    const s3 = ok(escrever(s2, { texto: 'GET', estilo: 'lista' }))
    expect(s3.notas.map((n) => [n.id, n.estilo])).toEqual([
      ['nota_1', 'palavra-chave'],
      ['formula_energia', 'formula'],
      ['nota_3', 'lista'],
    ])
  })

  it('ids são únicos entre nós e anotações', () => {
    const s = ok(acrescentarDiagrama(EMPTY_BOARD, [no('api')], []))
    expect(escrever(s, { id: 'api', texto: 'x', estilo: 'lista' }).ok).toBe(false)
    const s2 = ok(escrever(EMPTY_BOARD, { id: 'http', texto: 'HTTP', estilo: 'palavra-chave' }))
    const r = acrescentarDiagrama(s2, [no('http')], [])
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/já é usado por uma anotação/)
  })

  it('não gera um id que já está em uso', () => {
    const s = ok(escrever(EMPTY_BOARD, { id: 'nota_1', texto: 'a', estilo: 'lista' }))
    expect(ok(escrever(s, { texto: 'b', estilo: 'lista' })).notas[1].id).toBe('nota_2')
  })

  it('recusa passar do limite de anotações', () => {
    let s = EMPTY_BOARD
    for (let i = 0; i < MAX_NOTAS; i++) s = ok(escrever(s, { texto: `t${i}`, estilo: 'lista' }))
    expect(escrever(s, { texto: 'mais uma', estilo: 'lista' }).ok).toBe(false)
  })
})

describe('idsCriados', () => {
  it('lista só o que é novo; numa aula nova lista tudo', () => {
    const a = ok(acrescentarDiagrama(EMPTY_BOARD, [no('a')], []))
    const b = ok(escrever(ok(acrescentarDiagrama(a, [no('b')], [])), { texto: 'x', estilo: 'lista' }))
    expect(idsCriados(a, b)).toEqual(['b', 'nota_1'])
    expect(idsCriados(b, limpar(b, 'Nova'))).toEqual([])
  })
})

describe('apagar', () => {
  it('apaga nós e anotações; nó apagado leva as ligações dele; inexistentes viram aviso', () => {
    const base = ok(
      escrever(
        ok(
          acrescentarDiagrama(
            EMPTY_BOARD,
            [no('a'), no('b'), no('c')],
            [
              { de: 'a', para: 'b' },
              { de: 'b', para: 'c' },
              { de: 'a', para: 'c' },
            ],
          ),
        ),
        {
          id: 'nota_x',
          texto: 'x',
          estilo: 'lista',
        },
      ),
    )
    const r = apagar(base, ['b', 'nota_x', 'fantasma'])
    expect(r.apagados).toEqual(['b', 'nota_x'])
    expect(r.inexistentes).toEqual(['fantasma'])
    expect(r.ligacoesRemovidas).toBe(2)
    expect(r.state.nos.map((n) => n.id)).toEqual(['a', 'c'])
    expect(r.state.ligacoes).toEqual([{ de: 'a', para: 'c' }])
    expect(r.state.notas).toEqual([])
    expect(base.nos).toHaveLength(3) // imutável
  })
})
