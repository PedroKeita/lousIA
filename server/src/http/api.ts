import type { IncomingMessage, ServerResponse } from 'node:http'
import { RespostaSchema, paraCsv, type Deck } from '../flashcards/deck.ts'
import { log } from '../log.ts'

const MAX_CORPO = 4 * 1024
/** Porta do Vite em `npm run dev` (a página de dev também pode responder cards). */
const PORTA_DEV = 5173

/**
 * Só aceita escrita vinda de uma página da própria LousIA. Sem isso, qualquer site aberto no
 * navegador poderia fazer POST para http://localhost:5175 e mexer nos cards.
 */
export function origemPermitida(origem: string | undefined, porta: number): boolean {
  if (!origem) return false
  const permitidas = [porta, PORTA_DEV].flatMap((p) => [`http://localhost:${p}`, `http://127.0.0.1:${p}`])
  return permitidas.includes(origem)
}

function json(res: ServerResponse, status: number, corpo: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(corpo))
}

async function lerCorpo(req: IncomingMessage): Promise<unknown> {
  let total = 0
  const partes: Buffer[] = []
  for await (const chunk of req) {
    total += (chunk as Buffer).length
    if (total > MAX_CORPO) throw new Error('corpo grande demais')
    partes.push(chunk as Buffer)
  }
  return JSON.parse(Buffer.concat(partes).toString('utf8'))
}

/** Rotas /api/flashcards/*. Devolve false se a rota não é desta API. */
export async function tratarApi(req: IncomingMessage, res: ServerResponse, deck: Deck | null, porta: number): Promise<boolean> {
  const url = new URL(req.url ?? '/', 'http://x')
  if (!url.pathname.startsWith('/api/')) return false
  if (!deck) {
    json(res, 503, { erro: 'Flashcards indisponíveis nesta instância.' })
    return true
  }

  if (req.method === 'GET' && url.pathname === '/api/flashcards/hoje') {
    const cards = await deck.paraHoje()
    json(res, 200, { cards: cards.map(({ id, frente, verso, origem, aula }) => ({ id, frente, verso, origem, aula })) })
    return true
  }

  if (req.method === 'GET' && url.pathname === '/api/flashcards.csv') {
    const csv = paraCsv(await deck.todos())
    res
      .writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="lousia-flashcards.csv"' })
      .end('﻿' + csv) // BOM: acentos certos no Anki/Excel
    return true
  }

  const resposta = /^\/api\/flashcards\/([a-f0-9]{16})\/resposta$/.exec(url.pathname)
  if (req.method === 'POST' && resposta) {
    if (!origemPermitida(req.headers.origin, porta)) {
      json(res, 403, { erro: 'Origem não permitida.' })
      return true
    }
    if (!String(req.headers['content-type']).startsWith('application/json')) {
      json(res, 415, { erro: 'Envie JSON.' })
      return true
    }
    let corpo: unknown
    try {
      corpo = await lerCorpo(req)
    } catch {
      json(res, 400, { erro: 'Corpo inválido.' })
      return true
    }
    const parsed = RespostaSchema.safeParse(corpo)
    if (!parsed.success) {
      json(res, 400, { erro: 'resposta deve ser "errei", "dificil" ou "facil".' })
      return true
    }
    const agenda = await deck.responder(resposta[1], parsed.data.resposta)
    if (!agenda) json(res, 404, { erro: 'Card não encontrado.' })
    else json(res, 200, { agenda })
    return true
  }

  log(`rota de API desconhecida: ${req.method} ${url.pathname}`)
  json(res, 404, { erro: 'Rota desconhecida.' })
  return true
}
