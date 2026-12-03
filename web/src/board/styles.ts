import { toRichText, type TLRichText } from 'tldraw'
import type { Cor, EstiloNota, TamanhoTexto, TipoNo } from '../../../shared/board.ts'

export const MOVE_MS = 300
export const NOTE_GAP = 14
export const NOTES_HEADER_H = 56
export const CAPTION_GAP = 6
/** Shown in place of a hidden element in exam mode. */
export const PERGUNTA = '?'

type Geo = 'rectangle' | 'ellipse' | 'oval'
export type Color = Cor
type Dash = 'draw' | 'solid' | 'dashed'
export type Size = 's' | 'm' | 'l' | 'xl'
export type Font = 'draw' | 'mono' | 'sans'
export type Marca = 'strike' | 'bold' | 'italic'

export const TIPO_STYLE: Record<TipoNo, { geo: Geo; color: Color; dash: Dash }> = {
  ator: { geo: 'ellipse', color: 'blue', dash: 'draw' },
  processo: { geo: 'rectangle', color: 'green', dash: 'draw' },
  dado: { geo: 'oval', color: 'orange', dash: 'draw' },
  conceito: { geo: 'rectangle', color: 'violet', dash: 'draw' },
  externo: { geo: 'rectangle', color: 'grey', dash: 'dashed' },
}

export const NOTA_STYLE: Record<EstiloNota, { prefix: string; color: Color; font: Font }> = {
  'palavra-chave': { prefix: '• ', color: 'violet', font: 'draw' },
  lista: { prefix: '– ', color: 'black', font: 'draw' },
  formula: { prefix: '', color: 'blue', font: 'mono' },
}

export const TAMANHO_FONTE: Record<TamanhoTexto, Size> = { pequeno: 's', medio: 'm', grande: 'l', titulo: 'xl' }

/** tldraw rich text (TipTap) with optional marks; each line becomes a paragraph. */
export function textoRico(texto: string, marcas?: Marca[]): TLRichText {
  if (!marcas?.length) return toRichText(texto)
  return {
    type: 'doc',
    content: texto.split('\n').map((linha) => ({
      type: 'paragraph',
      ...(linha ? { content: [{ type: 'text', text: linha, marks: marcas.map((type) => ({ type })) }] } : {}),
    })),
  }
}
