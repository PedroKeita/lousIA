import type { Editor, TLShape, TLShapeId } from 'tldraw'
import { MAX_MARCACAO_BYTES, MAX_MARCACOES, type Marcacao } from '../../../shared/board.ts'

const PREFIXO_LOUSA = 'shape:lousa_'
const DEBOUNCE_MS = 400
/** Até onde um traço "ao lado" ainda aponta para um elemento (unidades da página). */
export const DISTANCIA_PERTO = 120
/** Um traço é um laço fechado se as pontas ficam a menos disso (ou ≤ 25% do tamanho do traço). */
const FECHAMENTO_MIN = 30

export interface Caixa {
  minX: number
  minY: number
  maxX: number
  maxY: number
}
export interface Ponto {
  x: number
  y: number
}
export interface Traco {
  caixa: Caixa
  /** Pontos do traço em coordenadas da página (para laços fechados). */
  pontos?: readonly Ponto[]
}
export interface Classificacao {
  cobre: string[]
  toca: string[]
  perto: string[]
}

/** Formas da LousIA → id do elemento da lousa (nó, imagem pela legenda, anotação). Ligações/título/temporárias: null. */
export function elementoDaForma(shapeId: string): string | null {
  const m = /^shape:lousa_(no|nota|leg|voc|cor|pv|tab)_([a-z0-9_]+)(?:~[a-z0-9]+)?$/.exec(shapeId)
  return m ? m[2] : null
}

export const ehDaLousa = (shapeId: string) => shapeId.startsWith(PREFIXO_LOUSA)

const centro = (c: Caixa): Ponto => ({ x: (c.minX + c.maxX) / 2, y: (c.minY + c.maxY) / 2 })
const cruza = (a: Caixa, b: Caixa) => a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY
const contem = (fora: Caixa, dentro: Caixa) =>
  dentro.minX >= fora.minX && dentro.maxX <= fora.maxX && dentro.minY >= fora.minY && dentro.maxY <= fora.maxY

/** Distância entre duas caixas (0 se encostam). */
function distancia(a: Caixa, b: Caixa): number {
  const dx = Math.max(0, a.minX - b.maxX, b.minX - a.maxX)
  const dy = Math.max(0, a.minY - b.maxY, b.minY - a.maxY)
  return Math.hypot(dx, dy)
}

/** O traço volta perto de onde começou? */
export function ehLacoFechado(pontos: readonly Ponto[] | undefined): boolean {
  if (!pontos || pontos.length < 8) return false
  const a = pontos[0]
  const b = pontos[pontos.length - 1]
  const xs = pontos.map((p) => p.x)
  const ys = pontos.map((p) => p.y)
  const tamanho = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
  return Math.hypot(a.x - b.x, a.y - b.y) <= Math.max(FECHAMENTO_MIN, tamanho * 0.25)
}

/** Ponto dentro do polígono (ray casting). */
export function pontoNoPoligono(p: Ponto, poligono: readonly Ponto[]): boolean {
  let dentro = false
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const a = poligono[i]
    const b = poligono[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) dentro = !dentro
  }
  return dentro
}

/**
 * cobre = elemento inteiro dentro da caixa do traço, OU traço é um laço fechado com o centro do elemento dentro
 *         (vale mesmo se o laço for um pouco menor que o elemento);
 * toca  = traço cruza o elemento sem cobri-lo;
 * perto = se não cobre nem toca nada: o elemento mais próximo até `limite`.
 */
export function classificar(traco: Traco, elementos: readonly { id: string; caixa: Caixa }[], limite = DISTANCIA_PERTO): Classificacao {
  const laco = ehLacoFechado(traco.pontos) ? traco.pontos! : null
  const cobre = new Set<string>()
  const toca = new Set<string>()
  for (const { id, caixa } of elementos) {
    if (contem(traco.caixa, caixa) || (laco && pontoNoPoligono(centro(caixa), laco))) cobre.add(id)
    else if (cruza(traco.caixa, caixa)) toca.add(id)
  }
  for (const id of cobre) toca.delete(id) // imagem + legenda: se uma parte está coberta, conta como coberta
  let perto: string[] = []
  if (cobre.size === 0 && toca.size === 0) {
    const maisProximo = elementos
      .map(({ id, caixa }) => ({ id, d: distancia(traco.caixa, caixa) }))
      .filter((e) => e.d <= limite)
      .sort((a, b) => a.d - b.d)[0]
    if (maisProximo) perto = [maisProximo.id]
  }
  return { cobre: [...cobre], toca: [...toca], perto }
}

function tipoDa(shape: TLShape): Marcacao['tipo'] {
  if (shape.type === 'draw' || shape.type === 'highlight') return 'desenho'
  if (shape.type === 'text' || shape.type === 'note') return 'texto'
  if (shape.type === 'geo' || shape.type === 'frame') return 'forma'
  if (shape.type === 'arrow' || shape.type === 'line') return 'seta'
  return 'outro'
}

/** Pontos do traço em coordenadas da página (geometria do tldraw). */
function pontosDaForma(editor: Editor, shape: TLShape): Ponto[] | undefined {
  try {
    const vertices = editor.getShapeGeometry(shape).vertices
    return editor
      .getShapePageTransform(shape.id)
      .applyToPoints(vertices)
      .map((p) => ({ x: p.x, y: p.y }))
  } catch {
    return undefined
  }
}

function elementosDaLousa(editor: Editor): { id: string; caixa: Caixa }[] {
  return editor.getCurrentPageShapes().flatMap((s) => {
    const id = elementoDaForma(s.id)
    const b = id ? editor.getShapePageBounds(s.id) : undefined
    return id && b ? [{ id, caixa: b }] : []
  })
}

const formasDoUsuario = (editor: Editor) => editor.getCurrentPageShapes().filter((s) => !ehDaLousa(s.id))

/**
 * Lê do tldraw as formas do usuário e monta as marcações.
 * `anteriores` preserva a âncora e o horário de criação: a âncora é fixada no PRIMEIRO momento em que
 * o traço associa algum elemento, e não se perde quando o layout move os elementos depois.
 */
export function coletarMarcacoes(editor: Editor, anteriores: readonly Marcacao[] = [], agora: () => number = Date.now): Marcacao[] {
  const elementos = elementosDaLousa(editor)
  const antes = new Map(anteriores.map((m) => [m.id, m]))
  const marcacoes: Marcacao[] = []
  for (const s of formasDoUsuario(editor)) {
    if (marcacoes.length >= MAX_MARCACOES) break
    const caixa = editor.getShapePageBounds(s.id)
    // o índice (camada) não é guardado: ao restaurar, a marcação vai sempre para a frente
    const { index: _index, ...registro } = JSON.parse(JSON.stringify(s)) as Record<string, unknown>
    if (!caixa || JSON.stringify(registro).length > MAX_MARCACAO_BYTES) continue
    const texto = editor.getShapeUtil(s).getText?.(s)?.trim()
    const c = classificar({ caixa, pontos: pontosDaForma(editor, s) }, elementos)
    const anterior = antes.get(s.id)
    const associados = [...c.cobre, ...c.toca, ...c.perto]
    marcacoes.push({
      id: s.id,
      tipo: tipoDa(s),
      ...(texto ? { texto: texto.slice(0, 500) } : {}),
      ...c,
      ancora: anterior?.ancora.length ? anterior.ancora : associados,
      criadaEm: anterior?.criadaEm || agora(),
      shape: registro,
    })
  }
  return marcacoes
}

/** Mesma classificação/âncora? (ignora o registro da forma). */
export function mesmasMarcacoes(a: readonly Marcacao[], b: readonly Marcacao[]): boolean {
  const resumo = (ms: readonly Marcacao[]) => JSON.stringify(ms.map((m) => [m.id, m.cobre, m.toca, m.perto, m.ancora]))
  return resumo(a) === resumo(b)
}

/**
 * Observa SÓ o que o usuário muda (source "user") e manda a lista completa de marcações com debounce.
 * Formas recriadas a partir do servidor entram via mergeRemoteChanges (source "remote") e não disparam envio.
 */
export function vigiarMarcacoes(editor: Editor, enviar: (itens: Marcacao[]) => void, anteriores: () => readonly Marcacao[]): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const pararDeOuvir = editor.store.listen(
    (entry) => {
      const mudou = [...Object.keys(entry.changes.added), ...Object.keys(entry.changes.updated), ...Object.keys(entry.changes.removed)]
      if (!mudou.some((id) => id.startsWith('shape:') && !ehDaLousa(id))) return
      clearTimeout(timer)
      timer = setTimeout(() => enviar(coletarMarcacoes(editor, anteriores())), DEBOUNCE_MS)
    },
    { source: 'user', scope: 'document' },
  )
  return () => {
    clearTimeout(timer)
    pararDeOuvir()
  }
}

/** Marcações do usuário SEMPRE acima de tudo que a LousIA desenha (sem disparar o observador). */
export function marcacoesNaFrente(editor: Editor): void {
  const ids = formasDoUsuario(editor).map((s) => s.id)
  if (ids.length === 0) return
  editor.store.mergeRemoteChanges(() => editor.bringToFront(ids))
}

/** Recria (ao recarregar) as marcações que o servidor guardou e ainda não estão na página, já na frente. */
export function restaurarMarcacoes(editor: Editor, marcacoes: readonly Marcacao[]): void {
  const faltando = marcacoes.filter((m) => !editor.getShape(m.id as TLShapeId))
  if (faltando.length === 0) return
  editor.store.mergeRemoteChanges(() => {
    for (const m of faltando) {
      try {
        const { typeName: _t, index: _i, ...registro } = m.shape as Record<string, unknown>
        editor.createShapes([{ ...registro, parentId: editor.getCurrentPageId() } as never])
      } catch (err) {
        console.warn('[lousa] não consegui restaurar uma marcação', m.id, err)
      }
    }
  })
}

/**
 * Depois de um snapshot (o layout pode ter movido os elementos): recalcula cobre/toca/perto
 * mantendo a âncora. Devolve a lista nova só se mudou (para a página reenviar ao servidor).
 */
export function reclassificar(editor: Editor, atuais: readonly Marcacao[]): Marcacao[] | null {
  if (atuais.length === 0 && formasDoUsuario(editor).length === 0) return null
  const novas = coletarMarcacoes(editor, atuais)
  return mesmasMarcacoes(novas, atuais) ? null : novas
}
