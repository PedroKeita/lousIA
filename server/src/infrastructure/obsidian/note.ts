import type { BoardState } from '../../domain/board/lesson.ts'
import type { NewCard } from '../flashcards/deck.ts'
import { contentLang, type ContentLang } from '../config/lang.ts'

const twoDigits = (n: number) => String(n).padStart(2, '0')
export const dataIso = (d: Date) => `${d.getFullYear()}-${twoDigits(d.getMonth() + 1)}-${twoDigits(d.getDate())}`

/** Escapes text so it does not become an accidental link/markup in Obsidian. */
const md = (t: string) => t.replace(/\r?\n/g, ' ').replace(/([[\]|#])/g, '\\$1')
const yaml = (t: string) => `"${t.replace(/\r?\n/g, ' ').replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`

/**
 * The summary is Markdown written by the model, which may have read a hostile page. Plugins run some
 * Markdown as code when the note is opened (dataviewjs blocks, inline `$=`, Templater `<% %>`), so those
 * forms are broken: fences become ''' and the other markers get a space.
 */
const neutraliseCode = (t: string) =>
  t
    .replace(/`{3,}|~{3,}/g, "'''")
    .replace(/`(\s*)\$=/g, '`$1$ =')
    .replace(/<%/g, '< %')

const NOTE_TEXT = {
  en: {
    untitled: 'Untitled lesson',
    keys: { title: 'title', date: 'date', source: 'source' },
    tag: 'lesson',
    intro: (date: string) => `*Lesson of ${date}, saved by LousIA.*`,
    summary: 'Summary',
    concepts: 'Concepts',
    edges: 'Relations',
    notes: 'Notes',
    corrections: 'Corrections',
    vocabulary: 'Vocabulary',
  },
  'pt-BR': {
    untitled: 'Aula sem título',
    keys: { title: 'titulo', date: 'data', source: 'origem' },
    tag: 'aula',
    intro: (date: string) => `*Aula de ${date}, salva pela LousIA.*`,
    summary: 'Resumo',
    concepts: 'Conceitos',
    edges: 'Relações',
    notes: 'Anotações',
    corrections: 'Correções',
    vocabulary: 'Vocabulário',
  },
} as const

/** Title used when the lesson has none (also names the note file). */
export const untitledLesson = (lang: ContentLang = contentLang()) => NOTE_TEXT[lang].untitled

/** The lesson note in Markdown (frontmatter + summary + board content + flashcards + image). */
export function buildNote(
  s: BoardState,
  opts: { data: Date; summary?: string; cards: readonly NewCard[]; attachment: string | null; lang?: ContentLang },
): string {
  const t = NOTE_TEXT[opts.lang ?? contentLang()]
  const title = s.title ?? t.untitled
  const lines: string[] = [
    '---',
    `${t.keys.title}: ${yaml(title)}`,
    `${t.keys.date}: ${dataIso(opts.data)}`,
    `${t.keys.source}: LousIA`,
    `tags: [lousia, ${t.tag}]`,
    '---',
    '',
    `# ${md(title)}`,
    '',
    t.intro(dataIso(opts.data)),
    '',
  ]
  if (opts.attachment) lines.push(`![[${opts.attachment}]]`, '')
  if (opts.summary?.trim()) lines.push(`## ${t.summary}`, '', neutraliseCode(opts.summary.trim()), '')

  const label = new Map(s.nodes.map((n) => [n.id, n.label]))
  const concepts = s.nodes.filter((n) => !n.image)
  if (concepts.length) {
    lines.push(`## ${t.concepts}`, '')
    for (const n of concepts) lines.push(`- **${md(n.label)}** (${n.kind})`)
    lines.push('')
  }
  if (s.edges.length) {
    lines.push(`## ${t.edges}`, '')
    for (const l of s.edges)
      lines.push(`- ${md(label.get(l.from) ?? l.from)} → ${md(label.get(l.to) ?? l.to)}${l.label ? ` (${md(l.label)})` : ''}`)
    lines.push('')
  }
  if (s.notes.length) {
    lines.push(`## ${t.notes}`, '')
    for (const n of s.notes)
      lines.push(n.style === 'formula' ? `- ${neutraliseCode(`\`${n.text.replace(/`/g, "'")}\``)}` : `- ${md(n.text)}`)
    lines.push('')
  }
  if (s.corrections.length) {
    lines.push(`## ${t.corrections}`, '')
    for (const c of s.corrections)
      lines.push(`- [${c.language}] ~~${md(c.wrong)}~~ → **${md(c.right)}**${c.explanation ? ` — ${md(c.explanation)}` : ''}`)
    lines.push('')
  }
  if (s.vocabulary.length) {
    lines.push(`## ${t.vocabulary}`, '')
    for (const v of s.vocabulary) lines.push(`- [${v.language}] **${md(v.word)}** = ${md(v.translation)} — *${md(v.example)}*`)
    lines.push('')
  }
  if (opts.cards.length) {
    lines.push('## Flashcards', '')
    // inline card format of Obsidian's Spaced Repetition plugin: front::back
    for (const c of opts.cards) lines.push(`${md(c.front)}::${md(c.back)}`)
    lines.push('')
  }
  return lines.join('\n')
}
