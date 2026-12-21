import { describe, expect, it } from 'vitest'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { BoardRegistry, boardIdOf } from '../../../../server/src/application/board-registry.ts'
import { registerTools } from '../../../../server/src/interfaces/mcp/tools.ts'
import { DIAGRAM_INSTRUCTIONS, DIAGRAM_TOOLS } from '../../../../server/src/interfaces/mcp/instructions.ts'
import { startBoardServer } from '../../../../server/src/interfaces/http/server.ts'
import { freeTestPort } from '../../../../server/src/interfaces/http/port.ts'

async function session(url: string) {
  const post = (body: unknown, id?: string) =>
    fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        ...(id ? { 'mcp-session-id': id } : {}),
      },
      body: JSON.stringify(body),
    })
  const init = await post({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 't', version: '0' } },
  })
  const id = init.headers.get('mcp-session-id')!
  const info = await init.json()
  await post({ jsonrpc: '2.0', method: 'notifications/initialized' }, id)
  return {
    info,
    list: async () =>
      (await (await post({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, id)).json()).result.tools.map(
        (t: { name: string }) => t.name,
      ) as string[],
    call: async (name: string, args: unknown) =>
      (await (await post({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name, arguments: args } }, id)).json()).result,
  }
}

describe('several boards (LA-1, LA-5) and diagram mode (LA-2, LA-3)', () => {
  it('board ids: empty is the main board, odd characters are refused', () => {
    expect(boardIdOf('')).toBe('main')
    expect(boardIdOf('TSK_abc-1')).toBe('tsk_abc-1')
    expect(boardIdOf('../etc')).toBeNull()
    expect(boardIdOf('a'.repeat(65))).toBeNull()
  })

  it('each /mcp?board= session draws on its own board; diagram mode lists only the diagram tools', async () => {
    const port = await freeTestPort()
    const main = new BoardStore()
    const boards = new BoardRegistry(main)
    const createMcp = (opts: { board?: string; mode?: 'diagram' | null } = {}) => {
      const diagram = opts.mode === 'diagram'
      const s = new McpServer({ name: 'lousia', version: '0' }, { instructions: diagram ? DIAGRAM_INSTRUCTIONS : 'teach' })
      registerTools(s, boards.get(opts.board ?? 'main').store, () => 'http://localhost', undefined, undefined, null, {
        exportsDir: null,
        ...(diagram ? { only: DIAGRAM_TOOLS } : {}),
      })
      return s
    }
    await startBoardServer(boards, port, null, null, { exportsDir: null, createMcp })
    const base = `http://127.0.0.1:${port}/mcp`

    const a = await session(`${base}?board=task_a&mode=diagram`)
    const b = await session(`${base}?board=task_b&mode=diagram`)
    expect(a.info.result.instructions).toBe(DIAGRAM_INSTRUCTIONS)
    expect((await a.list()).sort()).toEqual([...DIAGRAM_TOOLS].sort())

    await a.call('board_step', { nodes: [{ id: 'only_a', label: 'A', kind: 'concept' }] })
    await b.call('board_step', { nodes: [{ id: 'only_b', label: 'B', kind: 'concept' }] })
    expect(
      boards
        .get('task_a')
        .store.getState()
        .nodes.map((n) => n.id),
    ).toEqual(['only_a'])
    expect(
      boards
        .get('task_b')
        .store.getState()
        .nodes.map((n) => n.id),
    ).toEqual(['only_b'])
    expect(main.getState().nodes).toEqual([])

    const classic = await session(base)
    expect((await classic.list()).length).toBeGreaterThan(DIAGRAM_TOOLS.size)

    const bad = await fetch(`${base}?board=../x`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 't', version: '0' } },
      }),
    })
    expect(bad.status).toBe(400)
  })

  it('export.excalidraw answers 504 when no page of the board is open', async () => {
    const port = await freeTestPort()
    const boards = new BoardRegistry(new BoardStore())
    const { mkdtempSync } = await import('node:fs')
    const { tmpdir } = await import('node:os')
    const { join } = await import('node:path')
    await startBoardServer(boards, port, null, null, { exportsDir: mkdtempSync(join(tmpdir(), 'lousia-exp-')) })
    const res = await fetch(`http://127.0.0.1:${port}/api/boards/task_a/export.excalidraw?wait=300`)
    expect(res.status).toBe(504)
  })
})
