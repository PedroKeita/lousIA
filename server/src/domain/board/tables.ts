import { MAX_TABELAS, type Tabela } from '../../../../shared/board.ts'
import { todosOsIds, type BoardState, type Result } from './lesson.ts'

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
