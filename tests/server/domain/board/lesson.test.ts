import { describe, expect, it } from 'vitest'
import { EMPTY_BOARD, createdIds, clearBoard, type BoardState, type Node } from '../../../../server/src/domain/board/lesson.ts'
import { MAX_NOTES, writeNote } from '../../../../server/src/domain/board/notes.ts'
import { addDiagram } from '../../../../server/src/domain/board/diagram.ts'
import { deleteElements } from '../../../../server/src/domain/board/editing.ts'

const node = (id: string): Node => ({ id, rotulo: id, tipo: 'conceito' })
const ok = (r: { ok: boolean; value?: BoardState; error?: string }): BoardState => {
  if (!r.ok) throw new Error(r.error)
  return r.value!
}

describe('limpar', () => {
  it('resets everything, sets the title and changes the aulaId', () => {
    const s1 = ok(addDiagram(EMPTY_BOARD, [node('a')], []))
    const s2 = clearBoard(s1, 'Nova aula')
    expect(s2.titulo).toBe('Nova aula')
    expect(s2.nos).toHaveLength(0)
    expect(s2.aulaId).not.toBe(s1.aulaId)
  })
})

describe('acrescentarDiagrama', () => {
  it('adds across calls and allows linking to earlier ids', () => {
    const s1 = ok(addDiagram(EMPTY_BOARD, [node('a')], []))
    const s2 = ok(addDiagram(s1, [node('b')], [{ de: 'a', para: 'b' }]))
    expect(s2.nos.map((n) => n.id)).toEqual(['a', 'b'])
    expect(s2.ligacoes).toEqual([{ de: 'a', para: 'b' }])
    expect(s1.nos).toHaveLength(1) // immutable
  })

  it('ignores repeated nodes, repeated edges and self-loops', () => {
    const s = ok(
      addDiagram(
        EMPTY_BOARD,
        [node('a'), node('a'), node('b')],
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

  it('refuses to go past 12 nodes, without changing the state, with a message asking to summarize', () => {
    const s = ok(
      addDiagram(
        EMPTY_BOARD,
        Array.from({ length: 11 }, (_, i) => node(`n${i}`)),
        [],
      ),
    )
    const r = addDiagram(s, [node('x'), node('y'), node('z')], [])
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/11 nós.*14.*limite 12.*Resuma/s)
  })

  it('refuses an edge to an unknown id and lists the valid ids', () => {
    const r = addDiagram(EMPTY_BOARD, [node('api')], [{ de: 'api', para: 'banco' }])
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain("o id 'banco' não existe. Ids existentes: api")
  })
})

describe('escrever', () => {
  it('generates nota_N ids when none is given, and uses the given id', () => {
    const s1 = ok(writeNote(EMPTY_BOARD, { texto: 'HTTP', estilo: 'palavra-chave' }))
    const s2 = ok(writeNote(s1, { id: 'formula_energia', texto: 'E = mc²', estilo: 'formula' }))
    const s3 = ok(writeNote(s2, { texto: 'GET', estilo: 'lista' }))
    expect(s3.notas.map((n) => [n.id, n.estilo])).toEqual([
      ['nota_1', 'palavra-chave'],
      ['formula_energia', 'formula'],
      ['nota_3', 'lista'],
    ])
  })

  it('keeps ids unique across nodes and notes', () => {
    const s = ok(addDiagram(EMPTY_BOARD, [node('api')], []))
    expect(writeNote(s, { id: 'api', texto: 'x', estilo: 'lista' }).ok).toBe(false)
    const s2 = ok(writeNote(EMPTY_BOARD, { id: 'http', texto: 'HTTP', estilo: 'palavra-chave' }))
    const r = addDiagram(s2, [node('http')], [])
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/já é usado por uma anotação/)
  })

  it('never generates an id that is already in use', () => {
    const s = ok(writeNote(EMPTY_BOARD, { id: 'nota_1', texto: 'a', estilo: 'lista' }))
    expect(ok(writeNote(s, { texto: 'b', estilo: 'lista' })).notas[1].id).toBe('nota_2')
  })

  it('refuses to go past the notes limit', () => {
    let s = EMPTY_BOARD
    for (let i = 0; i < MAX_NOTES; i++) s = ok(writeNote(s, { texto: `t${i}`, estilo: 'lista' }))
    expect(writeNote(s, { texto: 'mais uma', estilo: 'lista' }).ok).toBe(false)
  })
})

describe('idsCriados', () => {
  it('lists only what is new; in a new lesson lists everything', () => {
    const a = ok(addDiagram(EMPTY_BOARD, [node('a')], []))
    const b = ok(writeNote(ok(addDiagram(a, [node('b')], [])), { texto: 'x', estilo: 'lista' }))
    expect(createdIds(a, b)).toEqual(['b', 'nota_1'])
    expect(createdIds(b, clearBoard(b, 'Nova'))).toEqual([])
  })
})

describe('apagar', () => {
  it('deletes nodes and notes; a deleted node takes its edges; unknown ids become a warning', () => {
    const base = ok(
      writeNote(
        ok(
          addDiagram(
            EMPTY_BOARD,
            [node('a'), node('b'), node('c')],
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
    const r = deleteElements(base, ['b', 'nota_x', 'fantasma'])
    expect(r.apagados).toEqual(['b', 'nota_x'])
    expect(r.inexistentes).toEqual(['fantasma'])
    expect(r.ligacoesRemovidas).toBe(2)
    expect(r.state.nos.map((n) => n.id)).toEqual(['a', 'c'])
    expect(r.state.ligacoes).toEqual([{ de: 'a', para: 'c' }])
    expect(r.state.notas).toEqual([])
    expect(base.nos).toHaveLength(3) // immutable
  })
})
