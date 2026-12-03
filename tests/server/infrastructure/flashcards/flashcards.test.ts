import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { initialSchedule, dayKey, review } from '../../../../server/src/domain/flashcards/sm2.ts'
import { Deck, lessonCards, cardId, toCsv } from '../../../../server/src/infrastructure/flashcards/deck.ts'
import { isAllowedOrigin, handleApi } from '../../../../server/src/interfaces/http/api.ts'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { EMPTY_BOARD, type BoardState } from '../../../../server/src/domain/board/lesson.ts'
import { registerTools } from '../../../../server/src/interfaces/mcp/tools.ts'

const TODAY = new Date(2026, 11, 1, 10)

describe('SM-2', () => {
  it('a new card is due today; easy → 1 day, then 6, then interval × ease', () => {
    const a0 = initialSchedule(TODAY)
    expect(a0.proxima).toBe('2026-12-01')
    const a1 = review(a0, 'facil', TODAY)
    expect(a1).toMatchObject({ intervalo: 1, repeticoes: 1, proxima: '2026-12-02' })
    const a2 = review(a1, 'facil', TODAY)
    expect(a2).toMatchObject({ intervalo: 6, repeticoes: 2, proxima: '2026-12-07' })
    const a3 = review(a2, 'facil', TODAY)
    expect(a3.intervalo).toBe(Math.round(6 * a3.facilidade))
    expect(a3.facilidade).toBeGreaterThan(a0.facilidade)
  })

  it('missed starts over (tomorrow) and lowers the ease; hard keeps the sequence but lowers the ease', () => {
    const good = review(review(initialSchedule(TODAY), 'facil', TODAY), 'facil', TODAY)
    const missed = review(good, 'errei', TODAY)
    expect(missed).toMatchObject({ intervalo: 1, repeticoes: 0, proxima: '2026-12-02' })
    expect(missed.facilidade).toBeLessThan(good.facilidade)
    const hard = review(good, 'dificil', TODAY)
    expect(hard.repeticoes).toBe(3)
    expect(hard.facilidade).toBeLessThan(good.facilidade)
  })

  it('never lets the ease drop below 1.3', () => {
    let a = initialSchedule(TODAY)
    for (let i = 0; i < 20; i++) a = review(a, 'errei', TODAY)
    expect(a.facilidade).toBe(1.3)
  })

  it('dia() usa a data local', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })
})

const languageLesson: BoardState = {
  ...EMPTY_BOARD,
  aulaId: '1',
  titulo: 'English',
  nos: [
    { id: 'a', rotulo: 'API', tipo: 'processo' },
    { id: 'b', rotulo: 'Banco', tipo: 'dado' },
    { id: 'solto', rotulo: 'Solto', tipo: 'conceito' },
    { id: 'img', rotulo: 'Foto', tipo: 'imagem', imagem: { src: `/imagens/${'a'.repeat(64)}.png`, mime: 'image/png', w: 1, h: 1 } },
  ],
  ligacoes: [{ de: 'a', para: 'b', rotulo: 'consulta' }],
  correcoes: [{ id: 'c1', errado: 'I have 20 years', certo: 'I am 20 years old', explicacao: 'Idade usa to be.', idioma: 'en' }],
  vocabulario: [{ id: 'v1', palavra: 'however', traducao: 'porém', exemplo: 'However, it rained.', idioma: 'en' }],
}

describe('lesson cards', () => {
  it('generates vocabulary, corrections and linked concepts (no loose nodes or images) + extras', () => {
    const cards = lessonCards(languageLesson, [{ frente: 'Para que serve uma API?', verso: 'Integrar sistemas.' }])
    expect(cards.map((c) => c.origem)).toEqual(['vocabulario', 'correcao', 'conceito', 'conceito', 'extra'])
    expect(cards[0]).toMatchObject({ frente: '[EN] however', verso: 'porém\n"However, it rained."' })
    expect(cards[1]).toMatchObject({ frente: '[EN] Corrija: "I have 20 years"', verso: 'I am 20 years old\nIdade usa to be.' })
    expect(cards[2].verso).toBe('API → Banco (consulta)')
  })

  it('Anki CSV: front;back quoted, quotes doubled, line breaks as <br>', () => {
    const csv = toCsv([
      { id: 'x', frente: 'Diga "oi"', verso: 'linha1\nlinha2', origem: 'extra', aula: 'A', criadoEm: '', agenda: initialSchedule(TODAY) },
    ])
    expect(csv).toBe('"Diga ""oi""";"linha1<br>linha2"\n')
  })
})

describe('Deck (arquivo) + API HTTP', () => {
  let dir: string
  let deck: Deck
  let server: Server
  let base: string
  let port: number

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'lousa-deck-'))
    deck = new Deck(dir, () => TODAY)
    server = createServer((req, res) => {
      void handleApi(req, res, deck, port).then((handled) => {
        if (!handled) res.writeHead(404).end()
      })
    })
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    port = (server.address() as AddressInfo).port
    base = `http://127.0.0.1:${port}`
  })
  afterEach(async () => {
    await new Promise<void>((r) => server.close(() => r()))
    await rm(dir, { recursive: true, force: true })
  })

  it('add does not duplicate cards (same front) and persists', async () => {
    const cards = lessonCards(languageLesson)
    expect(await deck.add(cards, 'English')).toMatchObject({ novos: cards.length, existentes: 0 })
    expect(await deck.add(cards, 'English de novo')).toMatchObject({ novos: 0, existentes: cards.length })
    expect(await new Deck(dir, () => TODAY).all()).toHaveLength(cards.length)
  })

  it("GET today → POST answer reschedules and the card leaves today's list", async () => {
    await deck.add(lessonCards(languageLesson), 'English')
    const today = (await (await fetch(`${base}/api/flashcards/hoje`)).json()) as { cards: { id: string }[] }
    expect(today.cards.length).toBeGreaterThan(0)
    const id = today.cards[0].id
    const r = await fetch(`${base}/api/flashcards/${id}/resposta`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: `http://localhost:${port}` },
      body: JSON.stringify({ resposta: 'facil' }),
    })
    expect(r.status).toBe(200)
    expect(((await r.json()) as { agenda: { proxima: string } }).agenda.proxima).toBe('2026-12-02')
    expect((await deck.dueToday()).map((c) => c.id)).not.toContain(id)
  })

  it('refuses a POST from another origin, without an origin or without JSON (protection against malicious sites)', async () => {
    await deck.add(lessonCards(languageLesson), 'English')
    const id = cardId('[EN] however')
    const post = (headers: Record<string, string>, body = JSON.stringify({ resposta: 'facil' })) =>
      fetch(`${base}/api/flashcards/${id}/resposta`, { method: 'POST', headers, body })
    expect((await post({ 'Content-Type': 'application/json', Origin: 'https://site-malicioso.example' })).status).toBe(403)
    expect((await post({ 'Content-Type': 'application/json' })).status).toBe(403)
    expect((await post({ 'Content-Type': 'text/plain', Origin: `http://localhost:${port}` })).status).toBe(415)
    expect((await post({ 'Content-Type': 'application/json', Origin: `http://localhost:${port}` }, '{"resposta":"talvez"}')).status).toBe(
      400,
    )
    expect(isAllowedOrigin('http://localhost:5173', port)).toBe(true)
  })

  it('CSV for Anki', async () => {
    await deck.add(lessonCards(languageLesson), 'English')
    const r = await fetch(`${base}/api/flashcards.csv`)
    expect(r.headers.get('content-type')).toMatch(/text\/csv/)
    expect(await r.text()).toMatch(/"\[EN\] however";"porém<br>""However, it rained."""/)
  })

  it('ferramenta lousa_flashcards via cliente MCP real', async () => {
    const store = new BoardStore()
    await store.replace(languageLesson)
    const mcp = new McpServer({ name: 't', version: '0' })
    registerTools(mcp, store, () => 'http://localhost:5175', undefined, undefined, deck)
    const [a, b] = InMemoryTransport.createLinkedPair()
    const client = new Client({ name: 't', version: '0' })
    await Promise.all([mcp.connect(a), client.connect(b)])
    const r = (await client.callTool({
      name: 'lousa_flashcards',
      arguments: { extras: [{ frente: 'O que é API?', verso: 'Interface.' }] },
    })) as { isError?: boolean; content: { text: string }[] }
    expect(r.isError).toBeFalsy()
    expect(r.content[0].text).toMatch(/5 novo\(s\) \(1 vocabulário, 1 correções, 2 conceitos, 1 extras; 0 já existiam\)/)
    expect(r.content[0].text).toMatch(/api\/flashcards\.csv/)
    const empty = new BoardStore()
    const mcp2 = new McpServer({ name: 't2', version: '0' })
    registerTools(mcp2, empty, () => 'x', undefined, undefined, deck)
    const [c, d] = InMemoryTransport.createLinkedPair()
    const client2 = new Client({ name: 't2', version: '0' })
    await Promise.all([mcp2.connect(c), client2.connect(d)])
    const r2 = (await client2.callTool({ name: 'lousa_flashcards', arguments: {} })) as { isError?: boolean }
    expect(r2.isError).toBe(true)
  })
})
