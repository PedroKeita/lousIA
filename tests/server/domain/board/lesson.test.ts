import { describe, expect, it } from 'vitest'
import { EMPTY_BOARD, createdIds, clearBoard, type BoardState, type Node } from '../../../../server/src/domain/board/lesson.ts'
import { MAX_NOTES, writeNote } from '../../../../server/src/domain/board/notes.ts'
import { addDiagram } from '../../../../server/src/domain/board/diagram.ts'
import { deleteElements } from '../../../../server/src/domain/board/editing.ts'

const node = (id: string): Node => ({ id, label: id, kind: 'concept' })
const ok = (r: { ok: boolean; value?: BoardState; error?: string }): BoardState => {
  if (!r.ok) throw new Error(r.error)
  return r.value!
}

describe('clearBoard', () => {
  it('resets everything, sets the title and changes the aulaId', () => {
    const s1 = ok(addDiagram(EMPTY_BOARD, [node('a')], []))
    const s2 = clearBoard(s1, 'Nova aula')
    expect(s2.title).toBe('Nova aula')
    expect(s2.nodes).toHaveLength(0)
    expect(s2.lessonId).not.toBe(s1.lessonId)
  })
})

describe('addDiagram', () => {
  it('adds across calls and allows linking to earlier ids', () => {
    const s1 = ok(addDiagram(EMPTY_BOARD, [node('a')], []))
    const s2 = ok(addDiagram(s1, [node('b')], [{ from: 'a', to: 'b' }]))
    expect(s2.nodes.map((n) => n.id)).toEqual(['a', 'b'])
    expect(s2.edges).toEqual([{ from: 'a', to: 'b' }])
    expect(s1.nodes).toHaveLength(1) // immutable
  })

  it('ignores repeated nodes, repeated edges and self-loops', () => {
    const s = ok(
      addDiagram(
        EMPTY_BOARD,
        [node('a'), node('a'), node('b')],
        [
          { from: 'a', to: 'b' },
          { from: 'a', to: 'b' },
          { from: 'a', to: 'a' },
        ],
      ),
    )
    expect(s.nodes).toHaveLength(2)
    expect(s.edges).toHaveLength(1)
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
    const r = addDiagram(EMPTY_BOARD, [node('api')], [{ from: 'api', to: 'banco' }])
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain("o id 'banco' não existe. Ids existentes: api")
  })
})

describe('writeNote', () => {
  it('generates note_N ids when none is given, and uses the given id', () => {
    const s1 = ok(writeNote(EMPTY_BOARD, { text: 'HTTP', style: 'keyword' }))
    const s2 = ok(writeNote(s1, { id: 'formula_energia', text: 'E = mc²', style: 'formula' }))
    const s3 = ok(writeNote(s2, { text: 'GET', style: 'list' }))
    expect(s3.notes.map((n) => [n.id, n.style])).toEqual([
      ['note_1', 'keyword'],
      ['formula_energia', 'formula'],
      ['note_3', 'list'],
    ])
  })

  it('keeps ids unique across nodes and notes', () => {
    const s = ok(addDiagram(EMPTY_BOARD, [node('api')], []))
    expect(writeNote(s, { id: 'api', text: 'x', style: 'list' }).ok).toBe(false)
    const s2 = ok(writeNote(EMPTY_BOARD, { id: 'http', text: 'HTTP', style: 'keyword' }))
    const r = addDiagram(s2, [node('http')], [])
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/já é usado por uma anotação/)
  })

  it('never generates an id that is already in use', () => {
    const s = ok(writeNote(EMPTY_BOARD, { id: 'note_1', text: 'a', style: 'list' }))
    expect(ok(writeNote(s, { text: 'b', style: 'list' })).notes[1].id).toBe('note_2')
  })

  it('refuses to go past the notes limit', () => {
    let s = EMPTY_BOARD
    for (let i = 0; i < MAX_NOTES; i++) s = ok(writeNote(s, { text: `t${i}`, style: 'list' }))
    expect(writeNote(s, { text: 'mais uma', style: 'list' }).ok).toBe(false)
  })
})

describe('createdIds', () => {
  it('lists only what is new; in a new lesson lists everything', () => {
    const a = ok(addDiagram(EMPTY_BOARD, [node('a')], []))
    const b = ok(writeNote(ok(addDiagram(a, [node('b')], [])), { text: 'x', style: 'list' }))
    expect(createdIds(a, b)).toEqual(['b', 'note_1'])
    expect(createdIds(b, clearBoard(b, 'Nova'))).toEqual([])
  })
})

describe('delete', () => {
  it('deletes nodes and notes; a deleted node takes its edges; unknown ids become a warning', () => {
    const base = ok(
      writeNote(
        ok(
          addDiagram(
            EMPTY_BOARD,
            [node('a'), node('b'), node('c')],
            [
              { from: 'a', to: 'b' },
              { from: 'b', to: 'c' },
              { from: 'a', to: 'c' },
            ],
          ),
        ),
        {
          id: 'note_x',
          text: 'x',
          style: 'list',
        },
      ),
    )
    const r = deleteElements(base, ['b', 'note_x', 'fantasma'])
    expect(r.deleted).toEqual(['b', 'note_x'])
    expect(r.missing).toEqual(['fantasma'])
    expect(r.removedEdges).toBe(2)
    expect(r.state.nodes.map((n) => n.id)).toEqual(['a', 'c'])
    expect(r.state.edges).toEqual([{ from: 'a', to: 'c' }])
    expect(r.state.notes).toEqual([])
    expect(base.nodes).toHaveLength(3) // immutable
  })
})
