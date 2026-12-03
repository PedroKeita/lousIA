import ELK from 'elkjs/lib/elk.bundled.js'
import type { Edge, Node } from '../board/lesson.ts'
import { DIAGRAM_ORIGIN, GAP, NOTES_W, TITLE } from './regions.ts'
import { captionHeight } from '../../../../shared/board.ts'
import { chooseBend } from './edge-bends.ts'

export interface PlacedNode {
  id: string
  x: number
  y: number
  w: number
  h: number
}

export type Direction = 'RIGHT' | 'DOWN'

export interface DiagramLayout {
  nodes: PlacedNode[]
  /** Curvature (`bend`, the page draws it as a curved arrow) per edge, key `de->para`, so it does not cross other nodes. */
  bends: Record<string, number>
  /** Size taken by the diagram (starts at DIAGRAM_ORIGIN). */
  size: { w: number; h: number }
  direction: Direction
}

const NODE_H = 84
const MIN_W = 150
const MAX_W = 280
const CHAR_W = 14
const LABEL_PAD = 56

/** Aspect ratio of the usable area (16:9/16:10 full-screen, minus the camera margin: ~1248x708). */
const VIEW_ASPECT = 1.75
/** Reading left to right is more natural: the horizontal layout gets a fixed bonus. */
const RIGHT_BIAS = 1.3
/** Only switches direction if the other one makes the board at least 15% bigger on screen (avoids "jumping" during the lesson). */
const SWITCH_GAIN = 1.15

/** Width estimated from the label (handwriting font, medium size). */
function nodeWidth(label: string): number {
  return Math.min(MAX_W, Math.max(MIN_W, label.length * CHAR_W + LABEL_PAD))
}

/** Image: fixed size (aspect ratio kept) + caption strip. Other nodes: from the label. */
function nodeSize(n: Node): { width: number; height: number } {
  if (n.image) {
    const width = Math.max(n.image.w, MIN_W)
    return { width, height: n.image.h + captionHeight(n.label, width) }
  }
  return { width: nodeWidth(n.label), height: NODE_H }
}

export const edgeKey = (l: { from: string; to: string }) => `${l.from}->${l.to}`

const elk = new ELK()

const LAYOUT_OPTIONS = {
  'elk.algorithm': 'layered',
  'elk.spacing.nodeNode': '60',
  'elk.layered.spacing.nodeNodeBetweenLayers': '100',
  'elk.spacing.componentComponent': '80',
  'elk.edgeLabels.inline': 'true',
  // keeps the order Claude declared: whoever comes first goes earlier in the flow
  'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
  'elk.layered.cycleBreaking.strategy': 'MODEL_ORDER',
  'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
}

/**
 * Computes positions WITHOUT overlap. Tries both directions and picks the one that makes the whole board
 * (title + diagram + notes) bigger on screen, with hysteresis relative to the previous direction.
 */
export async function layoutDiagram(nodes: readonly Node[], edges: readonly Edge[], previous: Direction = 'RIGHT'): Promise<DiagramLayout> {
  if (nodes.length === 0) return { nodes: [], bends: {}, size: { w: 0, h: 0 }, direction: previous }

  const [right, down] = await Promise.all([runElk(nodes, edges, 'RIGHT'), runElk(nodes, edges, 'DOWN')])
  const score = { RIGHT: fitScore(right) * RIGHT_BIAS, DOWN: fitScore(down) }
  const other: Direction = previous === 'RIGHT' ? 'DOWN' : 'RIGHT'
  const direction = score[other] > score[previous] * SWITCH_GAIN ? other : previous
  return place(direction === 'RIGHT' ? right : down, edges, direction)
}

async function runElk(nodes: readonly Node[], edges: readonly Edge[], direction: Direction): Promise<PlacedNode[]> {
  const graph = await elk.layout({
    id: 'root',
    layoutOptions: { ...LAYOUT_OPTIONS, 'elk.direction': direction },
    children: nodes.map((n) => ({ id: n.id, ...nodeSize(n) })),
    edges: edges.map((l, i) => ({
      id: `e${i}`,
      sources: [l.from],
      targets: [l.to],
      labels: l.label ? [{ text: l.label, width: l.label.length * 10 + 16, height: 26 }] : [],
    })),
  })
  return (graph.children ?? []).map((c) => ({ id: c.id, x: c.x ?? 0, y: c.y ?? 0, w: c.width ?? MIN_W, h: c.height ?? NODE_H }))
}

const extent = (raw: readonly PlacedNode[]) => ({
  w: Math.max(...raw.map((n) => n.x + n.w)) - Math.min(...raw.map((n) => n.x)),
  h: Math.max(...raw.map((n) => n.y + n.h)) - Math.min(...raw.map((n) => n.y)),
})

/** Relative zoom the whole board would have on a screen with the VIEW_ASPECT ratio (bigger = more readable). */
function fitScore(raw: readonly PlacedNode[]): number {
  const { w, h } = extent(raw)
  return Math.min(VIEW_ASPECT / (w + GAP + NOTES_W), 1 / (h + DIAGRAM_ORIGIN.y + TITLE.h))
}

function place(raw: readonly PlacedNode[], edges: readonly Edge[], direction: Direction): DiagramLayout {
  const minX = Math.min(...raw.map((n) => n.x))
  const minY = Math.min(...raw.map((n) => n.y))
  const placed = raw.map((n) => ({ ...n, x: DIAGRAM_ORIGIN.x + n.x - minX, y: DIAGRAM_ORIGIN.y + n.y - minY }))

  const byId = new Map(placed.map((n) => [n.id, n]))
  const bends: Record<string, number> = {}
  for (const l of edges) {
    const from = byId.get(l.from)
    const to = byId.get(l.to)
    if (!from || !to) continue
    bends[edgeKey(l)] = chooseBend(
      from,
      to,
      placed.filter((n) => n !== from && n !== to),
    )
  }
  return { nodes: placed, bends, size: extent(raw), direction }
}
