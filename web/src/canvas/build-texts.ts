import type { BoardView, ColorName } from '../../../shared/board.ts'
import { CORRECTIONS_HEADER_ID, NOTES_HEADER_ID, TITLE_ID, correctionId, noteId, vocabId } from './ids.ts'
import { FONT_SIZE, NOTE_GAP, NOTE_STYLE, NOTES_HEADER_H, QUESTION, type Size } from './palette.ts'
import { line, textBox, type Skeleton } from './skeleton.ts'
import { estimateTextHeight, estimateTextWidth } from './text-height.ts'
import { UI_TEXT } from '../app/i18n.ts'

const display = (hidden: ReadonlySet<string>, id: string, text: string) => (hidden.has(id) ? QUESTION : text)

export function buildTitle(board: BoardView): Skeleton[] {
  if (!board.title) return []
  const { x, y, w } = board.areas.title
  return [textBox(TITLE_ID, { x, y, w: Math.max(w, 400), h: 64 }, board.title, { color: 'blue', font: 'draw', size: 'xl' })]
}

/** Notes column: each text stacked below the previous one, by its estimated height. */
export function buildNotes(board: BoardView, hidden: ReadonlySet<string>): Skeleton[] {
  const area = board.areas.notes
  if (board.notes.length === 0 && board.vocabulary.length === 0) return []
  const out: Skeleton[] = [
    textBox(NOTES_HEADER_ID, { x: area.x, y: area.y, w: area.w, h: NOTES_HEADER_H }, UI_TEXT.notesHeader, {
      color: 'grey',
      font: 'draw',
      size: 'l',
    }),
  ]
  let y = area.y + NOTES_HEADER_H
  for (const note of board.notes) {
    const { prefix, color, font } = NOTE_STYLE[note.style]
    const size = FONT_SIZE[note.size]
    // "title" is a big highlight: no list marker
    const text = note.size === 'title' ? note.text : prefix + note.text
    const h = estimateTextHeight(text, size, area.w)
    const style = { color: note.color ?? color, font, size }
    // a position chosen by Claude (or by the user dragging it): stays there and takes no room in the column
    if (note.x !== undefined && note.y !== undefined) {
      out.push(textBox(noteId(note.id), { x: note.x, y: note.y, w: area.w, h }, display(hidden, note.id, text), style))
      continue
    }
    out.push(textBox(noteId(note.id), { x: area.x, y, w: area.w, h }, display(hidden, note.id, text), style))
    y += h + NOTE_GAP
  }
  // languages mode: vocabulary cards right after the notes
  for (const v of board.vocabulary) {
    const text = `[${v.language.toUpperCase()}] ${v.word} — ${v.translation}\n"${v.example}"`
    const h = estimateTextHeight(text, 's', area.w)
    out.push(
      textBox(vocabId(v.id), { x: area.x, y, w: area.w, h }, display(hidden, v.id, text), { color: 'blue', font: 'draw', size: 's' }),
    )
    y += h + NOTE_GAP
  }
  return out
}

/** Languages mode: "Correções" column — wrong (red, struck through), right (green), explanation (grey). */
export function buildCorrections(board: BoardView, hidden: ReadonlySet<string>): Skeleton[] {
  const area = board.areas.corrections
  if (!area || board.corrections.length === 0) return []
  const out: Skeleton[] = [
    textBox(CORRECTIONS_HEADER_ID, { x: area.x, y: area.y, w: area.w, h: NOTES_HEADER_H }, UI_TEXT.correctionsHeader, {
      color: 'grey',
      font: 'draw',
      size: 'l',
    }),
  ]
  let y = area.y + NOTES_HEADER_H
  for (const c of board.corrections) {
    // in exam mode only the right answer (and the explanation) hide: the wrong one stays as the question
    const isHidden = hidden.has(c.id)
    const parts: { part: 'e' | 'c' | 'x'; text: string; color: ColorName; size: Size }[] = [
      { part: 'e', text: c.wrong, color: 'red', size: 'm' },
      { part: 'c', text: isHidden ? QUESTION : `✓ ${c.right}`, color: 'green', size: 'm' },
      ...(c.explanation
        ? [{ part: 'x' as const, text: isHidden ? QUESTION : c.explanation, color: 'grey' as ColorName, size: 's' as Size }]
        : []),
    ]
    for (const p of parts) {
      const h = estimateTextHeight(p.text, p.size, area.w)
      out.push(textBox(correctionId(c.id, p.part), { x: area.x, y, w: area.w, h }, p.text, { color: p.color, font: 'draw', size: p.size }))
      if (p.part === 'e') {
        const width = Math.min(area.w - 8, estimateTextWidth(p.text, p.size))
        out.push(
          line(
            correctionId(c.id, 's'),
            area.x + 4,
            y + h / 2,
            [
              [0, 0],
              [width, 0],
            ],
            'red',
          ),
        )
      }
      y += h
    }
    y += NOTE_GAP * 2
  }
  return out
}
