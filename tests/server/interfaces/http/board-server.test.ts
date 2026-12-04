import { describe, expect, it } from 'vitest'
import { WebSocket } from 'ws'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { PortInUseError, startBoardServer } from '../../../../server/src/interfaces/http/server.ts'
import { freeTestPort } from '../../../../server/src/interfaces/http/port.ts'
import { EMPTY_BOARD, clearBoard } from '../../../../server/src/domain/board/lesson.ts'
import { WS_PATH } from '../../../../shared/board.ts'

const wait = async (cond: () => boolean, ms = 2000) => {
  const end = Date.now() + ms
  while (!cond()) {
    if (Date.now() > end) throw new Error('timeout')
    await new Promise((r) => setTimeout(r, 20))
  }
}

describe('board server', () => {
  it('a second instance on a taken port fails with a clear message (no relay)', async () => {
    const port = await freeTestPort()
    await startBoardServer(new BoardStore(), port, null)
    const second = startBoardServer(new BoardStore(), port, null)
    await expect(second).rejects.toBeInstanceOf(PortInUseError)
    await expect(second).rejects.toThrow(/LOUSA_PORT/)
  })

  it('a WebSocket client cannot replace the board with the old relay "publish" message', async () => {
    const port = await freeTestPort()
    const store = new BoardStore()
    await store.replace(clearBoard(EMPTY_BOARD, 'Real lesson'))
    await startBoardServer(store, port, null)
    const ws = new WebSocket(`ws://127.0.0.1:${port}${WS_PATH}`)
    const snapshots: unknown[] = []
    ws.on('message', (d) => snapshots.push(JSON.parse(String(d))))
    await wait(() => snapshots.length > 0)
    expect(snapshots[0]).not.toHaveProperty('state') // the semantic state is no longer broadcast
    ws.send(JSON.stringify({ type: 'publish', board: {}, state: { ...EMPTY_BOARD, title: 'Hijacked' } }))
    await new Promise((r) => setTimeout(r, 200))
    ws.close()
    expect(store.getState().title).toBe('Real lesson')
  })
})
