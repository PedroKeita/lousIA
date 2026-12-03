import type { Editor, TLShapeId } from 'tldraw'
import type { TextoNovo } from './handwriting.ts'
import { CORRECOES_HEADER_ID, NOTES_HEADER_ID } from './shape-ids.ts'
import { MOVE_MS, PERGUNTA, textoRico, type Color, type Font, type Marca, type Size } from './styles.ts'

/** State shared by the per-element renderers during one render (owned by BoardRenderer). */
export interface RenderContext {
  readonly editor: Editor
  /** Exam mode: ids hidden in this snapshot ("?" instead of the text, same layout). */
  readonly ocultos: ReadonlySet<string>
  /** Texts created in this render (handwriting animation runs after the layout measured everything). */
  readonly novos: TextoNovo[]
  /** Last text/style applied per shape (to update only what changed). */
  readonly textos: Map<TLShapeId, { text: string; color: Color; size: Size; font: Font }>
  /** Last label/colour/size applied per node or caption. */
  readonly nosAplicados: Map<TLShapeId, string>
  /** An edit arrived mid-animation: stop the animation (the next update writes the new text). */
  readonly textoMudou: (id: TLShapeId) => void
}

/** Displayed text: "?" when the element is hidden in exam mode. */
export const exibir = (ctx: RenderContext, id: string, texto: string): string => (ctx.ocultos.has(id) ? PERGUNTA : texto)

/** Creates a text shape, or updates its text/style and animates it to the new position. */
export function upsertText(
  ctx: RenderContext,
  id: TLShapeId,
  pos: { x: number; y: number },
  text: string,
  style: { color: Color; font: Font; size: Size },
  w: number,
  marcas?: Marca[],
): void {
  const { editor } = ctx
  // explicit props: tldraw validates the schema and rejects any extra field
  const { color, font, size } = style
  const richText = textoRico(text, marcas)
  const existing = editor.getShape(id)
  if (!existing) {
    editor.createShape({ id, type: 'text', x: pos.x, y: pos.y, props: { richText, color, font, size, autoSize: false, w } })
    ctx.textos.set(id, { text, color, size, font })
    // the handwriting animation rewrites the text without marks: struck-through texts appear ready
    if (id !== NOTES_HEADER_ID && id !== CORRECOES_HEADER_ID && !marcas?.length) ctx.novos.push({ id, type: 'text', texto: text })
    return
  }
  const atual = ctx.textos.get(id)
  if (!atual || atual.text !== text || atual.color !== color || atual.size !== size || atual.font !== font) {
    ctx.textoMudou(id)
    editor.updateShape({ id, type: 'text', props: { richText, color, font, size } })
    ctx.textos.set(id, { text, color, size, font })
  }
  if (existing.x !== pos.x || existing.y !== pos.y) {
    editor.animateShape({ id, type: 'text', x: pos.x, y: pos.y }, { animation: { duration: MOVE_MS } })
  }
}

/** Deletes the board shapes with this prefix that are not in `wanted`. */
export function deleteMissing(editor: Editor, prefix: string, wanted: ReadonlySet<TLShapeId>): void {
  const stale = [...editor.getCurrentPageShapeIds()].filter((id) => id.startsWith(`shape:${prefix}`) && !wanted.has(id))
  if (stale.length) editor.deleteShapes(stale)
}
