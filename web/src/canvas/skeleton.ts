import type { ExcalidrawElementSkeleton } from '@excalidraw/excalidraw/data/transform'
import type { ColorName } from '../../../shared/board.ts'
import { COLOR_HEX, FONT, FONT_PX, TRANSPARENT, type Font, type Size } from './palette.ts'

export type Skeleton = ExcalidrawElementSkeleton

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface TextStyle {
  color: ColorName
  font: Font
  size: Size
  align?: 'left' | 'center' | 'right'
  valign?: 'top' | 'middle' | 'bottom'
}

/** Hand-drawn look shared by everything the board draws. */
export const BASE = { roughness: 1, strokeWidth: 2, opacity: 100, locked: false } as const

/**
 * A text the board writes: an invisible rectangle holding a bound text. The container wraps the
 * text at the column width, keeps a stable id and is what the user drags.
 */
export function textBox(id: string, box: Rect, text: string, style: TextStyle): Skeleton {
  return {
    ...BASE,
    type: 'rectangle',
    id,
    x: box.x,
    y: box.y,
    width: box.w,
    height: box.h,
    strokeColor: TRANSPARENT,
    backgroundColor: TRANSPARENT,
    label: {
      text,
      fontSize: FONT_PX[style.size],
      fontFamily: FONT[style.font],
      textAlign: style.align ?? 'left',
      verticalAlign: style.valign ?? 'top',
      strokeColor: COLOR_HEX[style.color],
    },
  } as Skeleton
}

/** A straight line (strike-through, underline). Points are relative to (x, y). */
export function line(id: string, x: number, y: number, points: readonly [number, number][], color: ColorName, strokeWidth = 2): Skeleton {
  return {
    ...BASE,
    type: 'line',
    id,
    x,
    y,
    strokeWidth,
    strokeColor: COLOR_HEX[color],
    points: points.map(([px, py]) => [px, py]),
  } as Skeleton
}
