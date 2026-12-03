import type { TLShapeId } from 'tldraw'
import type { BoardView } from '../../../shared/board.ts'
import { deleteMissing, upsertText, type RenderContext } from './render-context.ts'
import { CORRECTIONS_HEADER_ID, PREFIX, correctionShapeId } from './shape-ids.ts'
import { NOTE_GAP, NOTES_HEADER_H, QUESTION, type Color, type TextMark, type Size } from './styles.ts'
import { estimateTextHeight } from './text-height.ts'

/** Inside a correction block the estimate is generous: 85% of it keeps the 3 lines together without overlap. */
const BLOCK_SLACK = 0.85

interface CorrectionPart {
  sufixo: string
  texto: string
  cor: Color
  size: Size
  marcas?: TextMark[]
}

/** Languages mode: "Correções" column — wrong struck through in red, right in green, explanation in grey. */
export function renderCorrections(ctx: RenderContext, board: BoardView): void {
  const { editor } = ctx
  const area = board.areas.correcoes
  const wanted = new Set<TLShapeId>()
  if (area && board.correcoes.length) {
    wanted.add(CORRECTIONS_HEADER_ID)
    upsertText(ctx, CORRECTIONS_HEADER_ID, area, 'Correções', { color: 'grey', font: 'draw', size: 'l' }, area.w)
    let y = area.y + NOTES_HEADER_H
    for (const c of board.correcoes) {
      const parts: CorrectionPart[] = [
        { sufixo: 'e', texto: c.errado, cor: 'red', size: 'm', marcas: ['strike'] },
        { sufixo: 'c', texto: `✓ ${c.certo}`, cor: 'green', size: 'm' },
        ...(c.explicacao ? [{ sufixo: 'x', texto: c.explicacao, cor: 'grey' as Color, size: 's' as Size }] : []),
      ]
      for (const part of parts) {
        const id = correctionShapeId(c.id, part.sufixo)
        wanted.add(id)
        // in exam mode only the "right" part (and the explanation) hide: the wrong one stays as the question
        const hidden = part.sufixo !== 'e' && ctx.ocultos.has(c.id)
        upsertText(
          ctx,
          id,
          { x: area.x, y },
          hidden ? QUESTION : part.texto,
          { color: part.cor, font: 'draw', size: part.size },
          area.w,
          hidden ? undefined : part.marcas,
        )
        const measured = editor.getShapePageBounds(id)?.h ?? 0
        y += Math.max(measured, estimateTextHeight(part.texto, part.size, area.w) * BLOCK_SLACK)
      }
      y += NOTE_GAP * 2
    }
  }
  deleteMissing(editor, `${PREFIX}cor_`, wanted)
  if (!wanted.has(CORRECTIONS_HEADER_ID) && editor.getShape(CORRECTIONS_HEADER_ID)) editor.deleteShapes([CORRECTIONS_HEADER_ID])
}
