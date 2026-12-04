import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { Storage, slug } from '../../../../server/src/infrastructure/storage/persistence.ts'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { EMPTY_BOARD, clearBoard, type BoardState } from '../../../../server/src/domain/board/lesson.ts'
import { addDiagram } from '../../../../server/src/domain/board/diagram.ts'
import { writeNote } from '../../../../server/src/domain/board/notes.ts'
import { registerTools } from '../../../../server/src/interfaces/mcp/tools.ts'

const ok = (r: { ok: boolean; value?: BoardState; error?: string }): BoardState => {
  if (!r.ok) throw new Error(r.error)
  return r.value!
}

const lesson = (): BoardState =>
  ok(
    writeNote(
      ok(addDiagram(clearBoard(EMPTY_BOARD, 'Sistema Solar'), [{ id: 'sol', label: 'Sol', kind: 'concept', color: 'yellow' }], [])),
      {
        id: 'dica',
        text: 'O Sol é uma estrela',
        style: 'list',
        size: 'large',
        color: 'orange',
      },
    ),
  )

describe('Persistencia', () => {
  let dir: string
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'lousa-dados-'))
  })
  afterEach(() => rm(dir, { recursive: true, force: true }))

  it('without a file: load returns null', async () => {
    expect(await new Storage(dir, 0).load()).toBeNull()
  })

  it('saves (debounced: several changes, one write) and loads the same', async () => {
    const p = new Storage(dir, 20)
    p.save(EMPTY_BOARD)
    p.save(lesson())
    await p.flush()
    const json = JSON.parse(await readFile(p.file, 'utf8'))
    expect(json.version).toBe(2)
    expect(await new Storage(dir, 0).load()).toEqual(lesson())
  })

  it('corrupted file: starts empty and keeps the original as .bad', async () => {
    const p = new Storage(dir, 0)
    await writeFile(p.file, '{ isso não é json', 'utf8')
    expect(await p.load()).toBeNull()
    expect(await readdir(dir)).toContain('lousa.json.bad')
  })

  it('refuses a file with the wrong shape too', async () => {
    const p = new Storage(dir, 0)
    await writeFile(p.file, JSON.stringify({ version: 1, savedAt: 'x', state: { lessonId: 1, nodes: 'x' } }), 'utf8')
    expect(await p.load()).toBeNull()
  })

  it('archives with date and title; an empty lesson is not archived', async () => {
    const p = new Storage(dir, 0, () => new Date(2026, 11, 1, 15, 30, 5))
    expect(await p.archiveLesson(EMPTY_BOARD)).toBeNull()
    const file = await p.archiveLesson(lesson())
    expect(file).toMatch(/historico[\\/]2026-12-01_153005_sistema-solar\.json$/)
    expect(JSON.parse(await readFile(file!, 'utf8')).state.title).toBe('Sistema Solar')
  })

  it('saves corrections and vocabulary and brings them back on load', async () => {
    const p = new Storage(dir, 0)
    const state: BoardState = {
      ...lesson(),
      corrections: [{ id: 'c1', wrong: 'I have 20 years', right: 'I am 20 years old', language: 'en' }],
      vocabulary: [{ id: 'v1', word: 'however', translation: 'porém', example: 'However, …', language: 'en' }],
    }
    p.save(state)
    await p.flush()
    expect(await new Storage(dir, 0).load()).toEqual(state)
  })

  it('slug removes accents and symbols', () => {
    expect(slug('Como funciona uma API REST?')).toBe('como-funciona-uma-api-rest')
    expect(slug('Ação & Reação!')).toBe('acao-reacao')
    expect(slug('!!!')).toBe('sem-titulo')
  })

  it('salva, "reinicia" o servidor e carrega a mesma lousa (via ferramentas MCP)', async () => {
    const setup = async () => {
      const store = new BoardStore()
      const storage = new Storage(dir, 0)
      const saved = await storage.load()
      if (saved) await store.replace(saved)
      store.subscribe(() => storage.save(store.getState()))
      const server = new McpServer({ name: 't', version: '0' })
      registerTools(
        server,
        store,
        () => 'http://localhost:5175',
        undefined,
        (s) => storage.archiveLesson(s),
      )
      const [a, b] = InMemoryTransport.createLinkedPair()
      const client = new Client({ name: 't', version: '0' })
      await Promise.all([server.connect(a), client.connect(b)])
      return { store, persistencia: storage, client }
    }

    const first = await setup()
    await first.client.callTool({ name: 'board_clear', arguments: { title: 'Sistema Solar' } })
    await first.client.callTool({ name: 'board_step', arguments: { nodes: [{ id: 'sol', label: 'Sol', kind: 'concept' }] } })
    await first.client.callTool({ name: 'board_step', arguments: { notes: [{ id: 'dica', text: 'Estrela', style: 'list' }] } })
    await first.persistencia.flush()
    const before = first.store.getState()

    const restarted = await setup()
    expect(restarted.store.getState()).toEqual(before)
    expect(restarted.store.getView().nodes.map((n) => n.id)).toEqual(['sol'])

    // board_clear archives the previous lesson before clearing
    const r = (await restarted.client.callTool({ name: 'board_clear', arguments: { title: 'Planetas' } })) as {
      content: { text: string }[]
    }
    expect(r.content[0].text).toMatch(/previous lesson was archived/)
    const archive = await readdir(join(dir, 'historico'))
    expect(archive).toHaveLength(1)
    expect(archive[0]).toMatch(/_sistema-solar\.json$/)
    await new Promise((r) => setTimeout(r, 10))
    await restarted.persistencia.flush()
  })
})
