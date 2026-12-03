import { describe, expect, it } from 'vitest'
import { BoardStateSchema } from '../../../../server/src/domain/board/schema.ts'
import { migrateDeckFile, migrateStorageFile } from '../../../../server/src/infrastructure/storage/legacy-v1.ts'

const SHA = 'a'.repeat(64)

/** A lousa.json written by LousIA before the English refactor. */
const v1File = {
  versao: 1,
  salvoEm: '2026-12-01T10:00:00.000Z',
  estado: {
    aulaId: '7',
    titulo: 'Fotossíntese',
    nos: [
      { id: 'luz', rotulo: 'Luz do sol', tipo: 'externo' },
      { id: 'folha', rotulo: 'Folha', tipo: 'processo', cor: 'green' },
      { id: 'foto', rotulo: 'Uma folha', tipo: 'imagem', imagem: { src: `/imagens/${SHA}.png`, mime: 'image/png', w: 10, h: 10 } },
    ],
    ligacoes: [{ de: 'luz', para: 'folha', rotulo: 'energia' }],
    notas: [{ id: 'nota_1', texto: 'Clorofila', estilo: 'palavra-chave', tamanho: 'grande' }],
    correcoes: [{ id: 'correcao_1', errado: 'I has', certo: 'I have', explicacao: 'have com I', idioma: 'en' }],
    vocabulario: [{ id: 'vocab_1', palavra: 'leaf', traducao: 'folha', exemplo: 'A leaf.', idioma: 'en' }],
    ocultos: ['luz'],
    marcacoes: [{ id: 'm1', tipo: 'desenho', cobre: ['folha'], toca: [], perto: [], ancora: ['folha'], criadaEm: 5, shape: {} }],
    posicoes: { nota_1: { x: 1, y: 2 } },
    tabelas: [{ id: 't', titulo: 'A × B', colunas: ['', 'A', 'B'], linhas: [['x', '1', '2']] }],
  },
}

describe('reading files saved before the English refactor', () => {
  it('converts a version-1 lousa.json into a valid current board state', () => {
    const migrated = migrateStorageFile(v1File) as { version: number; savedAt: string; state: unknown }
    expect(migrated.version).toBe(2)
    expect(migrated.savedAt).toBe('2026-12-01T10:00:00.000Z')
    const state = BoardStateSchema.parse(migrated.state)
    expect(state.title).toBe('Fotossíntese')
    expect(state.nodes.map((n) => n.kind)).toEqual(['external', 'process', 'image'])
    expect(state.nodes[2].image?.src).toBe(`/images/${SHA}.png`)
    expect(state.edges).toEqual([{ from: 'luz', to: 'folha', label: 'energia' }])
    expect(state.notes[0]).toMatchObject({ text: 'Clorofila', style: 'keyword', size: 'large' })
    expect(state.corrections[0]).toMatchObject({ wrong: 'I has', right: 'I have', explanation: 'have com I', language: 'en' })
    expect(state.vocabulary[0]).toMatchObject({ word: 'leaf', translation: 'folha', example: 'A leaf.' })
    expect(state.hidden).toEqual(['luz'])
    expect(state.markups[0]).toMatchObject({ kind: 'drawing', covers: ['folha'], anchor: ['folha'], createdAt: 5 })
    expect(state.positions).toEqual({ nota_1: { x: 1, y: 2 } })
    expect(state.tables[0]).toMatchObject({ title: 'A × B', columns: ['', 'A', 'B'], rows: [['x', '1', '2']] })
  })

  it('leaves a current (version-2) file untouched', () => {
    const current = { version: 2, savedAt: 'x', state: {} }
    expect(migrateStorageFile(current)).toBe(current)
  })

  it('converts a version-1 flashcards.json', () => {
    const migrated = migrateDeckFile({
      versao: 1,
      cards: [
        {
          id: 'c1',
          frente: 'leaf',
          verso: 'folha',
          origem: 'vocabulario',
          aula: 'Fotossíntese',
          criadoEm: '2026-12-01',
          agenda: { intervalo: 1, facilidade: 2.5, repeticoes: 0, proxima: '2026-12-02' },
        },
      ],
    }) as { version: number; cards: unknown[] }
    expect(migrated.version).toBe(2)
    expect(migrated.cards[0]).toEqual({
      id: 'c1',
      front: 'leaf',
      back: 'folha',
      source: 'vocabulary',
      lesson: 'Fotossíntese',
      createdAt: '2026-12-01',
      schedule: { interval: 1, ease: 2.5, repetitions: 0, next: '2026-12-02' },
    })
  })
})
