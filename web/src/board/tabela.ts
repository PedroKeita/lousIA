import { createShapeId, toRichText, type Editor, type TLShapeId } from 'tldraw'
import type { Cor, TabelaView } from '../../../shared/board.ts'

const PREFIXO = 'lousa_tab_'
/** Altura do título acima da grade (o servidor reserva o mesmo espaço: TITULO_TABELA_H). */
const TITULO_H = 44
const PERGUNTA = '?'

/** Uma forma por célula: `lousa_tab_<id>~<linha>x<coluna>` (linha 0 = cabeçalho); título: `~t`. */
export const celulaId = (tabela: string, linha: number, coluna: number): TLShapeId =>
  createShapeId(`${PREFIXO}${tabela}~${linha}x${coluna}`)
const tituloId = (tabela: string): TLShapeId => createShapeId(`${PREFIXO}${tabela}~t`)

interface Estilo {
  color: Cor
  fill: 'solid' | 'semi' | 'none'
}

/** Cabeçalho preenchido; primeira coluna (rótulos das linhas) levemente destacada; resto só com borda. */
export function estiloDaCelula(linha: number, coluna: number, primeiraColunaERotulo: boolean): Estilo {
  if (linha === 0) return { color: 'light-violet', fill: 'solid' }
  if (coluna === 0 && primeiraColunaERotulo) return { color: 'violet', fill: 'semi' }
  return { color: 'grey', fill: 'none' }
}

/** Se o cabeçalho da 1ª coluna está vazio (ex.: ['', 'A', 'B']), a 1ª coluna é de rótulos das linhas. */
export const temColunaDeRotulos = (t: Pick<TabelaView, 'colunas'>): boolean => t.colunas[0].trim() === ''

/**
 * Desenha as tabelas como grade de retângulos com o texto no meio. Só renderiza: o servidor já
 * mediu larguras e alturas. Cria o que falta, atualiza o que mudou e apaga tabelas que sumiram.
 */
export function renderTabelas(editor: Editor, tabelas: readonly TabelaView[], ocultos: ReadonlySet<string>): void {
  const wanted = new Set<TLShapeId>()
  for (const t of tabelas) {
    const escondida = ocultos.has(t.id)
    if (t.titulo) {
      const id = tituloId(t.id)
      wanted.add(id)
      upsertTitulo(
        editor,
        id,
        t.x,
        t.y - TITULO_H,
        t.titulo,
        t.larguras.reduce((a, b) => a + b, 0),
      )
    }
    const grade = [t.colunas, ...t.linhas]
    const rotulos = temColunaDeRotulos(t)
    let y = t.y
    grade.forEach((linha, l) => {
      let x = t.x
      linha.forEach((texto, c) => {
        const id = celulaId(t.id, l, c)
        wanted.add(id)
        const conteudo = escondida && l > 0 ? PERGUNTA : texto
        upsertCelula(editor, id, { x, y, w: t.larguras[c], h: t.alturas[l] }, conteudo, estiloDaCelula(l, c, rotulos))
        x += t.larguras[c]
      })
      y += t.alturas[l]
    })
  }
  const sobrando = [...editor.getCurrentPageShapeIds()].filter((id) => id.startsWith(`shape:${PREFIXO}`) && !wanted.has(id))
  if (sobrando.length) editor.deleteShapes(sobrando)
}

function upsertCelula(
  editor: Editor,
  id: TLShapeId,
  caixa: { x: number; y: number; w: number; h: number },
  texto: string,
  estilo: Estilo,
): void {
  const props = {
    geo: 'rectangle' as const,
    w: caixa.w,
    h: caixa.h,
    color: estilo.color,
    fill: estilo.fill,
    dash: 'solid' as const,
    size: 's' as const,
    font: 'draw' as const,
    align: 'middle' as const,
    verticalAlign: 'middle' as const,
    richText: toRichText(texto),
  }
  const existente = editor.getShape(id)
  if (!existente) {
    editor.createShape({ id, type: 'geo', x: caixa.x, y: caixa.y, props })
    return
  }
  editor.updateShape({ id, type: 'geo', x: caixa.x, y: caixa.y, props })
}

function upsertTitulo(editor: Editor, id: TLShapeId, x: number, y: number, texto: string, w: number): void {
  const props = { richText: toRichText(texto), color: 'violet' as const, font: 'draw' as const, size: 'm' as const, autoSize: false, w }
  if (!editor.getShape(id)) editor.createShape({ id, type: 'text', x, y, props })
  else editor.updateShape({ id, type: 'text', x, y, props })
}
