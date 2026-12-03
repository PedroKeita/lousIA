import type { Tabela, TabelaView } from '../../../../shared/board.ts'

/** Medidas aproximadas da fonte "draw" tamanho "s" do tldraw (a página desenha cada célula com essas caixas). */
const LETRA_W = 9
const PADDING_X = 32
const LINHA_H = 26
const PADDING_Y = 22
const COLUNA_MIN = 140
const COLUNA_MAX = 300
/** Espaço reservado para o título acima da grade. */
export const TITULO_TABELA_H = 44
/** Espaço vertical entre tabelas (e entre o diagrama e a primeira tabela). */
export const GAP_TABELAS = 48

const linhasDoTexto = (texto: string, largura: number): number => {
  const porLinha = Math.max(1, Math.floor((largura - PADDING_X) / LETRA_W))
  return Math.max(1, ...texto.split('\n').map((p) => Math.ceil(p.length / porLinha) || 1))
}

/** Larguras por coluna (pelo maior texto, limitada) e alturas por linha (cabeçalho = linha 0, pela célula mais alta). */
export function medirTabela(t: Tabela): { larguras: number[]; alturas: number[]; w: number; h: number } {
  const grade = [t.colunas, ...t.linhas]
  const larguras = t.colunas.map((_, c) => {
    const maior = Math.max(...grade.map((linha) => Math.max(0, ...(linha[c] ?? '').split('\n').map((p) => p.length))))
    return Math.min(COLUNA_MAX, Math.max(COLUNA_MIN, maior * LETRA_W + PADDING_X))
  })
  const alturas = grade.map((linha) => Math.max(...linha.map((texto, c) => linhasDoTexto(texto, larguras[c]))) * LINHA_H + PADDING_Y)
  const titulo = t.titulo ? TITULO_TABELA_H : 0
  return { larguras, alturas, w: larguras.reduce((a, b) => a + b, 0), h: titulo + alturas.reduce((a, b) => a + b, 0) }
}

/**
 * Empilha as tabelas a partir de `origem` (uma embaixo da outra). Posição fixa (lousa_editar) vence.
 * Devolve as tabelas posicionadas e o tamanho do bloco automático (para a área do diagrama crescer).
 */
export function posicionarTabelas(
  tabelas: readonly Tabela[],
  origem: { x: number; y: number },
  fixas: Readonly<Record<string, { x: number; y: number }>>,
): { tabelas: TabelaView[]; bloco: { w: number; h: number } } {
  let y = origem.y
  let w = 0
  const posicionadas = tabelas.map((t) => {
    const m = medirTabela(t)
    const fixa = fixas[t.id]
    const topo = fixa ?? { x: origem.x, y }
    if (!fixa) {
      y += m.h + GAP_TABELAS
      w = Math.max(w, m.w)
    }
    // posição fixa já é o canto da grade (o resolvedor mede a grade sem o título)
    const yGrade = fixa ? fixa.y : topo.y + (t.titulo ? TITULO_TABELA_H : 0)
    return { ...t, x: topo.x, y: yGrade, larguras: m.larguras, alturas: m.alturas }
  })
  const h = y > origem.y ? y - origem.y - GAP_TABELAS : 0
  return { tabelas: posicionadas, bloco: { w, h } }
}
