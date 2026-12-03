import { describe, expect, it } from 'vitest'
import { EMPTY_BOARD } from '../../../../server/src/domain/board/lesson.ts'
import { VERSION, health } from '../../../../server/src/interfaces/http/health.ts'
import pkg from '../../../../package.json' with { type: 'json' }

describe('health', () => {
  it('reports version, uptime, lesson and open pages', () => {
    const state = { ...EMPTY_BOARD, title: 'Fotossíntese', nodes: [{ id: 'a', label: 'a', kind: 'concept' as const }] }
    expect(health(state, 1_000, 6_400, 2)).toEqual({
      ok: true,
      name: 'lousia',
      version: pkg.version,
      uptimeS: 5,
      lesson: { id: state.lessonId, title: 'Fotossíntese', elements: 1 },
      pages: 2,
    })
    expect(VERSION).toBe(pkg.version)
  })
})
