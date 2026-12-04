import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { z } from 'zod'
import { log } from '../log.ts'
import { migrateDeckFile } from '../storage/legacy-v1.ts'
import type { BoardState } from '../../domain/board/lesson.ts'
import { ANSWERS, initialSchedule, review, expiresAt, type Schedule, type Answer } from '../../domain/flashcards/sm2.ts'
import { contentLang, type ContentLang } from '../config/lang.ts'

const SOURCES = ['vocabulary', 'correction', 'concept', 'extra'] as const
type Source = (typeof SOURCES)[number]

const ScheduleSchema = z.object({
  interval: z.number(),
  ease: z.number(),
  repetitions: z.number(),
  next: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
})
const CardSchema = z.object({
  id: z.string(),
  front: z.string().max(500),
  back: z.string().max(1500),
  source: z.enum(SOURCES),
  lesson: z.string().max(200),
  createdAt: z.string(),
  schedule: ScheduleSchema,
})
export type Card = z.infer<typeof CardSchema>
/** Version 2: English field names. Version-1 files are converted on read. */
const DECK_VERSION = 2
const StorageFileSchema = z.object({ version: z.literal(DECK_VERSION), cards: z.array(CardSchema) })

export interface NewCard {
  front: string
  back: string
  source: Source
}

const MAX_CARDS = 5000

/** Id stable by the front: the same card is not duplicated across lessons. */
export const cardId = (front: string) => createHash('sha1').update(front.trim().toLowerCase()).digest('hex').slice(0, 16)

const FLAG: Record<string, string> = { en: 'EN', es: 'ES' }

/** The lesson's cards: vocabulary, corrections and concepts (nodes with edges). Images are left out. */
const FIX_PROMPT = { en: 'Fix', 'pt-BR': 'Corrija' } as const

const CONCEPT_QUESTION = {
  en: (label: string) => `what is "${label}" and how does it connect to the rest?`,
  'pt-BR': (label: string) => `o que é "${label}" e como se liga ao resto?`,
} as const

export function lessonCards(
  s: BoardState,
  extras: readonly { front: string; back: string }[] = [],
  lang: ContentLang = contentLang(),
): NewCard[] {
  const cards: NewCard[] = []
  for (const v of s.vocabulary) {
    cards.push({ front: `[${FLAG[v.language]}] ${v.word}`, back: `${v.translation}\n"${v.example}"`, source: 'vocabulary' })
  }
  for (const c of s.corrections) {
    cards.push({
      front: `[${FLAG[c.language]}] ${FIX_PROMPT[lang]}: "${c.wrong}"`,
      back: `${c.right}${c.explanation ? `\n${c.explanation}` : ''}`,
      source: 'correction',
    })
  }
  const label = new Map(s.nodes.map((n) => [n.id, n.label]))
  for (const n of s.nodes.filter((n) => !n.image)) {
    const relations = s.edges
      .filter((l) => l.from === n.id || l.to === n.id)
      .map((l) => `${label.get(l.from)} → ${label.get(l.to)}${l.label ? ` (${l.label})` : ''}`)
    if (relations.length === 0) continue // without relations there is nothing to ask
    cards.push({
      front: `${s.title ? `${s.title}: ` : ''}${CONCEPT_QUESTION[lang](n.label)}`,
      back: relations.join('\n'),
      source: 'concept',
    })
  }
  for (const e of extras) cards.push({ front: e.front, back: e.back, source: 'extra' })
  return cards
}

/** CSV to import into Anki: front;back (quotes doubled, fields always quoted). */
export function toCsv(cards: readonly Card[]): string {
  const field = (t: string) => `"${t.replace(/"/g, '""').replace(/\r?\n/g, '<br>')}"`
  return cards.map((c) => `${field(c.front)};${field(c.back)}`).join('\n') + '\n'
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
      const parsed = StorageFileSchema.safeParse(migrateDeckFile(JSON.parse(await readFile(this.file, 'utf8'))))
      if (parsed.success) return parsed.data.cards
      log('flashcards.json is invalid; keeping the file and starting an empty deck in memory')
    } catch {
      /* no file yet */
    }
    return []
  }

  /** Adds new cards (ignores fronts that already exist). Returns how many went in. */
  add(added: readonly NewCard[], lesson: string): Promise<{ created: number; existing: number; total: number }> {
    return this.serial(async () => {
      const cards = await this.all()
      const ids = new Set(cards.map((c) => c.id))
      let n = 0
      for (const c of added) {
        const id = cardId(c.front)
        if (ids.has(id) || cards.length >= MAX_CARDS) continue
        ids.add(id)
        cards.push({
          id,
          front: c.front,
          back: c.back,
          source: c.source,
          lesson,
          createdAt: this.now().toISOString(),
          schedule: initialSchedule(this.now()),
        })
        n++
      }
      if (n) await this.write(cards)
      return { created: n, existing: added.length - n, total: cards.length }
    })
  }

  async dueToday(): Promise<Card[]> {
    return (await this.all()).filter((c) => expiresAt(c.schedule, this.now()))
  }

  /** Registra a resposta e reagenda. Card inexistente → null. */
  reply(id: string, answer: Answer): Promise<Schedule | null> {
    return this.serial(async () => {
      const cards = await this.all()
      const i = cards.findIndex((c) => c.id === id)
      if (i < 0) return null
      const schedule = review(cards[i].schedule, answer, this.now())
      cards[i] = { ...cards[i], schedule }
      await this.write(cards)
      return schedule
    })
  }

  private async write(cards: Card[]): Promise<void> {
    await mkdir(dirname(this.file), { recursive: true })
    const tmp = `${this.file}.${process.pid}.tmp`
    await writeFile(tmp, JSON.stringify({ version: DECK_VERSION, cards }, null, 2), 'utf8')
    await rename(tmp, this.file)
  }

  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.queue.then(fn, fn)
    this.queue = next.catch(() => undefined)
    return next
  }
}

export const AnswerSchema = z.object({ answer: z.enum(ANSWERS) })
