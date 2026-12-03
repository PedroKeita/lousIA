import type { BoardView, Comando, Marcacao } from '../../../shared/board.ts'
import { layoutDiagram, ligKey, type Direction } from '../domain/layout/elk.ts'
import { DIAGRAMA_ORIGEM, areas } from '../domain/layout/regions.ts'
import { GAP_TABELAS, posicionarTabelas } from '../domain/layout/tables.ts'
import { EMPTY_BOARD, type BoardState, type Result } from '../domain/board/lesson.ts'
import { apagar } from '../domain/board/editing.ts'
import { definirMarcacoes } from '../domain/board/markups.ts'

export type Listener = (view: BoardView) => void
export type ComandoListener = (comando: Comando) => void

/**
 * Guarda o estado atual (fonte da verdade), recalcula o layout a cada mudança
 * e avisa os ouvintes (WebSocket) com a lousa inteira já posicionada.
 * As operações são enfileiradas: o layout é assíncrono e não pode intercalar.
 */
export class BoardStore {
  private state: BoardState = EMPTY_BOARD
  private view: BoardView
  private direction: Direction = 'RIGHT'
  private queue: Promise<unknown> = Promise.resolve()
  private readonly listeners = new Set<Listener>()
  private readonly comandoListeners = new Set<ComandoListener>()

  constructor() {
    this.view = emptyView(EMPTY_BOARD)
  }

  getState(): BoardState {
    return this.state
  }

  getView(): BoardView {
    return this.view
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** Comandos efêmeros (câmera, destaque): não mudam o estado nem o snapshot. */
  onComando(listener: ComandoListener): () => void {
    this.comandoListeners.add(listener)
    return () => this.comandoListeners.delete(listener)
  }

  /** Instância relay: espera o principal confirmar a última publicação. Principal: não há o que esperar. */
  private esperaPublicacao: () => Promise<void> = async () => {}

  definirEsperaPublicacao(fn: () => Promise<void>): void {
    this.esperaPublicacao = fn
  }

  /** Resolve quando as mudanças já feitas chegaram ao servidor principal (a página já mostra). */
  async publicado(): Promise<void> {
    await this.queue
    await this.esperaPublicacao()
  }

  /** Resolve quando as operações já enfileiradas terminarem. */
  async aguardar(): Promise<void> {
    await this.queue
  }

  /** Envia o comando depois das operações já enfileiradas (ex.: zoom num nó recém-criado). */
  async comando(c: Comando): Promise<void> {
    await this.queue
    for (const l of this.comandoListeners) l(c)
  }

  /** Troca o estado inteiro (carregado do disco, ou publicado por um relay). Recalcula o layout e publica. */
  replace(state: BoardState): Promise<Result<BoardState>> {
    return this.apply(() => ({ ok: true, value: state }))
  }

  /** Atualiza só as marcações do usuário; não publica nada se não mudou. */
  async definirMarcacoes(aulaId: string, itens: readonly Marcacao[]): Promise<void> {
    const run = async () => {
      const novo = definirMarcacoes(this.state, aulaId, itens)
      if (novo === this.state) return
      this.state = novo
      this.view = { ...this.view, marcacoes: [...novo.marcacoes] } // layout não muda
      for (const l of this.listeners) l(this.view)
    }
    const next = this.queue.then(run, run)
    this.queue = next.catch(() => undefined)
    return next
  }

  /** Aplica uma operação pura; se der certo, recalcula o layout e publica. */
  apply(op: (s: BoardState) => Result<BoardState>): Promise<Result<BoardState>> {
    const run = async (): Promise<Result<BoardState>> => {
      const result = op(this.state)
      if (!result.ok) return result
      if (result.value.aulaId !== this.state.aulaId) this.direction = 'RIGHT'
      this.state = result.value
      this.view = await this.buildView(this.state)
      for (const l of this.listeners) l(this.view)
      return result
    }
    const next = this.queue.then(run, run)
    this.queue = next.catch(() => undefined)
    return next
  }

  private async buildView(state: BoardState): Promise<BoardView> {
    const layout = await layoutDiagram(state.nos, state.ligacoes, this.direction)
    this.direction = layout.direction
    const byId = new Map(layout.nodes.map((p) => [p.id, p]))
    return {
      aulaId: state.aulaId,
      titulo: state.titulo,
      nos: state.nos.flatMap((n) => {
        const p = byId.get(n.id)
        if (!p) return []
        // posição escolhida pelo Claude vence o layout automático (o tamanho continua o do layout)
        const fixa = state.posicoes[n.id]
        return [{ ...n, x: fixa?.x ?? p.x, y: fixa?.y ?? p.y, w: p.w, h: p.h }]
      }),
      ligacoes: state.ligacoes.map((l) => ({ ...l, bend: layout.bends[ligKey(l)] ?? 0 })),
      notas: state.notas.map((n) => {
        const fixa = state.posicoes[n.id]
        return fixa ? { ...n, x: fixa.x, y: fixa.y } : { ...n }
      }),
      correcoes: [...state.correcoes],
      vocabulario: [...state.vocabulario],
      ocultos: [...state.ocultos],
      ...comTabelas(state, layout.size),
      marcacoes: [...state.marcacoes],
    }
  }
}

/**
 * Tabelas embaixo do diagrama (ou no lugar dele, se não há nós). A área do diagrama cresce para
 * caber as tabelas: assim a coluna de anotações fica sempre à direita delas, sem sobrepor.
 */
function comTabelas(state: BoardState, diagrama: { w: number; h: number }): Pick<BoardView, 'tabelas' | 'areas'> {
  const temNos = diagrama.w > 0
  const origem = { x: DIAGRAMA_ORIGEM.x, y: DIAGRAMA_ORIGEM.y + (temNos ? diagrama.h + GAP_TABELAS : 0) }
  const { tabelas, bloco } = posicionarTabelas(state.tabelas, origem, state.posicoes)
  const tamanho = bloco.h === 0 ? diagrama : { w: Math.max(diagrama.w, bloco.w), h: origem.y - DIAGRAMA_ORIGEM.y + bloco.h }
  return { tabelas, areas: areas(tamanho, state.correcoes.length > 0) }
}

function emptyView(state: BoardState): BoardView {
  return {
    aulaId: state.aulaId,
    titulo: null,
    nos: [],
    ligacoes: [],
    notas: [],
    correcoes: [],
    vocabulario: [],
    ocultos: [],
    areas: areas({ w: 0, h: 0 }, false),
    marcacoes: [],
    tabelas: [],
  }
}

/**
 * O usuário apagou elementos à mão na página: tira do estado (senão o próximo snapshot os recria).
 * Mensagem de outra aula (página atrasada) é ignorada; ids que não existem são ignorados.
 */
export async function apagarPeloUsuario(store: BoardStore, aulaId: string, ids: readonly string[]): Promise<void> {
  await store.apply((s) => (s.aulaId === aulaId ? { ok: true, value: apagar(s, ids).state } : { ok: false, error: 'aula diferente' }))
}
