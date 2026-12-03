import { z } from 'zod'
import { MAX_NODES } from '../../../../../shared/board.ts'
import { addImage, checkRoomForImage } from '../../../domain/board/diagram.ts'
import { type Result } from '../../../domain/board/lesson.ts'
import { loadIllustration, loadImage, type ReadyImage } from '../../../infrastructure/images/load.ts'
import { searchImages, formatCandidates } from '../../../infrastructure/images/search.ts'
import { MAX_SVG_BYTES } from '../../../infrastructure/images/svg.ts'
import { SEARCH_IMAGE_DESC, ILLUSTRATION_DESC, IMAGE_DESC } from '../instructions.ts'
import { error, ok, respond, type ToolContext, type ToolResponse } from './context.ts'
import { ID, CAPTION, SIZE } from './schemas.ts'

/** Image search, images from a URL or file, and SVG illustrations (each becomes a diagram node). */
export function registerImageTools(ctx: ToolContext): void {
  const { server, images } = ctx

  server.registerTool(
    'lousa_buscar_imagem',
    { description: SEARCH_IMAGE_DESC, inputSchema: { termo: z.string().trim().min(2).max(100) }, annotations: { readOnlyHint: true } },
    async ({ termo }) => {
      try {
        return ok(formatCandidates(termo, await searchImages(termo)))
      } catch (err) {
        return error(
          `Não consegui pesquisar imagens agora (${err instanceof Error ? err.message : String(err)}). Tente de novo ou peça ao usuário o endereço da imagem.`,
        )
      }
    },
  )

  server.registerTool(
    'lousa_imagem',
    {
      description: IMAGE_DESC,
      inputSchema: { id: ID, origem: z.string().trim().min(1).max(2000), legenda: CAPTION, tamanho: SIZE },
    },
    ({ id, origem, legenda, tamanho }) => placeImage(ctx, id, legenda, () => loadImage(origem, tamanho, images)),
  )

  server.registerTool(
    'lousa_ilustracao',
    {
      description: ILLUSTRATION_DESC,
      inputSchema: { id: ID, svg: z.string().min(1).max(MAX_SVG_BYTES), legenda: CAPTION, tamanho: SIZE },
    },
    ({ id, svg, legenda, tamanho }) => placeImage(ctx, id, legenda, () => loadIllustration(svg, tamanho, images)),
  )
}

/** Shared flow: check room (before downloading) → load → add the image node. */
async function placeImage(
  { store }: ToolContext,
  id: string,
  caption: string,
  load: () => Promise<Result<ReadyImage>>,
): Promise<ToolResponse> {
  const room = checkRoomForImage(store.getState(), id)
  if (!room.ok) return error(room.error)
  const img = await load()
  if (!img.ok) return error(img.error)
  return respond(
    store,
    (s) => addImage(s, id, caption, img.value),
    (s) =>
      `Imagem '${id}' na lousa (${img.value.w}×${img.value.h}). Diagrama: ${s.nos.length}/${MAX_NODES} nós. Ligue-a com lousa_passo usando o id '${id}'.`,
  )
}
