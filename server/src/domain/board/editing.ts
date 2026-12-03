import { TAMANHOS_TEXTO, type Cor, type TamanhoTexto } from '../../../../shared/board.ts'
import { todosOsIds, type BoardState, type No, type Nota, type Posicao, type Result } from './lesson.ts'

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
function posicionar(state: BoardState, id: string, posicao: Posicao | null): BoardState {
  if (posicao === null) {
    const { [id]: _removida, ...restantes } = state.posicoes
    return { ...state, posicoes: restantes }
  }
  return { ...state, posicoes: { ...state.posicoes, [id]: { x: posicao.x, y: posicao.y } } }
}

/** Um degrau acima ou abaixo, sem passar das pontas da escala de tamanhos. */
function degrauDeTamanho(atual: TamanhoTexto, ajuste: 'aumentar' | 'diminuir'): TamanhoTexto {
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
