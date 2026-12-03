import { z } from 'zod'
import { ESTILOS_DESTAQUE, NIVEL_ZOOM_MAX, NIVEL_ZOOM_MIN } from '../../../../../shared/board.ts'
import { todosOsIds } from '../../../domain/board/lesson.ts'
import { pontoDe } from '../../../domain/board/places.ts'
import { resumirLousa } from '../../../domain/board/summary.ts'
import { pedirPng } from '../../../infrastructure/obsidian/png-export.ts'
import { CIRCULAR_DESC, DESTACAR_DESC, LER_DESC, VER_DESC, ZOOM_DESC } from '../instructions.ts'
import { erro, ok, type ToolContext } from './context.ts'
import { ELEMENT_ID, LUGAR, idInexistente } from './schemas.ts'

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
      description: DESTACAR_DESC,
      annotations: { readOnlyHint: true },
      inputSchema: {
        id: ELEMENT_ID,
        estilo: z.enum(ESTILOS_DESTAQUE).default('circular'),
      },
    },
    async ({ id, estilo }) => {
      const ids = todosOsIds(store.getState())
      if (!ids.includes(id)) return erro(idInexistente(id, ids))
      await store.comando({ type: 'destaque', id, estilo })
      return ok(`Destacando '${id}' (${estilo}, ~3 s).`)
    },
  )
}

function registerRead({ server, store }: ToolContext): void {
  server.registerTool(
    'lousa_ler',
    {
      description: LER_DESC,
      inputSchema: { detalhe: z.enum(['resumo', 'completo']).default('resumo') },
      annotations: { readOnlyHint: true },
    },
    async ({ detalhe }) => {
      await store.aguardar() // read after the operations already queued
      return ok(resumirLousa(store.getState(), detalhe))
    },
  )
}

function registerCircle({ server, store }: ToolContext): void {
  server.registerTool(
    'lousa_circular',
    {
      description: CIRCULAR_DESC,
      inputSchema: {
        id: ELEMENT_ID,
        lugar: LUGAR.optional(),
        x: z.number().min(0).max(1).optional(),
        y: z.number().min(0).max(1).optional(),
        raio: z.number().min(0.02).max(0.5).default(0.15),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ id, lugar, x, y, raio }) => {
      const ids = todosOsIds(store.getState())
      if (!ids.includes(id)) return erro(idInexistente(id, ids))
      const ponto = pontoDe(lugar, x, y)
      if (!ponto) return erro('Informe o lugar (ex.: "canto_superior_direito") ou x e y entre 0 e 1 dentro da imagem.')
      await store.comando({ type: 'circular', id, x: ponto.x, y: ponto.y, raio })
      return ok(
        `Circulando um ponto dentro de '${id}' (${lugar ?? `x=${ponto.x}, y=${ponto.y}`}). Se não estiver no lugar certo, diga o ajuste (ex.: "um pouco mais à direita") e circule de novo.`,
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
        nivel: z.number().min(NIVEL_ZOOM_MIN).max(NIVEL_ZOOM_MAX).optional().describe('zoom exato: 1 = 100%, 2 = 200%'),
      },
    },
    async ({ alvo, nivel }) => {
      const ids = todosOsIds(store.getState())
      if (alvo !== 'tudo' && !ids.includes(alvo)) return erro(`${idInexistente(alvo, ids)} Use "tudo" para ver a lousa inteira.`)
      await store.comando({ type: 'camera', alvo, ...(nivel !== undefined ? { nivel } : {}) })
      const quanto = nivel !== undefined ? ` no zoom ${Math.round(nivel * 100)}%` : ''
      return ok(
        alvo === 'tudo'
          ? `Mostrando a lousa inteira${quanto}.`
          : `Aproximando '${alvo}'${quanto} (o enquadramento automático volta em 15 s).`,
      )
    },
  )
}

function registerScreenshot({ server, store, exportsDir, pngWaitMs }: ToolContext): void {
  server.registerTool(
    'lousa_ver',
    {
      description: VER_DESC,
      annotations: { readOnlyHint: true },
    },
    async () => {
      if (!exportsDir) return erro('Não consigo capturar a lousa agora (pasta de exportação indisponível).')
      const png = await pedirPng(store, exportsDir, pngWaitMs)
      if (!png)
        return erro('Não consegui capturar a lousa: a página da lousa não estava aberta. Peça ao usuário para abrir http://localhost:5175.')
      return { content: [{ type: 'image' as const, data: Buffer.from(png).toString('base64'), mimeType: 'image/png' }] }
    },
  )
}
