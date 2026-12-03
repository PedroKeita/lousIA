import { allIds, type BoardState } from './lesson.ts'

const MARKUP_TYPE: Record<string, string> = {
  desenho: 'desenho à mão',
  texto: 'texto escrito',
  forma: 'forma',
  seta: 'seta/linha',
  outro: 'marcação',
}

/** Text summary of the board state, so Claude can "read" what is drawn and what the user marked. */
const truncate = (t: string, n = 40) => (t.length > n ? `${t.slice(0, n - 1)}…` : t)

/** Short version (default): one line per group, ids with labels; markups always complete. */
function shortSummary(s: BoardState): string[] {
  const lines = [`Título: ${s.titulo ?? '(sem título)'} · ${s.nos.length} nós, ${s.ligacoes.length} ligações`]
  if (s.nos.length) lines.push(`Nós: ${s.nos.map((n) => `${n.id} "${truncate(n.rotulo, 24)}"${n.imagem ? ' [imagem]' : ''}`).join('; ')}`)
  if (s.notas.length) lines.push(`Anotações: ${s.notas.map((n) => `${n.id} "${truncate(n.texto)}"`).join('; ')}`)
  if (s.correcoes.length) lines.push(`Correções: ${s.correcoes.map((c) => `${c.id} "${truncate(c.errado, 30)}"`).join('; ')}`)
  if (s.vocabulario.length) lines.push(`Vocabulário: ${s.vocabulario.map((v) => `${v.id} ${v.palavra}`).join('; ')}`)
  if (s.tabelas.length)
    lines.push(
      `Tabelas: ${s.tabelas.map((t) => `${t.id} (${t.colunas.length}×${t.linhas.length}${t.titulo ? ` "${truncate(t.titulo)}"` : ''})`).join('; ')}`,
    )
  if (s.ocultos.length) lines.push(`Escondidos na prova: ${s.ocultos.join(', ')} (não diga a resposta antes de ele tentar)`)
  return lines
}

export function summarizeBoard(s: BoardState, detail: 'resumo' | 'completo' = 'completo'): string {
  if (
    s.titulo === null &&
    s.nos.length === 0 &&
    s.notas.length === 0 &&
    s.correcoes.length === 0 &&
    s.vocabulario.length === 0 &&
    s.tabelas.length === 0 &&
    s.marcacoes.length === 0
  ) {
    return 'A lousa está vazia. Use lousa_limpar para começar uma aula.'
  }
  const lines: string[] = detail === 'resumo' ? shortSummary(s) : [`Título: ${s.titulo ?? '(sem título)'}`]
  if (detail === 'resumo') return [...lines, ...markupsAsText(s)].join('\n')

  const diagram = s.nos.filter((n) => !n.imagem)
  const images = s.nos.filter((n) => n.imagem)
  lines.push('', `Nós do diagrama (${diagram.length}):`)
  for (const n of diagram) lines.push(`- ${n.id}: "${n.rotulo}" (${n.tipo}${n.cor ? `, ${n.cor}` : ''})`)
  if (images.length) {
    lines.push('', `Imagens/ilustrações (${images.length}):`)
    for (const n of images) lines.push(`- ${n.id}: legenda "${n.rotulo}"`)
  }
  if (s.ligacoes.length) {
    lines.push('', `Ligações (${s.ligacoes.length}):`)
    for (const l of s.ligacoes) lines.push(`- ${l.de} → ${l.para}${l.rotulo ? ` ("${l.rotulo}")` : ''}`)
  }
  if (s.notas.length) {
    lines.push('', `Anotações (${s.notas.length}):`)
    for (const n of s.notas) lines.push(`- ${n.id}: "${n.texto}" (${n.estilo}, ${n.tamanho}${n.cor ? `, ${n.cor}` : ''})`)
  }

  if (s.correcoes.length) {
    lines.push('', `Correções (${s.correcoes.length}):`)
    for (const c of s.correcoes)
      lines.push(`- ${c.id} [${c.idioma}]: "${c.errado}" → "${c.certo}"${c.explicacao ? ` (${c.explicacao})` : ''}`)
  }
  if (s.vocabulario.length) {
    lines.push('', `Vocabulário (${s.vocabulario.length}):`)
    for (const v of s.vocabulario) lines.push(`- ${v.id} [${v.idioma}]: ${v.palavra} = ${v.traducao} — "${v.exemplo}"`)
  }
  for (const t of s.tabelas) {
    lines.push('', `Tabela ${t.id}${t.titulo ? ` "${t.titulo}"` : ''}:`, `| ${t.colunas.join(' | ')} |`)
    for (const l of t.linhas) lines.push(`| ${l.join(' | ')} |`)
  }

  if (s.ocultos.length) {
    lines.push(
      '',
      `Escondidos na prova (${s.ocultos.length}): ${s.ocultos.join(', ')} — o usuário vê "?" no lugar; não diga a resposta antes de ele tentar.`,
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
  const markups = [...s.marcacoes].sort((a, b) => b.criadaEm - a.criadaEm)
  lines.push(`Marcações do usuário (${markups.length}, da mais recente para a mais antiga):`)
  if (markups.length === 0) lines.push('- nenhuma (o usuário não desenhou nada à mão)')
  markups.forEach((m, i) => {
    const covers = only(m.cobre)
    const touches = only(m.toca)
    const near = only(m.perto)
    const anchor = only(m.ancora)
    const parts = [`${i === 0 ? '(MAIS RECENTE) ' : ''}${MARKUP_TYPE[m.tipo] ?? m.tipo}`]
    if (m.texto) parts.push(`com o texto "${m.texto}"`)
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
