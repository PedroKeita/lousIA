import { MAX_NOS, type Cor, type EstiloNota, type Imagem, type TamanhoTexto, type TipoNo, type TipoNoView } from '../../../shared/board.ts'

/** Estado semântico da lousa (sem posições). Imutável: toda operação devolve um novo estado. */
export interface No {
  readonly id: string
  /** Para imagens, é a legenda. */
  readonly rotulo: string
  readonly tipo: TipoNo | TipoNoView
  /** Presente quando o nó é uma imagem (já validada e no cache). */
  readonly imagem?: Imagem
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
}

export const MAX_NOTAS = 20

export type Result<T> = { ok: true; value: T } | { ok: false; error: string }

export const EMPTY_BOARD: BoardState = { aulaId: '0', titulo: null, nos: [], ligacoes: [], notas: [] }

export function limpar(state: BoardState, titulo: string): BoardState {
  return { ...EMPTY_BOARD, aulaId: String(Number(state.aulaId) + 1), titulo }
}

const ligKey = (l: { de: string; para: string }) => `${l.de}->${l.para}`

/** Todos os ids da lousa (nós, imagens e anotações) num único espaço: nenhum id se repete entre tipos. */
export function todosOsIds(state: BoardState): string[] {
  return [...state.nos.map((n) => n.id), ...state.notas.map((n) => n.id)]
}

/** Ids presentes em `depois` que não estavam em `antes` (para as respostas listarem o que foi criado). */
export function idsCriados(antes: BoardState, depois: BoardState): string[] {
  if (antes.aulaId !== depois.aulaId) return todosOsIds(depois)
  const velhos = new Set(todosOsIds(antes))
  return todosOsIds(depois).filter((id) => !velhos.has(id))
}

const idDeAnotacao = (state: BoardState, id: string) => state.notas.some((n) => n.id === id)

/**
 * Acrescenta nós e ligações. Ids de nós repetidos são ignorados.
 * Falha (sem alterar nada) se passar do limite ou se uma ligação citar id inexistente.
 */
export function acrescentarDiagrama(state: BoardState, nos: readonly No[], ligacoes: readonly Ligacao[]): Result<BoardState> {
  const existentes = new Set(state.nos.map((n) => n.id))
  const novos: No[] = []
  for (const n of nos) {
    if (idDeAnotacao(state, n.id)) {
      return { ok: false, error: `O id '${n.id}' já é usado por uma anotação. Escolha outro id para o nó.` }
    }
    if (existentes.has(n.id)) continue
    existentes.add(n.id)
    novos.push(n)
  }

  const total = state.nos.length + novos.length
  if (total > MAX_NOS) {
    return {
      ok: false,
      error:
        `O diagrama já tem ${state.nos.length} nós; esta chamada levaria a ${total} (limite ${MAX_NOS}). ` +
        'Resuma agrupando conceitos em menos nós, ou chame lousa_limpar e divida a explicação em duas partes.',
    }
  }

  for (const l of ligacoes) {
    const faltando = [l.de, l.para].filter((id) => !existentes.has(id))
    if (faltando.length) {
      return {
        ok: false,
        error:
          `Ligação '${l.de}'→'${l.para}': ${faltando.map((id) => `o id '${id}'`).join(' e ')} não existe. ` +
          `Ids existentes: ${[...existentes].join(', ') || '(nenhum)'}. Crie o nó antes (na mesma chamada ou numa anterior).`,
      }
    }
  }

  const vistas = new Set(state.ligacoes.map(ligKey))
  const novasLig = ligacoes.filter((l) => {
    if (l.de === l.para || vistas.has(ligKey(l))) return false
    vistas.add(ligKey(l))
    return true
  })

  return { ok: true, value: { ...state, nos: [...state.nos, ...novos], ligacoes: [...state.ligacoes, ...novasLig] } }
}

/** Acrescenta uma imagem como um nó do diagrama (conta no limite de 12; pode ser ligada por id). */
export function acrescentarImagem(state: BoardState, id: string, legenda: string, imagem: Imagem): Result<BoardState> {
  if (todosOsIds(state).includes(id)) {
    return { ok: false, error: `O id '${id}' já está em uso na lousa. Escolha outro id para a imagem (ex.: '${id}_img').` }
  }
  return acrescentarDiagrama(state, [{ id, rotulo: legenda, tipo: 'imagem', imagem }], [])
}

/** Erro amigável antes de baixar a imagem (evita download inútil). */
export function verificarEspacoParaImagem(state: BoardState, id: string): Result<null> {
  if (todosOsIds(state).includes(id)) return { ok: false, error: `O id '${id}' já está em uso na lousa. Escolha outro id para a imagem.` }
  if (state.nos.length >= MAX_NOS) {
    return { ok: false, error: `O diagrama já tem ${MAX_NOS} nós (limite, imagens contam). Resuma ou chame lousa_limpar e divida a aula.` }
  }
  return { ok: true, value: null }
}

export interface NovaNota {
  readonly id?: string
  readonly texto: string
  readonly estilo: EstiloNota
  readonly tamanho?: TamanhoTexto
  readonly cor?: Cor
}

/** Próximo id livre no formato nota_N. */
function gerarIdNota(state: BoardState): string {
  const usados = new Set(todosOsIds(state))
  let n = state.notas.length + 1
  while (usados.has(`nota_${n}`)) n++
  return `nota_${n}`
}

export function escrever(state: BoardState, nova: NovaNota): Result<BoardState> {
  if (state.notas.length >= MAX_NOTAS) {
    return { ok: false, error: `A coluna de anotações já tem ${MAX_NOTAS} itens. Apague as que não servem mais (lousa_apagar) ou chame lousa_limpar.` }
  }
  if (nova.id && todosOsIds(state).includes(nova.id)) {
    return { ok: false, error: `O id '${nova.id}' já está em uso na lousa. Escolha outro id ou omita para gerar um.` }
  }
  const nota: Nota = {
    id: nova.id ?? gerarIdNota(state),
    texto: nova.texto,
    estilo: nova.estilo,
    tamanho: nova.tamanho ?? 'medio',
    ...(nova.cor ? { cor: nova.cor } : {}),
  }
  return { ok: true, value: { ...state, notas: [...state.notas, nota] } }
}

export interface ResultadoApagar {
  readonly state: BoardState
  readonly apagados: readonly string[]
  readonly inexistentes: readonly string[]
  /** Ligações removidas junto com os nós apagados. */
  readonly ligacoesRemovidas: number
}

/** Apaga elementos pelo id (nós, imagens, anotações). Apagar um nó remove as ligações dele. Nunca falha. */
export function apagar(state: BoardState, ids: readonly string[]): ResultadoApagar {
  const alvo = new Set(ids)
  const existentes = new Set(todosOsIds(state))
  const apagados = [...alvo].filter((id) => existentes.has(id))
  const inexistentes = [...alvo].filter((id) => !existentes.has(id))
  const ligacoes = state.ligacoes.filter((l) => !alvo.has(l.de) && !alvo.has(l.para))
  return {
    state: {
      ...state,
      nos: state.nos.filter((n) => !alvo.has(n.id)),
      notas: state.notas.filter((n) => !alvo.has(n.id)),
      ligacoes,
    },
    apagados,
    inexistentes,
    ligacoesRemovidas: state.ligacoes.length - ligacoes.length,
  }
}
