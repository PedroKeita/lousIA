import { z } from 'zod'

/**
 * Contract between server and page.
 * The server is the source of truth and ALWAYS sends the whole board, already positioned.
 */

export const MAX_NODES = 12

export const NODE_TYPES = ['actor', 'process', 'data', 'concept', 'external'] as const
export const NOTE_STYLES = ['keyword', 'list', 'formula'] as const

export const IMAGE_SIZES = ['small', 'medium', 'large'] as const
export const TEXT_SIZES = ['small', 'medium', 'large', 'title'] as const
/** Closed palette of colour names (the page maps them to hex). */
export const COLORS = [
  'black',
  'grey',
  'light-violet',
  'violet',
  'blue',
  'light-blue',
  'yellow',
  'orange',
  'green',
  'light-green',
  'light-red',
  'red',
  'white',
] as const
/** In the snapshot a node can also be an image (created by board_image, from a source or an SVG). */
export const VIEW_NODE_TYPES = [...NODE_TYPES, 'image'] as const

export type NodeType = (typeof NODE_TYPES)[number]
export type ViewNodeType = (typeof VIEW_NODE_TYPES)[number]
export type NoteStyle = (typeof NOTE_STYLES)[number]
export type ImageSize = (typeof IMAGE_SIZES)[number]
export type TextSize = (typeof TEXT_SIZES)[number]
export type ColorName = (typeof COLORS)[number]

/** Height reserved for the caption below the image (inside the node box). */
export const CAPTION_H = 44
const CAPTION_LINE_H = 22
const CAPTION_LETTER_W = 8.5

/** Height reserved for the caption: grows with the number of lines (a long caption never runs into the node below). */
export function captionHeight(text: string, width: number): number {
  const perLine = Math.max(8, Math.floor(width / CAPTION_LETTER_W))
  const lines = Math.max(1, Math.ceil(text.length / perLine))
  return Math.max(CAPTION_H, lines * CAPTION_LINE_H + 12)
}

export const ImageSchema = z.object({
  /** Always served by the board's own server. */
  src: z.string().regex(/^\/images\/[a-f0-9]{64}\.(png|jpg|webp|gif|svg)$/),
  mime: z.string(),
  /** Display size of the image (without the caption). */
  w: z.number().positive(),
  h: z.number().positive(),
})
export type ImageAsset = z.infer<typeof ImageSchema>

const BoxSchema = z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() })
export type Box = z.infer<typeof BoxSchema>

export const LANGUAGES = ['en', 'es'] as const

/** Modo idiomas: frase corrigida (o errado aparece riscado em vermelho, o certo em verde). */
export const CorrectionSchema = z.object({
  id: z.string().max(32),
  wrong: z.string().max(300),
  right: z.string().max(300),
  explanation: z.string().max(300).optional(),
  language: z.enum(LANGUAGES),
})
export type Correction = z.infer<typeof CorrectionSchema>

/** Languages mode: vocabulary card (lives in the notes column). */
export const VocabularySchema = z.object({
  id: z.string().max(32),
  word: z.string().max(80),
  translation: z.string().max(120),
  example: z.string().max(300),
  language: z.enum(LANGUAGES),
})
export type Vocabulary = z.infer<typeof VocabularySchema>

export const MAX_MARKUPS = 100
export const MAX_MARKUP_BYTES = 50 * 1024
const MARKUP_TYPES = ['drawing', 'text', 'shape', 'arrow', 'other'] as const

/**
 * Something the USER drew/wrote by hand on the page. It is not part of the automatic layout.
 * `cobre` = whole elements inside the markup; `toca` = elements it crosses.
 * `shape` = the Excalidraw element, so the page can recreate it on reload.
 */
export const MarkupSchema = z.object({
  id: z.string().min(1).max(80),
  kind: z.enum(MARKUP_TYPES),
  text: z.string().max(500).optional(),
  covers: z.array(z.string().max(32)).max(50),
  touches: z.array(z.string().max(32)).max(50),
  /** Nearest element when the stroke is next to/around it without touching. */
  near: z.array(z.string().max(32)).max(5).default([]),
  /** Ids linked AT THE MOMENT of drawing (not lost when the layout moves the elements). */
  anchor: z.array(z.string().max(32)).max(50).default([]),
  /** When the user drew it (ms since 1970), to know which one is the newest. */
  createdAt: z.number().nonnegative().default(0),
  shape: z.record(z.string(), z.unknown()).refine((s) => JSON.stringify(s).length <= MAX_MARKUP_BYTES, 'marcação grande demais'),
})
export type Markup = z.infer<typeof MarkupSchema>

export const MAX_COLUMNS = 5
export const MAX_TABLE_ROWS = 12
export const MAX_CELL = 120
export const MAX_TABLES = 4

/** Real table (grid with a header), e.g. the comparison "present perfect × past simple". */
export const TableSchema = z.object({
  id: z.string().max(32),
  title: z.string().max(80).optional(),
  /** Header: one entry per column. */
  columns: z.array(z.string().max(MAX_CELL)).min(2).max(MAX_COLUMNS),
  /** Each row has exactly one cell per column. */
  rows: z
    .array(z.array(z.string().max(MAX_CELL)).max(MAX_COLUMNS))
    .min(1)
    .max(MAX_TABLE_ROWS),
})
export type Table = z.infer<typeof TableSchema>

/** In the view the table comes positioned and measured: x,y of the corner, width of each column and height of each row (header = row 0). */
const TableViewSchema = TableSchema.extend({
  x: z.number(),
  y: z.number(),
  widths: z.array(z.number().positive()),
  heights: z.array(z.number().positive()),
})
export type TableView = z.infer<typeof TableViewSchema>

const BoardViewSchema = z.object({
  /** Changes on every `board_clear`: the page clears everything when it changes. */
  lessonId: z.string(),
  title: z.string().nullable(),
  nodes: z.array(
    z.object({
      id: z.string(),
      /** For images, this is the caption. */
      label: z.string(),
      kind: z.enum(VIEW_NODE_TYPES),
      x: z.number(),
      y: z.number(),
      w: z.number(),
      h: z.number(),
      image: ImageSchema.optional(),
      /** Missing = the type's default colour. */
      color: z.enum(COLORS).optional(),
    }),
  ),
  edges: z.array(z.object({ from: z.string(), to: z.string(), label: z.string().optional(), bend: z.number() })),
  notes: z.array(
    z.object({
      id: z.string(),
      text: z.string(),
      style: z.enum(NOTE_STYLES),
      size: z.enum(TEXT_SIZES).default('medium'),
      /** Missing = the style's default colour. */
      color: z.enum(COLORS).optional(),
      /** Fixed position chosen by Claude (outside the automatic column). Missing = stacked in the column. */
      x: z.number().optional(),
      y: z.number().optional(),
    }),
  ),
  corrections: z.array(CorrectionSchema).default([]),
  vocabulary: z.array(VocabularySchema).default([]),
  /** Exam mode: hidden ids (the page shows "?" in their place, without changing the layout). */
  hidden: z.array(z.string()).default([]),
  /** `correcoes` only has a width when the lesson has corrections. */
  areas: z.object({ title: BoxSchema, diagram: BoxSchema, notes: BoxSchema, corrections: BoxSchema.optional() }),
  markups: z.array(MarkupSchema).max(MAX_MARKUPS).default([]),
  tables: z.array(TableViewSchema).max(MAX_TABLES).default([]),
})
export type BoardView = z.infer<typeof BoardViewSchema>

/** Range of the camera's exact zoom (1 = 100%). */
export const MIN_ZOOM_LEVEL = 0.25
export const MAX_ZOOM_LEVEL = 4

export const HIGHLIGHT_STYLES = ['circle', 'underline', 'blink'] as const
export type HighlightStyle = (typeof HIGHLIGHT_STYLES)[number]

/**
 * Ephemeral commands (they do not change the board state): the page runs them and forgets.
 * `alvo` is an element id or "all".
 */
const CommandSchema = z.discriminatedUnion('type', [
  /** `nivel` = exact zoom (1 = 100%); missing = just zooms to the target. */
  z.object({ type: z.literal('camera'), target: z.string(), level: z.number().min(MIN_ZOOM_LEVEL).max(MAX_ZOOM_LEVEL).optional() }),
  z.object({ type: z.literal('highlight'), id: z.string(), style: z.enum(HIGHLIGHT_STYLES) }),
  /** Asks the page for a PNG of the board, sent back through POST /api/export/<request>. */
  z.object({ type: z.literal('export_png'), pedido: z.string().regex(/^[a-f0-9]{16}$/) }),
  /** Temporary circle at a point INSIDE an element (x,y from 0 to 1 in its box; radius also relative). */
  z.object({
    type: z.literal('circle'),
    id: z.string(),
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    radius: z.number().min(0.02).max(0.5),
  }),
])
export type Command = z.infer<typeof CommandSchema>

/** Server → page: the whole board, or a command. */
export const SnapshotMsgSchema = z.object({
  type: z.literal('snapshot'),
  version: z.number(),
  board: BoardViewSchema,
  /** The primary's semantic state: relays ADOPT it before operating (validated on the server). The page ignores it. */
  state: z.unknown().optional(),
})
export const ServerMsgSchema = z.union([SnapshotMsgSchema, CommandSchema])
export type ServerMsg = z.infer<typeof ServerMsgSchema>

/** Another server instance (port taken) → primary server. */
const PublishMsgSchema = z.object({
  type: z.literal('publish'),
  board: BoardViewSchema,
  /** The relay's semantic state (validated on the server): the primary adopts and saves it. */
  state: z.unknown().optional(),
})
export type PublishMsg = z.infer<typeof PublishMsgSchema>
/** Relay → primary: forwards a command to the pages. */
const RelayCmdMsgSchema = z.object({ type: z.literal('relay'), command: CommandSchema })
export type RelayCmdMsg = z.infer<typeof RelayCmdMsgSchema>
/** Page → server: the user's current markups (full list, replaces the previous one). */
const MarkupsMsgSchema = z.object({
  type: z.literal('markups'),
  lessonId: z.string(),
  items: z.array(MarkupSchema).max(MAX_MARKUPS),
})
export type MarkupsMsg = z.infer<typeof MarkupsMsgSchema>
/** Page → server: the user deleted board elements by hand (without this, the next snapshot would bring them back). */
const DeleteMsgSchema = z.object({ type: z.literal('delete'), lessonId: z.string(), ids: z.array(z.string().max(32)).min(1).max(50) })
export type DeleteMsg = z.infer<typeof DeleteMsgSchema>
/** Page → server: the user moved (or resized an image) by hand; the server keeps it (otherwise the next snapshot undoes it). */
const MoveMsgSchema = z.object({
  type: z.literal('move'),
  lessonId: z.string(),
  moves: z
    .array(
      z.object({
        id: z.string().max(32),
        x: z.number().finite(),
        y: z.number().finite(),
        w: z.number().finite().optional(),
        h: z.number().finite().optional(),
      }),
    )
    .min(1)
    .max(50),
})
export type MoveMsg = z.infer<typeof MoveMsgSchema>
const MAX_LAYOUT_BOXES = 200
/** Page → server: the real box of each board element after rendering (so Claude learns about overlaps). */
const LayoutMsgSchema = z.object({
  type: z.literal('layout'),
  lessonId: z.string(),
  boxes: z
    .array(
      z.object({ id: z.string().max(32), x: z.number().finite(), y: z.number().finite(), w: z.number().finite(), h: z.number().finite() }),
    )
    .max(MAX_LAYOUT_BOXES),
})
export type LayoutMsg = z.infer<typeof LayoutMsgSchema>
export const InboundMsgSchema = z.union([
  PublishMsgSchema,
  RelayCmdMsgSchema,
  MarkupsMsgSchema,
  DeleteMsgSchema,
  LayoutMsgSchema,
  MoveMsgSchema,
])

export const WS_PATH = '/ws'
export const DEFAULT_PORT = 5175
