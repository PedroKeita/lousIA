import type { BoardView } from '../../../shared/board.ts'
import type { Box } from '../canvas/scene-diff.ts'
import { unionBox } from './highlight.ts'

/** Margin around the content, away from Excalidraw's toolbars. */
const INSET = 96
const MAX_FRAME_ZOOM = 1
const MAX_FOCUS_ZOOM = 2
/** After the user moves the camera (or asks to zoom into an item), the auto-framing waits this long. */
export const PAUSE_MS = 15_000
const FOCUS_PADDING = 60

export interface Camera {
  zoom: number
  scrollX: number
  scrollY: number
}
export interface Viewport {
  w: number
  h: number
}

/**
 * Pure. Excalidraw maps scene → screen as (scene + scroll) * zoom, so centring a box at zoom z means
 * scroll = viewport / (2z) - centre.
 */
export function centreOn(box: Box, zoom: number, viewport: Viewport): Camera {
  return {
    zoom,
    scrollX: viewport.w / (2 * zoom) - (box.x + box.w / 2),
    scrollY: viewport.h / (2 * zoom) - (box.y + box.h / 2),
  }
}

/** Pure: the zoom that fits the box with a margin, capped (never zooms in past `maxZoom`). */
export function fit(box: Box, viewport: Viewport, maxZoom: number, inset = INSET): Camera {
  const zoom = Math.min(maxZoom, (viewport.w - inset * 2) / Math.max(1, box.w), (viewport.h - inset * 2) / Math.max(1, box.h))
  return centreOn(box, Math.max(0.1, zoom), viewport)
}

const areasOf = (board: BoardView): Box[] => [
  board.areas.title,
  board.areas.diagram,
  board.areas.notes,
  ...(board.areas.corrections ? [board.areas.corrections] : []),
]

const grow = (b: Box, by: number): Box => ({ x: b.x - by, y: b.y - by, w: b.w + by * 2, h: b.h + by * 2 })

/** What the camera needs from the page (implemented with the Excalidraw API in App). */
export interface CameraPort {
  viewport(): Viewport
  set(camera: Camera): void
  /** Box of everything drawn on the page, or null. */
  contentBox(): Box | null
  /** Boxes of these board elements. */
  boxesOf(elementIds: readonly string[]): Box[]
}

/**
 * Board camera: frames everything on every snapshot; pauses for 15 s when the user moves it;
 * runs `camera` commands from the server (zoom on an element or "all", optionally at an exact level).
 */
export class BoardCamera {
  private pausedUntil = 0
  private lastBoard: BoardView | null = null

  constructor(
    private readonly port: CameraPort,
    private readonly now: () => number = () => Date.now(),
  ) {}

  pause(ms = PAUSE_MS): void {
    this.pausedUntil = this.now() + ms
  }

  get paused(): boolean {
    return this.now() < this.pausedUntil
  }

  afterSnapshot(board: BoardView): void {
    this.lastBoard = board
    if (!this.paused) this.frameAll()
  }

  /** "all" goes back to automatic framing; an id zooms into the element. `level` = exact zoom (1 = 100%). */
  goTo(target: string, elementIds: readonly string[], level?: number): boolean {
    if (target === 'all') {
      this.pausedUntil = 0
      if (level === undefined) return this.frameAll()
      const all = unionBox(this.lastBoard ? areasOf(this.lastBoard) : [])
      if (!all) return false
      this.port.set(centreOn(all, level, this.port.viewport()))
      this.pause()
      return true
    }
    const box = unionBox(this.port.boxesOf(elementIds))
    if (!box) return false
    const viewport = this.port.viewport()
    this.port.set(level !== undefined ? centreOn(box, level, viewport) : fit(grow(box, FOCUS_PADDING), viewport, MAX_FOCUS_ZOOM))
    this.pause()
    return true
  }

  frameAll(): boolean {
    const measured = this.port.contentBox()
    const box = unionBox([...(this.lastBoard ? areasOf(this.lastBoard) : []), ...(measured ? [measured] : [])])
    if (!box) return false
    this.port.set(fit(box, this.port.viewport(), MAX_FRAME_ZOOM))
    return true
  }
}

/** Ties the user's camera gestures to the auto-framing pause: wheel/pinch, middle button, or the hand tool. */
export function pauseOnInteraction(container: HTMLElement, isHandTool: () => boolean, camera: BoardCamera): () => void {
  const onWheel = () => camera.pause()
  const onPointerDown = (e: PointerEvent) => {
    if (e.button === 1 || isHandTool()) camera.pause()
  }
  container.addEventListener('wheel', onWheel, { passive: true })
  container.addEventListener('pointerdown', onPointerDown)
  return () => {
    container.removeEventListener('wheel', onWheel)
    container.removeEventListener('pointerdown', onPointerDown)
  }
}
