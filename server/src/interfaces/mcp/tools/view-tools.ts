import { z } from 'zod'
import { HIGHLIGHT_STYLES, MAX_ZOOM_LEVEL, MIN_ZOOM_LEVEL } from '../../../../../shared/board.ts'
import { allIds } from '../../../domain/board/lesson.ts'
import { pointFor } from '../../../domain/board/places.ts'
import { summarizeBoard } from '../../../domain/board/summary.ts'
import { requestPng } from '../../../infrastructure/obsidian/png-export.ts'
import { HIGHLIGHT_DESC, READ_DESC, VIEW_DESC, ZOOM_DESC } from '../instructions.ts'
import { findOverlaps } from '../../../domain/layout/overlaps.ts'
import { error, ok, type ToolContext } from './context.ts'
import { formatOverlaps } from './layout-warning.ts'
import { ELEMENT_ID, PLACE, unknownIdError } from './schemas.ts'

/**
 * Tools that only show or read the board (highlight/circle, read, camera, screenshot).
 * They are read-only so the client can offer "always allow".
 */
export function registerViewTools(ctx: ToolContext): void {
  registerHighlight(ctx)
  registerRead(ctx)
  registerZoom(ctx)
  registerScreenshot(ctx)
}

/**
 * Temporary marks: highlight a whole element (circle, underline, blink) or, with place or x,y,
 * circle a point INSIDE it (e.g. a state on a map).
 */
function registerHighlight({ server, store }: ToolContext): void {
  server.registerTool(
    'board_highlight',
    {
      description: HIGHLIGHT_DESC,
      annotations: { readOnlyHint: true },
      inputSchema: {
        id: ELEMENT_ID,
        style: z.enum(HIGHLIGHT_STYLES).default('circle'),
        place: PLACE.optional().describe('circles a point inside the element'),
        x: z.number().min(0).max(1).optional(),
        y: z.number().min(0).max(1).optional(),
        radius: z.number().min(0.02).max(0.5).default(0.15),
      },
    },
    async ({ id, style, place, x, y, radius }) => {
      const ids = allIds(store.getState())
      if (!ids.includes(id)) return error(unknownIdError(id, ids))
      if (place === undefined && x === undefined && y === undefined) {
        await store.sendCommand({ type: 'highlight', id, style })
        return ok(`Highlighting '${id}' (${style}, ~3 s).`)
      }
      const point = pointFor(place, x, y)
      if (!point) return error('To circle a point inside the element, give place (e.g. "top_right") or x and y between 0 and 1.')
      await store.sendCommand({ type: 'circle', id, x: point.x, y: point.y, radius })
      return ok(
        `Circling a point inside '${id}' (${place ?? `x=${point.x}, y=${point.y}`}). If it is off, work out the adjustment (e.g. "a bit more to the right") and circle again.`,
      )
    },
  )
}

function registerRead({ server, store }: ToolContext): void {
  server.registerTool(
    'board_read',
    {
      description: READ_DESC,
      inputSchema: { detail: z.enum(['summary', 'full']).default('summary') },
      annotations: { readOnlyHint: true },
    },
    async ({ detail }) => {
      await store.settle() // read after the operations already queued
      const layout = store.lastLayout()
      const overlaps = layout ? formatOverlaps(findOverlaps(layout.boxes)) : ''
      return ok(summarizeBoard(store.getState(), detail) + (overlaps ? `\n\n${overlaps}` : ''))
    },
  )
}

function registerZoom({ server, store }: ToolContext): void {
  server.registerTool(
    'board_zoom',
    {
      description: ZOOM_DESC,
      annotations: { readOnlyHint: true },
      inputSchema: {
        target: ELEMENT_ID.describe('id or "all"'),
        level: z.number().min(MIN_ZOOM_LEVEL).max(MAX_ZOOM_LEVEL).optional().describe('exact zoom: 1 = 100%, 2 = 200%'),
      },
    },
    async ({ target, level }) => {
      const ids = allIds(store.getState())
      if (target !== 'all' && !ids.includes(target)) return error(`${unknownIdError(target, ids)} Use "all" to see the whole board.`)
      await store.sendCommand({ type: 'camera', target, ...(level !== undefined ? { level } : {}) })
      const how = level !== undefined ? ` no zoom ${Math.round(level * 100)}%` : ''
      return ok(
        target === 'all' ? `Showing the whole board${how}.` : `Zooming in on '${target}'${how} (automatic framing returns in 15 s).`,
      )
    },
  )
}

function registerScreenshot({ server, store, exportsDir, pngWaitMs }: ToolContext): void {
  server.registerTool(
    'board_view',
    {
      description: VIEW_DESC,
      annotations: { readOnlyHint: true },
    },
    async () => {
      if (!exportsDir) return error('Cannot capture the board right now (export folder unavailable).')
      const png = await requestPng(store, exportsDir, pngWaitMs)
      if (!png) return error('Could not capture the board: the board page was not open. Ask the user to open http://localhost:5175.')
      return { content: [{ type: 'image' as const, data: Buffer.from(png).toString('base64'), mimeType: 'image/png' }] }
    },
  )
}
