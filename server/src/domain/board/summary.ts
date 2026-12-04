import { allIds, type BoardState } from './lesson.ts'

/** Markup kinds as Claude reads them in board_read. */
const MARKUP_LABEL: Record<string, string> = {
  drawing: 'hand drawing',
  text: 'written text',
  shape: 'shape',
  arrow: 'arrow/line',
  other: 'mark',
}

/** Text summary of the board state, so Claude can "read" what is drawn and what the user marked. */
const truncate = (t: string, n = 40) => (t.length > n ? `${t.slice(0, n - 1)}…` : t)

/** Short version (default): one line per group, ids with labels; markups always complete. */
function shortSummary(s: BoardState): string[] {
  const lines = [`Title: ${s.title ?? '(untitled)'} · ${s.nodes.length} nodes, ${s.edges.length} edges`]
  if (s.nodes.length)
    lines.push(`Nodes: ${s.nodes.map((n) => `${n.id} "${truncate(n.label, 24)}"${n.image ? ' [image]' : ''}`).join('; ')}`)
  if (s.notes.length) lines.push(`Notes: ${s.notes.map((n) => `${n.id} "${truncate(n.text)}"`).join('; ')}`)
  if (s.corrections.length) lines.push(`Corrections: ${s.corrections.map((c) => `${c.id} "${truncate(c.wrong, 30)}"`).join('; ')}`)
  if (s.vocabulary.length) lines.push(`Vocabulary: ${s.vocabulary.map((v) => `${v.id} ${v.word}`).join('; ')}`)
  if (s.tables.length)
    lines.push(
      `Tables: ${s.tables.map((t) => `${t.id} (${t.columns.length}×${t.rows.length}${t.title ? ` "${truncate(t.title)}"` : ''})`).join('; ')}`,
    )
  if (s.hidden.length) lines.push(`Hidden for the exam: ${s.hidden.join(', ')} (do not give the answer before they try)`)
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
    return 'The board is empty. Use board_clear to start a lesson.'
  }
  const lines: string[] = detail === 'summary' ? shortSummary(s) : [`Title: ${s.title ?? '(untitled)'}`]
  if (detail === 'summary') return [...lines, ...markupsAsText(s)].join('\n')

  const diagram = s.nodes.filter((n) => !n.image)
  const images = s.nodes.filter((n) => n.image)
  lines.push('', `Diagram nodes (${diagram.length}):`)
  for (const n of diagram) lines.push(`- ${n.id}: "${n.label}" (${n.kind}${n.color ? `, ${n.color}` : ''})`)
  if (images.length) {
    lines.push('', `Images/illustrations (${images.length}):`)
    for (const n of images) lines.push(`- ${n.id}: caption "${n.label}"`)
  }
  if (s.edges.length) {
    lines.push('', `Edges (${s.edges.length}):`)
    for (const l of s.edges) lines.push(`- ${l.from} → ${l.to}${l.label ? ` ("${l.label}")` : ''}`)
  }
  if (s.notes.length) {
    lines.push('', `Notes (${s.notes.length}):`)
    for (const n of s.notes) lines.push(`- ${n.id}: "${n.text}" (${n.style}, ${n.size}${n.color ? `, ${n.color}` : ''})`)
  }

  if (s.corrections.length) {
    lines.push('', `Corrections (${s.corrections.length}):`)
    for (const c of s.corrections)
      lines.push(`- ${c.id} [${c.language}]: "${c.wrong}" → "${c.right}"${c.explanation ? ` (${c.explanation})` : ''}`)
  }
  if (s.vocabulary.length) {
    lines.push('', `Vocabulary (${s.vocabulary.length}):`)
    for (const v of s.vocabulary) lines.push(`- ${v.id} [${v.language}]: ${v.word} = ${v.translation} — "${v.example}"`)
  }
  for (const t of s.tables) {
    lines.push('', `Table ${t.id}${t.title ? ` "${t.title}"` : ''}:`, `| ${t.columns.join(' | ')} |`)
    for (const l of t.rows) lines.push(`| ${l.join(' | ')} |`)
  }

  if (s.hidden.length) {
    lines.push(
      '',
      `Hidden for the exam (${s.hidden.length}): ${s.hidden.join(', ')} — the user sees "?" instead; do not give the answer before they try.`,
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
  lines.push(`User marks (${markups.length}, newest first):`)
  if (markups.length === 0) lines.push('- none (the user has not drawn anything)')
  markups.forEach((m, i) => {
    const covers = only(m.covers)
    const touches = only(m.touches)
    const near = only(m.near)
    const anchor = only(m.anchor)
    const parts = [`${i === 0 ? '(NEWEST) ' : ''}${MARKUP_LABEL[m.kind] ?? m.kind}`]
    if (m.text) parts.push(`with the text "${m.text}"`)
    parts.push(`covers: ${covers.join(', ') || '—'}`)
    parts.push(`touches: ${touches.join(', ') || '—'}`)
    parts.push(`near: ${near.join(', ') || '—'}`)
    // anchor = what the stroke marked when it was drawn (the layout may have changed since)
    const news = anchor.filter((id) => !covers.includes(id) && !touches.includes(id) && !near.includes(id))
    if (news.length) parts.push(`when drawn it marked: ${news.join(', ')}`)
    if (!covers.length && !touches.length && !near.length && !anchor.length) parts.push('is not over any element')
    lines.push(`- ${parts.join('; ')}`)
  })
  return lines
}
