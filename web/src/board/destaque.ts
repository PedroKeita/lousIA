import { createShapeId, type Editor, type TLShapeId } from 'tldraw'
import type { EstiloDestaque } from '../../../shared/board.ts'

export const DURACAO_MS = 3000
const PISCAR_MS = 250
const MARGEM = 14

let contador = 0
const tmpId = () => createShapeId(`lousa_tmp_${Date.now()}_${contador++}`)

/**
 * Destaque temporário (~3 s) desenhado só na página: não muda o estado da lousa.
 * Formas temporárias usam o prefixo `lousa_tmp_` (nunca viram marcações do usuário).
 */
export function destacar(editor: Editor, alvos: TLShapeId[], estilo: EstiloDestaque, duracao = DURACAO_MS): boolean {
  const bounds = alvos.map((id) => editor.getShapePageBounds(id)).filter((b) => !!b)
  if (bounds.length === 0) return false
  const minX = Math.min(...bounds.map((b) => b.minX)) - MARGEM
  const minY = Math.min(...bounds.map((b) => b.minY)) - MARGEM
  const maxX = Math.max(...bounds.map((b) => b.maxX)) + MARGEM
  const maxY = Math.max(...bounds.map((b) => b.maxY)) + MARGEM

  if (estilo === 'piscar') {
    piscar(editor, alvos, duracao)
    return true
  }

  const id = tmpId()
  if (estilo === 'circular') {
    editor.createShape({
      id,
      type: 'geo',
      x: minX - MARGEM,
      y: minY - MARGEM,
      props: { geo: 'ellipse', w: maxX - minX + MARGEM * 2, h: maxY - minY + MARGEM * 2, color: 'red', dash: 'draw', fill: 'none', size: 'm' },
    })
  } else {
    editor.createShape({
      id,
      type: 'line',
      x: minX,
      y: maxY,
      props: {
        color: 'red',
        dash: 'draw',
        size: 'l',
        points: {
          a1: { id: 'a1', index: 'a1' as never, x: 0, y: 0 },
          a2: { id: 'a2', index: 'a2' as never, x: maxX - minX, y: 0 },
        },
      },
    })
  }
  setTimeout(() => {
    if (editor.getShape(id)) editor.deleteShapes([id])
  }, duracao)
  return true
}

function piscar(editor: Editor, alvos: TLShapeId[], duracao: number): void {
  let visivel = true
  const timer = setInterval(() => {
    visivel = !visivel
    const existentes = alvos.filter((id) => editor.getShape(id))
    editor.updateShapes(existentes.map((id) => ({ id, type: editor.getShape(id)!.type, opacity: visivel ? 1 : 0.15 })))
  }, PISCAR_MS)
  setTimeout(() => {
    clearInterval(timer)
    const existentes = alvos.filter((id) => editor.getShape(id))
    editor.updateShapes(existentes.map((id) => ({ id, type: editor.getShape(id)!.type, opacity: 1 })))
  }, duracao)
}
