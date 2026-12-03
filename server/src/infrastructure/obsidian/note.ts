import type { BoardState } from '../../domain/board/lesson.ts'
import type { NewCard } from '../flashcards/deck.ts'

const twoDigits = (n: number) => String(n).padStart(2, '0')
export const dataIso = (d: Date) => `${d.getFullYear()}-${twoDigits(d.getMonth() + 1)}-${twoDigits(d.getDate())}`

/** Escapes text so it does not become an accidental link/markup in Obsidian. */
const md = (t: string) => t.replace(/\r?\n/g, ' ').replace(/([[\]|#])/g, '\\$1')
const yaml = (t: string) => `"${t.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`

/** The lesson note in Markdown (frontmatter + summary + board content + flashcards + image). */
export function buildNote(s: BoardState, opts: { data: Date; resumo?: string; cards: readonly NewCard[]; anexo: string | null }): string {
  const title = s.titulo ?? 'Aula sem título'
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
  if (opts.anexo) lines.push(`![[${opts.anexo}]]`, '')
  if (opts.resumo?.trim()) lines.push('## Resumo', '', opts.resumo.trim(), '')

  const label = new Map(s.nos.map((n) => [n.id, n.rotulo]))
  const concepts = s.nos.filter((n) => !n.imagem)
  if (concepts.length) {
    lines.push('## Conceitos', '')
    for (const n of concepts) lines.push(`- **${md(n.rotulo)}** (${n.tipo})`)
    lines.push('')
  }
  if (s.ligacoes.length) {
    lines.push('## Relações', '')
    for (const l of s.ligacoes)
      lines.push(`- ${md(label.get(l.de) ?? l.de)} → ${md(label.get(l.para) ?? l.para)}${l.rotulo ? ` (${md(l.rotulo)})` : ''}`)
    lines.push('')
  }
  if (s.notas.length) {
    lines.push('## Anotações', '')
    for (const n of s.notas) lines.push(n.estilo === 'formula' ? `- \`${n.texto.replace(/`/g, "'")}\`` : `- ${md(n.texto)}`)
    lines.push('')
  }
  if (s.correcoes.length) {
    lines.push('## Correções', '')
    for (const c of s.correcoes)
      lines.push(`- [${c.idioma}] ~~${md(c.errado)}~~ → **${md(c.certo)}**${c.explicacao ? ` — ${md(c.explicacao)}` : ''}`)
    lines.push('')
  }
  if (s.vocabulario.length) {
    lines.push('## Vocabulário', '')
    for (const v of s.vocabulario) lines.push(`- [${v.idioma}] **${md(v.palavra)}** = ${md(v.traducao)} — *${md(v.exemplo)}*`)
    lines.push('')
  }
  if (opts.cards.length) {
    lines.push('## Flashcards', '')
    // inline card format of Obsidian's Spaced Repetition plugin: front::back
    for (const c of opts.cards) lines.push(`${md(c.frente)}::${md(c.verso)}`)
    lines.push('')
  }
  return lines.join('\n')
}
