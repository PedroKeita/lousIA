import { describe, expect, it } from 'vitest'
import type { BoardView } from '../../../shared/board.ts'
import { buildBoardScene } from '../../../web/src/canvas/build-scene.ts'
import { elementOfId, isBoardId } from '../../../web/src/canvas/ids.ts'
import { boardChanges, userElements } from '../../../web/src/canvas/scene-diff.ts'
import { readUserChanges } from '../../../web/src/interaction/user-changes.ts'

const area = { x: 0, y: 0, w: 100, h: 100 }
const board = {
  lessonId: '1',
  title: 'Luz',
  nodes: [
    { id: 'sol', label: 'Sol', kind: 'concept', x: 0, y: 0, w: 120, h: 60 },
    { id: 'olho', label: 'Olho', kind: 'actor', x: 300, y: 0, w: 120, h: 60 },
  ],
  edges: [{ from: 'sol', to: 'olho', label: 'raio' }],
  notes: [{ id: 'n1', text: 'fótons', style: 'keyword', size: 'm' }],
  areas: { title: area, diagram: area, notes: area },
  markups: [],
  corrections: [],
  vocabulary: [],
  hidden: [],
  tables: [],
} as unknown as BoardView

describe('buildBoardScene', () => {
  it('gives every element a stable board id that maps back to the lesson element', () => {
    const ids = buildBoardScene(board).map((s) => (s as { id: string }).id)
    expect(ids).toEqual(expect.arrayContaining(['board_node_sol', 'board_node_olho', 'board_edge_sol__olho', 'board_note_n1']))
    expect(ids.every(isBoardId)).toBe(true)
    expect(elementOfId('board_node_sol')).toEqual({ kind: 'node', element: 'sol' })
    expect(elementOfId('board_edge_sol__olho')).toBeNull()
  })

  it('is deterministic (the same board draws the same scene)', () => {
    expect(buildBoardScene(board)).toEqual(buildBoardScene(board))
  })
})

const el = (id: string, x: number, y: number, extra: object = {}) => ({ id, type: 'rectangle', x, y, width: 10, height: 10, ...extra })

describe('boardChanges', () => {
  const produced = new Map([
    ['board_node_sol', { x: 0, y: 0, width: 10, height: 10 }],
    ['board_node_olho', { x: 300, y: 0, width: 10, height: 10 }],
  ])

  it('reports moved and removed board elements, never user drawings', () => {
    const scene = [el('board_node_sol', 50, 0), el('board_node_olho', 300, 0, { isDeleted: true }), el('user', 1, 1)]
    const { removed, changed } = boardChanges(produced, scene)
    expect(removed).toEqual(['board_node_olho'])
    expect(changed.map((e) => e.id)).toEqual(['board_node_sol'])
  })

  it('ignores a text box re-measured by the font (size change on a non-image)', () => {
    const scene = [el('board_node_sol', 0, 0, { width: 40 }), el('board_node_olho', 300, 0)]
    expect(boardChanges(produced, scene)).toEqual({ removed: [], changed: [] })
  })

  it('userElements leaves out board labels and deleted strokes', () => {
    const scene = [
      el('board_node_sol', 0, 0),
      el('l', 0, 0, { containerId: 'board_node_sol' }),
      el('u', 0, 0),
      el('d', 0, 0, { isDeleted: true }),
    ]
    expect(userElements(scene).map((e) => e.id)).toEqual(['u'])
  })
})

describe('readUserChanges', () => {
  it('turns scene changes into delete/move messages and acknowledges them', () => {
    const acknowledged: string[] = []
    const port = {
      scene: () => [el('board_node_sol', 50, 70)],
      produced: () =>
        new Map([
          ['board_node_sol', { x: 0, y: 0, width: 10, height: 10 }],
          ['board_note_n1', { x: 0, y: 0, width: 10, height: 10 }],
        ]),
      busy: () => false,
      board: () => board,
      markups: () => [],
      acknowledge: (changed: readonly { id: string }[], removed: readonly string[]) =>
        acknowledged.push(...changed.map((e) => e.id), ...removed),
    }
    expect(readUserChanges(port)).toEqual({ deleted: ['n1'], moves: [{ id: 'sol', x: 50, y: 70 }], markups: null })
    expect(acknowledged).toEqual(['board_node_sol', 'board_note_n1'])
  })
})
