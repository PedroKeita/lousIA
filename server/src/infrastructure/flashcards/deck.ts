import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { z } from 'zod'
import { log } from '../log.ts'
import type { BoardState } from '../../domain/board/lesson.ts'
import { ANSWERS, initialSchedule, review, expiresAt, type Schedule, type Answer } from '../../domain/flashcards/sm2.ts'

const SOURCES = ['vocabulario', 'correcao', 'conceito', 'extra'] as const
type Source = (typeof SOURCES)[number]

const ScheduleSchema = z.object({
  intervalo: z.number(),
  facilidade: z.number(),
  repeticoes: z.number(),
  proxima: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
})
const CardSchema = z.object({
  id: z.string(),
  frente: z.string().max(500),
  verso: z.string().max(1500),
  origem: z.enum(SOURCES),
  aula: z.string().max(200),
  criadoEm: z.string(),
  agenda: ScheduleSchema,
})
export type Card = z.infer<typeof CardSchema>
const StorageFileSchema = z.object({ versao: z.literal(1), cards: z.array(CardSchema) })

export interface NewCard {
  frente: string
  verso: string
  origem: Source
}

const MAX_CARDS = 5000

/** Id stable by the front: the same card is not duplicated across lessons. */
export const cardId = (front: string) => createHash('sha1').update(front.trim().toLowerCase()).digest('hex').slice(0, 16)

const FLAG: Record<string, string> = { en: 'EN', es: 'ES' }

/** The lesson's cards: vocabulary, corrections and concepts (nodes with edges). Images are left out. */
export function lessonCards(s: BoardState, extras: readonly { frente: string; verso: string }[] = []): NewCard[] {
  const cards: NewCard[] = []
  for (const v of s.vocabulario) {
    cards.push({ frente: `[${FLAG[v.idioma]}] ${v.palavra}`, verso: `${v.traducao}\n"${v.exemplo}"`, origem: 'vocabulario' })
  }
  for (const c of s.correcoes) {
    cards.push({
      frente: `[${FLAG[c.idioma]}] Corrija: "${c.errado}"`,
      verso: `${c.certo}${c.explicacao ? `\n${c.explicacao}` : ''}`,
      origem: 'correcao',
    })
  }
  const label = new Map(s.nos.map((n) => [n.id, n.rotulo]))
  for (const n of s.nos.filter((n) => !n.imagem)) {
    const relations = s.ligacoes
      .filter((l) => l.de === n.id || l.para === n.id)
      .map((l) => `${label.get(l.de)} → ${label.get(l.para)}${l.rotulo ? ` (${l.rotulo})` : ''}`)
    if (relations.length === 0) continue // without relations there is nothing to ask
    cards.push({
      frente: `${s.titulo ? `${s.titulo}: ` : ''}o que é "${n.rotulo}" e como se liga ao resto?`,
      verso: relations.join('\n'),
      origem: 'conceito',
    })
  }
  for (const e of extras) cards.push({ frente: e.frente, verso: e.verso, origem: 'extra' })
  return cards
}

/** CSV to import into Anki: front;back (quotes doubled, fields always quoted). */
export function toCsv(cards: readonly Card[]): string {
  const field = (t: string) => `"${t.replace(/"/g, '""').replace(/\r?\n/g, '<br>')}"`
  return cards.map((c) => `${field(c.frente)};${field(c.verso)}`).join('\n') + '\n'
}

/**
 * Deck in <data>/flashcards.json. Every operation RE-READS the file and writes atomically,
 * so two LousIA instances (Desktop + Code) never step on each other.
 */
export class Deck {
  private queue: Promise<unknown> = Promise.resolve()

  constructor(
    readonly dir: string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  get file(): string {
    return join(this.dir, 'flashcards.json')
  }

  async all(): Promise<Card[]> {
    try {
      const parsed = StorageFileSchema.safeParse(JSON.parse(await readFile(this.file, 'utf8')))
      if (parsed.success) return parsed.data.cards
      log('flashcards.json inválido; mantendo o arquivo e começando um baralho vazio em memória')
    } catch {
      /* no file yet */
    }
    return []
  }

  /** Adds new cards (ignores fronts that already exist). Returns how many went in. */
  add(added: readonly NewCard[], lesson: string): Promise<{ novos: number; existentes: number; total: number }> {
    return this.serial(async () => {
      const cards = await this.all()
      const ids = new Set(cards.map((c) => c.id))
      let n = 0
      for (const c of added) {
        const id = cardId(c.frente)
        if (ids.has(id) || cards.length >= MAX_CARDS) continue
        ids.add(id)
        cards.push({
          id,
          frente: c.frente,
          verso: c.verso,
          origem: c.origem,
          aula: lesson,
          criadoEm: this.now().toISOString(),
          agenda: initialSchedule(this.now()),
        })
        n++
      }
      if (n) await this.write(cards)
      return { novos: n, existentes: added.length - n, total: cards.length }
    })
  }

  async dueToday(): Promise<Card[]> {
    return (await this.all()).filter((c) => expiresAt(c.agenda, this.now()))
  }

  /** Registra a resposta e reagenda. Card inexistente → null. */
  reply(id: string, answer: Answer): Promise<Schedule | null> {
    return this.serial(async () => {
      const cards = await this.all()
      const i = cards.findIndex((c) => c.id === id)
      if (i < 0) return null
      const schedule = review(cards[i].agenda, answer, this.now())
      cards[i] = { ...cards[i], agenda: schedule }
      await this.write(cards)
      return schedule
    })
  }

  private async write(cards: Card[]): Promise<void> {
    await mkdir(dirname(this.file), { recursive: true })
    const tmp = `${this.file}.${process.pid}.tmp`
    await writeFile(tmp, JSON.stringify({ versao: 1, cards }, null, 2), 'utf8')
    await rename(tmp, this.file)
  }

  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.queue.then(fn, fn)
    this.queue = next.catch(() => undefined)
    return next
  }
}

export const AnswerSchema = z.object({ resposta: z.enum(ANSWERS) })
