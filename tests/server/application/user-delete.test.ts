import { describe, expect, it } from 'vitest'
import { BoardStore, deleteByUser } from '../../../server/src/application/board-store.ts'
import { EMPTY_BOARD } from '../../../server/src/domain/board/lesson.ts'
import { InboundMsgSchema } from '../../../shared/board.ts'

const lesson = {
  ...EMPTY_BOARD,
  aulaId: '3',
  titulo: 'T',
  nos: [{ id: 'luz', rotulo: 'Luz', tipo: 'externo' as const }],
  notas: [{ id: 'n1', texto: 'x', estilo: 'lista' as const, tamanho: 'medio' as const }],
}

describe('the user deletes elements on the page', () => {
  it('the server removes the element from the state (the snapshot does not recreate it)', async () => {
    const store = new BoardStore()
    await store.replace(lesson)
    await deleteByUser(store, '3', ['n1'])
    expect(store.getState().notas).toEqual([])
    expect(store.getView().notas).toEqual([])
  })

  it('ignores a message from another lesson (stale page)', async () => {
    const store = new BoardStore()
    await store.replace(lesson)
    await deleteByUser(store, '2', ['luz'])
    expect(store.getState().nos).toHaveLength(1)
  })

  it('accepts the "apagar" message in the contract and rejects an empty list', () => {
    expect(InboundMsgSchema.safeParse({ type: 'apagar', aulaId: '3', ids: ['luz'] }).success).toBe(true)
    expect(InboundMsgSchema.safeParse({ type: 'apagar', aulaId: '3', ids: [] }).success).toBe(false)
  })
})
