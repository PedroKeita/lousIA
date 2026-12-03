import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { agendaInicial, dia, revisar } from '../../../../server/src/domain/flashcards/sm2.ts'
import { Deck, cardsDaAula, idDoCard, paraCsv } from '../../../../server/src/infrastructure/flashcards/deck.ts'
import { origemPermitida, tratarApi } from '../../../../server/src/interfaces/http/api.ts'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { EMPTY_BOARD, type BoardState } from '../../../../server/src/domain/board/lesson.ts'
import { registerTools } from '../../../../server/src/interfaces/mcp/tools.ts'

const HOJE = new Date(2026, 11, 1, 10)

describe('SM-2', () => {
  it('card novo vence hoje; fácil → 1 dia, depois 6, depois intervalo × facilidade', () => {
    const a0 = agendaInicial(HOJE)
    expect(a0.proxima).toBe('2026-12-01')
    const a1 = revisar(a0, 'facil', HOJE)
    expect(a1).toMatchObject({ intervalo: 1, repeticoes: 1, proxima: '2026-12-02' })
    const a2 = revisar(a1, 'facil', HOJE)
    expect(a2).toMatchObject({ intervalo: 6, repeticoes: 2, proxima: '2026-12-07' })
    const a3 = revisar(a2, 'facil', HOJE)
    expect(a3.intervalo).toBe(Math.round(6 * a3.facilidade))
    expect(a3.facilidade).toBeGreaterThan(a0.facilidade)
  })

  it('errei recomeça (amanhã) e baixa a facilidade; difícil mantém a sequência mas baixa a facilidade', () => {
    const boa = revisar(revisar(agendaInicial(HOJE), 'facil', HOJE), 'facil', HOJE)
    const errei = revisar(boa, 'errei', HOJE)
    expect(errei).toMatchObject({ intervalo: 1, repeticoes: 0, proxima: '2026-12-02' })
    expect(errei.facilidade).toBeLessThan(boa.facilidade)
    const dificil = revisar(boa, 'dificil', HOJE)
    expect(dificil.repeticoes).toBe(3)
    expect(dificil.facilidade).toBeLessThan(boa.facilidade)
  })

  it('facilidade nunca cai abaixo de 1.3', () => {
    let a = agendaInicial(HOJE)
    for (let i = 0; i < 20; i++) a = revisar(a, 'errei', HOJE)
    expect(a.facilidade).toBe(1.3)
  })

  it('dia() usa a data local', () => {
    expect(dia(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })
})

const aulaIdiomas: BoardState = {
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

describe('cards da aula', () => {
  it('gera vocabulário, correções e conceitos ligados (sem nós soltos nem imagens) + extras', () => {
    const cards = cardsDaAula(aulaIdiomas, [{ frente: 'Para que serve uma API?', verso: 'Integrar sistemas.' }])
    expect(cards.map((c) => c.origem)).toEqual(['vocabulario', 'correcao', 'conceito', 'conceito', 'extra'])
    expect(cards[0]).toMatchObject({ frente: '[EN] however', verso: 'porém\n"However, it rained."' })
    expect(cards[1]).toMatchObject({ frente: '[EN] Corrija: "I have 20 years"', verso: 'I am 20 years old\nIdade usa to be.' })
    expect(cards[2].verso).toBe('API → Banco (consulta)')
  })

  it('CSV do Anki: frente;verso entre aspas, aspas duplicadas, quebras como <br>', () => {
    const csv = paraCsv([
      { id: 'x', frente: 'Diga "oi"', verso: 'linha1\nlinha2', origem: 'extra', aula: 'A', criadoEm: '', agenda: agendaInicial(HOJE) },
    ])
    expect(csv).toBe('"Diga ""oi""";"linha1<br>linha2"\n')
  })
})

describe('Deck (arquivo) + API HTTP', () => {
  let pasta: string
  let deck: Deck
  let server: Server
  let base: string
  let porta: number

  beforeEach(async () => {
    pasta = await mkdtemp(join(tmpdir(), 'lousa-deck-'))
    deck = new Deck(pasta, () => HOJE)
    server = createServer((req, res) => {
      void tratarApi(req, res, deck, porta).then((tratou) => {
        if (!tratou) res.writeHead(404).end()
      })
    })
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    porta = (server.address() as AddressInfo).port
    base = `http://127.0.0.1:${porta}`
  })
  afterEach(async () => {
    await new Promise<void>((r) => server.close(() => r()))
    await rm(pasta, { recursive: true, force: true })
  })

  it('acrescentar não duplica cards (mesma frente) e persiste', async () => {
    const cards = cardsDaAula(aulaIdiomas)
    expect(await deck.acrescentar(cards, 'English')).toMatchObject({ novos: cards.length, existentes: 0 })
    expect(await deck.acrescentar(cards, 'English de novo')).toMatchObject({ novos: 0, existentes: cards.length })
    expect(await new Deck(pasta, () => HOJE).todos()).toHaveLength(cards.length)
  })

  it('GET hoje → POST resposta reagenda e o card sai da lista de hoje', async () => {
    await deck.acrescentar(cardsDaAula(aulaIdiomas), 'English')
    const hoje = (await (await fetch(`${base}/api/flashcards/hoje`)).json()) as { cards: { id: string }[] }
    expect(hoje.cards.length).toBeGreaterThan(0)
    const id = hoje.cards[0].id
    const r = await fetch(`${base}/api/flashcards/${id}/resposta`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: `http://localhost:${porta}` },
      body: JSON.stringify({ resposta: 'facil' }),
    })
    expect(r.status).toBe(200)
    expect(((await r.json()) as { agenda: { proxima: string } }).agenda.proxima).toBe('2026-12-02')
    expect((await deck.paraHoje()).map((c) => c.id)).not.toContain(id)
  })

  it('POST de outra origem, sem origem ou sem JSON é recusado (proteção contra sites maliciosos)', async () => {
    await deck.acrescentar(cardsDaAula(aulaIdiomas), 'English')
    const id = idDoCard('[EN] however')
    const post = (headers: Record<string, string>, body = JSON.stringify({ resposta: 'facil' })) =>
      fetch(`${base}/api/flashcards/${id}/resposta`, { method: 'POST', headers, body })
    expect((await post({ 'Content-Type': 'application/json', Origin: 'https://site-malicioso.example' })).status).toBe(403)
    expect((await post({ 'Content-Type': 'application/json' })).status).toBe(403)
    expect((await post({ 'Content-Type': 'text/plain', Origin: `http://localhost:${porta}` })).status).toBe(415)
    expect((await post({ 'Content-Type': 'application/json', Origin: `http://localhost:${porta}` }, '{"resposta":"talvez"}')).status).toBe(
      400,
    )
    expect(origemPermitida('http://localhost:5173', porta)).toBe(true)
  })

  it('CSV para o Anki', async () => {
    await deck.acrescentar(cardsDaAula(aulaIdiomas), 'English')
    const r = await fetch(`${base}/api/flashcards.csv`)
    expect(r.headers.get('content-type')).toMatch(/text\/csv/)
    expect(await r.text()).toMatch(/"\[EN\] however";"porém<br>""However, it rained."""/)
  })

  it('ferramenta lousa_flashcards via cliente MCP real', async () => {
    const store = new BoardStore()
    await store.replace(aulaIdiomas)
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
    const vazio = new BoardStore()
    const mcp2 = new McpServer({ name: 't2', version: '0' })
    registerTools(mcp2, vazio, () => 'x', undefined, undefined, deck)
    const [c, d] = InMemoryTransport.createLinkedPair()
    const client2 = new Client({ name: 't2', version: '0' })
    await Promise.all([mcp2.connect(c), client2.connect(d)])
    const r2 = (await client2.callTool({ name: 'lousa_flashcards', arguments: {} })) as { isError?: boolean }
    expect(r2.isError).toBe(true)
  })
})
