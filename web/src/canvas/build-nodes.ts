import type { BoardView, ImageAsset } from '../../../shared/board.ts'
import { captionId, examCardId, nodeId } from './ids.ts'
import { CAPTION_GAP, COLOR_HEX, FILL_HEX, FONT, FONT_PX, NODE_TYPE_STYLE, QUESTION } from './palette.ts'
import { BASE, textBox, type Skeleton } from './skeleton.ts'

type NodeView = BoardView['nodes'][number]

/** Excalidraw file id of an image: the content hash the server already uses as the file name. */
export const fileIdOf = (img: ImageAsset): string => img.src.slice(img.src.lastIndexOf('/') + 1)

/** Diagram nodes (shapes with their label) and image nodes (image + caption + exam card). */
export function buildNodes(board: BoardView, hidden: ReadonlySet<string>): Skeleton[] {
  return board.nodes.flatMap((n) => {
    if (n.image) return imageNode(n, n.image, hidden.has(n.id))
    if (n.kind === 'image') return [] // image without data: nothing to draw
    return [geoNode(n, hidden.has(n.id))]
  })
}

function geoNode(n: NodeView, isHidden: boolean): Skeleton {
  const kind = n.kind === 'image' ? 'concept' : n.kind
  const style = NODE_TYPE_STYLE[kind]
  const color = n.color ?? style.color
  return {
    ...BASE,
    type: style.shape,
    id: nodeId(n.id),
    x: n.x,
    y: n.y,
    width: n.w,
    height: n.h,
    strokeColor: COLOR_HEX[color],
    backgroundColor: FILL_HEX[color],
    fillStyle: 'solid',
    strokeStyle: style.dashed ? 'dashed' : 'solid',
    roundness: style.shape === 'rectangle' ? { type: 3 } : null,
    label: {
      text: isHidden ? QUESTION : n.label,
      fontSize: FONT_PX.m,
      fontFamily: FONT.draw,
      strokeColor: COLOR_HEX.black,
    },
  } as Skeleton
}

/** Where the image sits: centred in the node box, caption right below. */
export const imageBox = (n: Pick<NodeView, 'x' | 'y' | 'w'>, img: Pick<ImageAsset, 'w' | 'h'>) => ({
  x: n.x + (n.w - img.w) / 2,
  y: n.y,
  w: img.w,
  h: img.h,
})

function imageNode(n: NodeView, img: ImageAsset, isHidden: boolean): Skeleton[] {
  const box = imageBox(n, img)
  const image = {
    ...BASE,
    type: 'image',
    id: nodeId(n.id),
    fileId: fileIdOf(img),
    x: box.x,
    y: box.y,
    width: box.w,
    height: box.h,
    // exam mode: the image fades out and a "?" card takes its place
    opacity: isHidden ? 0 : 100,
  } as Skeleton
  const caption = textBox(
    captionId(n.id),
    { x: n.x, y: n.y + img.h + CAPTION_GAP, w: n.w, h: Math.max(32, n.h - img.h - CAPTION_GAP) },
    isHidden ? QUESTION : n.label,
    { color: 'black', font: 'draw', size: 's', align: 'center' },
  )
  if (!isHidden) return [image, caption]
  const card = {
    ...BASE,
    type: 'rectangle',
    id: examCardId(n.id),
    x: box.x,
    y: box.y,
    width: box.w,
    height: box.h,
    strokeColor: COLOR_HEX.violet,
    backgroundColor: FILL_HEX.violet,
    fillStyle: 'hachure',
    label: { text: QUESTION, fontSize: FONT_PX.xl, fontFamily: FONT.draw, strokeColor: COLOR_HEX.violet },
  } as Skeleton
  return [image, caption, card]
}
