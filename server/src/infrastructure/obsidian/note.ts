import type { BoardState } from '../../domain/board/lesson.ts'
import type { NovoCard } from '../flashcards/deck.ts'

const doisDigitos = (n: number) => String(n).padStart(2, '0')
export const dataIso = (d: Date) => `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`

/** Escapa texto para não virar link/markup acidental no Obsidian. */
const md = (t: string) => t.replace(/\r?\n/g, ' ').replace(/([[\]|#])/g, '\\$1')
const yaml = (t: string) => `"${t.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`

/** Nota da aula em Markdown (frontmatter + resumo + conteúdo da lousa + flashcards + imagem). */
export function montarNota(s: BoardState, opts: { data: Date; resumo?: string; cards: readonly NovoCard[]; anexo: string | null }): string {
  const titulo = s.titulo ?? 'Aula sem título'
  const linhas: string[] = [
    '---',
    `titulo: ${yaml(titulo)}`,
    `data: ${dataIso(opts.data)}`,
    'origem: LousIA',
    'tags: [lousia, aula]',
    '---',
    '',
    `# ${md(titulo)}`,
    '',
    `*Aula de ${dataIso(opts.data)}, salva pela LousIA.*`,
    '',
  ]
  if (opts.anexo) linhas.push(`![[${opts.anexo}]]`, '')
  if (opts.resumo?.trim()) linhas.push('## Resumo', '', opts.resumo.trim(), '')

  const rotulo = new Map(s.nos.map((n) => [n.id, n.rotulo]))
  const conceitos = s.nos.filter((n) => !n.imagem)
  if (conceitos.length) {
    linhas.push('## Conceitos', '')
    for (const n of conceitos) linhas.push(`- **${md(n.rotulo)}** (${n.tipo})`)
    linhas.push('')
  }
  if (s.ligacoes.length) {
    linhas.push('## Relações', '')
    for (const l of s.ligacoes)
      linhas.push(`- ${md(rotulo.get(l.de) ?? l.de)} → ${md(rotulo.get(l.para) ?? l.para)}${l.rotulo ? ` (${md(l.rotulo)})` : ''}`)
    linhas.push('')
  }
  if (s.notas.length) {
    linhas.push('## Anotações', '')
    for (const n of s.notas) linhas.push(n.estilo === 'formula' ? `- \`${n.texto.replace(/`/g, "'")}\`` : `- ${md(n.texto)}`)
    linhas.push('')
  }
  if (s.correcoes.length) {
    linhas.push('## Correções', '')
    for (const c of s.correcoes)
      linhas.push(`- [${c.idioma}] ~~${md(c.errado)}~~ → **${md(c.certo)}**${c.explicacao ? ` — ${md(c.explicacao)}` : ''}`)
    linhas.push('')
  }
  if (s.vocabulario.length) {
    linhas.push('## Vocabulário', '')
    for (const v of s.vocabulario) linhas.push(`- [${v.idioma}] **${md(v.palavra)}** = ${md(v.traducao)} — *${md(v.exemplo)}*`)
    linhas.push('')
  }
  if (opts.cards.length) {
    linhas.push('## Flashcards', '')
    // formato de cartão em linha do plugin Spaced Repetition do Obsidian: frente::verso
    for (const c of opts.cards) linhas.push(`${md(c.frente)}::${md(c.verso)}`)
    linhas.push('')
  }
  return linhas.join('\n')
}
