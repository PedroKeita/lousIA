import { describe, expect, it } from 'vitest'
import { BoardStore, deleteByUser } from '../../../server/src/application/board-store.ts'
import { EMPTY_BOARD } from '../../../server/src/domain/board/lesson.ts'
import { InboundMsgSchema } from '../../../shared/board.ts'

const lesson = {
  ...EMPTY_BOARD,
  lessonId: '3',
  title: 'T',
  nodes: [{ id: 'luz', label: 'Luz', kind: 'external' as const }],
  notes: [{ id: 'n1', text: 'x', style: 'list' as const, size: 'medium' as const }],
}

describe('the user deletes elements on the page', () => {
  it('the server removes the element from the state (the snapshot does not recreate it)', async () => {
    const store = new BoardStore()
    await store.replace(lesson)
    await deleteByUser(store, '3', ['n1'])
    expect(store.getState().notes).toEqual([])
    expect(store.getView().notes).toEqual([])
  })

  it('ignores a message from another lesson (stale page)', async () => {
    const store = new BoardStore()
    await store.replace(lesson)
    await deleteByUser(store, '2', ['luz'])
    expect(store.getState().nodes).toHaveLength(1)
  })

  it('accepts the "delete" message in the contract and rejects an empty list', () => {
    expect(InboundMsgSchema.safeParse({ type: 'delete', lessonId: '3', ids: ['luz'] }).success).toBe(true)
    expect(InboundMsgSchema.safeParse({ type: 'delete', lessonId: '3', ids: [] }).success).toBe(false)
  })
})
