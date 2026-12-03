import { toRichText, type Editor, type TLShapeId } from 'tldraw'
import type { BoardView } from '../../../shared/board.ts'
import { renderCorrections } from './corrections.ts'
import { renderEdges } from './edges.ts'
import { Handwriting, type NewText } from './handwriting.ts'
import { renderNodes } from './nodes.ts'
import { renderNotes } from './notes.ts'
import type { RenderContext } from './render-context.ts'
import { PREFIX, TITLE_ID, captionShapeId, correctionShapeId, nodeId, noteId, vocabShapeId } from './shape-ids.ts'
import type { Color, Font, Size } from './styles.ts'
import { renderTables } from './tables.ts'

/**
 * Only renders: receives the whole board from the server and makes tldraw match it.
 * Creates what is new, animates what moved and deletes what disappeared.
 * Each element type is drawn by its own module (nodes, edges, notes, corrections, tables).
 */
export class BoardRenderer {
  private lessonId: string | null = null
  private readonly texts = new Map<TLShapeId, { text: string; color: Color; size: Size; font: Font }>()
  private readonly appliedNodes = new Map<TLShapeId, string>()
  private readonly handwriting: Handwriting
  private appliedTitle: string | null = null

  constructor(
    private readonly editor: Editor,
    handwriting?: Handwriting,
  ) {
    this.handwriting = handwriting ?? new Handwriting(editor)
  }

  /** `animar` = false on the first snapshot (reload/reconnect): everything appears ready. */
  render(board: BoardView, animate = true): void {
    const added: NewText[] = []
    const ctx: RenderContext = {
      editor: this.editor,
      hidden: new Set(board.hidden),
      created: added,
      texts: this.texts,
      appliedNodes: this.appliedNodes,
      onTextChanged: (id) => this.handwriting.cancel(id),
    }
    this.editor.run(() => {
      if (board.lessonId !== this.lessonId) {
        this.clearAll()
        this.lessonId = board.lessonId
      }
      this.renderTitle(board, added)
      renderNodes(ctx, board)
      renderEdges(ctx, board)
      renderNotes(ctx, board)
      renderCorrections(ctx, board)
      renderTables(this.editor, board.tables, ctx.hidden)
    })
    if (animate) this.handwriting.start(added)
  }

  /**
   * tldraw caches each text's measure and does not re-measure when a font finishes loading.
   * Nudges the width imperceptibly to force a new measure (before restacking the notes).
   */
  remeasureTexts(): void {
    const texts = this.editor
      .getCurrentPageShapes()
      .filter((s) => s.type === 'text' && s.id.startsWith(`shape:${PREFIX}`) && 'w' in s.props)
    if (texts.length === 0) return
    this.editor.run(() => {
      for (const s of texts) {
        const w = (s.props as { w: number }).w
        const created = Math.round(w) === w ? w + 0.01 : Math.round(w)
        this.editor.updateShape({ id: s.id, type: 'text', props: { w: created } })
      }
    })
  }

  /** tldraw shapes that represent a board element (node, image + caption, note, correction, table). */
  shapeIdsFor(id: string): TLShapeId[] {
    const correction = ['e', 'c', 'x'].map((part) => correctionShapeId(id, part))
    // table: every cell and the title (prefix board_table_<id>~)
    const table = [...this.editor.getCurrentPageShapeIds()].filter((sid) => sid.startsWith(`shape:${PREFIX}table_${id}~`))
    return [nodeId(id), captionShapeId(id), noteId(id), vocabShapeId(id), ...correction, ...table].filter((sid) =>
      this.editor.getShape(sid),
    )
  }

  private clearAll(): void {
    const ids = [...this.editor.getCurrentPageShapeIds()]
    if (ids.length) this.editor.deleteShapes(ids)
    this.handwriting.cancelAll()
    this.appliedTitle = null
    this.texts.clear()
    this.appliedNodes.clear()
  }

  private renderTitle(board: BoardView, added: NewText[]): void {
    if (!board.title) return
    const { x, y } = board.areas.title
    const richText = toRichText(board.title)
    if (this.editor.getShape(TITLE_ID)) {
      if (this.appliedTitle !== board.title) {
        this.handwriting.cancel(TITLE_ID)
        this.editor.updateShape({ id: TITLE_ID, type: 'text', props: { richText } })
      }
    } else {
      this.editor.createShape({ id: TITLE_ID, type: 'text', x, y, props: { richText, size: 'xl', color: 'blue', font: 'draw' } })
      added.push({ id: TITLE_ID, type: 'text', text: board.title })
    }
    this.appliedTitle = board.title
  }
}
