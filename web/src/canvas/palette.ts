import type { ColorName, NodeType, NoteStyle, TextSize } from '../../../shared/board.ts'

/** Excalidraw font families (FONT_FAMILY in the package): hand-drawn and monospace. */
export const FONT = { draw: 5, mono: 3 } as const
export type Font = keyof typeof FONT

/** Font sizes in px. The same values the server uses to estimate text sizes, so the layout stays calibrated. */
export const FONT_PX = { s: 18, m: 24, l: 36, xl: 44 } as const
export type Size = keyof typeof FONT_PX

export const FONT_SIZE: Record<TextSize, Size> = { small: 's', medium: 'm', large: 'l', title: 'xl' }

/** The board's closed palette, as Excalidraw colours (open-color shades used by Excalidraw itself). */
export const COLOR_HEX: Record<ColorName, string> = {
  black: '#1e1e1e',
  grey: '#868e96',
  'light-violet': '#b197fc',
  violet: '#6741d9',
  blue: '#1971c2',
  'light-blue': '#4dabf7',
  yellow: '#f08c00',
  orange: '#e8590c',
  green: '#2f9e44',
  'light-green': '#69db7c',
  'light-red': '#ff8787',
  red: '#e03131',
  white: '#ffffff',
}

/** Light fill for a stroke colour (node backgrounds), a soft background fill. */
export const FILL_HEX: Record<ColorName, string> = {
  black: '#e9ecef',
  grey: '#f1f3f5',
  'light-violet': '#f3f0ff',
  violet: '#e5dbff',
  blue: '#d0ebff',
  'light-blue': '#e7f5ff',
  yellow: '#fff3bf',
  orange: '#ffe8cc',
  green: '#d3f9d8',
  'light-green': '#ebfbee',
  'light-red': '#ffe3e3',
  red: '#ffc9c9',
  white: '#ffffff',
}

export const TRANSPARENT = 'transparent'

export const NODE_TYPE_STYLE: Record<NodeType, { shape: 'rectangle' | 'ellipse'; color: ColorName; dashed: boolean }> = {
  actor: { shape: 'ellipse', color: 'blue', dashed: false },
  process: { shape: 'rectangle', color: 'green', dashed: false },
  data: { shape: 'ellipse', color: 'orange', dashed: false },
  concept: { shape: 'rectangle', color: 'violet', dashed: false },
  external: { shape: 'rectangle', color: 'grey', dashed: true },
}

export const NOTE_STYLE: Record<NoteStyle, { prefix: string; color: ColorName; font: Font }> = {
  keyword: { prefix: '• ', color: 'violet', font: 'draw' },
  list: { prefix: '– ', color: 'black', font: 'draw' },
  formula: { prefix: '', color: 'blue', font: 'mono' },
}

export const NOTE_GAP = 14
export const NOTES_HEADER_H = 56
export const CAPTION_GAP = 6
/** Shown in place of a hidden element in exam mode. */
export const QUESTION = '?'
