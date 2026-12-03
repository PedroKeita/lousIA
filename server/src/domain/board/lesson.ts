import type {
  Cor,
  Correcao,
  EstiloNota,
  Imagem,
  Marcacao,
  Tabela,
  TamanhoTexto,
  TipoNo,
  TipoNoView,
  Vocabulario,
} from '../../../../shared/board.ts'

/** Estado semântico da lousa (sem posições). Imutável: toda operação devolve um novo estado. */
export interface No {
  readonly id: string
  /** Para imagens, é a legenda. */
  readonly rotulo: string
  readonly tipo: TipoNo | TipoNoView
  /** Presente quando o nó é uma imagem (já validada e no cache). */
  readonly imagem?: Imagem
  /** Cor escolhida com lousa_editar (senão, a cor do tipo). */
  readonly cor?: Cor
}
export interface Ligacao {
  readonly de: string
  readonly para: string
  readonly rotulo?: string
}
export interface Nota {
  readonly id: string
  readonly texto: string
  readonly estilo: EstiloNota
  readonly tamanho: TamanhoTexto
  readonly cor?: Cor
}
export interface BoardState {
  readonly aulaId: string
  readonly titulo: string | null
  readonly nos: readonly No[]
  readonly ligacoes: readonly Ligacao[]
  readonly notas: readonly Nota[]
  /** Modo idiomas: frases corrigidas e vocabulário da aula (vão para os flashcards). */
  readonly correcoes: readonly Correcao[]
  readonly vocabulario: readonly Vocabulario[]
  /** Modo prova: ids escondidos (o layout continua igual; a página mostra "?"). */
  readonly ocultos: readonly string[]
  /** O que o usuário desenhou à mão (fora do layout automático). */
  readonly marcacoes: readonly Marcacao[]
  /** Posições que o Claude escolheu (lousa_editar com lugar/ao_lado_de/abaixo_de), em coordenadas da página. Fixas: o layout automático não as move. */
  readonly posicoes: Readonly<Record<string, Posicao>>
  /** Tabelas de verdade (grade), ex.: comparações. */
  readonly tabelas: readonly Tabela[]
}

export interface Posicao {
  readonly x: number
  readonly y: number
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string }

export const EMPTY_BOARD: BoardState = {
  aulaId: '0',
  titulo: null,
  nos: [],
  ligacoes: [],
  notas: [],
  correcoes: [],
  vocabulario: [],
  ocultos: [],
  marcacoes: [],
  posicoes: {},
  tabelas: [],
}

export function limpar(state: BoardState, titulo: string): BoardState {
  return { ...EMPTY_BOARD, aulaId: String(Number(state.aulaId) + 1), titulo }
}

/** Todos os ids da lousa (nós, imagens e anotações) num único espaço: nenhum id se repete entre tipos. */
export function todosOsIds(state: BoardState): string[] {
  return [
    ...state.nos.map((n) => n.id),
    ...state.notas.map((n) => n.id),
    ...state.correcoes.map((c) => c.id),
    ...state.vocabulario.map((v) => v.id),
    ...state.tabelas.map((t) => t.id),
  ]
}

/** Ids presentes em `depois` que não estavam em `antes` (para as respostas listarem o que foi criado). */
export function idsCriados(antes: BoardState, depois: BoardState): string[] {
  if (antes.aulaId !== depois.aulaId) return todosOsIds(depois)
  const velhos = new Set(todosOsIds(antes))
  return todosOsIds(depois).filter((id) => !velhos.has(id))
}

/** Próximo id livre no formato <prefixo>_N. */
export function gerarId(state: BoardState, prefixo: string, n: number): string {
  const usados = new Set(todosOsIds(state))
  while (usados.has(`${prefixo}_${n}`)) n++
  return `${prefixo}_${n}`
}

export function idLivre(state: BoardState, id: string | undefined): Result<null> {
  if (id && todosOsIds(state).includes(id))
    return { ok: false, error: `O id '${id}' já está em uso na lousa. Escolha outro id ou omita para gerar um.` }
  return { ok: true, value: null }
}
