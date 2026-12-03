/**
 * Estimativa da altura de um texto do tldraw, sem depender do DOM.
 * A medida real do tldraw pode sair pequena se a fonte manuscrita ainda não carregou
 * (e ele não remede depois); usar o MAIOR entre a medida e esta estimativa evita sobreposição.
 */

/** Tamanhos de fonte do tldraw (FONT_SIZES, em px): s, m, l, xl. */
export const FONTE_PX = { s: 18, m: 24, l: 36, xl: 44 } as const
export type TamanhoFonte = keyof typeof FONTE_PX

/** Largura média de um caractere em relação ao tamanho da fonte (folgada para a fonte manuscrita). */
const LARGURA_LETRA = 0.62
const ALTURA_LINHA = 1.35
/** Margem interna do texto do tldraw (em cima + embaixo). */
const PADDING = 16

export function alturaEstimadaTexto(texto: string, tamanho: TamanhoFonte, largura: number): number {
  const px = FONTE_PX[tamanho]
  const porLinha = Math.max(1, Math.floor((largura - PADDING) / (px * LARGURA_LETRA)))
  // quebra por palavras: uma palavra que não cabe no fim da linha vai inteira para a próxima
  let linhas = 0
  for (const paragrafo of texto.split('\n')) {
    let atual = 0
    linhas += 1
    for (const palavra of paragrafo.split(/\s+/).filter(Boolean)) {
      const n = palavra.length
      if (atual === 0) atual = n
      else if (atual + 1 + n <= porLinha) atual += 1 + n
      else {
        linhas += 1
        atual = n
      }
      while (atual > porLinha) {
        linhas += 1
        atual -= porLinha
      }
    }
  }
  return Math.ceil(linhas * px * ALTURA_LINHA + PADDING)
}
