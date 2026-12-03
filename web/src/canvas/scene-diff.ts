import { isBoardId, isTemporaryId } from './ids.ts'

/** The parts of an Excalidraw element the board reads (keeps these modules testable without the editor). */
export interface SceneElement {
  readonly id: string
  readonly type: string
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly isDeleted?: boolean
  readonly points?: readonly (readonly [number, number])[]
  readonly text?: string
  readonly containerId?: string | null
}

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** Real box of an element in scene coordinates (lines and strokes measured by their points). */
export function elementBox(e: SceneElement): Box {
  if (!e.points?.length) return { x: e.x, y: e.y, w: e.width, h: e.height }
  const xs = e.points.map((p) => e.x + p[0])
  const ys = e.points.map((p) => e.y + p[1])
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  return { x: minX, y: minY, w: Math.max(...xs) - minX, h: Math.max(...ys) - minY }
}

/** Below this distance (scene units) a change is rounding noise. */
const MIN_DELTA = 1

export interface Placement {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export const placementOf = (e: Placement): Placement => ({ x: e.x, y: e.y, width: e.width, height: e.height })

/**
 * Only images can be resized by the user in a way the board keeps. Other boxes change size on their own
 * (Excalidraw re-measures texts when the handwriting font loads), which must not count as a user change.
 */
const differs = (a: Placement, b: SceneElement) =>
  Math.abs(a.x - b.x) > MIN_DELTA ||
  Math.abs(a.y - b.y) > MIN_DELTA ||
  (b.type === 'image' && (Math.abs(a.width - b.width) > MIN_DELTA || Math.abs(a.height - b.height) > MIN_DELTA))

/**
 * What the USER did to the board's own elements since the page last drew them:
 * `removed` = elements that are gone or deleted; `changed` = elements moved or resized.
 * The page's own updates never show up here, because `produced` is exactly what it drew.
 */
export function boardChanges(
  produced: ReadonlyMap<string, Placement>,
  scene: readonly SceneElement[],
): { removed: string[]; changed: SceneElement[] } {
  const live = new Map(scene.filter((e) => !e.isDeleted).map((e) => [e.id, e]))
  const removed = [...produced.keys()].filter((id) => !live.has(id))
  const changed = [...live.values()].filter((e) => {
    const before = produced.get(e.id)
    return before !== undefined && differs(before, e)
  })
  return { removed, changed }
}

/** Elements drawn by the user (not by the board, not deleted). */
export const userElements = <T extends SceneElement>(scene: readonly T[]): T[] =>
  scene.filter((e) => !e.isDeleted && !isBoardId(e.id) && !(e.containerId && isBoardId(e.containerId)))

/** The board's own elements kept between renders: temporary highlights only (everything else is redrawn). */
export const keepsAcrossRenders = (e: SceneElement): boolean => isTemporaryId(e.id) || (!!e.containerId && isTemporaryId(e.containerId))
