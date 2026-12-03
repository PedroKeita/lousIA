import type { TLShapeId } from 'tldraw'
import type { BoardView } from '../../../shared/board.ts'
import { deleteMissing, exibir, upsertText, type RenderContext } from './render-context.ts'
import { NOTES_HEADER_ID, PREFIX, noteId, vocabShapeId } from './shape-ids.ts'
import { NOTA_STYLE, NOTE_GAP, NOTES_HEADER_H, TAMANHO_FONTE } from './styles.ts'
import { alturaEstimadaTexto } from './text-height.ts'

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
  for (const nota of board.notas) {
    const id = noteId(nota.id)
    wanted.add(id)
    const { prefix, color, font } = NOTA_STYLE[nota.estilo]
    const size = TAMANHO_FONTE[nota.tamanho]
    // "titulo" is a big highlight: no list marker
    const texto = nota.tamanho === 'titulo' ? nota.texto : prefix + nota.texto
    const style = { color: nota.cor ?? color, font, size }
    // position chosen by Claude: stays there and takes no room in the column
    if (nota.x !== undefined && nota.y !== undefined) {
      upsertText(ctx, id, { x: nota.x, y: nota.y }, exibir(ctx, nota.id, texto), style, area.w)
      continue
    }
    upsertText(ctx, id, { x: area.x, y }, exibir(ctx, nota.id, texto), style, area.w)
    y += alturaDe(ctx, id, texto, size, area.w)
  }
  // languages mode: vocabulary cards right after the notes
  for (const v of board.vocabulario) {
    const id = vocabShapeId(v.id)
    wanted.add(id)
    const texto = `[${v.idioma.toUpperCase()}] ${v.palavra} — ${v.traducao}\n"${v.exemplo}"`
    upsertText(ctx, id, { x: area.x, y }, exibir(ctx, v.id, texto), { color: 'blue', font: 'draw', size: 's' }, area.w)
    y += alturaDe(ctx, id, texto, 's', area.w)
  }
  deleteMissing(editor, `${PREFIX}nota`, wanted)
  deleteMissing(editor, `${PREFIX}voc_`, wanted)
}

/**
 * Height = the larger of tldraw's measure (may be stale if the font has not loaded) and the estimate.
 * Added to the TARGET y: the shape may be mid-animation, so its maxY would still be the old one.
 */
function alturaDe({ editor }: RenderContext, id: TLShapeId, texto: string, size: 's' | 'm' | 'l' | 'xl', largura: number): number {
  const medida = editor.getShapePageBounds(id)?.h ?? 0
  return Math.max(medida, alturaEstimadaTexto(texto, size, largura)) + NOTE_GAP
}
