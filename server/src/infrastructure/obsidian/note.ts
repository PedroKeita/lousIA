import type { BoardState } from '../../domain/board/lesson.ts'
import type { NewCard } from '../flashcards/deck.ts'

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

/** The lesson note in Markdown (frontmatter + summary + board content + flashcards + image). */
export function buildNote(
  s: BoardState,
  opts: { data: Date; summary?: string; cards: readonly NewCard[]; attachment: string | null },
): string {
  const title = s.title ?? 'Aula sem título'
  const lines: string[] = [
    '---',
    `titulo: ${yaml(title)}`,
    `data: ${dataIso(opts.data)}`,
    'origem: LousIA',
    'tags: [lousia, aula]',
    '---',
    '',
    `# ${md(title)}`,
    '',
    `*Aula de ${dataIso(opts.data)}, salva pela LousIA.*`,
    '',
  ]
  if (opts.attachment) lines.push(`![[${opts.attachment}]]`, '')
  if (opts.summary?.trim()) lines.push('## Resumo', '', neutraliseCode(opts.summary.trim()), '')

  const label = new Map(s.nodes.map((n) => [n.id, n.label]))
  const concepts = s.nodes.filter((n) => !n.image)
  if (concepts.length) {
    lines.push('## Conceitos', '')
    for (const n of concepts) lines.push(`- **${md(n.label)}** (${n.kind})`)
    lines.push('')
  }
  if (s.edges.length) {
    lines.push('## Relações', '')
    for (const l of s.edges)
      lines.push(`- ${md(label.get(l.from) ?? l.from)} → ${md(label.get(l.to) ?? l.to)}${l.label ? ` (${md(l.label)})` : ''}`)
    lines.push('')
  }
  if (s.notes.length) {
    lines.push('## Anotações', '')
    for (const n of s.notes)
      lines.push(n.style === 'formula' ? `- ${neutraliseCode(`\`${n.text.replace(/`/g, "'")}\``)}` : `- ${md(n.text)}`)
    lines.push('')
  }
  if (s.corrections.length) {
    lines.push('## Correções', '')
    for (const c of s.corrections)
      lines.push(`- [${c.language}] ~~${md(c.wrong)}~~ → **${md(c.right)}**${c.explanation ? ` — ${md(c.explanation)}` : ''}`)
    lines.push('')
  }
  if (s.vocabulary.length) {
    lines.push('## Vocabulário', '')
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
