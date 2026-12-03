import { allIds, type BoardState } from './lesson.ts'

/** Markup kinds as Claude reads them in board_read (Portuguese on purpose). */
const MARKUP_LABEL: Record<string, string> = {
  drawing: 'desenho à mão',
  text: 'texto escrito',
  shape: 'forma',
  arrow: 'seta/linha',
  other: 'marcação',
}

/** Text summary of the board state, so Claude can "read" what is drawn and what the user marked. */
const truncate = (t: string, n = 40) => (t.length > n ? `${t.slice(0, n - 1)}…` : t)

/** Short version (default): one line per group, ids with labels; markups always complete. */
function shortSummary(s: BoardState): string[] {
  const lines = [`Título: ${s.title ?? '(sem título)'} · ${s.nodes.length} nós, ${s.edges.length} ligações`]
  if (s.nodes.length) lines.push(`Nós: ${s.nodes.map((n) => `${n.id} "${truncate(n.label, 24)}"${n.image ? ' [imagem]' : ''}`).join('; ')}`)
  if (s.notes.length) lines.push(`Anotações: ${s.notes.map((n) => `${n.id} "${truncate(n.text)}"`).join('; ')}`)
  if (s.corrections.length) lines.push(`Correções: ${s.corrections.map((c) => `${c.id} "${truncate(c.wrong, 30)}"`).join('; ')}`)
  if (s.vocabulary.length) lines.push(`Vocabulário: ${s.vocabulary.map((v) => `${v.id} ${v.word}`).join('; ')}`)
  if (s.tables.length)
    lines.push(
      `Tabelas: ${s.tables.map((t) => `${t.id} (${t.columns.length}×${t.rows.length}${t.title ? ` "${truncate(t.title)}"` : ''})`).join('; ')}`,
    )
  if (s.hidden.length) lines.push(`Escondidos na prova: ${s.hidden.join(', ')} (não diga a resposta antes de ele tentar)`)
  return lines
}

export function summarizeBoard(s: BoardState, detail: 'summary' | 'full' = 'full'): string {
  if (
    s.title === null &&
    s.nodes.length === 0 &&
    s.notes.length === 0 &&
    s.corrections.length === 0 &&
    s.vocabulary.length === 0 &&
    s.tables.length === 0 &&
    s.markups.length === 0
  ) {
    return 'A lousa está vazia. Use board_clear para começar uma aula.'
  }
  const lines: string[] = detail === 'summary' ? shortSummary(s) : [`Título: ${s.title ?? '(sem título)'}`]
  if (detail === 'summary') return [...lines, ...markupsAsText(s)].join('\n')

  const diagram = s.nodes.filter((n) => !n.image)
  const images = s.nodes.filter((n) => n.image)
  lines.push('', `Nós do diagrama (${diagram.length}):`)
  for (const n of diagram) lines.push(`- ${n.id}: "${n.label}" (${n.kind}${n.color ? `, ${n.color}` : ''})`)
  if (images.length) {
    lines.push('', `Imagens/ilustrações (${images.length}):`)
    for (const n of images) lines.push(`- ${n.id}: legenda "${n.label}"`)
  }
  if (s.edges.length) {
    lines.push('', `Ligações (${s.edges.length}):`)
    for (const l of s.edges) lines.push(`- ${l.from} → ${l.to}${l.label ? ` ("${l.label}")` : ''}`)
  }
  if (s.notes.length) {
    lines.push('', `Anotações (${s.notes.length}):`)
    for (const n of s.notes) lines.push(`- ${n.id}: "${n.text}" (${n.style}, ${n.size}${n.color ? `, ${n.color}` : ''})`)
  }

  if (s.corrections.length) {
    lines.push('', `Correções (${s.corrections.length}):`)
    for (const c of s.corrections)
      lines.push(`- ${c.id} [${c.language}]: "${c.wrong}" → "${c.right}"${c.explanation ? ` (${c.explanation})` : ''}`)
  }
  if (s.vocabulary.length) {
    lines.push('', `Vocabulário (${s.vocabulary.length}):`)
    for (const v of s.vocabulary) lines.push(`- ${v.id} [${v.language}]: ${v.word} = ${v.translation} — "${v.example}"`)
  }
  for (const t of s.tables) {
    lines.push('', `Tabela ${t.id}${t.title ? ` "${t.title}"` : ''}:`, `| ${t.columns.join(' | ')} |`)
    for (const l of t.rows) lines.push(`| ${l.join(' | ')} |`)
  }

  if (s.hidden.length) {
    lines.push(
      '',
      `Escondidos na prova (${s.hidden.length}): ${s.hidden.join(', ')} — o usuário vê "?" no lugar; não diga a resposta antes de ele tentar.`,
    )
  }

  lines.push(...markupsAsText(s))
  return lines.join('\n')
}

/** The user's markups, newest first (the same in both formats). */
function markupsAsText(s: BoardState): string[] {
  const lines: string[] = []
  // newest first: it is usually what the user is asking about
  const existing = new Set(allIds(s))
  const only = (ids: readonly string[]) => ids.filter((id) => existing.has(id))
  const markups = [...s.markups].sort((a, b) => b.createdAt - a.createdAt)
  lines.push(`Marcações do usuário (${markups.length}, da mais recente para a mais antiga):`)
  if (markups.length === 0) lines.push('- nenhuma (o usuário não desenhou nada à mão)')
  markups.forEach((m, i) => {
    const covers = only(m.covers)
    const touches = only(m.touches)
    const near = only(m.near)
    const anchor = only(m.anchor)
    const parts = [`${i === 0 ? '(MAIS RECENTE) ' : ''}${MARKUP_LABEL[m.kind] ?? m.kind}`]
    if (m.text) parts.push(`com o texto "${m.text}"`)
    parts.push(`cobre: ${covers.join(', ') || '—'}`)
    parts.push(`toca: ${touches.join(', ') || '—'}`)
    parts.push(`perto: ${near.join(', ') || '—'}`)
    // anchor = what the stroke marked when it was drawn (the layout may have changed since)
    const news = anchor.filter((id) => !covers.includes(id) && !touches.includes(id) && !near.includes(id))
    if (news.length) parts.push(`quando foi desenhada marcava: ${news.join(', ')}`)
    if (!covers.length && !touches.length && !near.length && !anchor.length) parts.push('não está sobre nenhum elemento')
    lines.push(`- ${parts.join('; ')}`)
  })
  return lines
}
