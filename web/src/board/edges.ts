import { toRichText, type TLShapeId } from 'tldraw'
import type { BoardView } from '../../../shared/board.ts'
import { deleteMissing, type RenderContext } from './render-context.ts'
import { PREFIX, edgeId, nodeId } from './shape-ids.ts'

const CENTER_ANCHOR = { normalizedAnchor: { x: 0.5, y: 0.5 }, isExact: false, isPrecise: false }

/** Arrows between nodes, bound to both ends so they follow the nodes when the layout moves them. */
export function renderEdges({ editor }: RenderContext, board: BoardView): void {
  const wanted = new Set<TLShapeId>()
  const pos = new Map(board.nos.map((n) => [n.id, n]))
  for (const l of board.ligacoes) {
    const id = edgeId(l.de, l.para)
    wanted.add(id)
    if (editor.getShape(id)) {
      editor.updateShape({ id, type: 'arrow', props: { bend: l.bend } })
      continue
    }
    const from = pos.get(l.de)
    const to = pos.get(l.para)
    if (!from || !to) continue
    editor.createShape({
      id,
      type: 'arrow',
      x: 0,
      y: 0,
      props: {
        start: { x: from.x + from.w / 2, y: from.y + from.h / 2 },
        end: { x: to.x + to.w / 2, y: to.y + to.h / 2 },
        bend: l.bend,
        size: 's',
        color: 'black',
        font: 'draw',
        richText: toRichText(l.rotulo ?? ''),
      },
    })
    editor.createBindings([
      { type: 'arrow', fromId: id, toId: nodeId(l.de), props: { terminal: 'start', ...CENTER_ANCHOR } },
      { type: 'arrow', fromId: id, toId: nodeId(l.para), props: { terminal: 'end', ...CENTER_ANCHOR } },
    ])
  }
  deleteMissing(editor, `${PREFIX}lig_`, wanted)
}
