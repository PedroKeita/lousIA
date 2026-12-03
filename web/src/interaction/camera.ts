import { Box as TLBox, type Editor, type TLShapeId } from 'tldraw'
import type { Box, BoardView } from '../../../shared/board.ts'

const MOVE_MS = 450
/** Margem: conteúdo longe da barra superior e da barra de ferramentas inferior do tldraw. */
const INSET = 96
const MAX_ZOOM = 1
/** Depois que o usuário mexe na câmera (ou pede zoom num item), o auto-enquadramento espera isto. */
export const PAUSA_MS = 15_000
const FOCUS_PADDING = 60

/**
 * Câmera da lousa:
 * - enquadra tudo a cada snapshot (animação suave);
 * - pausa por 15 s quando o usuário dá zoom/arrasta (roda do mouse, pinça, arrastar com o botão/mão);
 * - executa comandos `camera` do servidor (zoom num elemento ou "tudo").
 */
export class BoardCamera {
  private pausadoAte = 0
  private ultimoBoard: BoardView | null = null

  constructor(
    private readonly editor: Editor,
    private readonly now: () => number = () => Date.now(),
  ) {}

  /** Chamado pela página quando o usuário interage com a câmera. */
  pausar(ms = PAUSA_MS): void {
    this.pausadoAte = this.now() + ms
  }

  get pausado(): boolean {
    return this.now() < this.pausadoAte
  }

  /** Auto-enquadramento após cada snapshot (respeita a pausa). */
  aposSnapshot(board: BoardView, animar: boolean): void {
    this.ultimoBoard = board
    if (this.pausado) return
    this.enquadrarTudo(animar)
  }

  /**
   * Comando do servidor: "tudo" volta ao enquadramento automático; um id aproxima o elemento.
   * Com `nivel`, centraliza no alvo com zoom exato (1 = 100%) em vez de enquadrar.
   */
  irPara(alvo: string, shapeIds: TLShapeId[], nivel?: number): boolean {
    if (alvo === 'tudo') {
      this.pausadoAte = 0
      if (nivel === undefined) {
        this.enquadrarTudo(true)
        return true
      }
      const areas = this.ultimoBoard ? areasDe(this.ultimoBoard).map((b) => new TLBox(b.x, b.y, b.w, b.h)) : []
      if (areas.length === 0) return false
      this.focarEm(TLBox.Common(areas), nivel)
      this.pausar()
      return true
    }
    const bounds = shapeIds.map((id) => this.editor.getShapePageBounds(id)).filter((b): b is TLBox => !!b)
    if (bounds.length === 0) return false
    if (nivel !== undefined) {
      this.focarEm(TLBox.Common(bounds), nivel)
    } else {
      this.editor.zoomToBounds(TLBox.Common(bounds).expandBy(FOCUS_PADDING), { inset: INSET, animation: { duration: MOVE_MS } })
    }
    this.pausar()
    return true
  }

  /** Zoom exato: ajusta o nível e centraliza o retângulo na tela (sem enquadrar nem cortar). */
  private focarEm(box: TLBox, nivel: number): void {
    // câmera de destino num passo só: o centro do retângulo fica no meio da tela, já no zoom pedido
    const tela = this.editor.getViewportScreenBounds()
    const alvo = { x: tela.w / (2 * nivel) - box.center.x, y: tela.h / (2 * nivel) - box.center.y, z: nivel }
    this.editor.setCamera(alvo, { animation: { duration: MOVE_MS }, force: true })
  }

  enquadrarTudo(animar: boolean): void {
    const board = this.ultimoBoard
    const boxes: TLBox[] = board ? areasDe(board).map((b) => new TLBox(b.x, b.y, b.w, b.h)) : []
    const medido = this.editor.getCurrentPageBounds()
    if (medido) boxes.push(medido)
    if (boxes.length === 0) return
    this.editor.zoomToBounds(TLBox.Common(boxes), {
      inset: INSET,
      targetZoom: MAX_ZOOM,
      ...(animar ? { animation: { duration: MOVE_MS } } : {}),
    })
  }
}

const areasDe = (board: BoardView): Box[] => [
  board.areas.titulo,
  board.areas.diagrama,
  board.areas.notas,
  ...(board.areas.correcoes ? [board.areas.correcoes] : []),
]

/**
 * Liga os gestos do usuário que movem a câmera à pausa do auto-enquadramento.
 * Roda/pinça sempre pausam; arrastar pausa quando é com a ferramenta "mão", botão do meio ou espaço.
 */
export function pausarAoInteragir(container: HTMLElement, editor: Editor, camera: BoardCamera): () => void {
  const onWheel = () => camera.pausar()
  const onPointerDown = (e: PointerEvent) => {
    const panTool = editor.getCurrentToolId() === 'hand'
    if (panTool || e.button === 1 || editor.inputs.isPanning) camera.pausar()
  }
  const onPointerMove = () => {
    if (editor.inputs.isPanning) camera.pausar()
  }
  container.addEventListener('wheel', onWheel, { passive: true })
  container.addEventListener('pointerdown', onPointerDown)
  container.addEventListener('pointermove', onPointerMove)
  return () => {
    container.removeEventListener('wheel', onWheel)
    container.removeEventListener('pointerdown', onPointerDown)
    container.removeEventListener('pointermove', onPointerMove)
  }
}
