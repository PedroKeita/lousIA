import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { Persistencia, slug } from '../../../../server/src/infrastructure/storage/persistence.ts'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { EMPTY_BOARD, limpar, type BoardState } from '../../../../server/src/domain/board/lesson.ts'
import { acrescentarDiagrama } from '../../../../server/src/domain/board/diagram.ts'
import { escrever } from '../../../../server/src/domain/board/notes.ts'
import { registerTools } from '../../../../server/src/interfaces/mcp/tools.ts'

const ok = (r: { ok: boolean; value?: BoardState; error?: string }): BoardState => {
  if (!r.ok) throw new Error(r.error)
  return r.value!
}

const aula = (): BoardState =>
  ok(
    escrever(
      ok(acrescentarDiagrama(limpar(EMPTY_BOARD, 'Sistema Solar'), [{ id: 'sol', rotulo: 'Sol', tipo: 'conceito', cor: 'yellow' }], [])),
      {
        id: 'dica',
        texto: 'O Sol é uma estrela',
        estilo: 'lista',
        tamanho: 'grande',
        cor: 'orange',
      },
    ),
  )

describe('Persistencia', () => {
  let pasta: string
  beforeEach(async () => {
    pasta = await mkdtemp(join(tmpdir(), 'lousa-dados-'))
  })
  afterEach(() => rm(pasta, { recursive: true, force: true }))

  it('sem arquivo: carregar devolve null', async () => {
    expect(await new Persistencia(pasta, 0).carregar()).toBeNull()
  })

  it('salva (com debounce: várias mudanças, uma escrita) e carrega igual', async () => {
    const p = new Persistencia(pasta, 20)
    p.salvar(EMPTY_BOARD)
    p.salvar(aula())
    await p.flush()
    const json = JSON.parse(await readFile(p.arquivo, 'utf8'))
    expect(json.versao).toBe(1)
    expect(await new Persistencia(pasta, 0).carregar()).toEqual(aula())
  })

  it('arquivo corrompido: começa vazia e guarda o original como .bad', async () => {
    const p = new Persistencia(pasta, 0)
    await writeFile(p.arquivo, '{ isso não é json', 'utf8')
    expect(await p.carregar()).toBeNull()
    expect(await readdir(pasta)).toContain('lousa.json.bad')
  })

  it('arquivo com formato errado também é recusado', async () => {
    const p = new Persistencia(pasta, 0)
    await writeFile(p.arquivo, JSON.stringify({ versao: 1, salvoEm: 'x', estado: { aulaId: 1, nos: 'x' } }), 'utf8')
    expect(await p.carregar()).toBeNull()
  })

  it('arquiva com data e título; aula vazia não é arquivada', async () => {
    const p = new Persistencia(pasta, 0, () => new Date(2026, 11, 1, 15, 30, 5))
    expect(await p.arquivar(EMPTY_BOARD)).toBeNull()
    const arquivo = await p.arquivar(aula())
    expect(arquivo).toMatch(/historico[\\/]2026-12-01_153005_sistema-solar\.json$/)
    expect(JSON.parse(await readFile(arquivo!, 'utf8')).estado.titulo).toBe('Sistema Solar')
  })

  it('correções e vocabulário são salvos e voltam ao carregar', async () => {
    const p = new Persistencia(pasta, 0)
    const estado: BoardState = {
      ...aula(),
      correcoes: [{ id: 'c1', errado: 'I have 20 years', certo: 'I am 20 years old', idioma: 'en' }],
      vocabulario: [{ id: 'v1', palavra: 'however', traducao: 'porém', exemplo: 'However, …', idioma: 'en' }],
    }
    p.salvar(estado)
    await p.flush()
    expect(await new Persistencia(pasta, 0).carregar()).toEqual(estado)
  })

  it('slug remove acentos e símbolos', () => {
    expect(slug('Como funciona uma API REST?')).toBe('como-funciona-uma-api-rest')
    expect(slug('Ação & Reação!')).toBe('acao-reacao')
    expect(slug('!!!')).toBe('sem-titulo')
  })

  it('salva, "reinicia" o servidor e carrega a mesma lousa (via ferramentas MCP)', async () => {
    const montar = async () => {
      const store = new BoardStore()
      const persistencia = new Persistencia(pasta, 0)
      const salvo = await persistencia.carregar()
      if (salvo) await store.replace(salvo)
      store.subscribe(() => persistencia.salvar(store.getState()))
      const server = new McpServer({ name: 't', version: '0' })
      registerTools(
        server,
        store,
        () => 'http://localhost:5175',
        undefined,
        (s) => persistencia.arquivar(s),
      )
      const [a, b] = InMemoryTransport.createLinkedPair()
      const client = new Client({ name: 't', version: '0' })
      await Promise.all([server.connect(a), client.connect(b)])
      return { store, persistencia, client }
    }

    const primeiro = await montar()
    await primeiro.client.callTool({ name: 'lousa_limpar', arguments: { titulo: 'Sistema Solar' } })
    await primeiro.client.callTool({ name: 'lousa_diagrama', arguments: { nos: [{ id: 'sol', rotulo: 'Sol', tipo: 'conceito' }] } })
    await primeiro.client.callTool({ name: 'lousa_escrever', arguments: { id: 'dica', texto: 'Estrela', estilo: 'lista' } })
    await primeiro.persistencia.flush()
    const antes = primeiro.store.getState()

    const reiniciado = await montar()
    expect(reiniciado.store.getState()).toEqual(antes)
    expect(reiniciado.store.getView().nos.map((n) => n.id)).toEqual(['sol'])

    // lousa_limpar arquiva a aula anterior antes de limpar
    const r = (await reiniciado.client.callTool({ name: 'lousa_limpar', arguments: { titulo: 'Planetas' } })) as {
      content: { text: string }[]
    }
    expect(r.content[0].text).toMatch(/arquivada no histórico/)
    const historico = await readdir(join(pasta, 'historico'))
    expect(historico).toHaveLength(1)
    expect(historico[0]).toMatch(/_sistema-solar\.json$/)
    await new Promise((r) => setTimeout(r, 10))
    await reiniciado.persistencia.flush()
  })
})
