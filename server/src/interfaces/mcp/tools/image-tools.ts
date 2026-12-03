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
    'board_search_image',
    { description: SEARCH_IMAGE_DESC, inputSchema: { term: z.string().trim().min(2).max(100) }, annotations: { readOnlyHint: true } },
    async ({ term }) => {
      try {
        return ok(formatCandidates(term, await searchImages(term)))
      } catch (err) {
        return error(
          `Não consegui pesquisar imagens agora (${err instanceof Error ? err.message : String(err)}). Tente de novo ou peça ao usuário o endereço da imagem.`,
        )
      }
    },
  )

  server.registerTool(
    'board_image',
    {
      description: IMAGE_DESC,
      inputSchema: { id: ID, source: z.string().trim().min(1).max(2000), caption: CAPTION, size: SIZE },
    },
    ({ id, source, caption, size }) => placeImage(ctx, id, caption, () => loadImage(source, size, images)),
  )

  server.registerTool(
    'board_illustration',
    {
      description: ILLUSTRATION_DESC,
      inputSchema: { id: ID, svg: z.string().min(1).max(MAX_SVG_BYTES), caption: CAPTION, size: SIZE },
    },
    ({ id, svg, caption, size }) => placeImage(ctx, id, caption, () => loadIllustration(svg, size, images)),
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
      `Imagem '${id}' na lousa (${img.value.w}×${img.value.h}). Diagrama: ${s.nodes.length}/${MAX_NODES} nós. Ligue-a com board_step usando o id '${id}'.`,
  )
}
