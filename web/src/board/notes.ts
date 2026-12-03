import type { TLShapeId } from 'tldraw'
import type { BoardView } from '../../../shared/board.ts'
import { deleteMissing, display, upsertText, type RenderContext } from './render-context.ts'
import { NOTES_HEADER_ID, PREFIX, noteId, vocabShapeId } from './shape-ids.ts'
import { NOTE_STYLE, NOTE_GAP, NOTES_HEADER_H, FONT_SIZE } from './styles.ts'
import { estimateTextHeight } from './text-height.ts'

/** Notes are stacked by measuring each text's real height (wrapped lines never overlap). */
export function renderNotes(ctx: RenderContext, board: BoardView): void {
  const { editor } = ctx
  const area = board.areas.notas
  if (board.notas.length === 0 && board.vocabulario.length === 0) {
    deleteMissing(editor, `${PREFIX}nota`, new Set())
    deleteMissing(editor, `${PREFIX}voc_`, new Set())
    return
  }
  upsertText(ctx, NOTES_HEADER_ID, area, 'Anotações', { color: 'grey', font: 'draw', size: 'l' }, area.w)

  const wanted = new Set<TLShapeId>([NOTES_HEADER_ID])
  let y = area.y + NOTES_HEADER_H
  for (const note of board.notas) {
    const id = noteId(note.id)
    wanted.add(id)
    const { prefix, color, font } = NOTE_STYLE[note.estilo]
    const size = FONT_SIZE[note.tamanho]
    // "titulo" is a big highlight: no list marker
    const text = note.tamanho === 'titulo' ? note.texto : prefix + note.texto
    const style = { color: note.cor ?? color, font, size }
    // position chosen by Claude: stays there and takes no room in the column
    if (note.x !== undefined && note.y !== undefined) {
      upsertText(ctx, id, { x: note.x, y: note.y }, display(ctx, note.id, text), style, area.w)
      continue
    }
    upsertText(ctx, id, { x: area.x, y }, display(ctx, note.id, text), style, area.w)
    y += measuredHeight(ctx, id, text, size, area.w)
  }
  // languages mode: vocabulary cards right after the notes
  for (const v of board.vocabulario) {
    const id = vocabShapeId(v.id)
    wanted.add(id)
    const text = `[${v.idioma.toUpperCase()}] ${v.palavra} — ${v.traducao}\n"${v.exemplo}"`
    upsertText(ctx, id, { x: area.x, y }, display(ctx, v.id, text), { color: 'blue', font: 'draw', size: 's' }, area.w)
    y += measuredHeight(ctx, id, text, 's', area.w)
  }
  deleteMissing(editor, `${PREFIX}nota`, wanted)
  deleteMissing(editor, `${PREFIX}voc_`, wanted)
}

/**
 * Height = the larger of tldraw's measure (may be stale if the font has not loaded) and the estimate.
 * Added to the TARGET y: the shape may be mid-animation, so its maxY would still be the old one.
 */
function measuredHeight({ editor }: RenderContext, id: TLShapeId, text: string, size: 's' | 'm' | 'l' | 'xl', width: number): number {
  const measured = editor.getShapePageBounds(id)?.h ?? 0
  return Math.max(measured, estimateTextHeight(text, size, width)) + NOTE_GAP
}
