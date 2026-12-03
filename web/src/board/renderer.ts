import { toRichText, type Editor, type TLShapeId } from 'tldraw'
import type { BoardView } from '../../../shared/board.ts'
import { renderCorrecoes } from './corrections.ts'
import { renderEdges } from './edges.ts'
import { Escrita, type TextoNovo } from './handwriting.ts'
import { renderNodes } from './nodes.ts'
import { renderNotes } from './notes.ts'
import type { RenderContext } from './render-context.ts'
import { PREFIX, TITLE_ID, captionShapeId, correcaoShapeId, nodeId, noteId, vocabShapeId } from './shape-ids.ts'
import type { Color, Font, Size } from './styles.ts'
import { renderTabelas } from './tables.ts'

/**
 * Only renders: receives the whole board from the server and makes tldraw match it.
 * Creates what is new, animates what moved and deletes what disappeared.
 * Each element type is drawn by its own module (nodes, edges, notes, corrections, tables).
 */
export class BoardRenderer {
  private aulaId: string | null = null
  private readonly textos = new Map<TLShapeId, { text: string; color: Color; size: Size; font: Font }>()
  private readonly nosAplicados = new Map<TLShapeId, string>()
  private readonly escrita: Escrita
  private tituloAplicado: string | null = null

  constructor(
    private readonly editor: Editor,
    escrita?: Escrita,
  ) {
    this.escrita = escrita ?? new Escrita(editor)
  }

  /** `animar` = false on the first snapshot (reload/reconnect): everything appears ready. */
  render(board: BoardView, animar = true): void {
    const novos: TextoNovo[] = []
    const ctx: RenderContext = {
      editor: this.editor,
      ocultos: new Set(board.ocultos),
      novos,
      textos: this.textos,
      nosAplicados: this.nosAplicados,
      textoMudou: (id) => this.escrita.cancelar(id),
    }
    this.editor.run(() => {
      if (board.aulaId !== this.aulaId) {
        this.clearAll()
        this.aulaId = board.aulaId
      }
      this.renderTitle(board, novos)
      renderNodes(ctx, board)
      renderEdges(ctx, board)
      renderNotes(ctx, board)
      renderCorrecoes(ctx, board)
      renderTabelas(this.editor, board.tabelas, ctx.ocultos)
    })
    if (animar) this.escrita.iniciar(novos)
  }

  /**
   * tldraw caches each text's measure and does not re-measure when a font finishes loading.
   * Nudges the width imperceptibly to force a new measure (before restacking the notes).
   */
  remedirTextos(): void {
    const textos = this.editor
      .getCurrentPageShapes()
      .filter((s) => s.type === 'text' && s.id.startsWith(`shape:${PREFIX}`) && 'w' in s.props)
    if (textos.length === 0) return
    this.editor.run(() => {
      for (const s of textos) {
        const w = (s.props as { w: number }).w
        const nova = Math.round(w) === w ? w + 0.01 : Math.round(w)
        this.editor.updateShape({ id: s.id, type: 'text', props: { w: nova } })
      }
    })
  }

  /** tldraw shapes that represent a board element (node, image + caption, note, correction, table). */
  shapeIdsFor(id: string): TLShapeId[] {
    const correcao = ['e', 'c', 'x'].map((parte) => correcaoShapeId(id, parte))
    // table: every cell and the title (prefix lousa_tab_<id>~)
    const tabela = [...this.editor.getCurrentPageShapeIds()].filter((sid) => sid.startsWith(`shape:${PREFIX}tab_${id}~`))
    return [nodeId(id), captionShapeId(id), noteId(id), vocabShapeId(id), ...correcao, ...tabela].filter((sid) => this.editor.getShape(sid))
  }

  private clearAll(): void {
    const ids = [...this.editor.getCurrentPageShapeIds()]
    if (ids.length) this.editor.deleteShapes(ids)
    this.escrita.cancelarTodas()
    this.tituloAplicado = null
    this.textos.clear()
    this.nosAplicados.clear()
  }

  private renderTitle(board: BoardView, novos: TextoNovo[]): void {
    if (!board.titulo) return
    const { x, y } = board.areas.titulo
    const richText = toRichText(board.titulo)
    if (this.editor.getShape(TITLE_ID)) {
      if (this.tituloAplicado !== board.titulo) {
        this.escrita.cancelar(TITLE_ID)
        this.editor.updateShape({ id: TITLE_ID, type: 'text', props: { richText } })
      }
    } else {
      this.editor.createShape({ id: TITLE_ID, type: 'text', x, y, props: { richText, size: 'xl', color: 'blue', font: 'draw' } })
      novos.push({ id: TITLE_ID, type: 'text', texto: board.titulo })
    }
    this.tituloAplicado = board.titulo
  }
}
