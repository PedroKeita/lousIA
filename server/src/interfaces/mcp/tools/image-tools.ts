import { z } from 'zod'
import { MAX_NODES } from '../../../../../shared/board.ts'
import { addImage, checkRoomForImage } from '../../../domain/board/diagram.ts'
import { type Result } from '../../../domain/board/lesson.ts'
import { loadIllustration, loadImage, type ReadyImage } from '../../../infrastructure/images/load.ts'
import { searchImages, formatCandidates } from '../../../infrastructure/images/search.ts'
import { MAX_SVG_BYTES } from '../../../infrastructure/images/svg.ts'
import { SEARCH_IMAGE_DESC, IMAGE_DESC } from '../instructions.ts'
import { error, ok, respond, type ToolContext, type ToolResponse } from './context.ts'
import { ID, CAPTION, SIZE } from './schemas.ts'

/** Image search and board_image (URL, local file or SVG; each picture becomes a diagram node). */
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
          `Could not search images right now (${err instanceof Error ? err.message : String(err)}). Try again or ask the user for the image address.`,
        )
      }
    },
  )

  // one tool for every picture: a public URL or local file (source), or an SVG drawn by Claude (svg)
  server.registerTool(
    'board_image',
    {
      description: IMAGE_DESC,
      inputSchema: {
        id: ID,
        source: z.string().trim().min(1).max(2000).optional().describe('public URL or local file'),
        svg: z.string().min(1).max(MAX_SVG_BYTES).optional().describe('simple SVG with a viewBox, up to 20 KB'),
        caption: CAPTION,
        size: SIZE,
      },
    },
    ({ id, source, svg, caption, size }) => {
      if ((source === undefined) === (svg === undefined)) return error('Envie source (URL ou arquivo) OU svg, um dos dois.')
      const load = svg !== undefined ? () => loadIllustration(svg, size, images) : () => loadImage(source!, size, images)
      return placeImage(ctx, id, caption, load)
    },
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
      `Image '${id}' on the board (${img.value.w}×${img.value.h}). Diagram: ${s.nodes.length}/${MAX_NODES} nodes. Link it with board_step using the id '${id}'.`,
  )
}
