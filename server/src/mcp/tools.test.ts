import { beforeEach, describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { BoardStore } from '../board/store.ts'
import { registerTools } from './tools.ts'
import type { BoardView } from '../../../shared/board.ts'

type ToolResult = { isError?: boolean; content: { type: string; text?: string }[] }
const text = (r: ToolResult) => r.content.map((c) => c.text ?? '').join(' ')

describe('ferramentas MCP (cliente real ↔ servidor em memória)', () => {
  let client: Client
  let store: BoardStore
  let views: BoardView[]

  beforeEach(async () => {
    store = new BoardStore()
    views = []
    store.subscribe((v) => views.push(v))
    const server = new McpServer({ name: 'lousia-test', version: '0' })
    registerTools(server, store, () => 'http://localhost:5175')
    const [a, b] = InMemoryTransport.createLinkedPair()
    client = new Client({ name: 't', version: '0' })
    await Promise.all([server.connect(a), client.connect(b)])
  })

  const call = (name: string, args: Record<string, unknown>) => client.callTool({ name, arguments: args }) as Promise<ToolResult>

  it('lista as 3 ferramentas com descrições de "manual do professor"', async () => {
    const { tools } = await client.listTools()
    expect(tools.map((t) => t.name).sort()).toEqual(['lousa_diagrama', 'lousa_escrever', 'lousa_limpar'])
    const diagrama = tools.find((t) => t.name === 'lousa_diagrama')!
    expect(diagrama.description).toMatch(/AOS POUCOS/)
    expect(diagrama.description).toMatch(/NUNCA passa coordenadas/)
    expect(JSON.stringify(diagrama.inputSchema)).not.toMatch(/"x"|"y"/)
  })

  it('aula em partes: cada chamada publica a lousa inteira posicionada', async () => {
    await call('lousa_limpar', { titulo: 'API REST' })
    await call('lousa_diagrama', { nos: [{ id: 'cliente', rotulo: 'Cliente', tipo: 'ator' }, { id: 'api', rotulo: 'API', tipo: 'processo' }], ligacoes: [{ de: 'cliente', para: 'api' }] })
    const r = await call('lousa_diagrama', { nos: [{ id: 'banco', rotulo: 'Banco', tipo: 'dado' }], ligacoes: [{ de: 'api', para: 'banco', rotulo: 'consulta' }] })
    await call('lousa_escrever', { texto: 'HTTP', estilo: 'palavra-chave' })

    expect(r.isError).toBeFalsy()
    expect(text(r)).toContain('3/12 nós')
    expect(text(r)).toContain('http://localhost:5175')
    const last = views.at(-1)!
    expect(last.titulo).toBe('API REST')
    expect(last.nos).toHaveLength(3)
    expect(last.nos.every((n) => Number.isFinite(n.x) && n.w > 0)).toBe(true)
    expect(last.notas).toEqual([{ id: 'n1', texto: 'HTTP', estilo: 'palavra-chave' }])
    expect(views).toHaveLength(4)
  })

  it('erro de regra volta com isError e mensagem para o Claude corrigir', async () => {
    const r = await call('lousa_diagrama', { nos: [{ id: 'a', rotulo: 'A', tipo: 'conceito' }], ligacoes: [{ de: 'a', para: 'b' }] })
    expect(r.isError).toBe(true)
    expect(text(r)).toContain("o id 'b' não existe")
    expect(views).toHaveLength(0)
  })

  it('erro de validação (zod) volta com isError explicando o campo', async () => {
    const r = await call('lousa_diagrama', { nos: [{ id: 'Nó Inválido', rotulo: 'um rótulo grande demais aqui', tipo: 'blob' }] })
    expect(r.isError).toBe(true)
    expect(text(r)).toMatch(/snake_case/)
  })

  it('limite de 12 nós devolve erro claro', async () => {
    const nos = Array.from({ length: 12 }, (_, i) => ({ id: `n${i}`, rotulo: `N${i}`, tipo: 'conceito' }))
    expect((await call('lousa_diagrama', { nos })).isError).toBeFalsy()
    const r = await call('lousa_diagrama', { nos: [{ id: 'extra', rotulo: 'Extra', tipo: 'conceito' }] })
    expect(r.isError).toBe(true)
    expect(text(r)).toMatch(/limite 12/)
  })
})
