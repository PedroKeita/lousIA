import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { z } from 'zod'
import { log } from '../log.ts'
import type { BoardState } from '../../domain/board/lesson.ts'
import { RESPOSTAS, agendaInicial, revisar, venceAte, type Agenda, type Resposta } from '../../domain/flashcards/sm2.ts'

const ORIGENS = ['vocabulario', 'correcao', 'conceito', 'extra'] as const
type Origem = (typeof ORIGENS)[number]

const AgendaSchema = z.object({
  intervalo: z.number(),
  facilidade: z.number(),
  repeticoes: z.number(),
  proxima: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
})
const CardSchema = z.object({
  id: z.string(),
  frente: z.string().max(500),
  verso: z.string().max(1500),
  origem: z.enum(ORIGENS),
  aula: z.string().max(200),
  criadoEm: z.string(),
  agenda: AgendaSchema,
})
export type Card = z.infer<typeof CardSchema>
const ArquivoSchema = z.object({ versao: z.literal(1), cards: z.array(CardSchema) })

export interface NovoCard {
  frente: string
  verso: string
  origem: Origem
}

const MAX_CARDS = 5000

/** Id estável pela frente: o mesmo card não é duplicado entre aulas. */
export const idDoCard = (frente: string) => createHash('sha1').update(frente.trim().toLowerCase()).digest('hex').slice(0, 16)

const BANDEIRA: Record<string, string> = { en: 'EN', es: 'ES' }

/** Cards da aula: vocabulário, correções e conceitos (nós com ligações). Imagens ficam de fora. */
export function cardsDaAula(s: BoardState, extras: readonly { frente: string; verso: string }[] = []): NovoCard[] {
  const cards: NovoCard[] = []
  for (const v of s.vocabulario) {
    cards.push({ frente: `[${BANDEIRA[v.idioma]}] ${v.palavra}`, verso: `${v.traducao}\n"${v.exemplo}"`, origem: 'vocabulario' })
  }
  for (const c of s.correcoes) {
    cards.push({
      frente: `[${BANDEIRA[c.idioma]}] Corrija: "${c.errado}"`,
      verso: `${c.certo}${c.explicacao ? `\n${c.explicacao}` : ''}`,
      origem: 'correcao',
    })
  }
  const rotulo = new Map(s.nos.map((n) => [n.id, n.rotulo]))
  for (const n of s.nos.filter((n) => !n.imagem)) {
    const relacoes = s.ligacoes
      .filter((l) => l.de === n.id || l.para === n.id)
      .map((l) => `${rotulo.get(l.de)} → ${rotulo.get(l.para)}${l.rotulo ? ` (${l.rotulo})` : ''}`)
    if (relacoes.length === 0) continue // sem relações não há o que perguntar
    cards.push({
      frente: `${s.titulo ? `${s.titulo}: ` : ''}o que é "${n.rotulo}" e como se liga ao resto?`,
      verso: relacoes.join('\n'),
      origem: 'conceito',
    })
  }
  for (const e of extras) cards.push({ frente: e.frente, verso: e.verso, origem: 'extra' })
  return cards
}

/** CSV para importar no Anki: frente;verso (aspas duplicadas, campos sempre entre aspas). */
export function paraCsv(cards: readonly Card[]): string {
  const campo = (t: string) => `"${t.replace(/"/g, '""').replace(/\r?\n/g, '<br>')}"`
  return cards.map((c) => `${campo(c.frente)};${campo(c.verso)}`).join('\n') + '\n'
}

/**
 * Baralho em <dados>/flashcards.json. Toda operação RELÊ o arquivo e grava de forma atômica,
 * para que duas instâncias da LousIA (Desktop + Code) não se atropelem.
 */
export class Deck {
  private fila: Promise<unknown> = Promise.resolve()

  constructor(
    readonly pasta: string,
    private readonly agora: () => Date = () => new Date(),
  ) {}

  get arquivo(): string {
    return join(this.pasta, 'flashcards.json')
  }

  async todos(): Promise<Card[]> {
    try {
      const parsed = ArquivoSchema.safeParse(JSON.parse(await readFile(this.arquivo, 'utf8')))
      if (parsed.success) return parsed.data.cards
      log('flashcards.json inválido; mantendo o arquivo e começando um baralho vazio em memória')
    } catch {
      /* sem arquivo ainda */
    }
    return []
  }

  /** Acrescenta cards novos (ignora frentes que já existem). Devolve quantos entraram. */
  acrescentar(novos: readonly NovoCard[], aula: string): Promise<{ novos: number; existentes: number; total: number }> {
    return this.serial(async () => {
      const cards = await this.todos()
      const ids = new Set(cards.map((c) => c.id))
      let n = 0
      for (const c of novos) {
        const id = idDoCard(c.frente)
        if (ids.has(id) || cards.length >= MAX_CARDS) continue
        ids.add(id)
        cards.push({
          id,
          frente: c.frente,
          verso: c.verso,
          origem: c.origem,
          aula,
          criadoEm: this.agora().toISOString(),
          agenda: agendaInicial(this.agora()),
        })
        n++
      }
      if (n) await this.gravar(cards)
      return { novos: n, existentes: novos.length - n, total: cards.length }
    })
  }

  async paraHoje(): Promise<Card[]> {
    return (await this.todos()).filter((c) => venceAte(c.agenda, this.agora()))
  }

  /** Registra a resposta e reagenda. Card inexistente → null. */
  responder(id: string, resposta: Resposta): Promise<Agenda | null> {
    return this.serial(async () => {
      const cards = await this.todos()
      const i = cards.findIndex((c) => c.id === id)
      if (i < 0) return null
      const agenda = revisar(cards[i].agenda, resposta, this.agora())
      cards[i] = { ...cards[i], agenda }
      await this.gravar(cards)
      return agenda
    })
  }

  private async gravar(cards: Card[]): Promise<void> {
    await mkdir(dirname(this.arquivo), { recursive: true })
    const tmp = `${this.arquivo}.${process.pid}.tmp`
    await writeFile(tmp, JSON.stringify({ versao: 1, cards }, null, 2), 'utf8')
    await rename(tmp, this.arquivo)
  }

  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.fila.then(fn, fn)
    this.fila = next.catch(() => undefined)
    return next
  }
}

export const RespostaSchema = z.object({ resposta: z.enum(RESPOSTAS) })
