import { toRichText, type Editor, type TLShapeId } from 'tldraw'

export const MS_PER_LETTER = 30
/** Long texts never take longer than this (speeds up instead of dragging the lesson). */
export const MAX_DURATION_MS = 1500

export interface NewText {
  id: TLShapeId
  type: 'text' | 'geo'
  texto: string
}

/** How many letters to show per step to fit in MAX_DURATION_MS. */
export function lettersPerStep(size: number): number {
  const steps = Math.max(1, Math.floor(MAX_DURATION_MS / MS_PER_LETTER))
  return Math.max(1, Math.ceil(size / steps))
}

const prefersReducedMotion = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * "Handwriting": the text is already created in full (layout measured); here it is erased and
 * rewritten letter by letter. Only for LousIA shapes, so it never becomes a user markup.
 */
export class Handwriting {
  private readonly active = new Map<TLShapeId, ReturnType<typeof setInterval>>()

  constructor(
    private readonly editor: Editor,
    private readonly linked: () => boolean = () => !prefersReducedMotion(),
  ) {}

  start(items: readonly NewText[]): void {
    if (!this.linked()) return
    for (const item of items) this.animate(item)
  }

  /** Stops the animation leaving the full text (e.g. the text was edited midway). */
  cancel(id: TLShapeId, finalText?: string): void {
    const timer = this.active.get(id)
    if (timer === undefined) return
    clearInterval(timer)
    this.active.delete(id)
    if (finalText !== undefined && this.editor.getShape(id)) this.set(id, finalText)
  }

  cancelAll(): void {
    for (const timer of this.active.values()) clearInterval(timer)
    this.active.clear()
  }

  private animate({ id, texto }: NewText): void {
    this.cancel(id)
    if (!texto) return
    const step = lettersPerStep(texto.length)
    let shown = 0
    this.set(id, '')
    const timer = setInterval(() => {
      if (!this.editor.getShape(id)) return this.cancel(id)
      shown = Math.min(texto.length, shown + step)
      this.set(id, texto.slice(0, shown))
      if (shown >= texto.length) this.cancel(id)
    }, MS_PER_LETTER)
    this.active.set(id, timer)
  }

  private set(id: TLShapeId, text: string): void {
    const shape = this.editor.getShape(id)
    if (!shape) return
    this.editor.updateShape({ id, type: shape.type, props: { richText: toRichText(text) } } as never)
  }
}
