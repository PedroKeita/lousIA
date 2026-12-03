import {
  MAX_NOS,
  MAX_TABELAS,
  TAMANHOS_TEXTO,
  type Cor,
  type Tabela,
  type Correcao,
  type Marcacao,
  type Vocabulario,
  type EstiloNota,
  type Imagem,
  type TamanhoTexto,
  type TipoNo,
  type TipoNoView,
} from '../../../shared/board.ts'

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

export const MAX_NOTAS = 20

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

const ligKey = (l: { de: string; para: string }) => `${l.de}->${l.para}`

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
    return {
      ok: false,
      error: `A coluna de anotações já tem ${MAX_NOTAS} itens. Apague as que não servem mais (lousa_apagar) ou chame lousa_limpar.`,
    }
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
      correcoes: state.correcoes.filter((c) => !alvo.has(c.id)),
      vocabulario: state.vocabulario.filter((v) => !alvo.has(v.id)),
      tabelas: state.tabelas.filter((t) => !alvo.has(t.id)),
      ocultos: state.ocultos.filter((id) => !alvo.has(id)),
      ligacoes,
      posicoes: Object.fromEntries(Object.entries(state.posicoes).filter(([id]) => !alvo.has(id))),
    },
    apagados,
    inexistentes,
    ligacoesRemovidas: state.ligacoes.length - ligacoes.length,
  }
}

export interface Edicao {
  readonly texto?: string
  readonly tamanho?: TamanhoTexto
  readonly cor?: Cor
  /** Anotação: sobe ou desce um degrau de tamanho (pequeno → medio → grande → titulo). */
  readonly ajuste?: 'aumentar' | 'diminuir'
  /** Nova posição (já resolvida em coordenadas da página); null = volta ao layout automático. */
  readonly posicao?: Posicao | null
}

/** Define ou limpa (null) a posição fixa de um elemento. Função pura. */
export function posicionar(state: BoardState, id: string, posicao: Posicao | null): BoardState {
  if (posicao === null) {
    const { [id]: _removida, ...restantes } = state.posicoes
    return { ...state, posicoes: restantes }
  }
  return { ...state, posicoes: { ...state.posicoes, [id]: { x: posicao.x, y: posicao.y } } }
}

/** Um degrau acima ou abaixo, sem passar das pontas da escala de tamanhos. */
export function degrauDeTamanho(atual: TamanhoTexto, ajuste: 'aumentar' | 'diminuir'): TamanhoTexto {
  const i = TAMANHOS_TEXTO.indexOf(atual)
  const j = ajuste === 'aumentar' ? i + 1 : i - 1
  return TAMANHOS_TEXTO[Math.min(TAMANHOS_TEXTO.length - 1, Math.max(0, j))]
}

export interface ResultadoEditar {
  readonly state: BoardState
  readonly alterado: 'no' | 'imagem' | 'nota'
  readonly avisos: readonly string[]
}

const ROTULO_MAX = 40
const LEGENDA_MAX = 80
const palavras = (s: string) => s.trim().split(/\s+/).length

/** Edita um elemento existente sem apagar nada. Falha se o id não existir ou o texto não couber. */
/** Edita um elemento (conteúdo e/ou posição). Falha se o id não existir ou o texto não couber. */
export function editar(state: BoardState, id: string, ed: Edicao): Result<ResultadoEditar> {
  if (ed.posicao === undefined) return editarConteudo(state, id, ed)
  if (!todosOsIds(state).includes(id)) return idInexistente(state, id)
  const soPosicao = ed.texto === undefined && ed.tamanho === undefined && ed.cor === undefined && ed.ajuste === undefined
  if (soPosicao) return { ok: true, value: { state: posicionar(state, id, ed.posicao), alterado: tipoDoElemento(state, id), avisos: [] } }
  const r = editarConteudo(state, id, ed)
  if (!r.ok) return r
  return { ok: true, value: { ...r.value, state: posicionar(r.value.state, id, ed.posicao) } }
}

const tipoDoElemento = (state: BoardState, id: string): ResultadoEditar['alterado'] => {
  const no = state.nos.find((n) => n.id === id)
  if (no) return no.imagem ? 'imagem' : 'no'
  return 'nota'
}

const idInexistente = (state: BoardState, id: string): Result<ResultadoEditar> => ({
  ok: false,
  error: `O id '${id}' não está na lousa. Ids existentes: ${todosOsIds(state).join(', ') || '(nenhum)'}.`,
})

function editarConteudo(state: BoardState, id: string, ed: Edicao): Result<ResultadoEditar> {
  if (ed.texto === undefined && ed.tamanho === undefined && ed.cor === undefined && ed.ajuste === undefined) {
    return { ok: false, error: 'Informe ao menos um de: texto, tamanho, cor, ajuste (aumentar/diminuir).' }
  }
  const no = state.nos.find((n) => n.id === id)
  if (no) return editarNo(state, no, ed)
  const nota = state.notas.find((n) => n.id === id)
  if (nota) {
    const tamanho = ed.tamanho ?? (ed.ajuste ? degrauDeTamanho(nota.tamanho, ed.ajuste) : undefined)
    const nova: Nota = {
      ...nota,
      ...(ed.texto !== undefined ? { texto: ed.texto } : {}),
      ...(tamanho ? { tamanho } : {}),
      ...(ed.cor ? { cor: ed.cor } : {}),
    }
    return {
      ok: true,
      value: { state: { ...state, notas: state.notas.map((n) => (n.id === id ? nova : n)) }, alterado: 'nota', avisos: [] },
    }
  }
  return { ok: false, error: `O id '${id}' não está na lousa. Ids existentes: ${todosOsIds(state).join(', ') || '(nenhum)'}.` }
}

function editarNo(state: BoardState, no: No, ed: Edicao): Result<ResultadoEditar> {
  const imagem = !!no.imagem
  const avisos: string[] = []
  if (ed.tamanho || ed.ajuste)
    avisos.push(imagem ? 'O tamanho de imagens é fixo; tamanho ignorado.' : 'Nós têm tamanho automático; tamanho ignorado.')
  if (imagem && ed.cor) avisos.push('Imagens não têm cor; cor ignorada.')
  if (ed.texto !== undefined) {
    const max = imagem ? LEGENDA_MAX : ROTULO_MAX
    if (ed.texto.length > max)
      return { ok: false, error: `Texto longo demais para ${imagem ? 'a legenda' : 'o rótulo do nó'} (máx. ${max} caracteres).` }
    if (!imagem && palavras(ed.texto) > 4) return { ok: false, error: 'Rótulo de nó com no máximo 4 palavras.' }
  }
  const novo: No = { ...no, ...(ed.texto !== undefined ? { rotulo: ed.texto } : {}), ...(ed.cor && !imagem ? { cor: ed.cor } : {}) }
  return {
    ok: true,
    value: { state: { ...state, nos: state.nos.map((n) => (n.id === no.id ? novo : n)) }, alterado: imagem ? 'imagem' : 'no', avisos },
  }
}

/**
 * Troca as marcações do usuário (a página manda a lista completa).
 * Ignora mensagens de outra aula. Devolve o MESMO estado se nada mudou (evita loops e gravações inúteis).
 * NÃO descarta ids que esta instância ainda não conhece: com várias instâncias (relay), o elemento pode
 * ter acabado de ser criado em outra; o resumo (lousa_ler) é quem lida com ids que não existem mais.
 */
export function definirMarcacoes(state: BoardState, aulaId: string, itens: readonly Marcacao[]): BoardState {
  if (aulaId !== state.aulaId) return state
  if (JSON.stringify(itens) === JSON.stringify(state.marcacoes)) return state
  return { ...state, marcacoes: [...itens] }
}

export const MAX_CORRECOES = 30
export const MAX_VOCABULARIO = 30

/** Próximo id livre no formato <prefixo>_N. */
function gerarId(state: BoardState, prefixo: string, n: number): string {
  const usados = new Set(todosOsIds(state))
  while (usados.has(`${prefixo}_${n}`)) n++
  return `${prefixo}_${n}`
}

function idLivre(state: BoardState, id: string | undefined): Result<null> {
  if (id && todosOsIds(state).includes(id))
    return { ok: false, error: `O id '${id}' já está em uso na lousa. Escolha outro id ou omita para gerar um.` }
  return { ok: true, value: null }
}

export function corrigir(state: BoardState, nova: Omit<Correcao, 'id'> & { id?: string }): Result<BoardState> {
  if (state.correcoes.length >= MAX_CORRECOES) {
    return { ok: false, error: `Já há ${MAX_CORRECOES} correções nesta aula. Apague as antigas (lousa_apagar) ou comece outra aula.` }
  }
  const livre = idLivre(state, nova.id)
  if (!livre.ok) return livre
  if (nova.errado.trim() === nova.certo.trim()) return { ok: false, error: 'O "errado" e o "certo" são iguais: não há o que corrigir.' }
  const c: Correcao = { ...nova, id: nova.id ?? gerarId(state, 'correcao', state.correcoes.length + 1) }
  return { ok: true, value: { ...state, correcoes: [...state.correcoes, c] } }
}

export function acrescentarVocabulario(state: BoardState, novo: Omit<Vocabulario, 'id'> & { id?: string }): Result<BoardState> {
  if (state.vocabulario.length >= MAX_VOCABULARIO) {
    return { ok: false, error: `Já há ${MAX_VOCABULARIO} palavras nesta aula. Apague algumas (lousa_apagar) ou comece outra aula.` }
  }
  const livre = idLivre(state, novo.id)
  if (!livre.ok) return livre
  const repetida = state.vocabulario.find((v) => v.idioma === novo.idioma && v.palavra.toLowerCase() === novo.palavra.toLowerCase())
  if (repetida) return { ok: false, error: `A palavra "${novo.palavra}" já está na lousa (id '${repetida.id}').` }
  const v: Vocabulario = { ...novo, id: novo.id ?? gerarId(state, 'vocab', state.vocabulario.length + 1) }
  return { ok: true, value: { ...state, vocabulario: [...state.vocabulario, v] } }
}

export interface ResultadoProva {
  readonly state: BoardState
  readonly alterados: readonly string[]
  readonly inexistentes: readonly string[]
}

/** Modo prova: esconde elementos (nós, imagens, anotações, correções, vocabulário). Nunca falha. */
export function esconder(state: BoardState, ids: readonly string[]): ResultadoProva {
  const existentes = new Set(todosOsIds(state))
  const ocultos = new Set(state.ocultos)
  const alterados = [...new Set(ids)].filter((id) => existentes.has(id) && !ocultos.has(id))
  const inexistentes = [...new Set(ids)].filter((id) => !existentes.has(id))
  return { state: { ...state, ocultos: [...state.ocultos, ...alterados] }, alterados, inexistentes }
}

/** Revela elementos escondidos (ou todos). */
export function revelar(state: BoardState, ids: readonly string[] | 'tudo'): ResultadoProva {
  if (ids === 'tudo') return { state: { ...state, ocultos: [] }, alterados: [...state.ocultos], inexistentes: [] }
  const alvo = new Set(ids)
  const existentes = new Set(todosOsIds(state))
  return {
    state: { ...state, ocultos: state.ocultos.filter((id) => !alvo.has(id)) },
    alterados: state.ocultos.filter((id) => alvo.has(id)),
    inexistentes: [...alvo].filter((id) => !existentes.has(id)),
  }
}

/**
 * Cria a tabela, ou substitui a que tem o mesmo id (assim dá para acrescentar uma linha reenviando a tabela).
 * Linhas mais curtas que o cabeçalho ganham células vazias; mais longas são recusadas.
 */
export function definirTabela(state: BoardState, tabela: Tabela): Result<BoardState> {
  const existente = state.tabelas.find((t) => t.id === tabela.id)
  if (!existente && todosOsIds(state).includes(tabela.id)) {
    return { ok: false, error: `O id '${tabela.id}' já está em uso por outro elemento. Escolha outro id para a tabela.` }
  }
  if (!existente && state.tabelas.length >= MAX_TABELAS) {
    return { ok: false, error: `Já há ${MAX_TABELAS} tabelas nesta aula. Apague uma (lousa_apagar) ou reaproveite o id de uma delas.` }
  }
  const n = tabela.colunas.length
  const longa = tabela.linhas.findIndex((l) => l.length > n)
  if (longa >= 0)
    return { ok: false, error: `A linha ${longa + 1} tem ${tabela.linhas[longa].length} células, mas o cabeçalho tem ${n} colunas.` }
  const linhas = tabela.linhas.map((l) => [...l, ...Array<string>(n - l.length).fill('')])
  const nova: Tabela = { ...tabela, colunas: [...tabela.colunas], linhas }
  const tabelas = existente ? state.tabelas.map((t) => (t.id === tabela.id ? nova : t)) : [...state.tabelas, nova]
  return { ok: true, value: { ...state, tabelas } }
}
