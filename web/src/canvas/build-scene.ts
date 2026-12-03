import type { BoardView } from '../../../shared/board.ts'
import { buildEdges } from './build-edges.ts'
import { buildNodes } from './build-nodes.ts'
import { buildTables } from './build-tables.ts'
import { buildCorrections, buildNotes, buildTitle } from './build-texts.ts'
import type { Skeleton } from './skeleton.ts'

/**
 * Pure: the whole lesson as Excalidraw element skeletons. Order is the drawing order
 * (tables and nodes first, arrows above them, texts on top).
 */
export function buildBoardScene(board: BoardView): Skeleton[] {
  const hidden = new Set(board.hidden)
  return [
    ...buildTables(board.tables, hidden),
    ...buildNodes(board, hidden),
    ...buildEdges(board),
    ...buildTitle(board),
    ...buildNotes(board, hidden),
    ...buildCorrections(board, hidden),
  ]
}
