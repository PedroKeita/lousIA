import { z } from 'zod'
import { HIGHLIGHT_STYLES, MAX_ZOOM_LEVEL, MIN_ZOOM_LEVEL } from '../../../../../shared/board.ts'
import { allIds } from '../../../domain/board/lesson.ts'
import { pointFor } from '../../../domain/board/places.ts'
import { summarizeBoard } from '../../../domain/board/summary.ts'
import { requestPng } from '../../../infrastructure/obsidian/png-export.ts'
import { CIRCLE_DESC, HIGHLIGHT_DESC, READ_DESC, VIEW_DESC, ZOOM_DESC } from '../instructions.ts'
import { error, ok, type ToolContext } from './context.ts'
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
    'lousa_destacar',
    {
      description: HIGHLIGHT_DESC,
      annotations: { readOnlyHint: true },
      inputSchema: {
        id: ELEMENT_ID,
        estilo: z.enum(HIGHLIGHT_STYLES).default('circular'),
      },
    },
    async ({ id, estilo }) => {
      const ids = allIds(store.getState())
      if (!ids.includes(id)) return error(unknownIdError(id, ids))
      await store.sendCommand({ type: 'destaque', id, estilo })
      return ok(`Destacando '${id}' (${estilo}, ~3 s).`)
    },
  )
}

function registerRead({ server, store }: ToolContext): void {
  server.registerTool(
    'lousa_ler',
    {
      description: READ_DESC,
      inputSchema: { detalhe: z.enum(['resumo', 'completo']).default('resumo') },
      annotations: { readOnlyHint: true },
    },
    async ({ detalhe }) => {
      await store.settle() // read after the operations already queued
      return ok(summarizeBoard(store.getState(), detalhe))
    },
  )
}

function registerCircle({ server, store }: ToolContext): void {
  server.registerTool(
    'lousa_circular',
    {
      description: CIRCLE_DESC,
      inputSchema: {
        id: ELEMENT_ID,
        lugar: PLACE.optional(),
        x: z.number().min(0).max(1).optional(),
        y: z.number().min(0).max(1).optional(),
        raio: z.number().min(0.02).max(0.5).default(0.15),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ id, lugar, x, y, raio }) => {
      const ids = allIds(store.getState())
      if (!ids.includes(id)) return error(unknownIdError(id, ids))
      const point = pointFor(lugar, x, y)
      if (!point) return error('Informe o lugar (ex.: "canto_superior_direito") ou x e y entre 0 e 1 dentro da imagem.')
      await store.sendCommand({ type: 'circular', id, x: point.x, y: point.y, raio })
      return ok(
        `Circulando um ponto dentro de '${id}' (${lugar ?? `x=${point.x}, y=${point.y}`}). Se não estiver no lugar certo, diga o ajuste (ex.: "um pouco mais à direita") e circule de novo.`,
      )
    },
  )
}

function registerZoom({ server, store }: ToolContext): void {
  server.registerTool(
    'lousa_zoom',
    {
      description: ZOOM_DESC,
      annotations: { readOnlyHint: true },
      inputSchema: {
        alvo: ELEMENT_ID.describe('id ou "tudo"'),
        nivel: z.number().min(MIN_ZOOM_LEVEL).max(MAX_ZOOM_LEVEL).optional().describe('zoom exato: 1 = 100%, 2 = 200%'),
      },
    },
    async ({ alvo, nivel }) => {
      const ids = allIds(store.getState())
      if (alvo !== 'tudo' && !ids.includes(alvo)) return error(`${unknownIdError(alvo, ids)} Use "tudo" para ver a lousa inteira.`)
      await store.sendCommand({ type: 'camera', alvo, ...(nivel !== undefined ? { nivel } : {}) })
      const how = nivel !== undefined ? ` no zoom ${Math.round(nivel * 100)}%` : ''
      return ok(
        alvo === 'tudo' ? `Mostrando a lousa inteira${how}.` : `Aproximando '${alvo}'${how} (o enquadramento automático volta em 15 s).`,
      )
    },
  )
}

function registerScreenshot({ server, store, exportsDir, pngWaitMs }: ToolContext): void {
  server.registerTool(
    'lousa_ver',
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
