import { describe, expect, it, vi } from 'vitest'
import { BoardCamera, PAUSA_MS } from '../../../web/src/interaction/camera.ts'
import type { BoardView } from '../../../shared/board.ts'

const box = { x: 0, y: 0, w: 100, h: 100 }
const board: BoardView = {
  aulaId: '1',
  titulo: 'T',
  nos: [],
  ligacoes: [],
  notas: [],
  areas: { titulo: box, diagrama: box, notas: box },
  marcacoes: [],
  correcoes: [],
  vocabulario: [],
  ocultos: [],
  tabelas: [],
}

function setup() {
  let agora = 1_000
  const editor = {
    zoomToBounds: vi.fn(),
    getCurrentPageBounds: () => undefined,
    getShapePageBounds: (id: string) => (id === 'shape:a' ? { x: 0, y: 0, w: 10, h: 10, minX: 0, minY: 0, maxX: 10, maxY: 10 } : undefined),
  }
  const camera = new BoardCamera(editor as never, () => agora)
  return { editor, camera, avancar: (ms: number) => (agora += ms) }
}

describe('BoardCamera', () => {
  it('enquadra a cada snapshot', () => {
    const { editor, camera } = setup()
    camera.aposSnapshot(board, true)
    camera.aposSnapshot(board, true)
    expect(editor.zoomToBounds).toHaveBeenCalledTimes(2)
  })

  it('pausa 15 s quando o usuário mexe, e volta depois', () => {
    const { editor, camera, avancar } = setup()
    camera.pausar()
    camera.aposSnapshot(board, true)
    expect(editor.zoomToBounds).not.toHaveBeenCalled()
    avancar(PAUSA_MS + 1)
    camera.aposSnapshot(board, true)
    expect(editor.zoomToBounds).toHaveBeenCalledTimes(1)
  })

  it('"tudo" cancela a pausa e enquadra na hora', () => {
    const { editor, camera } = setup()
    camera.aposSnapshot(board, true)
    camera.pausar()
    expect(camera.irPara('tudo', [])).toBe(true)
    expect(camera.pausado).toBe(false)
    expect(editor.zoomToBounds).toHaveBeenCalledTimes(2)
  })

  it('zoom num elemento aproxima e pausa o auto-enquadramento', () => {
    const { editor, camera } = setup()
    expect(camera.irPara('a', ['shape:a' as never])).toBe(true)
    expect(editor.zoomToBounds).toHaveBeenCalledTimes(1)
    expect(camera.pausado).toBe(true)
  })

  it('elemento sem forma na página devolve false', () => {
    const { camera } = setup()
    expect(camera.irPara('x', [])).toBe(false)
  })
})
