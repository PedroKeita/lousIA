import type { TLShapeId } from 'tldraw'
import type { BoardView } from '../../../shared/board.ts'
import { deleteMissing, upsertText, type RenderContext } from './render-context.ts'
import { CORRECTIONS_HEADER_ID, PREFIX, correctionShapeId } from './shape-ids.ts'
import { NOTE_GAP, NOTES_HEADER_H, QUESTION, type Color, type TextMark, type Size } from './styles.ts'
import { estimateTextHeight } from './text-height.ts'

/** Inside a correction block the estimate is generous: 85% of it keeps the 3 lines together without overlap. */
const BLOCK_SLACK = 0.85

interface CorrectionPart {
  suffix: string
  text: string
  color: Color
  size: Size
  marks?: TextMark[]
}

/** Languages mode: "Correções" column — wrong struck through in red, right in green, explanation in grey. */
export function renderCorrections(ctx: RenderContext, board: BoardView): void {
  const { editor } = ctx
  const area = board.areas.corrections
  const wanted = new Set<TLShapeId>()
  if (area && board.corrections.length) {
    wanted.add(CORRECTIONS_HEADER_ID)
    upsertText(ctx, CORRECTIONS_HEADER_ID, area, 'Correções', { color: 'grey', font: 'draw', size: 'l' }, area.w)
    let y = area.y + NOTES_HEADER_H
    for (const c of board.corrections) {
      const parts: CorrectionPart[] = [
        { suffix: 'e', text: c.wrong, color: 'red', size: 'm', marks: ['strike'] },
        { suffix: 'c', text: `✓ ${c.right}`, color: 'green', size: 'm' },
        ...(c.explanation ? [{ suffix: 'x', text: c.explanation, color: 'grey' as Color, size: 's' as Size }] : []),
      ]
      for (const part of parts) {
        const id = correctionShapeId(c.id, part.suffix)
        wanted.add(id)
        // in exam mode only the "right" part (and the explanation) hide: the wrong one stays as the question
        const hidden = part.suffix !== 'e' && ctx.hidden.has(c.id)
        upsertText(
          ctx,
          id,
          { x: area.x, y },
          hidden ? QUESTION : part.text,
          { color: part.color, font: 'draw', size: part.size },
          area.w,
          hidden ? undefined : part.marks,
        )
        const measured = editor.getShapePageBounds(id)?.h ?? 0
        y += Math.max(measured, estimateTextHeight(part.text, part.size, area.w) * BLOCK_SLACK)
      }
      y += NOTE_GAP * 2
    }
  }
  deleteMissing(editor, `${PREFIX}correction_`, wanted)
  if (!wanted.has(CORRECTIONS_HEADER_ID) && editor.getShape(CORRECTIONS_HEADER_ID)) editor.deleteShapes([CORRECTIONS_HEADER_ID])
}
