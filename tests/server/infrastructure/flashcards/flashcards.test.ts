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
    expect(a0.next).toBe('2026-12-01')
    const a1 = review(a0, 'easy', TODAY)
    expect(a1).toMatchObject({ interval: 1, repetitions: 1, next: '2026-12-02' })
    const a2 = review(a1, 'easy', TODAY)
    expect(a2).toMatchObject({ interval: 6, repetitions: 2, next: '2026-12-07' })
    const a3 = review(a2, 'easy', TODAY)
    expect(a3.interval).toBe(Math.round(6 * a3.ease))
    expect(a3.ease).toBeGreaterThan(a0.ease)
  })

  it('missed starts over (tomorrow) and lowers the ease; hard keeps the sequence but lowers the ease', () => {
    const good = review(review(initialSchedule(TODAY), 'easy', TODAY), 'easy', TODAY)
    const missed = review(good, 'missed', TODAY)
    expect(missed).toMatchObject({ interval: 1, repetitions: 0, next: '2026-12-02' })
    expect(missed.ease).toBeLessThan(good.ease)
    const hard = review(good, 'hard', TODAY)
    expect(hard.repetitions).toBe(3)
    expect(hard.ease).toBeLessThan(good.ease)
  })

  it('never lets the ease drop below 1.3', () => {
    let a = initialSchedule(TODAY)
    for (let i = 0; i < 20; i++) a = review(a, 'missed', TODAY)
    expect(a.ease).toBe(1.3)
  })

  it('dia() usa a data local', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })
})

const languageLesson: BoardState = {
  ...EMPTY_BOARD,
  lessonId: '1',
  title: 'English',
  nodes: [
    { id: 'a', label: 'API', kind: 'process' },
    { id: 'b', label: 'Banco', kind: 'data' },
    { id: 'solto', label: 'Solto', kind: 'concept' },
    { id: 'img', label: 'Foto', kind: 'image', image: { src: `/images/${'a'.repeat(64)}.png`, mime: 'image/png', w: 1, h: 1 } },
  ],
  edges: [{ from: 'a', to: 'b', label: 'consulta' }],
  corrections: [{ id: 'c1', wrong: 'I have 20 years', right: 'I am 20 years old', explanation: 'Idade usa to be.', language: 'en' }],
  vocabulary: [{ id: 'v1', word: 'however', translation: 'porém', example: 'However, it rained.', language: 'en' }],
}

describe('lesson cards', () => {
  it('generates vocabulary, corrections and linked concepts (no loose nodes or images) + extras', () => {
    const cards = lessonCards(languageLesson, [{ front: 'Para que serve uma API?', back: 'Integrar sistemas.' }])
    expect(cards.map((c) => c.source)).toEqual(['vocabulary', 'correction', 'concept', 'concept', 'extra'])
    expect(cards[0]).toMatchObject({ front: '[EN] however', back: 'porém\n"However, it rained."' })
    expect(cards[1]).toMatchObject({ front: '[EN] Fix: "I have 20 years"', back: 'I am 20 years old\nIdade usa to be.' })
    expect(cards[2].back).toBe('API → Banco (consulta)')
    expect(cards[2].front).toBe('English: what is "API" and how does it connect to the rest?')
  })

  it('with LOUSA_LANG=pt-BR the generated questions are Portuguese', () => {
    const cards = lessonCards(languageLesson, [], 'pt-BR')
    expect(cards[1].front).toBe('[EN] Corrija: "I have 20 years"')
    expect(cards[2].front).toBe('English: o que é "API" e como se liga ao resto?')
  })

  it('Anki CSV: front;back quoted, quotes doubled, line breaks as <br>', () => {
    const csv = toCsv([
      {
        id: 'x',
        front: 'Diga "oi"',
        back: 'linha1\nlinha2',
        source: 'extra',
        lesson: 'A',
        createdAt: '',
        schedule: initialSchedule(TODAY),
      },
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
    expect(await deck.add(cards, 'English')).toMatchObject({ created: cards.length, existing: 0 })
    expect(await deck.add(cards, 'English de novo')).toMatchObject({ created: 0, existing: cards.length })
    expect(await new Deck(dir, () => TODAY).all()).toHaveLength(cards.length)
  })

  it("GET today → POST answer reschedules and the card leaves today's list", async () => {
    await deck.add(lessonCards(languageLesson), 'English')
    const today = (await (await fetch(`${base}/api/flashcards/today`)).json()) as { cards: { id: string }[] }
    expect(today.cards.length).toBeGreaterThan(0)
    const id = today.cards[0].id
    const r = await fetch(`${base}/api/flashcards/${id}/answer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: `http://localhost:${port}` },
      body: JSON.stringify({ answer: 'easy' }),
    })
    expect(r.status).toBe(200)
    expect(((await r.json()) as { schedule: { next: string } }).schedule.next).toBe('2026-12-02')
    expect((await deck.dueToday()).map((c) => c.id)).not.toContain(id)
  })

  it('refuses a POST from another origin, without an origin or without JSON (protection against malicious sites)', async () => {
    await deck.add(lessonCards(languageLesson), 'English')
    const id = cardId('[EN] however')
    const post = (headers: Record<string, string>, body = JSON.stringify({ answer: 'easy' })) =>
      fetch(`${base}/api/flashcards/${id}/answer`, { method: 'POST', headers, body })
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

  it('ferramenta board_flashcards via cliente MCP real', async () => {
    const store = new BoardStore()
    await store.replace(languageLesson)
    const mcp = new McpServer({ name: 't', version: '0' })
    registerTools(mcp, store, () => 'http://localhost:5175', undefined, undefined, deck)
    const [a, b] = InMemoryTransport.createLinkedPair()
    const client = new Client({ name: 't', version: '0' })
    await Promise.all([mcp.connect(a), client.connect(b)])
    const r = (await client.callTool({
      name: 'board_flashcards',
      arguments: { extras: [{ front: 'O que é API?', back: 'Interface.' }] },
    })) as { isError?: boolean; content: { text: string }[] }
    expect(r.isError).toBeFalsy()
    expect(r.content[0].text).toMatch(/5 new \(1 vocabulary, 1 corrections, 2 concepts, 1 extras; 0 already existed\)/)
    expect(r.content[0].text).toMatch(/api\/flashcards\.csv/)
    const empty = new BoardStore()
    const mcp2 = new McpServer({ name: 't2', version: '0' })
    registerTools(mcp2, empty, () => 'x', undefined, undefined, deck)
    const [c, d] = InMemoryTransport.createLinkedPair()
    const client2 = new Client({ name: 't2', version: '0' })
    await Promise.all([mcp2.connect(c), client2.connect(d)])
    const r2 = (await client2.callTool({ name: 'board_flashcards', arguments: {} })) as { isError?: boolean }
    expect(r2.isError).toBe(true)
  })
})
