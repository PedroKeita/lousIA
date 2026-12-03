import { CaptureUpdateAction, convertToExcalidrawElements, newElementWith, restoreElements } from '@excalidraw/excalidraw'
import type { ExcalidrawElement } from '@excalidraw/excalidraw/element/types'
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types'
import type { BoardView, Markup } from '../../../shared/board.ts'
import { buildBoardScene } from './build-scene.ts'
import { ensureImageFiles } from './files.ts'
import { isBoardId, labelId } from './ids.ts'
import { keepsAcrossRenders, placementOf, userElements, type Placement } from './scene-diff.ts'
import type { Skeleton } from './skeleton.ts'

type Element = ExcalidrawElement

/** Container of a bound text (only text elements have one). */
export const containerOf = (e: Element): string | null => ('containerId' in e ? e.containerId : null)

/**
 * Bound texts get random ids from Excalidraw; give them `<container>~label` so they are stable
 * between renders (the selection and the user-change detection rely on stable ids).
 */
function withStableLabelIds(elements: readonly Element[]): Element[] {
  const renamed = new Map<string, string>()
  for (const e of elements) {
    if (e.type === 'text' && e.containerId && isBoardId(e.containerId)) renamed.set(e.id, labelId(e.containerId))
  }
  return elements.map((e) => {
    const id = renamed.get(e.id)
    if (id) return { ...e, id } as Element
    if (!e.boundElements?.some((b) => renamed.has(b.id))) return e
    return { ...e, boundElements: e.boundElements.map((b) => ({ ...b, id: renamed.get(b.id) ?? b.id })) } as Element
  })
}

const toElements = (skeletons: readonly Skeleton[]): Element[] =>
  withStableLabelIds(convertToExcalidrawElements([...skeletons], { regenerateIds: false }))

/**
 * Makes the Excalidraw scene match the lesson. Only renders: the server already positioned everything.
 * Keeps the user's drawings and the temporary highlights; remembers what it drew to tell user changes apart.
 */
export class BoardScene {
  private lessonId: string | null = null
  private drawn = new Map<string, Placement>()

  constructor(private readonly api: ExcalidrawImperativeAPI) {}

  /** Placement of every board element as the page last drew it. */
  get produced(): ReadonlyMap<string, Placement> {
    return this.drawn
  }

  render(board: BoardView): void {
    const lessonChanged = board.lessonId !== this.lessonId
    this.lessonId = board.lessonId
    const lesson = toElements(buildBoardScene(board))
    const scene = this.api.getSceneElements()
    const kept = lessonChanged ? [] : scene.filter((e) => keepsAcrossRenders(e) || userElements([e]).length > 0)
    const restored = this.missingMarkups(board.markups, kept)
    this.drawn = new Map(lesson.map((e) => [e.id, placementOf(e)]))
    // user drawings always above what the board draws
    this.api.updateScene({ elements: [...lesson, ...kept, ...restored], captureUpdate: CaptureUpdateAction.NEVER })
    void ensureImageFiles(this.api, board)
  }

  /** The user changes were reported to the server: they become the new baseline. */
  acknowledge(elements: readonly { id: string; x: number; y: number; width: number; height: number }[], removed: readonly string[]): void {
    for (const e of elements) if (this.drawn.has(e.id)) this.drawn.set(e.id, placementOf(e))
    for (const id of removed) this.drawn.delete(id)
  }

  /** Temporary elements (highlights): drawn on top, removed after `ms`. */
  addTemporary(skeletons: readonly Skeleton[], ms: number): void {
    const temporary = toElements(skeletons)
    const ids = new Set(temporary.map((e) => e.id))
    this.api.updateScene({ elements: [...this.api.getSceneElements(), ...temporary], captureUpdate: CaptureUpdateAction.NEVER })
    setTimeout(() => {
      const rest = this.api.getSceneElements().filter((e) => !ids.has(e.id) && !ids.has(containerOf(e) ?? ''))
      this.api.updateScene({ elements: rest, captureUpdate: CaptureUpdateAction.NEVER })
    }, ms)
  }

  /** Changes the opacity of some elements (blink highlight), without touching anything else. */
  setOpacity(ids: ReadonlySet<string>, opacity: number): void {
    const elements = this.api
      .getSceneElements()
      .map((e) => (ids.has(e.id) || ids.has(containerOf(e) ?? '') ? newElementWith(e, { opacity }) : e))
    this.api.updateScene({ elements, captureUpdate: CaptureUpdateAction.NEVER })
  }

  /** On reload the user's markups come back from the server (they are not on the page yet). */
  private missingMarkups(markups: readonly Markup[], kept: readonly Element[]): Element[] {
    const present = new Set(kept.map((e) => e.id))
    const missing = markups.filter((m) => !present.has(m.id)).map((m) => m.shape as unknown as Element)
    if (missing.length === 0) return []
    try {
      return restoreElements(missing, null) as Element[]
    } catch (err) {
      console.warn('[lousa] não consegui restaurar as marcações', err)
      return []
    }
  }
}
