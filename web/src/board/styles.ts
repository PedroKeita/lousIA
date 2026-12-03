import { toRichText, type TLRichText } from 'tldraw'
import type { ColorName, NoteStyle, TextSize, NodeType } from '../../../shared/board.ts'

export const MOVE_MS = 300
export const NOTE_GAP = 14
export const NOTES_HEADER_H = 56
export const CAPTION_GAP = 6
/** Shown in place of a hidden element in exam mode. */
export const QUESTION = '?'

type Geo = 'rectangle' | 'ellipse' | 'oval'
export type Color = ColorName
type Dash = 'draw' | 'solid' | 'dashed'
export type Size = 's' | 'm' | 'l' | 'xl'
export type Font = 'draw' | 'mono' | 'sans'
export type TextMark = 'strike' | 'bold' | 'italic'

export const NODE_TYPE_STYLE: Record<NodeType, { geo: Geo; color: Color; dash: Dash }> = {
  ator: { geo: 'ellipse', color: 'blue', dash: 'draw' },
  processo: { geo: 'rectangle', color: 'green', dash: 'draw' },
  dado: { geo: 'oval', color: 'orange', dash: 'draw' },
  conceito: { geo: 'rectangle', color: 'violet', dash: 'draw' },
  externo: { geo: 'rectangle', color: 'grey', dash: 'dashed' },
}

export const NOTE_STYLE: Record<NoteStyle, { prefix: string; color: Color; font: Font }> = {
  'palavra-chave': { prefix: '• ', color: 'violet', font: 'draw' },
  lista: { prefix: '– ', color: 'black', font: 'draw' },
  formula: { prefix: '', color: 'blue', font: 'mono' },
}

export const FONT_SIZE: Record<TextSize, Size> = { pequeno: 's', medio: 'm', grande: 'l', titulo: 'xl' }

/** tldraw rich text (TipTap) with optional marks; each line becomes a paragraph. */
export function toRichTextWithMarks(text: string, marks?: TextMark[]): TLRichText {
  if (!marks?.length) return toRichText(text)
  return {
    type: 'doc',
    content: text.split('\n').map((line) => ({
      type: 'paragraph',
      ...(line ? { content: [{ type: 'text', text: line, marks: marks.map((type) => ({ type })) }] } : {}),
    })),
  }
}
