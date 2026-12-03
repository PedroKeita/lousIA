import { AssetRecordType, toRichText, type TLShapeId, type TLShapePartial } from 'tldraw'
import type { BoardView, Imagem } from '../../../shared/board.ts'
import { deleteMissing, exibir, type RenderContext } from './render-context.ts'
import { PREFIX, captionShapeId, nodeId, provaShapeId } from './shape-ids.ts'
import { CAPTION_GAP, MOVE_MS, PERGUNTA, TIPO_STYLE } from './styles.ts'

type NoView = BoardView['nos'][number]

/** Diagram nodes (geo shapes) and image nodes; moves are animated together at the end. */
export function renderNodes(ctx: RenderContext, board: BoardView): void {
  const { editor } = ctx
  const wanted = new Set<TLShapeId>()
  const moves: TLShapePartial[] = []
  for (const n of board.nos) {
    wanted.add(nodeId(n.id))
    if (n.imagem) moves.push(...upsertImageNode(ctx, n, n.imagem, wanted))
    else if (n.tipo !== 'imagem') moves.push(...upsertGeoNode(ctx, n)) // image without data: nothing to draw
  }
  deleteMissing(editor, `${PREFIX}no_`, wanted)
  deleteMissing(editor, `${PREFIX}leg_`, wanted)
  deleteMissing(editor, `${PREFIX}pv_`, wanted)
  if (moves.length) editor.animateShapes(moves, { animation: { duration: MOVE_MS } })
}

function upsertGeoNode(ctx: RenderContext, n: NoView): TLShapePartial[] {
  if (n.tipo === 'imagem') return []
  const { editor } = ctx
  const id = nodeId(n.id)
  const existing = editor.getShape(id)
  const style = { ...TIPO_STYLE[n.tipo], ...(n.cor ? { color: n.cor } : {}) }
  const rotulo = exibir(ctx, n.id, n.rotulo)
  const aplicado = `${rotulo}|${style.color}|${n.w}x${n.h}`
  const moves: TLShapePartial[] = []
  if (!existing) {
    editor.createShape({
      id,
      type: 'geo',
      x: n.x,
      y: n.y,
      props: { ...style, w: n.w, h: n.h, fill: 'semi', size: 'm', font: 'draw', richText: toRichText(rotulo) },
    })
    ctx.novos.push({ id, type: 'geo', texto: rotulo })
  } else {
    // label/colour edited (lousa_editar) or box resized by the layout
    if (ctx.nosAplicados.get(id) !== aplicado) {
      ctx.textoMudou(id)
      editor.updateShape({ id, type: 'geo', props: { color: style.color, w: n.w, h: n.h, richText: toRichText(rotulo) } })
    }
    if (existing.x !== n.x || existing.y !== n.y) moves.push({ id, type: 'geo', x: n.x, y: n.y })
  }
  ctx.nosAplicados.set(id, aplicado)
  return moves
}

/**
 * Image node: asset (stable id from the hash) + `image` shape centred in the node box + caption below.
 * The image shape uses the SAME node id, so arrows bind to it as usual.
 */
function upsertImageNode(ctx: RenderContext, n: NoView, img: Imagem, wanted: Set<TLShapeId>): TLShapePartial[] {
  const { editor } = ctx
  const assetId = ensureAsset(ctx, img)
  const id = nodeId(n.id)
  const captionId = captionShapeId(n.id)
  const escondida = ctx.ocultos.has(n.id)
  const legenda = exibir(ctx, n.id, n.rotulo)
  wanted.add(captionId)
  const imgPos = { x: n.x + (n.w - img.w) / 2, y: n.y }
  const capPos = { x: n.x, y: n.y + img.h + CAPTION_GAP }
  const moves: TLShapePartial[] = []

  const existing = editor.getShape(id)
  if (!existing) {
    editor.createShape({ id, type: 'image', ...imgPos, props: { assetId, w: img.w, h: img.h, altText: n.rotulo } })
  } else if (existing.x !== imgPos.x || existing.y !== imgPos.y) {
    moves.push({ id, type: 'image', ...imgPos })
  }

  const caption = editor.getShape(captionId)
  if (!caption) {
    editor.createShape({
      id: captionId,
      type: 'text',
      ...capPos,
      props: { richText: toRichText(legenda), size: 's', color: 'black', font: 'draw', textAlign: 'middle', autoSize: false, w: n.w },
    })
    ctx.novos.push({ id: captionId, type: 'text', texto: legenda })
  } else {
    if (ctx.nosAplicados.get(captionId) !== legenda) {
      ctx.textoMudou(captionId)
      editor.updateShape({ id: captionId, type: 'text', props: { richText: toRichText(legenda), w: n.w } })
    }
    if (caption.x !== capPos.x || caption.y !== capPos.y) moves.push({ id: captionId, type: 'text', ...capPos })
  }
  ctx.nosAplicados.set(captionId, legenda)
  return [...moves, ...examCard(ctx, n, img, imgPos, escondida, wanted)]
}

function ensureAsset({ editor }: RenderContext, img: Imagem): ReturnType<typeof AssetRecordType.createId> {
  const hash = img.src.slice(img.src.lastIndexOf('/') + 1)
  const assetId = AssetRecordType.createId(hash)
  if (!editor.getAsset(assetId)) {
    editor.createAssets([
      {
        id: assetId,
        typeName: 'asset',
        type: 'image',
        props: {
          name: hash,
          src: `${location.origin}${img.src}`,
          w: img.w,
          h: img.h,
          mimeType: img.mime,
          isAnimated: img.mime === 'image/gif',
        },
        meta: {},
      },
    ])
  }
  return assetId
}

/** Exam mode: the image fades out and a "?" card takes its place. */
function examCard(
  { editor }: RenderContext,
  n: NoView,
  img: Imagem,
  imgPos: { x: number; y: number },
  escondida: boolean,
  wanted: Set<TLShapeId>,
): TLShapePartial[] {
  const id = nodeId(n.id)
  const imagem = editor.getShape(id)
  if (imagem && imagem.opacity !== (escondida ? 0 : 1)) editor.updateShape({ id, type: 'image', opacity: escondida ? 0 : 1 })
  if (!escondida) return []
  const cartaoId = provaShapeId(n.id)
  wanted.add(cartaoId)
  if (editor.getShape(cartaoId)) return [{ id: cartaoId, type: 'geo', x: imgPos.x, y: imgPos.y }]
  editor.createShape({
    id: cartaoId,
    type: 'geo',
    ...imgPos,
    props: {
      w: img.w,
      h: img.h,
      geo: 'rectangle',
      color: 'violet',
      fill: 'pattern',
      dash: 'solid',
      size: 'xl',
      font: 'draw',
      richText: toRichText(PERGUNTA),
    },
  })
  return []
}
