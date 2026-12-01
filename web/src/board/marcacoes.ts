import type { Editor, TLShape, TLShapeId } from 'tldraw'
import { MAX_MARCACAO_BYTES, MAX_MARCACOES, type Marcacao } from '../../../shared/board.ts'

const PREFIXO_LOUSA = 'shape:lousa_'
const DEBOUNCE_MS = 400

export interface Caixa {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/** Formas da LousIA → id do elemento da lousa (nó, imagem pela legenda, anotação). Ligações/título/temporárias: null. */
export function elementoDaForma(shapeId: string): string | null {
  const m = /^shape:lousa_(no|nota|leg)_(.+)$/.exec(shapeId)
  return m ? m[2] : null
}

export const ehDaLousa = (shapeId: string) => shapeId.startsWith(PREFIXO_LOUSA)

/** `cobre` = elemento inteiro dentro da marcação; `toca` = cruza a marcação mas não está inteiro dentro. */
export function classificar(marca: Caixa, elementos: readonly { id: string; caixa: Caixa }[]): { cobre: string[]; toca: string[] } {
  const cobre = new Set<string>()
  const toca = new Set<string>()
  for (const { id, caixa } of elementos) {
    const cruza = marca.minX < caixa.maxX && caixa.minX < marca.maxX && marca.minY < caixa.maxY && caixa.minY < marca.maxY
    if (!cruza) continue
    const dentro = caixa.minX >= marca.minX && caixa.maxX <= marca.maxX && caixa.minY >= marca.minY && caixa.maxY <= marca.maxY
    if (dentro) cobre.add(id)
    else toca.add(id)
  }
  for (const id of cobre) toca.delete(id) // imagem + legenda: se uma parte está dentro, conta como coberta
  return { cobre: [...cobre], toca: [...toca] }
}

function tipoDa(shape: TLShape): Marcacao['tipo'] {
  if (shape.type === 'draw' || shape.type === 'highlight') return 'desenho'
  if (shape.type === 'text' || shape.type === 'note') return 'texto'
  if (shape.type === 'geo' || shape.type === 'frame') return 'forma'
  if (shape.type === 'arrow' || shape.type === 'line') return 'seta'
  return 'outro'
}

/** Lê do tldraw as formas do usuário e monta as marcações (com o que cada uma cobre/toca). */
export function coletarMarcacoes(editor: Editor): Marcacao[] {
  const formas = editor.getCurrentPageShapes()
  const elementos = formas.flatMap((s) => {
    const id = elementoDaForma(s.id)
    const b = id ? editor.getShapePageBounds(s.id) : undefined
    return id && b ? [{ id, caixa: b }] : []
  })
  const marcacoes: Marcacao[] = []
  for (const s of formas) {
    if (ehDaLousa(s.id) || marcacoes.length >= MAX_MARCACOES) continue
    const caixa = editor.getShapePageBounds(s.id)
    const registro = JSON.parse(JSON.stringify(s)) as Record<string, unknown>
    if (!caixa || JSON.stringify(registro).length > MAX_MARCACAO_BYTES) continue
    const texto = editor.getShapeUtil(s).getText?.(s)?.trim()
    marcacoes.push({
      id: s.id,
      tipo: tipoDa(s),
      ...(texto ? { texto: texto.slice(0, 500) } : {}),
      ...classificar(caixa, elementos),
      shape: registro,
    })
  }
  return marcacoes
}

/**
 * Observa SÓ o que o usuário muda (source "user") e manda a lista completa de marcações com debounce.
 * Formas recriadas a partir do servidor entram via mergeRemoteChanges (source "remote") e não disparam envio.
 */
export function vigiarMarcacoes(editor: Editor, enviar: (itens: Marcacao[]) => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const pararDeOuvir = editor.store.listen(
    (entry) => {
      const mudou = [...Object.keys(entry.changes.added), ...Object.keys(entry.changes.updated), ...Object.keys(entry.changes.removed)]
      if (!mudou.some((id) => id.startsWith('shape:') && !ehDaLousa(id))) return
      clearTimeout(timer)
      timer = setTimeout(() => enviar(coletarMarcacoes(editor)), DEBOUNCE_MS)
    },
    { source: 'user', scope: 'document' },
  )
  return () => {
    clearTimeout(timer)
    pararDeOuvir()
  }
}

/** Recria (ao recarregar) as marcações que o servidor guardou e ainda não estão na página. */
export function restaurarMarcacoes(editor: Editor, marcacoes: readonly Marcacao[]): void {
  const faltando = marcacoes.filter((m) => !editor.getShape(m.id as TLShapeId))
  if (faltando.length === 0) return
  editor.store.mergeRemoteChanges(() => {
    for (const m of faltando) {
      try {
        editor.store.put([{ ...(m.shape as object), parentId: editor.getCurrentPageId() } as TLShape])
      } catch (err) {
        console.warn('[lousa] não consegui restaurar uma marcação', m.id, err)
      }
    }
  })
}
