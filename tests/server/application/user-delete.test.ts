import { describe, expect, it } from 'vitest'
import { BoardStore, apagarPeloUsuario } from '../../../server/src/application/board-store.ts'
import { EMPTY_BOARD } from '../../../server/src/domain/board/lesson.ts'
import { InboundMsgSchema } from '../../../shared/board.ts'

const aula = {
  ...EMPTY_BOARD,
  aulaId: '3',
  titulo: 'T',
  nos: [{ id: 'luz', rotulo: 'Luz', tipo: 'externo' as const }],
  notas: [{ id: 'n1', texto: 'x', estilo: 'lista' as const, tamanho: 'medio' as const }],
}

describe('o usuário apaga elementos na página', () => {
  it('o servidor tira o elemento do estado (o snapshot não o recria)', async () => {
    const store = new BoardStore()
    await store.replace(aula)
    await apagarPeloUsuario(store, '3', ['n1'])
    expect(store.getState().notas).toEqual([])
    expect(store.getView().notas).toEqual([])
  })

  it('mensagem de outra aula (página atrasada) é ignorada', async () => {
    const store = new BoardStore()
    await store.replace(aula)
    await apagarPeloUsuario(store, '2', ['luz'])
    expect(store.getState().nos).toHaveLength(1)
  })

  it('a mensagem "apagar" é aceita pelo contrato e lista vazia é recusada', () => {
    expect(InboundMsgSchema.safeParse({ type: 'apagar', aulaId: '3', ids: ['luz'] }).success).toBe(true)
    expect(InboundMsgSchema.safeParse({ type: 'apagar', aulaId: '3', ids: [] }).success).toBe(false)
  })
})
