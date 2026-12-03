import type { TLShapeId } from 'tldraw'
import type { BoardView } from '../../../shared/board.ts'
import { deleteMissing, display, upsertText, type RenderContext } from './render-context.ts'
import { NOTES_HEADER_ID, PREFIX, noteId, vocabShapeId } from './shape-ids.ts'
import { NOTE_STYLE, NOTE_GAP, NOTES_HEADER_H, FONT_SIZE } from './styles.ts'
import { estimateTextHeight } from './text-height.ts'

/** Notes are stacked by measuring each text's real height (wrapped lines never overlap). */
export function renderNotes(ctx: RenderContext, board: BoardView): void {
  const { editor } = ctx
  const area = board.areas.notes
  if (board.notes.length === 0 && board.vocabulary.length === 0) {
    deleteMissing(editor, `${PREFIX}note`, new Set())
    deleteMissing(editor, `${PREFIX}vocab_`, new Set())
    return
  }
  upsertText(ctx, NOTES_HEADER_ID, area, 'Anotações', { color: 'grey', font: 'draw', size: 'l' }, area.w)

  const wanted = new Set<TLShapeId>([NOTES_HEADER_ID])
  let y = area.y + NOTES_HEADER_H
  for (const note of board.notes) {
    const id = noteId(note.id)
    wanted.add(id)
    const { prefix, color, font } = NOTE_STYLE[note.style]
    const size = FONT_SIZE[note.size]
    // "title" is a big highlight: no list marker
    const text = note.size === 'title' ? note.text : prefix + note.text
    const style = { color: note.color ?? color, font, size }
    // position chosen by Claude: stays there and takes no room in the column
    if (note.x !== undefined && note.y !== undefined) {
      upsertText(ctx, id, { x: note.x, y: note.y }, display(ctx, note.id, text), style, area.w)
      continue
    }
    upsertText(ctx, id, { x: area.x, y }, display(ctx, note.id, text), style, area.w)
    y += measuredHeight(ctx, id, text, size, area.w)
  }
  // languages mode: vocabulary cards right after the notes
  for (const v of board.vocabulary) {
    const id = vocabShapeId(v.id)
    wanted.add(id)
    const text = `[${v.language.toUpperCase()}] ${v.word} — ${v.translation}\n"${v.example}"`
    upsertText(ctx, id, { x: area.x, y }, display(ctx, v.id, text), { color: 'blue', font: 'draw', size: 's' }, area.w)
    y += measuredHeight(ctx, id, text, 's', area.w)
  }
  deleteMissing(editor, `${PREFIX}note`, wanted)
  deleteMissing(editor, `${PREFIX}vocab_`, wanted)
}

/**
 * Height = the larger of tldraw's measure (may be stale if the font has not loaded) and the estimate.
 * Added to the TARGET y: the shape may be mid-animation, so its maxY would still be the old one.
 */
function measuredHeight({ editor }: RenderContext, id: TLShapeId, text: string, size: 's' | 'm' | 'l' | 'xl', width: number): number {
  const measured = editor.getShapePageBounds(id)?.h ?? 0
  return Math.max(measured, estimateTextHeight(text, size, width)) + NOTE_GAP
}
