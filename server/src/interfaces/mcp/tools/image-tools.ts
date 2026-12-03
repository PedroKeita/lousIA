import { z } from 'zod'
import { MAX_NOS } from '../../../../../shared/board.ts'
import { acrescentarImagem, verificarEspacoParaImagem } from '../../../domain/board/diagram.ts'
import { type Result } from '../../../domain/board/lesson.ts'
import { carregarIlustracao, carregarImagem, type ImagemPronta } from '../../../infrastructure/images/load.ts'
import { buscarImagens, formatarCandidatos } from '../../../infrastructure/images/search.ts'
import { MAX_SVG_BYTES } from '../../../infrastructure/images/svg.ts'
import { BUSCAR_IMAGEM_DESC, ILUSTRACAO_DESC, IMAGEM_DESC } from '../instructions.ts'
import { erro, ok, respond, type ToolContext, type ToolResponse } from './context.ts'
import { ID, LEGENDA, TAMANHO } from './schemas.ts'

/** Image search, images from a URL or file, and SVG illustrations (each becomes a diagram node). */
export function registerImageTools(ctx: ToolContext): void {
  const { server, images } = ctx

  server.registerTool(
    'lousa_buscar_imagem',
    { description: BUSCAR_IMAGEM_DESC, inputSchema: { termo: z.string().trim().min(2).max(100) }, annotations: { readOnlyHint: true } },
    async ({ termo }) => {
      try {
        return ok(formatarCandidatos(termo, await buscarImagens(termo)))
      } catch (err) {
        return erro(
          `Não consegui pesquisar imagens agora (${err instanceof Error ? err.message : String(err)}). Tente de novo ou peça ao usuário o endereço da imagem.`,
        )
      }
    },
  )

  server.registerTool(
    'lousa_imagem',
    {
      description: IMAGEM_DESC,
      inputSchema: { id: ID, origem: z.string().trim().min(1).max(2000), legenda: LEGENDA, tamanho: TAMANHO },
    },
    ({ id, origem, legenda, tamanho }) => placeImage(ctx, id, legenda, () => carregarImagem(origem, tamanho, images)),
  )

  server.registerTool(
    'lousa_ilustracao',
    {
      description: ILUSTRACAO_DESC,
      inputSchema: { id: ID, svg: z.string().min(1).max(MAX_SVG_BYTES), legenda: LEGENDA, tamanho: TAMANHO },
    },
    ({ id, svg, legenda, tamanho }) => placeImage(ctx, id, legenda, () => carregarIlustracao(svg, tamanho, images)),
  )
}

/** Shared flow: check room (before downloading) → load → add the image node. */
async function placeImage(
  { store }: ToolContext,
  id: string,
  legenda: string,
  carregar: () => Promise<Result<ImagemPronta>>,
): Promise<ToolResponse> {
  const espaco = verificarEspacoParaImagem(store.getState(), id)
  if (!espaco.ok) return erro(espaco.error)
  const img = await carregar()
  if (!img.ok) return erro(img.error)
  return respond(
    store,
    (s) => acrescentarImagem(s, id, legenda, img.value),
    (s) =>
      `Imagem '${id}' na lousa (${img.value.w}×${img.value.h}). Diagrama: ${s.nos.length}/${MAX_NOS} nós. Ligue-a com lousa_passo usando o id '${id}'.`,
  )
}
