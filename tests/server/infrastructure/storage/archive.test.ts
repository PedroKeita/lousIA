import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtemp, rm, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Persistencia } from '../../../../server/src/infrastructure/storage/persistence.ts'
import { EMPTY_BOARD, type BoardState } from '../../../../server/src/domain/board/lesson.ts'

const aula = (aulaId: string, titulo: string): BoardState => ({ ...EMPTY_BOARD, aulaId, titulo })

describe('histórico de aulas arquivadas', () => {
  let pasta: string
  let p: Persistencia

  beforeEach(async () => {
    pasta = await mkdtemp(join(tmpdir(), 'lousa-hist-'))
    p = new Persistencia(pasta, 0, () => new Date(2026, 11, 1, 10, 0, 0))
    await p.arquivar(aula('1', 'Fotossíntese'))
    await p.arquivar(aula('2', 'Revolução Russa'))
  })
  afterEach(() => rm(pasta, { recursive: true, force: true }))

  it('lista as aulas arquivadas com título e nome do arquivo', async () => {
    const itens = await p.listarHistorico()
    expect(itens.map((i) => i.titulo).sort()).toEqual(['Fotossíntese', 'Revolução Russa'])
    expect(itens.every((i) => i.nome.endsWith('.json'))).toBe(true)
  })

  it('apaga uma aula arquivada pelo nome e não toca nas outras', async () => {
    const [primeira] = await p.listarHistorico()
    expect(await p.apagarHistorico(primeira.nome)).toBe(true)
    expect(await p.listarHistorico()).toHaveLength(1)
    expect(await p.apagarHistorico(primeira.nome)).toBe(false)
  })

  it('apaga tudo o que está arquivado', async () => {
    expect(await p.apagarTodoHistorico()).toBe(2)
    expect(await p.listarHistorico()).toEqual([])
    expect(await readdir(join(pasta, 'historico'))).toEqual([])
  })

  it('recusa nome com caminho: nunca apaga fora da pasta do histórico', async () => {
    expect(await p.apagarHistorico('../lousa.json')).toBe(false)
    expect(await p.apagarHistorico(String.raw`..\lousa.json`)).toBe(false)
    expect(await p.apagarHistorico('sub/../../x.json')).toBe(false)
  })
})
