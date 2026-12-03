import { Box as TLBox, type Editor, type TLShapeId } from 'tldraw'
import type { Box, BoardView } from '../../../shared/board.ts'

const MOVE_MS = 450
/** Margin: content away from tldraw's top bar and bottom toolbar. */
const INSET = 96
const MAX_ZOOM = 1
/** After the user moves the camera (or asks to zoom into an item), the auto-framing waits this long. */
export const PAUSE_MS = 15_000
const FOCUS_PADDING = 60

/**
 * Board camera:
 * - frames everything on every snapshot (smooth animation);
 * - pauses for 15 s when the user zooms/drags (mouse wheel, pinch, dragging with the button/hand);
 * - runs `camera` commands from the server (zoom on an element or "tudo").
 */
export class BoardCamera {
  private pausedUntil = 0
  private lastBoard: BoardView | null = null

  constructor(
    private readonly editor: Editor,
    private readonly now: () => number = () => Date.now(),
  ) {}

  /** Called by the page when the user interacts with the camera. */
  pause(ms = PAUSE_MS): void {
    this.pausedUntil = this.now() + ms
  }

  get paused(): boolean {
    return this.now() < this.pausedUntil
  }

  /** Auto-framing after each snapshot (respects the pause). */
  afterSnapshot(board: BoardView, animate: boolean): void {
    this.lastBoard = board
    if (this.paused) return
    this.frameAll(animate)
  }

  /**
   * Server command: "tudo" goes back to automatic framing; an id zooms into the element.
   * With `nivel`, centres on the target at an exact zoom (1 = 100%) instead of framing.
   */
  goTo(target: string, shapeIds: TLShapeId[], level?: number): boolean {
    if (target === 'tudo') {
      this.pausedUntil = 0
      if (level === undefined) {
        this.frameAll(true)
        return true
      }
      const areas = this.lastBoard ? areasOf(this.lastBoard).map((b) => new TLBox(b.x, b.y, b.w, b.h)) : []
      if (areas.length === 0) return false
      this.focusAt(TLBox.Common(areas), level)
      this.pause()
      return true
    }
    const bounds = shapeIds.map((id) => this.editor.getShapePageBounds(id)).filter((b): b is TLBox => !!b)
    if (bounds.length === 0) return false
    if (level !== undefined) {
      this.focusAt(TLBox.Common(bounds), level)
    } else {
      this.editor.zoomToBounds(TLBox.Common(bounds).expandBy(FOCUS_PADDING), { inset: INSET, animation: { duration: MOVE_MS } })
    }
    this.pause()
    return true
  }

  /** Exact zoom: sets the level and centres the rectangle on screen (no framing, no cropping). */
  private focusAt(box: TLBox, level: number): void {
    // target camera in a single step: the rectangle's centre goes to the middle of the screen, already at the requested zoom
    const screen = this.editor.getViewportScreenBounds()
    const target = { x: screen.w / (2 * level) - box.center.x, y: screen.h / (2 * level) - box.center.y, z: level }
    this.editor.setCamera(target, { animation: { duration: MOVE_MS }, force: true })
  }

  frameAll(animate: boolean): void {
    const board = this.lastBoard
    const boxes: TLBox[] = board ? areasOf(board).map((b) => new TLBox(b.x, b.y, b.w, b.h)) : []
    const measured = this.editor.getCurrentPageBounds()
    if (measured) boxes.push(measured)
    if (boxes.length === 0) return
    this.editor.zoomToBounds(TLBox.Common(boxes), {
      inset: INSET,
      targetZoom: MAX_ZOOM,
      ...(animate ? { animation: { duration: MOVE_MS } } : {}),
    })
  }
}

const areasOf = (board: BoardView): Box[] => [
  board.areas.titulo,
  board.areas.diagrama,
  board.areas.notas,
  ...(board.areas.correcoes ? [board.areas.correcoes] : []),
]

/**
 * Ties the user's camera gestures to the auto-framing pause.
 * Wheel/pinch always pause; dragging pauses when it uses the "hand" tool, the middle button or space.
 */
export function pauseOnInteraction(container: HTMLElement, editor: Editor, camera: BoardCamera): () => void {
  const onWheel = () => camera.pause()
  const onPointerDown = (e: PointerEvent) => {
    const panTool = editor.getCurrentToolId() === 'hand'
    if (panTool || e.button === 1 || editor.inputs.isPanning) camera.pause()
  }
  const onPointerMove = () => {
    if (editor.inputs.isPanning) camera.pause()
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
