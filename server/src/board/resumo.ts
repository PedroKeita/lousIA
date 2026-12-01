import type { BoardState } from './state.ts'

const TIPO_MARCACAO: Record<string, string> = { desenho: 'desenho à mão', texto: 'texto escrito', forma: 'forma', seta: 'seta/linha', outro: 'marcação' }

/** Resumo em texto do estado da lousa, para o Claude "ler" o que está desenhado e o que o usuário marcou. */
export function resumirLousa(s: BoardState): string {
  if (s.titulo === null && s.nos.length === 0 && s.notas.length === 0 && s.marcacoes.length === 0) {
    return 'A lousa está vazia. Use lousa_limpar para começar uma aula.'
  }
  const linhas: string[] = [`Título: ${s.titulo ?? '(sem título)'}`]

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

  linhas.push('', `Marcações do usuário (${s.marcacoes.length}):`)
  if (s.marcacoes.length === 0) linhas.push('- nenhuma (o usuário não desenhou nada à mão)')
  for (const m of s.marcacoes) {
    const partes = [TIPO_MARCACAO[m.tipo] ?? m.tipo]
    if (m.texto) partes.push(`com o texto "${m.texto}"`)
    if (m.cobre.length) partes.push(`cobre: ${m.cobre.join(', ')}`)
    if (m.toca.length) partes.push(`toca: ${m.toca.join(', ')}`)
    if (!m.cobre.length && !m.toca.length) partes.push('não está sobre nenhum elemento')
    linhas.push(`- ${partes.join('; ')}`)
  }
  return linhas.join('\n')
}
