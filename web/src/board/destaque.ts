import { b64Vecs, createShapeId, type Editor, type TLShapeId } from 'tldraw'
import type { EstiloDestaque } from '../../../shared/board.ts'

export const DURACAO_MS = 3000
const PISCAR_MS = 250
const MARGEM = 14
/** Traço à mão: dá quase uma volta e meia, com leve variação de raio (não parece um círculo perfeito). */
const VOLTAS_TRACO = 1.15
const PASSOS_TRACO = 48
const TREMOR = 0.04

/**
 * Pontos de um círculo desenhado à mão, em coordenadas locais do traço (centro em (r, r)).
 * Um traço `draw` do tldraw: o mesmo pincel que o usuário usa.
 */
export function pontosCirculoMao(r: number): { x: number; y: number }[] {
  return Array.from({ length: PASSOS_TRACO + 1 }, (_, i) => {
    const t = (i / PASSOS_TRACO) * VOLTAS_TRACO * 2 * Math.PI
    const raioLocal = r * (1 + TREMOR * Math.sin(3 * t))
    return { x: r + raioLocal * Math.cos(t), y: r + raioLocal * Math.sin(t) }
  })
}

/**
 * Círculo temporário, desenhado à mão (tldraw `draw`), num ponto DENTRO do elemento `alvos[0]`
 * (ex.: um estado num mapa). (x, y) e raio são relativos à caixa do elemento (0..1).
 */
export function circularEm(editor: Editor, alvos: TLShapeId[], x: number, y: number, raio: number, duracao = DURACAO_MS): boolean {
  const caixa = alvos.map((id) => editor.getShapePageBounds(id)).find((b) => !!b)
  if (!caixa) return false
  const cx = caixa.minX + x * caixa.w
  const cy = caixa.minY + y * caixa.h
  const r = raio * Math.max(caixa.w, caixa.h)
  const id = tmpId()
  editor.createShape({
    id,
    type: 'draw',
    x: cx - r,
    y: cy - r,
    props: {
      color: 'red',
      size: 'm',
      dash: 'draw',
      fill: 'none',
      isComplete: true,
      isClosed: false,
      isPen: false,
      segments: [{ type: 'free', path: b64Vecs.encodePoints2D(pontosCirculoMao(r)) }],
    },
  })
  setTimeout(() => {
    if (editor.getShape(id)) editor.deleteShapes([id])
  }, duracao)
  return true
}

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
      props: {
        geo: 'ellipse',
        w: maxX - minX + MARGEM * 2,
        h: maxY - minY + MARGEM * 2,
        color: 'red',
        dash: 'draw',
        fill: 'none',
        size: 'm',
      },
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
