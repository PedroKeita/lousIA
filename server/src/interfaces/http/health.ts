import type { BoardState } from '../../domain/board/lesson.ts'
import pkg from '../../../../package.json' with { type: 'json' }

export const VERSION: string = pkg.version

export interface Health {
  readonly ok: true
  readonly name: 'lousia'
  readonly version: string
  readonly uptimeS: number
  readonly lesson: { readonly id: string; readonly title: string | null; readonly elements: number }
  readonly pages: number
}

/**
 * GET /health: tells the service manager, the monitor (Uptime Kuma) and the deploy script that the
 * board is up, which version is running and whether a page is open. Pure: the caller passes the facts.
 */
export function health(state: BoardState, startedAt: number, now: number, pages: number): Health {
  return {
    ok: true,
    name: 'lousia',
    version: VERSION,
    uptimeS: Math.round((now - startedAt) / 1000),
    lesson: {
      id: state.lessonId,
      title: state.title,
      elements: state.nodes.length + state.notes.length + state.tables.length,
    },
    pages,
  }
}
