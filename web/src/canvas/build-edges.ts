import type { BoardView } from '../../../shared/board.ts'
import { edgeId } from './ids.ts'
import { COLOR_HEX, FONT, FONT_PX, NODE_TYPE_STYLE } from './palette.ts'
import { BASE, type Skeleton } from './skeleton.ts'

interface Point {
  x: number
  y: number
}
interface NodeBox {
  x: number
  y: number
  w: number
  h: number
  round: boolean
}

/** Gap between the arrow tip and the node border. */
const GAP = 6

/**
 * Point where the ray from the box centre towards `toward` leaves the box (ellipse or rectangle),
 * pushed out by GAP so the arrow does not touch the stroke.
 */
function borderPoint(box: NodeBox, toward: Point): Point {
  const cx = box.x + box.w / 2
  const cy = box.y + box.h / 2
  const dx = toward.x - cx
  const dy = toward.y - cy
  if (dx === 0 && dy === 0) return { x: cx, y: cy }
  const a = box.w / 2 + GAP
  const b = box.h / 2 + GAP
  const t = box.round ? 1 / Math.hypot(dx / a, dy / b) : Math.min(Math.abs(a / dx || Infinity), Math.abs(b / dy || Infinity))
  return { x: cx + dx * t, y: cy + dy * t }
}

/**
 * Midpoint of a curved edge, in the server's convention (domain/layout/edge-bends.ts):
 * mid + perpendicular(u) * -bend, perpendicular(x, y) = (y, -x).
 */
function bendPoint(a: Point, b: Point, bend: number): Point {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
  const ux = (b.x - a.x) / len
  const uy = (b.y - a.y) / len
  return { x: (a.x + b.x) / 2 + uy * -bend, y: (a.y + b.y) / 2 - ux * -bend }
}

const centre = (b: NodeBox): Point => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 })

/** Arrows between nodes, from border to border, curved when the layout asks for it. */
export function buildEdges(board: BoardView): Skeleton[] {
  const boxes = new Map(
    board.nodes.map((n) => {
      const round = !n.image && n.kind !== 'image' && NODE_TYPE_STYLE[n.kind].shape === 'ellipse'
      return [n.id, { x: n.x, y: n.y, w: n.w, h: n.h, round }]
    }),
  )
  return board.edges.flatMap((e) => {
    const from = boxes.get(e.from)
    const to = boxes.get(e.to)
    if (!from || !to) return []
    const curved = Math.abs(e.bend) > 1
    const mid = curved ? bendPoint(centre(from), centre(to), e.bend) : null
    const start = borderPoint(from, mid ?? centre(to))
    const end = borderPoint(to, mid ?? centre(from))
    const points: [number, number][] = [
      [0, 0],
      ...(mid ? [[mid.x - start.x, mid.y - start.y] as [number, number]] : []),
      [end.x - start.x, end.y - start.y],
    ]
    return [
      {
        ...BASE,
        type: 'arrow',
        id: edgeId(e.from, e.to),
        x: start.x,
        y: start.y,
        strokeColor: COLOR_HEX.black,
        points,
        roundness: curved ? { type: 2 } : null,
        endArrowhead: 'arrow',
        ...(e.label ? { label: { text: e.label, fontSize: FONT_PX.s, fontFamily: FONT.draw } } : {}),
      } as Skeleton,
    ]
  })
}
