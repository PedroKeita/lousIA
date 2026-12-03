import { z } from 'zod'
import { HIGHLIGHT_STYLES, MAX_ZOOM_LEVEL, MIN_ZOOM_LEVEL } from '../../../../../shared/board.ts'
import { allIds } from '../../../domain/board/lesson.ts'
import { pointFor } from '../../../domain/board/places.ts'
import { summarizeBoard } from '../../../domain/board/summary.ts'
import { requestPng } from '../../../infrastructure/obsidian/png-export.ts'
import { CIRCLE_DESC, HIGHLIGHT_DESC, READ_DESC, VIEW_DESC, ZOOM_DESC } from '../instructions.ts'
import { findOverlaps } from '../../../domain/layout/overlaps.ts'
import { error, ok, type ToolContext } from './context.ts'
import { formatOverlaps } from './layout-warning.ts'
import { ELEMENT_ID, PLACE, unknownIdError } from './schemas.ts'

/**
 * Tools that only show or read the board (highlight, read, circle, camera, screenshot).
 * They are read-only so the client can offer "always allow".
 */
export function registerViewTools(ctx: ToolContext): void {
  registerHighlight(ctx)
  registerRead(ctx)
  registerCircle(ctx)
  registerZoom(ctx)
  registerScreenshot(ctx)
}

function registerHighlight({ server, store }: ToolContext): void {
  server.registerTool(
    'board_highlight',
    {
      description: HIGHLIGHT_DESC,
      annotations: { readOnlyHint: true },
      inputSchema: {
        id: ELEMENT_ID,
        style: z.enum(HIGHLIGHT_STYLES).default('circle'),
      },
    },
    async ({ id, style }) => {
      const ids = allIds(store.getState())
      if (!ids.includes(id)) return error(unknownIdError(id, ids))
      await store.sendCommand({ type: 'highlight', id, style })
      return ok(`Destacando '${id}' (${style}, ~3 s).`)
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

function registerCircle({ server, store }: ToolContext): void {
  server.registerTool(
    'board_circle',
    {
      description: CIRCLE_DESC,
      inputSchema: {
        id: ELEMENT_ID,
        place: PLACE.optional(),
        x: z.number().min(0).max(1).optional(),
        y: z.number().min(0).max(1).optional(),
        radius: z.number().min(0.02).max(0.5).default(0.15),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ id, place, x, y, radius }) => {
      const ids = allIds(store.getState())
      if (!ids.includes(id)) return error(unknownIdError(id, ids))
      const point = pointFor(place, x, y)
      if (!point) return error('Informe o place (ex.: "top_right") ou x e y entre 0 e 1 dentro da imagem.')
      await store.sendCommand({ type: 'circle', id, x: point.x, y: point.y, radius })
      return ok(
        `Circulando um ponto dentro de '${id}' (${place ?? `x=${point.x}, y=${point.y}`}). Se não estiver no lugar certo, diga o ajuste (ex.: "um pouco mais à direita") e circule de novo.`,
      )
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
        target: ELEMENT_ID.describe('id ou "all"'),
        level: z.number().min(MIN_ZOOM_LEVEL).max(MAX_ZOOM_LEVEL).optional().describe('zoom exato: 1 = 100%, 2 = 200%'),
      },
    },
    async ({ target, level }) => {
      const ids = allIds(store.getState())
      if (target !== 'all' && !ids.includes(target)) return error(`${unknownIdError(target, ids)} Use "all" para ver a lousa inteira.`)
      await store.sendCommand({ type: 'camera', target, ...(level !== undefined ? { level } : {}) })
      const how = level !== undefined ? ` no zoom ${Math.round(level * 100)}%` : ''
      return ok(
        target === 'all' ? `Mostrando a lousa inteira${how}.` : `Aproximando '${target}'${how} (o enquadramento automático volta em 15 s).`,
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
      if (!exportsDir) return error('Não consigo capturar a lousa agora (pasta de exportação indisponível).')
      const png = await requestPng(store, exportsDir, pngWaitMs)
      if (!png)
        return error(
          'Não consegui capturar a lousa: a página da lousa não estava aberta. Peça ao usuário para abrir http://localhost:5175.',
        )
      return { content: [{ type: 'image' as const, data: Buffer.from(png).toString('base64'), mimeType: 'image/png' }] }
    },
  )
}
