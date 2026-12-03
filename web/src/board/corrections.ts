import type { TLShapeId } from 'tldraw'
import type { BoardView } from '../../../shared/board.ts'
import { deleteMissing, upsertText, type RenderContext } from './render-context.ts'
import { CORRECOES_HEADER_ID, PREFIX, correcaoShapeId } from './shape-ids.ts'
import { NOTE_GAP, NOTES_HEADER_H, PERGUNTA, type Color, type Marca, type Size } from './styles.ts'
import { alturaEstimadaTexto } from './text-height.ts'

/** Inside a correction block the estimate is generous: 85% of it keeps the 3 lines together without overlap. */
const FOLGA_BLOCO = 0.85

interface Parte {
  sufixo: string
  texto: string
  cor: Color
  size: Size
  marcas?: Marca[]
}

/** Languages mode: "Correções" column — wrong struck through in red, right in green, explanation in grey. */
export function renderCorrecoes(ctx: RenderContext, board: BoardView): void {
  const { editor } = ctx
  const area = board.areas.correcoes
  const wanted = new Set<TLShapeId>()
  if (area && board.correcoes.length) {
    wanted.add(CORRECOES_HEADER_ID)
    upsertText(ctx, CORRECOES_HEADER_ID, area, 'Correções', { color: 'grey', font: 'draw', size: 'l' }, area.w)
    let y = area.y + NOTES_HEADER_H
    for (const c of board.correcoes) {
      const partes: Parte[] = [
        { sufixo: 'e', texto: c.errado, cor: 'red', size: 'm', marcas: ['strike'] },
        { sufixo: 'c', texto: `✓ ${c.certo}`, cor: 'green', size: 'm' },
        ...(c.explicacao ? [{ sufixo: 'x', texto: c.explicacao, cor: 'grey' as Color, size: 's' as Size }] : []),
      ]
      for (const parte of partes) {
        const id = correcaoShapeId(c.id, parte.sufixo)
        wanted.add(id)
        // in exam mode only the "right" part (and the explanation) hide: the wrong one stays as the question
        const escondida = parte.sufixo !== 'e' && ctx.ocultos.has(c.id)
        upsertText(
          ctx,
          id,
          { x: area.x, y },
          escondida ? PERGUNTA : parte.texto,
          { color: parte.cor, font: 'draw', size: parte.size },
          area.w,
          escondida ? undefined : parte.marcas,
        )
        const medida = editor.getShapePageBounds(id)?.h ?? 0
        y += Math.max(medida, alturaEstimadaTexto(parte.texto, parte.size, area.w) * FOLGA_BLOCO)
      }
      y += NOTE_GAP * 2
    }
  }
  deleteMissing(editor, `${PREFIX}cor_`, wanted)
  if (!wanted.has(CORRECOES_HEADER_ID) && editor.getShape(CORRECOES_HEADER_ID)) editor.deleteShapes([CORRECOES_HEADER_ID])
}
