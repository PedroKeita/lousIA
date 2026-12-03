import { beforeEach, describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { registerTools } from '../../../../server/src/interfaces/mcp/tools.ts'
import type { BoardView } from '../../../../shared/board.ts'
import { createHash } from 'node:crypto'
import type { ImageDependencies } from '../../../../server/src/infrastructure/images/load.ts'
import { REMINDER, MODES, instructions } from '../../../../server/src/interfaces/mcp/instructions.ts'
import { pngHeader } from '../../../fixtures/images.ts'

/** Fake network and disk: the tool really runs, but without internet and without writing into the project. */
const downloaded: string[] = []
const fakeImages: ImageDependencies = {
  download: async (url) => {
    downloaded.push(url)
    return url.includes('nao-imagem') ? { ok: true, value: new TextEncoder().encode('<html>') } : { ok: true, value: pngHeader(800, 400) }
  },
  readLocal: async () => ({ ok: false, error: 'Arquivos locais estão desativados. Defina LOUSA_PASTAS_IMAGENS.' }),
  save: async (bytes, ext) => `${createHash('sha256').update(bytes).digest('hex')}.${ext}`,
}

type ToolResult = { isError?: boolean; content: { type: string; text?: string }[] }
const text = (r: ToolResult) => r.content.map((c) => c.text ?? '').join(' ')

describe('MCP tools (real client ↔ in-memory server)', () => {
  let client: Client
  let store: BoardStore
  let views: BoardView[]

  beforeEach(async () => {
    store = new BoardStore()
    views = []
    store.subscribe((v) => views.push(v))
    const server = new McpServer({ name: 'lousia-test', version: '0' }, { instructions: instructions(new Set(MODES)) })
    registerTools(server, store, () => 'http://localhost:5175', fakeImages)
    const [a, b] = InMemoryTransport.createLinkedPair()
    client = new Client({ name: 't', version: '0' })
    await Promise.all([server.connect(a), client.connect(b)])
  })

  const call = (name: string, args: Record<string, unknown>) => client.callTool({ name, arguments: args }) as Promise<ToolResult>

  it('the teacher manual comes ONCE in the server instructions', async () => {
    const manual = client.getInstructions()!
    expect(manual).toMatch(/A cada pergunta, atualize a lousa JUNTO com a resposta/)
    expect(manual).toMatch(/NUNCA passa coordenadas/)
    expect(manual).toMatch(/size "title" só UMA vez por aula/)
    expect(manual).toMatch(/Destaque \(board_highlight\)/)
    expect(manual).toMatch(/Apague \(board_delete\) ou edite \(board_edit\)/)
    expect(manual).toMatch(/inclusive com direitos autorais e retratos públicos de figuras públicas\/históricas/)
    expect(manual).toMatch(/Wikimedia Commons/)
    expect(manual).toMatch(/MODO IDIOMAS.*board_correction/s)
    expect(manual).toMatch(/MODO PROVA.*esconda 2–3 partes importantes/s)
    expect(manual).toMatch(/OBSIDIAN.*obsidian_search/s)
  })

  it('lists the tools, with SHORT descriptions (keeps the token cost under control)', async () => {
    const { tools } = await client.listTools()
    expect(tools.map((t) => t.name).sort()).toEqual(
      [
        'board_delete',
        'board_circle',
        'board_correction',
        'board_highlight',
        'board_diagram',
        'board_edit',
        'board_write',
        'board_flashcards',
        'board_search_image',
        'board_illustration',
        'board_image',
        'board_read',
        'board_clear',
        'board_step',
        'board_hide',
        'board_reveal',
        'board_table',
        'board_vocabulary',
        'board_view',
        'board_zoom',
        'obsidian_search',
        'obsidian_save_lesson',
      ].sort(),
    )
    for (const t of tools) expect(t.description!.length, t.name).toBeLessThanOrEqual(220)
    // budget: the whole list (every mode) fits in ~3,600 tokens (≈ 3.5 characters/token)
    expect(JSON.stringify(tools).length).toBeLessThanOrEqual(3600 * 3.5)
    expect(JSON.stringify(tools.find((t) => t.name === 'board_diagram')!.inputSchema)).not.toMatch(/"x"|"y"/)
  })

  it('the first board_clear brings a short reminder of the manual; the next ones do not', async () => {
    expect(text(await call('board_clear', { title: 'A' }))).toContain(REMINDER)
    expect(text(await call('board_clear', { title: 'B' }))).not.toContain(REMINDER)
  })

  it('lesson in parts: each call publishes the whole board, positioned', async () => {
    await call('board_clear', { title: 'API REST' })
    await call('board_diagram', {
      nodes: [
        { id: 'cliente', label: 'Cliente', kind: 'actor' },
        { id: 'api', label: 'API', kind: 'process' },
      ],
      edges: [{ from: 'cliente', to: 'api' }],
    })
    const r = await call('board_diagram', {
      nodes: [{ id: 'banco', label: 'Banco', kind: 'data' }],
      edges: [{ from: 'api', to: 'banco', label: 'consulta' }],
    })
    await call('board_write', { text: 'HTTP', style: 'keyword' })

    expect(r.isError).toBeFalsy()
    expect(text(r)).toContain('3/12 nós')
    expect(text(r)).not.toContain('http://localhost:5175') // short answers: the address only comes with board_clear
    const last = views.at(-1)!
    expect(last.title).toBe('API REST')
    expect(last.nodes).toHaveLength(3)
    expect(last.nodes.every((n) => Number.isFinite(n.x) && n.w > 0)).toBe(true)
    expect(last.notes).toEqual([{ id: 'note_1', text: 'HTTP', style: 'keyword', size: 'medium' }])
    expect(views).toHaveLength(4)
  })

  it('responses list the created ids; board_write accepts an id or generates one', async () => {
    const d = await call('board_diagram', {
      nodes: [
        { id: 'cliente', label: 'Cliente', kind: 'actor' },
        { id: 'api', label: 'API', kind: 'process' },
      ],
    })
    expect(text(d)).toContain('Ids criados: cliente, api.')
    const e1 = await call('board_write', { text: 'HTTP', style: 'keyword' })
    expect(text(e1)).toContain('Ids criados: note_1.')
    const e2 = await call('board_write', { id: 'verbos', text: 'GET, POST', style: 'list' })
    expect(text(e2)).toContain('Ids criados: verbos.')
    const dup = await call('board_write', { id: 'api', text: 'x', style: 'list' })
    expect(dup.isError).toBe(true)
  })

  describe('board_write: tamanho e cor', () => {
    it('keeps size and colour; the default is "medium" without colour', async () => {
      await call('board_write', { id: 'a', text: 'Normal', style: 'list' })
      await call('board_write', { id: 'b', text: 'Atenção!', style: 'keyword', size: 'large', color: 'red' })
      expect(views.at(-1)!.notes).toEqual([
        { id: 'a', text: 'Normal', style: 'list', size: 'medium' },
        { id: 'b', text: 'Atenção!', style: 'keyword', size: 'large', color: 'red' },
      ])
    })

    it('refuses a colour outside the palette (no hex) and an invalid size', async () => {
      expect((await call('board_write', { text: 'x', style: 'list', color: '#ff0000' })).isError).toBe(true)
      expect((await call('board_write', { text: 'x', style: 'list', size: 'enorme' })).isError).toBe(true)
    })

    it('a second "title" in the same lesson gives a warning (without refusing)', async () => {
      const r1 = await call('board_write', { text: 'Resumo', style: 'keyword', size: 'title' })
      expect(text(r1)).not.toMatch(/Aviso/)
      const r2 = await call('board_write', { text: 'Outro', style: 'keyword', size: 'title' })
      expect(r2.isError).toBeFalsy()
      expect(text(r2)).toMatch(/Aviso: já existe um texto "title"/)
    })
  })

  describe('board_delete', () => {
    it('apaga, recalcula o layout e avisa ids inexistentes', async () => {
      await call('board_diagram', {
        nodes: [
          { id: 'cliente', label: 'Cliente', kind: 'actor' },
          { id: 'api', label: 'API', kind: 'process' },
          { id: 'banco', label: 'Banco', kind: 'data' },
        ],
        edges: [
          { from: 'cliente', to: 'api' },
          { from: 'api', to: 'banco' },
        ],
      })
      await call('board_write', { id: 'http', text: 'HTTP', style: 'keyword' })
      const r = await call('board_delete', { ids: ['banco', 'http', 'nao_existe'] })
      expect(r.isError).toBeFalsy()
      expect(text(r)).toMatch(
        /Apagados: banco, http\. 1 ligação\(ões\) removida\(s\) junto\. Aviso: estes ids não existem na lousa: nao_existe\./,
      )
      const v = views.at(-1)!
      expect(v.nodes.map((n) => n.id)).toEqual(['cliente', 'api'])
      expect(v.edges.map((l) => `${l.from}>${l.to}`)).toEqual(['cliente>api'])
      expect(v.notes).toEqual([])
    })

    it('only unknown ids: not an error', async () => {
      const r = await call('board_delete', { ids: ['x'] })
      expect(r.isError).toBeFalsy()
      expect(text(r)).toMatch(/Nada foi apagado\. Aviso/)
    })

    it('after deleting, the id can be reused', async () => {
      await call('board_write', { id: 'tmp', text: 'a', style: 'list' })
      await call('board_delete', { ids: ['tmp'] })
      expect((await call('board_diagram', { nodes: [{ id: 'tmp', label: 'Tmp', kind: 'concept' }] })).isError).toBeFalsy()
    })
  })

  describe('board_edit', () => {
    beforeEach(async () => {
      await call('board_diagram', { nodes: [{ id: 'api', label: 'API', kind: 'process' }] })
      await call('board_write', { id: 'dica', text: 'Use GET', style: 'list' })
      await call('board_illustration', { id: 'fig', svg: '<svg viewBox="0 0 10 10"><rect width="5" height="5"/></svg>', caption: 'Figura' })
    })

    it('edits a note: text, size and colour', async () => {
      const r = await call('board_edit', { id: 'dica', text: 'Use GET para ler', size: 'large', color: 'green' })
      expect(r.isError).toBeFalsy()
      expect(views.at(-1)!.notes[0]).toEqual({ id: 'dica', text: 'Use GET para ler', style: 'list', size: 'large', color: 'green' })
    })

    it('edits a node label and colour (layout recomputed), deleting nothing', async () => {
      const before = views.at(-1)!.nodes.find((n) => n.id === 'api')!
      await call('board_edit', { id: 'api', text: 'Servidor da API REST', color: 'red' })
      const after = views.at(-1)!.nodes.find((n) => n.id === 'api')!
      expect(after).toMatchObject({ label: 'Servidor da API REST', color: 'red' })
      expect(after.w).toBeGreaterThan(before.w)
      expect(views.at(-1)!.nodes).toHaveLength(2)
    })

    it('em imagem, texto vira a legenda; tamanho/cor geram aviso', async () => {
      const r = await call('board_edit', { id: 'fig', text: 'Nova legenda', color: 'red' })
      expect(text(r)).toMatch(/Imagem 'fig' alterado\(a\)\. Aviso: Imagens não têm cor/)
      expect(views.at(-1)!.nodes.find((n) => n.id === 'fig')!.label).toBe('Nova legenda')
    })

    it('clear errors: unknown id, nothing to change, long node label', async () => {
      expect(text(await call('board_edit', { id: 'xyz', text: 'a' }))).toMatch(/'xyz' não está na lousa/)
      expect(text(await call('board_edit', { id: 'api' }))).toMatch(/ao menos um de/)
      expect(text(await call('board_edit', { id: 'api', text: 'um dois três quatro cinco' }))).toMatch(/4 palavras/)
    })
  })

  describe('board_highlight', () => {
    it('sends a highlight command (default "circle") without changing the state', async () => {
      const commands: unknown[] = []
      store.onCommand((c) => commands.push(c))
      await call('board_write', { id: 'http', text: 'HTTP', style: 'keyword' })
      expect((await call('board_highlight', { id: 'http' })).isError).toBeFalsy()
      expect((await call('board_highlight', { id: 'http', style: 'blink' })).isError).toBeFalsy()
      expect(commands).toEqual([
        { type: 'highlight', id: 'http', style: 'circle' },
        { type: 'highlight', id: 'http', style: 'blink' },
      ])
      expect(views).toHaveLength(1)
    })

    it('an unknown id or an invalid style come back with isError', async () => {
      expect((await call('board_highlight', { id: 'nada' })).isError).toBe(true)
      expect((await call('board_highlight', { id: 'nada', style: 'girar' })).isError).toBe(true)
    })
  })

  describe('board_read + user markups', () => {
    const mark = (
      id: string,
      covers: string[],
      touches: string[] = [],
      body?: string,
      extra: { near?: string[]; anchor?: string[]; createdAt?: number } = {},
    ) => ({
      id: `shape:${id}`,
      kind: body ? ('text' as const) : ('drawing' as const),
      ...(body ? { text: body } : {}),
      covers: covers,
      touches: touches,
      near: extra.near ?? [],
      anchor: extra.anchor ?? [...covers, ...touches],
      createdAt: extra.createdAt ?? 0,
      shape: { id: `shape:${id}`, type: body ? 'text' : 'draw' },
    })

    it('an empty board says it is empty', async () => {
      expect(text(await call('board_read', {}))).toMatch(/vazia/)
    })

    it('summarizes title, elements, edges, notes and what each markup covers/touches', async () => {
      await call('board_clear', { title: 'API REST' })
      await call('board_diagram', {
        nodes: [
          { id: 'cliente', label: 'Cliente', kind: 'actor' },
          { id: 'api', label: 'API', kind: 'process' },
        ],
        edges: [{ from: 'cliente', to: 'api', label: 'pede' }],
      })
      await call('board_write', { id: 'http', text: 'HTTP', style: 'keyword' })
      const lessonId = store.getState().lessonId
      // the page sends what the user circled (includes an id that does not exist: it is dropped)
      await store.replaceMarkups(lessonId, [mark('c1', ['api'], ['cliente', 'fantasma']), mark('t1', [], [], 'isso aqui?')])

      const r = text(await call('board_read', { detail: 'full' }))
      expect(r).toMatch(/Título: API REST/)
      expect(r).toMatch(/- api: "API" \(process\)/)
      expect(r).toMatch(/- cliente → api \("pede"\)/)
      expect(r).toMatch(/- http: "HTTP" \(keyword, medium\)/)
      expect(r).toMatch(/desenho à mão; cobre: api; toca: cliente; perto: —/)
      expect(r).not.toMatch(/fantasma/)
      expect(r).toMatch(/texto escrito; com o texto "isso aqui\?"; cobre: —; toca: —; perto: —; não está sobre nenhum elemento/)
    })

    it('lists the NEWEST first, with near and the anchor from when it was drawn', async () => {
      await call('board_clear', { title: 'Retratos' })
      await call('board_diagram', {
        nodes: [
          { id: 'jesus', label: 'Retrato', kind: 'concept' },
          { id: 'other', label: 'Outro', kind: 'concept' },
        ],
      })
      const lessonId = store.getState().lessonId
      await store.replaceMarkups(lessonId, [
        mark('antiga', ['other'], [], undefined, { createdAt: 1000 }),
        // relayout: the stroke no longer covers anything, but it was drawn around "jesus"
        mark('nova', [], [], undefined, { createdAt: 2000, near: ['other'], anchor: ['jesus'] }),
      ])
      const lines = text(await call('board_read', {}))
        .split(/\r?\n/)
        .filter((l) => l.startsWith('- ') && l.includes('perto:'))
      expect(lines[0]).toMatch(/^- \(MAIS RECENTE\) desenho à mão; cobre: —; toca: —; perto: other; quando foi desenhada marcava: jesus$/)
      expect(lines[1]).toMatch(/^- desenho à mão; cobre: other; toca: —; perto: —$/)
    })

    it('an id this instance does not know yet is NOT dropped (it shows up when the element arrives)', async () => {
      await call('board_clear', { title: 'Relay' })
      await store.replaceMarkups(store.getState().lessonId, [mark('c', ['jesus'])])
      expect(store.getState().markups[0].covers).toEqual(['jesus'])
      expect(text(await call('board_read', {}))).not.toMatch(/jesus/)
      await call('board_diagram', { nodes: [{ id: 'jesus', label: 'Retrato', kind: 'concept' }] })
      expect(text(await call('board_read', {}))).toMatch(/cobre: jesus/)
    })

    it('markups go into the snapshot, ignore another lesson and do not republish when nothing changed', async () => {
      await call('board_clear', { title: 'A' })
      const lessonId = store.getState().lessonId
      const n = views.length
      await store.replaceMarkups(lessonId, [mark('c1', [])])
      expect(views).toHaveLength(n + 1)
      expect(views.at(-1)!.markups).toHaveLength(1)
      await store.replaceMarkups(lessonId, [mark('c1', [])])
      await store.replaceMarkups('outra-aula', [])
      expect(views).toHaveLength(n + 1)
      await call('board_clear', { title: 'B' })
      expect(views.at(-1)!.markups).toEqual([])
    })
  })

  describe('modo idiomas', () => {
    it('board_correction: keeps errado/certo/explicação, generates an id and creates the "Correções" column', async () => {
      await call('board_clear', { title: 'English practice' })
      expect(views.at(-1)!.areas.corrections).toBeUndefined()
      const r = await call('board_correction', {
        wrong: 'I have 20 years',
        right: 'I am 20 years old',
        explanation: 'Idade usa "to be" em inglês.',
        language: 'en',
      })
      expect(r.isError).toBeFalsy()
      expect(text(r)).toMatch(/Ids criados: correction_1/)
      const v = views.at(-1)!
      expect(v.corrections).toEqual([
        {
          id: 'correction_1',
          wrong: 'I have 20 years',
          right: 'I am 20 years old',
          explanation: 'Idade usa "to be" em inglês.',
          language: 'en',
        },
      ])
      expect(v.areas.corrections!.x).toBeGreaterThan(v.areas.notes.x + v.areas.notes.w)
    })

    it('board_vocabulary: card in the lesson; a repeated word in the same language is refused', async () => {
      const r = await call('board_vocabulary', {
        word: 'however',
        translation: 'porém',
        example: 'It is late; however, I will go.',
        language: 'en',
      })
      expect(text(r)).toMatch(/Ids criados: vocab_1/)
      expect(views.at(-1)!.vocabulary[0]).toMatchObject({ word: 'however', translation: 'porém', language: 'en' })
      const dup = await call('board_vocabulary', { word: 'However', translation: 'contudo', example: 'x', language: 'en' })
      expect(dup.isError).toBe(true)
      expect((await call('board_vocabulary', { word: 'however', translation: '?', example: 'x', language: 'es' })).isError).toBeFalsy()
    })

    it('clear errors: errado equal to certo, invalid language', async () => {
      expect(text(await call('board_correction', { wrong: 'Hola', right: 'Hola', language: 'es' }))).toMatch(/são iguais/)
      expect((await call('board_correction', { wrong: 'a', right: 'b', language: 'fr' })).isError).toBe(true)
    })

    it('corrections and vocabulary show up in board_read, can be deleted and highlighted', async () => {
      await call('board_correction', { id: 'c1', wrong: 'Yo soy 20 años', right: 'Tengo 20 años', language: 'es' })
      await call('board_vocabulary', { id: 'v1', word: 'sin embargo', translation: 'porém', example: 'Sin embargo, vino.', language: 'es' })
      const read = text(await call('board_read', { detail: 'full' }))
      expect(read).toMatch(/- c1 \[es\]: "Yo soy 20 años" → "Tengo 20 años"/)
      expect(read).toMatch(/- v1 \[es\]: sin embargo = porém/)
      expect((await call('board_highlight', { id: 'c1' })).isError).toBeFalsy()
      expect(text(await call('board_delete', { ids: ['c1', 'v1'] }))).toMatch(/Apagados: c1, v1/)
      expect(views.at(-1)!.corrections).toEqual([])
      expect(views.at(-1)!.areas.corrections).toBeUndefined()
    })

    it('o manual explica o modo idiomas', async () => {
      expect(client.getInstructions()).toMatch(/Cada frase DELE com erro vira board_correction/)
      expect(client.getInstructions()).toMatch(/Palavras novas úteis viram board_vocabulary/)
    })
  })

  describe('modo prova', () => {
    beforeEach(async () => {
      await call('board_clear', { title: 'Prova' })
      await call('board_diagram', {
        nodes: [
          { id: 'cliente', label: 'Cliente', kind: 'actor' },
          { id: 'api', label: 'Servidor da API', kind: 'process' },
        ],
        edges: [{ from: 'cliente', to: 'api' }],
      })
      await call('board_write', { id: 'http', text: 'HTTP', style: 'keyword' })
    })

    it('hides without changing the layout; unknown ids become a warning; reveals by id and "all"', async () => {
      const before = views.at(-1)!
      const r = await call('board_hide', { ids: ['api', 'http', 'fantasma'] })
      expect(r.isError).toBeFalsy()
      expect(text(r)).toMatch(/Esconder: api, http\. Aviso: estes ids não existem na lousa: fantasma\. Escondidos agora: api, http\./)
      const after = views.at(-1)!
      expect(after.hidden).toEqual(['api', 'http'])
      // identical layout: the "?" takes the place of the real content
      expect(after.nodes.map((n) => [n.id, n.x, n.y, n.w, n.h])).toEqual(before.nodes.map((n) => [n.id, n.x, n.y, n.w, n.h]))
      expect(after.nodes.find((n) => n.id === 'api')!.label).toBe('Servidor da API') // the server keeps the real one

      expect(text(await call('board_reveal', { ids: ['api'] }))).toMatch(/Revelar: api\. Escondidos agora: http\./)
      expect(text(await call('board_reveal', { ids: 'all' }))).toMatch(/Escondidos agora: nenhum\./)
      expect(views.at(-1)!.hidden).toEqual([])
    })

    it('board_read warns what is hidden; deleting and clearing remove it from the hidden list', async () => {
      await call('board_hide', { ids: ['http'] })
      expect(text(await call('board_read', { detail: 'full' }))).toMatch(/Escondidos na prova \(1\): http — o usuário vê "\?"/)
      await call('board_delete', { ids: ['http'] })
      expect(views.at(-1)!.hidden).toEqual([])
      await call('board_hide', { ids: ['api'] })
      await call('board_clear', { title: 'Outra' })
      expect(views.at(-1)!.hidden).toEqual([])
    })

    it('o manual explica o modo prova', async () => {
      expect(client.getInstructions()).toMatch(/esconda 2–3 partes importantes \(board_hide\), peça para o usuário completar/)
    })
  })

  it('the default board_read is short (one line per group) and keeps the markups complete', async () => {
    await call('board_clear', { title: 'API REST' })
    await call('board_step', {
      nodes: [
        { id: 'cliente', label: 'Cliente', kind: 'actor' },
        { id: 'api', label: 'API', kind: 'process' },
      ],
      edges: [{ from: 'cliente', to: 'api' }],
      notes: [{ id: 'http', text: 'HTTP', style: 'keyword' }],
    })
    await store.replaceMarkups(store.getState().lessonId, [
      { id: 'shape:m', kind: 'drawing', covers: ['api'], touches: [], near: [], anchor: ['api'], createdAt: 1, shape: {} },
    ])
    const short = text(await call('board_read', {}))
    const full = text(await call('board_read', { detail: 'full' }))
    expect(short.split(/\r?\n/).slice(0, 3)).toEqual([
      'Título: API REST · 2 nós, 1 ligações',
      'Nós: cliente "Cliente"; api "API"',
      'Anotações: http "HTTP"',
    ])
    expect(short).toMatch(/\(MAIS RECENTE\) desenho à mão; cobre: api/)
    expect(short.length).toBeLessThan(full.length)
  })

  describe('board_step', () => {
    it('one step = nodes + edges + notes + highlight + zoom, in one operation and a single snapshot', async () => {
      const commands: unknown[] = []
      store.onCommand((c) => commands.push(c))
      await call('board_clear', { title: 'API REST' })
      const n = views.length
      const r = await call('board_step', {
        nodes: [
          { id: 'cliente', label: 'Cliente', kind: 'actor' },
          { id: 'api', label: 'API', kind: 'process' },
        ],
        edges: [{ from: 'cliente', to: 'api', label: 'pede' }],
        notes: [
          { text: 'HTTP', style: 'keyword' },
          { id: 'verbos', text: 'GET, POST', style: 'list' },
        ],
        highlight: 'api',
        zoom: 'all',
      })
      expect(r.isError).toBeFalsy()
      expect(text(r)).toBe('ok · ids: cliente, api, note_1, verbos · 2/12 nós')
      expect(views).toHaveLength(n + 1) // one snapshot, one layout
      expect(views.at(-1)!.notes.map((x) => x.id)).toEqual(['note_1', 'verbos'])
      expect(commands).toEqual([
        { type: 'camera', target: 'all' },
        { type: 'highlight', id: 'api', style: 'circle' },
      ])
    })

    it('any invalid part: nothing is applied and the error names the part', async () => {
      await call('board_clear', { title: 'X' })
      const before = store.getState()
      const r1 = await call('board_step', {
        nodes: [{ id: 'a', label: 'A', kind: 'concept' }],
        edges: [{ from: 'a', to: 'nao_existe' }],
      })
      expect(r1.isError).toBe(true)
      expect(text(r1)).toMatch(/^Nada foi aplicado\. nodes\/edges: .*'nao_existe' não existe/)
      const r2 = await call('board_step', {
        nodes: [{ id: 'a', label: 'A', kind: 'concept' }],
        notes: [{ id: 'a', text: 'x', style: 'list' }],
      })
      expect(text(r2)).toMatch(/notes\[0\]: O id 'a' já está em uso/)
      const r3 = await call('board_step', { nodes: [{ id: 'a', label: 'A', kind: 'concept' }], highlight: 'b' })
      expect(text(r3)).toMatch(/highlight: o id 'b' não está na lousa/)
      expect(store.getState()).toBe(before)
      expect((await call('board_step', {})).isError).toBe(true)
    })
  })

  describe('board_zoom', () => {
    it('sends a camera command for an existing id or "all"', async () => {
      const commands: unknown[] = []
      store.onCommand((c) => commands.push(c))
      await call('board_diagram', { nodes: [{ id: 'api', label: 'API', kind: 'process' }] })
      expect((await call('board_zoom', { target: 'api' })).isError).toBeFalsy()
      expect((await call('board_zoom', { target: 'all' })).isError).toBeFalsy()
      expect(commands).toEqual([
        { type: 'camera', target: 'api' },
        { type: 'camera', target: 'all' },
      ])
      expect(views).toHaveLength(1) // zoom does not change the state
    })

    it('an unknown id comes back with isError listing the ids', async () => {
      await call('board_write', { id: 'http', text: 'HTTP', style: 'keyword' })
      const r = await call('board_zoom', { target: 'banco' })
      expect(r.isError).toBe(true)
      expect(text(r)).toMatch(/'banco' não está na lousa. Ids existentes: http/)
    })
  })

  it('a rule error comes back with isError and a message for Claude to fix it', async () => {
    const r = await call('board_diagram', { nodes: [{ id: 'a', label: 'A', kind: 'concept' }], edges: [{ from: 'a', to: 'b' }] })
    expect(r.isError).toBe(true)
    expect(text(r)).toContain("o id 'b' não existe")
    expect(views).toHaveLength(0)
  })

  it('a validation error (zod) comes back with isError explaining the field', async () => {
    const r = await call('board_diagram', { nodes: [{ id: 'Nó Inválido', label: 'um rótulo grande demais aqui', kind: 'blob' }] })
    expect(r.isError).toBe(true)
    expect(text(r)).toMatch(/snake_case/)
  })

  describe('imagens', () => {
    it('board_image becomes a node with an image served by the server itself, and can be linked to the diagram', async () => {
      await call('board_clear', { title: 'Sistema Solar' })
      const r = await call('board_image', {
        id: 'sol',
        source: 'https://upload.wikimedia.org/sol.png',
        caption: 'O Sol',
        size: 'medium',
      })
      expect(r.isError).toBeFalsy()
      expect(text(r)).toMatch(/Imagem 'sol' na lousa \(260×130\)/)
      const edge = await call('board_diagram', {
        nodes: [{ id: 'terra', label: 'Terra', kind: 'concept' }],
        edges: [{ from: 'terra', to: 'sol', label: 'orbita' }],
      })
      expect(edge.isError).toBeFalsy()
      const sun = views.at(-1)!.nodes.find((n) => n.id === 'sol')!
      expect(sun).toMatchObject({ kind: 'image', label: 'O Sol', image: { mime: 'image/png', w: 260, h: 130 } })
      expect(sun.image!.src).toMatch(/^\/images\/[a-f0-9]{64}\.png$/)
      expect(views.at(-1)!.edges).toContainEqual(expect.objectContaining({ from: 'terra', to: 'sol' }))
    })

    it('board_illustration sanitizes the SVG and joins the diagram', async () => {
      const r = await call('board_illustration', {
        id: 'orbita',
        svg: '<svg viewBox="0 0 200 100" onload="x()"><circle cx="100" cy="50" r="40"/></svg>',
        caption: 'Órbita',
      })
      expect(r.isError).toBeFalsy()
      expect(views.at(-1)!.nodes[0]).toMatchObject({ id: 'orbita', image: { mime: 'image/svg+xml', w: 260, h: 130 } })
    })

    it('a repeated id is refused BEFORE downloading', async () => {
      await call('board_diagram', { nodes: [{ id: 'sol', label: 'Sol', kind: 'concept' }] })
      downloaded.length = 0
      const r = await call('board_image', { id: 'sol', source: 'https://upload.wikimedia.org/sol.png', caption: 'Sol' })
      expect(r.isError).toBe(true)
      expect(text(r)).toMatch(/O id 'sol' já está em uso/)
      expect(downloaded).toHaveLength(0)
    })

    it('a file that is not an image comes back with isError explaining why', async () => {
      const r = await call('board_image', { id: 'x', source: 'https://example.com/nao-imagem.png', caption: 'X' })
      expect(r.isError).toBe(true)
      expect(text(r)).toMatch(/png, jpg, webp, gif ou svg/)
    })

    it('a local file without an allowed folder explains the variable', async () => {
      const r = await call('board_image', { id: 'x', source: 'C:/fotos/a.png', caption: 'X' })
      expect(r.isError).toBe(true)
      expect(text(r)).toMatch(/LOUSA_PASTAS_IMAGENS/)
    })

    it('images count towards the 12-node limit', async () => {
      const nodes = Array.from({ length: 12 }, (_, i) => ({ id: `n${i}`, label: `N${i}`, kind: 'concept' }))
      await call('board_diagram', { nodes: nodes })
      const r = await call('board_illustration', {
        id: 'extra',
        svg: '<svg viewBox="0 0 10 10"><rect width="5" height="5"/></svg>',
        caption: 'Extra',
      })
      expect(r.isError).toBe(true)
      expect(text(r)).toMatch(/imagens contam/)
    })
  })

  it('the 12-node limit returns a clear error', async () => {
    const nodes = Array.from({ length: 12 }, (_, i) => ({ id: `n${i}`, label: `N${i}`, kind: 'concept' }))
    expect((await call('board_diagram', { nodes: nodes })).isError).toBeFalsy()
    const r = await call('board_diagram', { nodes: [{ id: 'extra', label: 'Extra', kind: 'concept' }] })
    expect(r.isError).toBe(true)
    expect(text(r)).toMatch(/limite 12/)
  })
})
