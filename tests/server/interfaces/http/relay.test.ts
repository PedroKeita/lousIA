import { describe, expect, it } from 'vitest'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { EMPTY_BOARD, clearBoard, type BoardState } from '../../../../server/src/domain/board/lesson.ts'
import { addDiagram } from '../../../../server/src/domain/board/diagram.ts'
import { startBoardServer, startRelay } from '../../../../server/src/interfaces/http/server.ts'
import { createServer } from 'node:http'
import { WebSocketServer } from 'ws'

const ok = (r: { ok: boolean; value?: BoardState; error?: string }): BoardState => {
  if (!r.ok) throw new Error(r.error)
  return r.value!
}
/** A truly free port (the OS picks it), so the tests never collide. */
async function freePort(): Promise<number> {
  const srv = createServer()
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r))
  const port = (srv.address() as { port: number }).port
  await new Promise<void>((r) => srv.close(() => r()))
  return port
}

const wait = async (cond: () => boolean, ms = 3000) => {
  const end = Date.now() + ms
  while (!cond()) {
    if (Date.now() > end) throw new Error('tempo esgotado esperando a sincronia')
    await new Promise((r) => setTimeout(r, 20))
  }
}

describe('relay ↔ principal', () => {
  it('BUG: a relay with an old board does NOT overwrite the primary lesson; relay operations add to it', async () => {
    const port = await freePort()
    const primary = new BoardStore()
    const lesson = ok(
      addDiagram(
        clearBoard(EMPTY_BOARD, 'Reprodução'),
        [
          { id: 'assexuada', label: 'Assexuada', kind: 'concept' },
          { id: 'sexuada', label: 'Sexuada', kind: 'concept' },
        ],
        [],
      ),
    )
    await primary.replace(lesson)
    const mode = await startBoardServer(primary, port, null)
    expect(mode.mode).toBe('principal')

    // relay started with an EMPTY/old board (e.g. another instance open for hours)
    const relay = new BoardStore()
    const stop = startRelay(relay, port)
    try {
      await wait(() => relay.getState().nodes.length === 2) // adopted the primary lesson
      expect(primary.getState().nodes.map((n) => n.id)).toEqual(['assexuada', 'sexuada'])

      // Claude (on the relay) adds a node: the primary gets the sum, not the old board
      await relay.apply((s) => addDiagram(s, [{ id: 'clones', label: 'Clones', kind: 'data' }], [{ from: 'assexuada', to: 'clones' }]))
      await wait(() => primary.getState().nodes.length === 3)
      expect(primary.getState().nodes.map((n) => n.id)).toEqual(['assexuada', 'sexuada', 'clones'])

      // markups the page sends to the primary reach the relay (so board_read can answer there)
      await primary.replaceMarkups(primary.getState().lessonId, [
        { id: 'shape:x', kind: 'drawing', covers: ['assexuada'], touches: [], near: [], anchor: ['assexuada'], createdAt: 1, shape: {} },
      ])
      await wait(() => relay.getState().markups.length === 1)
      expect(relay.getState().markups[0].covers).toEqual(['assexuada'])
    } finally {
      stop()
    }
  })

  it('BUG: the last operation of a relay that shuts down right after is not lost', async () => {
    const port = await freePort()
    const primary = new BoardStore()
    await primary.replace(clearBoard(EMPTY_BOARD, 'Aula'))
    await startBoardServer(primary, port, null)
    const relay = new BoardStore()
    const stopServer = startRelay(relay, port)
    await wait(() => relay.getState().title === 'Aula')
    await relay.apply((s) => addDiagram(s, [{ id: 'ultimo', label: 'Último', kind: 'concept' }], []))
    await relay.whenPublished() // what the tools do before answering
    stopServer() // the instance closes immediately (e.g. Claude Desktop was closed)
    await wait(() => primary.getState().nodes.some((n) => n.id === 'ultimo'))
  })

  /** "Old version" primary: sends snapshots WITHOUT the state and keeps what it receives. */
  async function legacyPrimaryServer(port: number) {
    const http = createServer()
    const wss = new WebSocketServer({ server: http, path: '/ws' })
    const received: unknown[] = []
    wss.on('connection', (ws) => {
      ws.send(
        JSON.stringify({
          type: 'snapshot',
          version: 1,
          board: {
            lessonId: '0',
            title: null,
            nodes: [],
            edges: [],
            notes: [],
            areas: { title: { x: 0, y: 0, w: 1, h: 1 }, diagram: { x: 0, y: 0, w: 1, h: 1 }, notes: { x: 0, y: 0, w: 1, h: 1 } },
          },
        }),
      )
      ws.on('message', (d) => received.push(JSON.parse(String(d))))
    })
    await new Promise<void>((r) => http.listen(port, '127.0.0.1', r))
    const closeServer = () =>
      new Promise<void>((r) => {
        for (const c of wss.clients) c.terminate()
        wss.close()
        http.close(() => r())
      })
    return { recebidos: received, close: closeServer }
  }

  it('BUG: with an old-version primary (no state in the snapshot), the relay still publishes', async () => {
    const port = await freePort()
    const old = await legacyPrimaryServer(port)
    const relay = new BoardStore()
    const stopServer = startRelay(relay, port)
    try {
      await new Promise((r) => setTimeout(r, 300))
      await relay.apply((s) => ({ ok: true, value: clearBoard(s, 'Aula do Desktop') }))
      await wait(() => old.recebidos.some((m) => (m as { type: string }).type === 'publish'))
    } finally {
      stopServer()
      await old.close()
    }
  })

  it('BUG: when the primary closes, the relay takes over the port and the board stays up', async () => {
    const port = await freePort()
    const old = await legacyPrimaryServer(port)
    const relay = new BoardStore()
    await relay.replace(clearBoard(EMPTY_BOARD, 'Aula'))
    let became = false
    const mode = await startBoardServer(relay, port, null, null, { exportsDir: null }, () => (became = true))
    expect(mode.mode).toBe('relay')
    await old.close()
    await wait(() => became, 5000)
    const r = await fetch(`http://127.0.0.1:${port}/api/flashcards/today`)
    expect(r.status).toBe(503) // LousIA answers now (no deck in this test)
  })

  it('BUG: many quick relay operations are not lost to late echoes from the primary', async () => {
    const port = await freePort()
    const primary = new BoardStore()
    await primary.replace(clearBoard(EMPTY_BOARD, 'Fotossíntese'))
    await startBoardServer(primary, port, null)
    const relay = new BoardStore()
    const stopServer = startRelay(relay, port)
    try {
      await wait(() => relay.getState().title === 'Fotossíntese')
      // without waiting between operations (like Claude calling tools in a row)
      await relay.apply((s) => ({ ok: true, value: clearBoard(s, 'Fotossíntese 2') }))
      await relay.apply((s) =>
        addDiagram(
          s,
          [
            { id: 'luz', label: 'Luz', kind: 'external' },
            { id: 'folha', label: 'Folha', kind: 'process' },
          ],
          [],
        ),
      )
      await relay.apply((s) => addDiagram(s, [{ id: 'glicose', label: 'Glicose', kind: 'data' }], [{ from: 'folha', to: 'glicose' }]))
      await relay.apply((s) => addDiagram(s, [{ id: 'sol', label: 'Sol', kind: 'external' }], [{ from: 'sol', to: 'luz' }]))
      await new Promise((r) => setTimeout(r, 600)) // let the echoes arrive
      const ids = ['luz', 'folha', 'glicose', 'sol']
      expect(relay.getState().nodes.map((n) => n.id)).toEqual(ids)
      await wait(() => primary.getState().nodes.length === 4)
      expect(primary.getState().nodes.map((n) => n.id)).toEqual(ids)
    } finally {
      stopServer()
    }
  })
})
