import { todosOsIds, type BoardState } from './lesson.ts'

const TIPO_MARCACAO: Record<string, string> = {
  desenho: 'desenho à mão',
  texto: 'texto escrito',
  forma: 'forma',
  seta: 'seta/linha',
  outro: 'marcação',
}

/** Resumo em texto do estado da lousa, para o Claude "ler" o que está desenhado e o que o usuário marcou. */
const corta = (t: string, n = 40) => (t.length > n ? `${t.slice(0, n - 1)}…` : t)

/** Versão curta (padrão): uma linha por grupo, ids com rótulo; marcações sempre completas. */
function resumoCurto(s: BoardState): string[] {
  const linhas = [`Título: ${s.titulo ?? '(sem título)'} · ${s.nos.length} nós, ${s.ligacoes.length} ligações`]
  if (s.nos.length) linhas.push(`Nós: ${s.nos.map((n) => `${n.id} "${corta(n.rotulo, 24)}"${n.imagem ? ' [imagem]' : ''}`).join('; ')}`)
  if (s.notas.length) linhas.push(`Anotações: ${s.notas.map((n) => `${n.id} "${corta(n.texto)}"`).join('; ')}`)
  if (s.correcoes.length) linhas.push(`Correções: ${s.correcoes.map((c) => `${c.id} "${corta(c.errado, 30)}"`).join('; ')}`)
  if (s.vocabulario.length) linhas.push(`Vocabulário: ${s.vocabulario.map((v) => `${v.id} ${v.palavra}`).join('; ')}`)
  if (s.tabelas.length)
    linhas.push(
      `Tabelas: ${s.tabelas.map((t) => `${t.id} (${t.colunas.length}×${t.linhas.length}${t.titulo ? ` "${corta(t.titulo)}"` : ''})`).join('; ')}`,
    )
  if (s.ocultos.length) linhas.push(`Escondidos na prova: ${s.ocultos.join(', ')} (não diga a resposta antes de ele tentar)`)
  return linhas
}

export function resumirLousa(s: BoardState, detalhe: 'resumo' | 'completo' = 'completo'): string {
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
  const linhas: string[] = detalhe === 'resumo' ? resumoCurto(s) : [`Título: ${s.titulo ?? '(sem título)'}`]
  if (detalhe === 'resumo') return [...linhas, ...marcacoesEmTexto(s)].join('\n')

  const diagrama = s.nos.filter((n) => !n.imagem)
  const imagens = s.nos.filter((n) => n.imagem)
  linhas.push('', `Nós do diagrama (${diagrama.length}):`)
  for (const n of diagrama) linhas.push(`- ${n.id}: "${n.rotulo}" (${n.tipo}${n.cor ? `, ${n.cor}` : ''})`)
  if (imagens.length) {
    linhas.push('', `Imagens/ilustrações (${imagens.length}):`)
    for (const n of imagens) linhas.push(`- ${n.id}: legenda "${n.rotulo}"`)
  }
  if (s.ligacoes.length) {
    linhas.push('', `Ligações (${s.ligacoes.length}):`)
    for (const l of s.ligacoes) linhas.push(`- ${l.de} → ${l.para}${l.rotulo ? ` ("${l.rotulo}")` : ''}`)
  }
  if (s.notas.length) {
    linhas.push('', `Anotações (${s.notas.length}):`)
    for (const n of s.notas) linhas.push(`- ${n.id}: "${n.texto}" (${n.estilo}, ${n.tamanho}${n.cor ? `, ${n.cor}` : ''})`)
  }

  if (s.correcoes.length) {
    linhas.push('', `Correções (${s.correcoes.length}):`)
    for (const c of s.correcoes)
      linhas.push(`- ${c.id} [${c.idioma}]: "${c.errado}" → "${c.certo}"${c.explicacao ? ` (${c.explicacao})` : ''}`)
  }
  if (s.vocabulario.length) {
    linhas.push('', `Vocabulário (${s.vocabulario.length}):`)
    for (const v of s.vocabulario) linhas.push(`- ${v.id} [${v.idioma}]: ${v.palavra} = ${v.traducao} — "${v.exemplo}"`)
  }
  for (const t of s.tabelas) {
    linhas.push('', `Tabela ${t.id}${t.titulo ? ` "${t.titulo}"` : ''}:`, `| ${t.colunas.join(' | ')} |`)
    for (const l of t.linhas) linhas.push(`| ${l.join(' | ')} |`)
  }

  if (s.ocultos.length) {
    linhas.push(
      '',
      `Escondidos na prova (${s.ocultos.length}): ${s.ocultos.join(', ')} — o usuário vê "?" no lugar; não diga a resposta antes de ele tentar.`,
    )
  }

  linhas.push(...marcacoesEmTexto(s))
  return linhas.join('\n')
}

/** Marcações do usuário, da mais recente para a mais antiga (iguais nos dois formatos). */
function marcacoesEmTexto(s: BoardState): string[] {
  const linhas: string[] = []
  // a mais recente primeiro: em geral é sobre ela que o usuário está perguntando
  const existentes = new Set(todosOsIds(s))
  const so = (ids: readonly string[]) => ids.filter((id) => existentes.has(id))
  const marcacoes = [...s.marcacoes].sort((a, b) => b.criadaEm - a.criadaEm)
  linhas.push(`Marcações do usuário (${marcacoes.length}, da mais recente para a mais antiga):`)
  if (marcacoes.length === 0) linhas.push('- nenhuma (o usuário não desenhou nada à mão)')
  marcacoes.forEach((m, i) => {
    const cobre = so(m.cobre)
    const toca = so(m.toca)
    const perto = so(m.perto)
    const ancora = so(m.ancora)
    const partes = [`${i === 0 ? '(MAIS RECENTE) ' : ''}${TIPO_MARCACAO[m.tipo] ?? m.tipo}`]
    if (m.texto) partes.push(`com o texto "${m.texto}"`)
    partes.push(`cobre: ${cobre.join(', ') || '—'}`)
    partes.push(`toca: ${toca.join(', ') || '—'}`)
    partes.push(`perto: ${perto.join(', ') || '—'}`)
    // âncora = o que o traço marcava quando foi desenhado (o layout pode ter mudado depois)
    const novidade = ancora.filter((id) => !cobre.includes(id) && !toca.includes(id) && !perto.includes(id))
    if (novidade.length) partes.push(`quando foi desenhada marcava: ${novidade.join(', ')}`)
    if (!cobre.length && !toca.length && !perto.length && !ancora.length) partes.push('não está sobre nenhum elemento')
    linhas.push(`- ${partes.join('; ')}`)
  })
  return linhas
}
