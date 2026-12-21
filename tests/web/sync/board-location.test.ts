import { describe, expect, it } from 'vitest'
import { boardFromLocation } from '../../../web/src/sync/connection.ts'

describe('which board a page shows (LA-5)', () => {
  it('reads /board/<id> or ?board=<id>; anything else is the main board', () => {
    expect(boardFromLocation({ pathname: '/board/tsk_A1', search: '' })).toBe('tsk_a1')
    expect(boardFromLocation({ pathname: '/', search: '?board=task-2' })).toBe('task-2')
    expect(boardFromLocation({ pathname: '/', search: '' })).toBeNull()
    expect(boardFromLocation({ pathname: '/board/..%2Fx', search: '' })).toBeNull()
  })
})
