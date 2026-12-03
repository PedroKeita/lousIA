import { MAX_NOS, type Imagem } from '../../../../shared/board.ts'
import { todosOsIds, type BoardState, type Ligacao, type No, type Result } from './lesson.ts'

const ligKey = (l: { de: string; para: string }) => `${l.de}->${l.para}`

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
