import ELK from 'elkjs/lib/elk.bundled.js'
import type { Ligacao, No } from '../board/state.ts'
import { DIAGRAMA_ORIGEM, GAP, NOTAS_W, TITULO } from './regions.ts'
import { alturaLegenda } from '../../../shared/board.ts'
import { chooseBend } from './edgeBends.ts'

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
  /** Curvatura (tldraw `bend`) por ligação, chave `de->para`, para não atravessar outros nós. */
  bends: Record<string, number>
  /** Tamanho ocupado pelo diagrama (começa em DIAGRAMA_ORIGEM). */
  size: { w: number; h: number }
  direction: Direction
}

const NODE_H = 84
const MIN_W = 150
const MAX_W = 280
const CHAR_W = 14
const LABEL_PAD = 56

/** Proporção da área útil (tela 16:9/16:10 em tela cheia, descontando a margem da câmera: ~1248x708). */
const VIEW_ASPECT = 1.75
/** Leitura da esquerda para a direita é mais natural: a horizontal ganha um bônus fixo. */
const RIGHT_BIAS = 1.3
/** Só troca de direção se a outra deixar a lousa pelo menos 15% maior na tela (evita "pular" durante a aula). */
const SWITCH_GAIN = 1.15

/** Largura estimada pelo rótulo (fonte "m" do tldraw). */
export function nodeWidth(rotulo: string): number {
  return Math.min(MAX_W, Math.max(MIN_W, rotulo.length * CHAR_W + LABEL_PAD))
}

/** Imagem: tamanho fixo (proporção preservada) + faixa da legenda. Demais nós: pelo rótulo. */
export function nodeSize(n: No): { width: number; height: number } {
  if (n.imagem) {
    const width = Math.max(n.imagem.w, MIN_W)
    return { width, height: n.imagem.h + alturaLegenda(n.rotulo, width) }
  }
  return { width: nodeWidth(n.rotulo), height: NODE_H }
}

export const ligKey = (l: { de: string; para: string }) => `${l.de}->${l.para}`

const elk = new ELK()

const LAYOUT_OPTIONS = {
  'elk.algorithm': 'layered',
  'elk.spacing.nodeNode': '60',
  'elk.layered.spacing.nodeNodeBetweenLayers': '100',
  'elk.spacing.componentComponent': '80',
  'elk.edgeLabels.inline': 'true',
  // segue a ordem em que o Claude declarou: quem vem primeiro fica antes no fluxo
  'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
  'elk.layered.cycleBreaking.strategy': 'MODEL_ORDER',
  'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
}

/**
 * Calcula posições SEM sobreposição. Testa as duas direções e escolhe a que deixa a lousa inteira
 * (título + diagrama + notas) maior na tela, com histerese em relação à direção anterior.
 */
export async function layoutDiagram(
  nos: readonly No[],
  ligacoes: readonly Ligacao[],
  previous: Direction = 'RIGHT',
): Promise<DiagramLayout> {
  if (nos.length === 0) return { nodes: [], bends: {}, size: { w: 0, h: 0 }, direction: previous }

  const [right, down] = await Promise.all([runElk(nos, ligacoes, 'RIGHT'), runElk(nos, ligacoes, 'DOWN')])
  const score = { RIGHT: fitScore(right) * RIGHT_BIAS, DOWN: fitScore(down) }
  const other: Direction = previous === 'RIGHT' ? 'DOWN' : 'RIGHT'
  const direction = score[other] > score[previous] * SWITCH_GAIN ? other : previous
  return place(direction === 'RIGHT' ? right : down, ligacoes, direction)
}

async function runElk(nos: readonly No[], ligacoes: readonly Ligacao[], direction: Direction): Promise<PlacedNode[]> {
  const graph = await elk.layout({
    id: 'root',
    layoutOptions: { ...LAYOUT_OPTIONS, 'elk.direction': direction },
    children: nos.map((n) => ({ id: n.id, ...nodeSize(n) })),
    edges: ligacoes.map((l, i) => ({
      id: `e${i}`,
      sources: [l.de],
      targets: [l.para],
      labels: l.rotulo ? [{ text: l.rotulo, width: l.rotulo.length * 10 + 16, height: 26 }] : [],
    })),
  })
  return (graph.children ?? []).map((c) => ({ id: c.id, x: c.x ?? 0, y: c.y ?? 0, w: c.width ?? MIN_W, h: c.height ?? NODE_H }))
}

const extent = (raw: readonly PlacedNode[]) => ({
  w: Math.max(...raw.map((n) => n.x + n.w)) - Math.min(...raw.map((n) => n.x)),
  h: Math.max(...raw.map((n) => n.y + n.h)) - Math.min(...raw.map((n) => n.y)),
})

/** Zoom relativo que a lousa inteira teria numa tela de proporção VIEW_ASPECT (maior = mais legível). */
function fitScore(raw: readonly PlacedNode[]): number {
  const { w, h } = extent(raw)
  return Math.min(VIEW_ASPECT / (w + GAP + NOTAS_W), 1 / (h + DIAGRAMA_ORIGEM.y + TITULO.h))
}

function place(raw: readonly PlacedNode[], ligacoes: readonly Ligacao[], direction: Direction): DiagramLayout {
  const minX = Math.min(...raw.map((n) => n.x))
  const minY = Math.min(...raw.map((n) => n.y))
  const placed = raw.map((n) => ({ ...n, x: DIAGRAMA_ORIGEM.x + n.x - minX, y: DIAGRAMA_ORIGEM.y + n.y - minY }))

  const byId = new Map(placed.map((n) => [n.id, n]))
  const bends: Record<string, number> = {}
  for (const l of ligacoes) {
    const from = byId.get(l.de)
    const to = byId.get(l.para)
    if (!from || !to) continue
    bends[ligKey(l)] = chooseBend(
      from,
      to,
      placed.filter((n) => n !== from && n !== to),
    )
  }
  return { nodes: placed, bends, size: extent(raw), direction }
}
