import type { BoardView } from '../../../../shared/board.ts'
import { LUGARES, type Lugar } from '../board/places.ts'
import type { Posicao, Result } from '../board/lesson.ts'
import { GAP, NOTAS_W } from './regions.ts'

/** Onde colocar o elemento: num lugar da lousa inteira, ou ao lado/abaixo de outro elemento. */
export type Destino = { lugar: Lugar } | { ao_lado_de: string } | { abaixo_de: string }

interface Caixa {
  x: number
  y: number
  w: number
  h: number
}

/** Anotação: altura aproximada pelo texto (o renderer mede de verdade; isto só posiciona). */
const CARACTERES_POR_LINHA = 34
const ALTURA_LINHA = 26
const ALTURA_MIN_NOTA = 40

const alturaNota = (texto: string): number => Math.max(ALTURA_MIN_NOTA, Math.ceil(texto.length / CARACTERES_POR_LINHA) * ALTURA_LINHA)

/** Retângulo da lousa inteira (título + diagrama + anotações). */
export function caixaDaLousa(view: BoardView): Caixa {
  const h = Math.max(view.areas.diagrama.y + view.areas.diagrama.h, view.areas.notas.y + view.areas.notas.h)
  return { x: 0, y: 0, w: view.areas.titulo.w, h }
}

/** Tamanho que o elemento ocupa (nó: do layout; anotação: estimado pelo texto). */
function tamanhoDo(view: BoardView, id: string): Result<{ w: number; h: number }> {
  const no = view.nos.find((n) => n.id === id)
  if (no) return { ok: true, value: { w: no.w, h: no.h } }
  const nota = view.notas.find((n) => n.id === id)
  if (nota) return { ok: true, value: { w: NOTAS_W, h: alturaNota(nota.texto) } }
  const tabela = caixaDaTabela(view, id)
  if (tabela) return { ok: true, value: { w: tabela.w, h: tabela.h } }
  return { ok: false, error: `O id '${id}' não está na lousa.` }
}

/** Tabela: a grade (sem o título); a posição dela já vem calculada na view. */
function caixaDaTabela(view: BoardView, id: string): Caixa | null {
  const t = view.tabelas.find((x) => x.id === id)
  if (!t) return null
  return { x: t.x, y: t.y, w: t.larguras.reduce((a, b) => a + b, 0), h: t.alturas.reduce((a, b) => a + b, 0) }
}

/**
 * Caixa conhecida de um alvo. Nós e anotações já posicionadas à mão têm caixa; anotações do
 * empilhamento automático não (a página decide a posição delas), então pedem um lugar antes.
 */
function caixaDoAlvo(view: BoardView, id: string): Result<Caixa> {
  const no = view.nos.find((n) => n.id === id)
  if (no) return { ok: true, value: { x: no.x, y: no.y, w: no.w, h: no.h } }
  const nota = view.notas.find((n) => n.id === id)
  if (nota && nota.x !== undefined && nota.y !== undefined) {
    const { w, h } = { w: NOTAS_W, h: alturaNota(nota.texto) }
    return { ok: true, value: { x: nota.x, y: nota.y, w, h } }
  }
  if (nota)
    return {
      ok: false,
      error: `A anotação '${id}' ainda está no empilhamento automático. Mova-a primeiro com lugar, e depois use ela como referência.`,
    }
  const tabela = caixaDaTabela(view, id)
  if (tabela) return { ok: true, value: tabela }
  return { ok: false, error: `O alvo '${id}' não está na lousa.` }
}

/** Calcula a posição (canto superior esquerdo, em coordenadas da página) do elemento para o destino. */
export function resolverPosicao(view: BoardView, id: string, destino: Destino): Result<Posicao> {
  const tamanho = tamanhoDo(view, id)
  if (!tamanho.ok) return tamanho
  const { w, h } = tamanho.value
  if ('lugar' in destino) {
    const caixa = caixaDaLousa(view)
    const p = LUGARES[destino.lugar]
    return { ok: true, value: { x: Math.round(caixa.x + p.x * caixa.w - w / 2), y: Math.round(caixa.y + p.y * caixa.h - h / 2) } }
  }
  const alvoId = 'ao_lado_de' in destino ? destino.ao_lado_de : destino.abaixo_de
  if (alvoId === id) return { ok: false, error: 'Um elemento não pode ficar em relação a ele mesmo.' }
  const alvo = caixaDoAlvo(view, alvoId)
  if (!alvo.ok) return alvo
  const t = alvo.value
  if ('ao_lado_de' in destino) return { ok: true, value: { x: t.x + t.w + GAP, y: t.y } }
  return { ok: true, value: { x: t.x, y: t.y + t.h + GAP } }
}
