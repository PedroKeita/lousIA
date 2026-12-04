import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdir, mkdtemp, readdir, readFile, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { openVault, searchVault, safeFileName, saveToVault, terms } from '../../../../server/src/infrastructure/obsidian/vault.ts'
import { buildNote } from '../../../../server/src/infrastructure/obsidian/note.ts'
import { exportFilePath } from '../../../../server/src/infrastructure/obsidian/png-export.ts'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { EMPTY_BOARD, type BoardState } from '../../../../server/src/domain/board/lesson.ts'
import { registerTools } from '../../../../server/src/interfaces/mcp/tools.ts'
import { handleApi } from '../../../../server/src/interfaces/http/api.ts'
import { pngHeader } from '../../../fixtures/images.ts'

const DATA = new Date(2026, 11, 1, 15, 30)
const lesson: BoardState = {
  ...EMPTY_BOARD,
  lessonId: '1',
  title: 'Fotossíntese',
  nodes: [
    { id: 'luz', label: 'Luz do sol', kind: 'external' },
    { id: 'folha', label: 'Folha', kind: 'process' },
  ],
  edges: [{ from: 'luz', to: 'folha', label: 'energia' }],
  notes: [{ id: 'f', text: '6CO2 + 6H2O → C6H12O6', style: 'formula', size: 'medium' }],
  corrections: [{ id: 'c', wrong: 'I have 20 years', right: 'I am 20 years old', language: 'en' }],
  vocabulary: [{ id: 'v', word: 'leaf', translation: 'folha', example: 'A green leaf.', language: 'en' }],
}

/** Folder link that works on Windows without admin (junction) and on Linux/macOS. */
const linkDir = (target: string, link: string) => symlink(target, link, process.platform === 'win32' ? 'junction' : 'dir')

describe('Obsidian', () => {
  let tmp: string
  let vault: string
  let outside: string

  beforeEach(async () => {
    tmp = await mkdtemp(join(tmpdir(), 'lousa-obsidian-'))
    vault = join(tmp, 'Cofre')
    outside = join(tmp, 'Fora')
    await mkdir(join(vault, 'Biologia'), { recursive: true })
    await mkdir(join(vault, '.obsidian'), { recursive: true })
    await mkdir(outside, { recursive: true })
    await writeFile(join(vault, 'Biologia', 'Fotossíntese.md'), '# Fotossíntese\nAcontece nos cloroplastos, com luz e clorofila.\n')
    await writeFile(join(vault, 'Biologia', 'Respiração celular.md'), 'O oposto da fotossíntese: libera energia da glicose.\n')
    await writeFile(join(vault, 'Diário.md'), 'Hoje estudei matemática.\n')
    await writeFile(join(vault, '.obsidian', 'fotossintese.md'), 'config — não deve aparecer')
    await writeFile(join(outside, 'Segredo fotossíntese.md'), 'FORA DO COFRE')
  })
  afterEach(() => rm(tmp, { recursive: true, force: true }))

  it('openVault: clear error without LOUSA_OBSIDIAN or with a missing path', async () => {
    expect((await openVault(undefined)).ok).toBe(false)
    const r = await openVault(join(tmp, 'nao-existe'))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/LOUSA_OBSIDIAN/)
    expect((await openVault(vault)).ok).toBe(true)
  })

  it('searchVault: the title weighs more, excerpts and relative path; ignores .obsidian', async () => {
    const r = await searchVault(vault, 'fotossíntese')
    expect(r.map((a) => a.note)).toEqual(['Fotossíntese', 'Respiração celular'])
    expect(r[0].path).toBe('Biologia/Fotossíntese.md')
    expect(r[0].excerpts[0]).toMatch(/cloroplastos/)
    expect(await searchVault(vault, 'xyzw')).toEqual([])
    expect(terms('Fotossíntese, ação!')).toEqual(['fotossintese', 'acao'])
  })

  it('searchVault NEVER reads outside the vault (a link to an outside folder is ignored)', async () => {
    await linkDir(outside, join(vault, 'atalho'))
    const r = await searchVault(vault, 'fotossíntese segredo')
    expect(r.map((a) => a.note)).not.toContain('Segredo fotossíntese')
    expect(JSON.stringify(r)).not.toMatch(/FORA DO COFRE/)
  })

  it('salvarNoCofre: grava em LousIA/, nunca sobrescreve, nome seguro', async () => {
    const a = await saveToVault(vault, '2026-12-01 - Fotossíntese: luz?', () => 'um', null)
    const b = await saveToVault(vault, '2026-12-01 - Fotossíntese: luz?', () => 'dois', null)
    expect(a).toEqual({ ok: true, value: { note: 'LousIA/2026-12-01 - Fotossíntese luz.md', attachment: null } })
    expect(b.ok && b.value.note).toBe('LousIA/2026-12-01 - Fotossíntese luz (2).md')
    expect(await readFile(join(vault, 'LousIA', '2026-12-01 - Fotossíntese luz.md'), 'utf8')).toBe('um')
    expect(safeFileName('a/b\\c<>:"|?*')).toBe('a b c')
  })

  it('saveToVault refuses if the LousIA folder points outside the vault', async () => {
    await linkDir(outside, join(vault, 'LousIA'))
    const r = await saveToVault(vault, 'Aula', () => 'x', null)
    expect(r.ok).toBe(false)
    expect(await readdir(outside)).toEqual(['Segredo fotossíntese.md'])
  })

  it('buildNote: code a plugin would run (dataviewjs, Templater, inline $=) is neutralised; title stays one YAML line', () => {
    const note = buildNote(
      { ...EMPTY_BOARD, title: 'A\nevil: true' },
      {
        data: new Date(2026, 11, 1),
        summary: 'antes\n```dataviewjs\napp.vault.adapter.remove("x")\n```\n~~~js\nx\n~~~\n<% tp.file.delete() %> e `$= dv.x()`',
        cards: [],
        attachment: null,
      },
    )
    expect(note).not.toMatch(/```|~~~|<%|`\$=/)
    expect(note).toContain('title: "A evil: true"')
    expect(note).toContain('antes')
  })

  it('buildNote: frontmatter, sections and flashcards in the front::back format', () => {
    const note = buildNote(lesson, {
      data: DATA,
      summary: 'Plantas fazem glicose com luz.',
      cards: [{ front: 'O que é clorofila?', back: 'Pigmento verde', source: 'extra' }],
      attachment: '2026-12-01 - Fotossíntese.png',
    })
    expect(note).toMatch(/^---\ntitle: "Fotossíntese"\ndate: 2026-12-01\nsource: LousIA\ntags: \[lousia, lesson\]\n/)
    expect(note).toMatch(/!\[\[2026-12-01 - Fotossíntese\.png\]\]/)
    expect(note).toMatch(/## Summary\n\nPlantas fazem glicose com luz\./)
    expect(note).toMatch(/- Luz do sol → Folha \(energia\)/)
    expect(note).toMatch(/- `6CO2 \+ 6H2O → C6H12O6`/)
    expect(note).toMatch(/- \[en\] ~~I have 20 years~~ → \*\*I am 20 years old\*\*/)
    expect(note).toMatch(/- \[en\] \*\*leaf\*\* = folha/)
    expect(note).toMatch(/O que é clorofila\?::Pigmento verde/)
  })

  it('buildNote: with LOUSA_LANG=pt-BR the frontmatter keys and headings are Portuguese', () => {
    const note = buildNote(lesson, { data: DATA, summary: 'Resumo curto.', cards: [], attachment: null, lang: 'pt-BR' })
    expect(note).toMatch(/^---\ntitulo: "Fotossíntese"\ndata: 2026-12-01\norigem: LousIA\ntags: \[lousia, aula\]\n/)
    expect(note).toMatch(/\*Aula de 2026-12-01, salva pela LousIA\.\*/)
    expect(note).toMatch(/## Resumo\n\nResumo curto\./)
    expect(note).toMatch(/## Relações/)
  })

  describe('ferramentas via cliente MCP real', () => {
    let client: Client
    let store: BoardStore
    let exports: string

    const setup = async (withPage: boolean) => {
      store = new BoardStore()
      await store.replace(lesson)
      exports = join(tmp, 'exportes')
      await mkdir(exports, { recursive: true })
      // simulated page: answers the PNG request writing the file the way the primary server does
      // (temp file + rename, so the waiting tool never reads a half-written file)
      if (withPage) {
        store.onCommand((c) => {
          if (c.type !== 'export_png') return
          const destination = exportFilePath(exports, c.pedido)
          void writeFile(`${destination}.tmp`, pngHeader(10, 10)).then(() => rename(`${destination}.tmp`, destination))
        })
      }
      const mcp = new McpServer({ name: 't', version: '0' })
      registerTools(mcp, store, () => 'http://localhost:5175', undefined, undefined, null, {
        exportsDir: exports,
        vault: () => openVault(vault),
        pngWaitMs: 500,
        now: () => DATA,
      })
      const [a, b] = InMemoryTransport.createLinkedPair()
      client = new Client({ name: 't', version: '0' })
      await Promise.all([mcp.connect(a), client.connect(b)])
    }
    const call = async (name: string, args: Record<string, unknown>) =>
      (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { text: string }[] }

    it('obsidian_search returns notes with [[name]] and excerpts', async () => {
      await setup(false)
      const r = await call('obsidian_search', { query: 'fotossíntese' })
      expect(r.content[0].text).toMatch(/1\. \[\[Fotossíntese\]\] \(Biologia\/Fotossíntese\.md\)\n   > .*cloroplastos/)
    })

    it('obsidian_save_lesson writes the note + the board PNG', async () => {
      await setup(true)
      const r = await call('obsidian_save_lesson', { summary: 'Resumo curto.' })
      expect(r.isError).toBeFalsy()
      expect(r.content[0].text).toMatch(
        /LousIA\/2026-12-01 - Fotossíntese\.md with the board image \(LousIA\/anexos\/2026-12-01 - Fotossíntese\.png\)/,
      )
      const note = await readFile(join(vault, 'LousIA', '2026-12-01 - Fotossíntese.md'), 'utf8')
      expect(note).toMatch(/!\[\[2026-12-01 - Fotossíntese\.png\]\]/)
      expect(note).toMatch(/## Flashcards/)
      expect((await readFile(join(vault, 'LousIA', 'anexos', '2026-12-01 - Fotossíntese.png')))[1]).toBe(0x50)
    })

    it('board_view returns the board screenshot as a PNG image', async () => {
      await setup(true)
      const r = (await client.callTool({ name: 'board_view', arguments: {} })) as {
        isError?: boolean
        content: { type: string; data?: string; mimeType?: string }[]
      }
      expect(r.isError).toBeFalsy()
      expect(r.content[0].type).toBe('image')
      expect(r.content[0].mimeType).toBe('image/png')
      expect(Buffer.from(r.content[0].data ?? '', 'base64')[1]).toBe(0x50)
    })

    it('board_view without an open page warns instead of making up the image', async () => {
      await setup(false)
      const r = (await client.callTool({ name: 'board_view', arguments: {} })) as { isError?: boolean; content: { text: string }[] }
      expect(r.isError).toBe(true)
      expect(r.content[0].text).toMatch(/board page was not open/)
    })

    it('without an open page: saves without the image and warns', async () => {
      await setup(false)
      const r = await call('obsidian_save_lesson', {})
      expect(r.content[0].text).toMatch(/no image: the board page was not open/)
    })
  })

  describe('POST /api/export/<pedido>', () => {
    let server: Server
    let port: number
    let exportsDir: string
    beforeEach(async () => {
      exportsDir = join(tmp, 'exp')
      server = createServer((req, res) => void handleApi(req, res, null, port, { exportsDir }))
      await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
      port = (server.address() as AddressInfo).port
    })
    afterEach(() => new Promise<void>((r) => server.close(() => r())))

    const send = (body: Uint8Array, headers: Record<string, string>) =>
      fetch(`http://127.0.0.1:${port}/api/export/0123456789abcdef`, { method: 'POST', headers, body: new Blob([body as BlobPart]) })

    it('accepts the page PNG and writes it for the tool; refuses another origin and what is not PNG', async () => {
      const source = { Origin: `http://localhost:${port}`, 'Content-Type': 'image/png' }
      expect((await send(pngHeader(5, 5), { ...source, Origin: 'https://malicioso.example' })).status).toBe(403)
      expect((await send(new TextEncoder().encode('<html>'), source)).status).toBe(400)
      expect((await send(pngHeader(5, 5), source)).status).toBe(200)
      expect((await readFile(exportFilePath(exportsDir, '0123456789abcdef')))[0]).toBe(0x89)
    })
  })
})
