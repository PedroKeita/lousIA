import type { Editor, TLShapeId } from 'tldraw'
import type { NewText } from './handwriting.ts'
import { CORRECTIONS_HEADER_ID, NOTES_HEADER_ID } from './shape-ids.ts'
import { MOVE_MS, QUESTION, toRichTextWithMarks, type Color, type Font, type TextMark, type Size } from './styles.ts'

/** State shared by the per-element renderers during one render (owned by BoardRenderer). */
export interface RenderContext {
  readonly editor: Editor
  /** Exam mode: ids hidden in this snapshot ("?" instead of the text, same layout). */
  readonly hidden: ReadonlySet<string>
  /** Texts created in this render (handwriting animation runs after the layout measured everything). */
  readonly created: NewText[]
  /** Last text/style applied per shape (to update only what changed). */
  readonly texts: Map<TLShapeId, { text: string; color: Color; size: Size; font: Font }>
  /** Last label/colour/size applied per node or caption. */
  readonly appliedNodes: Map<TLShapeId, string>
  /** An edit arrived mid-animation: stop the animation (the next update writes the new text). */
  readonly onTextChanged: (id: TLShapeId) => void
}

/** Displayed text: "?" when the element is hidden in exam mode. */
export const display = (ctx: RenderContext, id: string, text: string): string => (ctx.hidden.has(id) ? QUESTION : text)

/** Creates a text shape, or updates its text/style and animates it to the new position. */
export function upsertText(
  ctx: RenderContext,
  id: TLShapeId,
  pos: { x: number; y: number },
  text: string,
  style: { color: Color; font: Font; size: Size },
  w: number,
  marks?: TextMark[],
): void {
  const { editor } = ctx
  // explicit props: tldraw validates the schema and rejects any extra field
  const { color, font, size } = style
  const richText = toRichTextWithMarks(text, marks)
  const existing = editor.getShape(id)
  if (!existing) {
    editor.createShape({ id, type: 'text', x: pos.x, y: pos.y, props: { richText, color, font, size, autoSize: false, w } })
    ctx.texts.set(id, { text, color, size, font })
    // the handwriting animation rewrites the text without marks: struck-through texts appear ready
    if (id !== NOTES_HEADER_ID && id !== CORRECTIONS_HEADER_ID && !marks?.length) ctx.created.push({ id, type: 'text', text: text })
    return
  }
  const current = ctx.texts.get(id)
  if (!current || current.text !== text || current.color !== color || current.size !== size || current.font !== font) {
    ctx.onTextChanged(id)
    editor.updateShape({ id, type: 'text', props: { richText, color, font, size } })
    ctx.texts.set(id, { text, color, size, font })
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
