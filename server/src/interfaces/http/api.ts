import type { IncomingMessage, ServerResponse } from 'node:http'
import { AnswerSchema, toCsv, type Deck } from '../../infrastructure/flashcards/deck.ts'
import { log } from '../../infrastructure/log.ts'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { mkdir, rename, writeFile } from 'node:fs/promises'
import { exportFilePath } from '../../infrastructure/obsidian/png-export.ts'
import { extraOrigins } from './remote-access.ts'

const MAX_BODY = 4 * 1024
const MAX_PNG = 15 * 1024 * 1024
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47]
/** Vite's port in `npm run dev` (the dev page can also answer cards). */
const PORT_DEV = 5173

/**
 * Only accepts writes coming from a LousIA page. Without this, any site open in the
 * browser could POST to http://localhost:5175 and change the cards.
 */
export function isAllowedOrigin(source: string | undefined, port: number): boolean {
  if (!source) return false
  return localOrigins(port).includes(source) || extraOrigins().includes(source)
}

/** The page's own origins: the server's port and Vite's dev port. */
export const localOrigins = (port: number): string[] =>
  [port, PORT_DEV].flatMap((p) => [`http://localhost:${p}`, `http://127.0.0.1:${p}`, `http://[::1]:${p}`])

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(body))
}

async function readBytes(req: IncomingMessage, max: number): Promise<Buffer> {
  let total = 0
  const parts: Buffer[] = []
  for await (const chunk of req) {
    total += (chunk as Buffer).length
    if (total > max) throw new Error('corpo grande demais')
    parts.push(chunk as Buffer)
  }
  return Buffer.concat(parts)
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  return JSON.parse((await readBytes(req, MAX_BODY)).toString('utf8'))
}

export interface ApiOptions {
  /** Shared folder where the PNGs exported by the page are left for the tool. */
  exportsDir: string | null
  /** Builds an MCP server with the board's tools (for the /mcp endpoint used by the bridge). */
  createMcp?: () => McpServer
}

/** POST /api/export/<request>: the page delivers the board PNG requested by obsidian_save_lesson. */
async function receivePng(req: IncomingMessage, res: ServerResponse, request: string, port: number, dir: string | null): Promise<void> {
  if (!dir) return json(res, 503, { error: 'Exportação indisponível.' })
  if (!isAllowedOrigin(req.headers.origin, port)) return json(res, 403, { error: 'Origem não permitida.' })
  if (req.headers['content-type'] !== 'image/png') return json(res, 415, { error: 'Envie image/png.' })
  let png: Buffer
  try {
    png = await readBytes(req, MAX_PNG)
  } catch {
    return json(res, 413, { error: 'Imagem grande demais.' })
  }
  if (!PNG_MAGIC.every((b, i) => png[i] === b)) return json(res, 400, { error: 'Não é um PNG.' })
  await mkdir(dir, { recursive: true })
  const destination = exportFilePath(dir, request)
  await writeFile(`${destination}.tmp`, png)
  await rename(`${destination}.tmp`, destination) // appears whole to whoever is waiting
  json(res, 200, { ok: true })
}

/** /api/flashcards/* routes. Returns false if the route is not part of this API. */
export async function handleApi(
  req: IncomingMessage,
  res: ServerResponse,
  deck: Deck | null,
  port: number,
  options: ApiOptions = { exportsDir: null },
): Promise<boolean> {
  const url = new URL(req.url ?? '/', 'http://x')
  if (!url.pathname.startsWith('/api/')) return false
  const exportMatch = /^\/api\/export\/([a-f0-9]{16})$/.exec(url.pathname)
  if (req.method === 'POST' && exportMatch) {
    await receivePng(req, res, exportMatch[1], port, options.exportsDir)
    return true
  }
  if (!deck) {
    json(res, 503, { error: 'Flashcards indisponíveis nesta instância.' })
    return true
  }

  if (req.method === 'GET' && url.pathname === '/api/flashcards/today') {
    const cards = await deck.dueToday()
    json(res, 200, { cards: cards.map(({ id, front, back, source, lesson }) => ({ id, front, back, source, lesson })) })
    return true
  }

  if (req.method === 'GET' && url.pathname === '/api/flashcards.csv') {
    const csv = toCsv(await deck.all())
    res
      .writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="lousia-flashcards.csv"' })
      .end('﻿' + csv) // BOM: correct accents in Anki/Excel
    return true
  }

  const answer = /^\/api\/flashcards\/([a-f0-9]{16})\/answer$/.exec(url.pathname)
  if (req.method === 'POST' && answer) {
    if (!isAllowedOrigin(req.headers.origin, port)) {
      json(res, 403, { error: 'Origem não permitida.' })
      return true
    }
    if (!String(req.headers['content-type']).startsWith('application/json')) {
      json(res, 415, { error: 'Envie JSON.' })
      return true
    }
    let body: unknown
    try {
      body = await readBody(req)
    } catch {
      json(res, 400, { error: 'Corpo inválido.' })
      return true
    }
    const parsed = AnswerSchema.safeParse(body)
    if (!parsed.success) {
      json(res, 400, { error: 'answer deve ser "missed", "hard" ou "easy".' })
      return true
    }
    const schedule = await deck.reply(answer[1], parsed.data.answer)
    if (!schedule) json(res, 404, { error: 'Card não encontrado.' })
    else json(res, 200, { schedule })
    return true
  }

  log(`rota de API desconhecida: ${req.method} ${url.pathname}`)
  json(res, 404, { error: 'Rota desconhecida.' })
  return true
}
