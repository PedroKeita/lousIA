import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { projectRoot } from '../../../../server/src/infrastructure/project-root.ts'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { registerTools } from '../../../../server/src/interfaces/mcp/tools.ts'

const PASTA_SKILL = join(projectRoot(), 'skills', 'professor-lousia')

function arquivosMd(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome)
    if (statSync(caminho).isDirectory()) return arquivosMd(caminho)
    return nome.endsWith('.md') ? [caminho] : []
  })
}

async function nomesDasFerramentas(): Promise<Set<string>> {
  const mcp = new McpServer({ name: 't', version: '0' })
  const historico = { listar: async () => [], apagar: async () => false, apagarTudo: async () => 0 }
  registerTools(mcp, new BoardStore(), () => 'x', undefined, undefined, null, { pastaExportes: null }, historico)
  const [a, b] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 't', version: '0' })
  await Promise.all([mcp.connect(a), client.connect(b)])
  return new Set((await client.listTools()).tools.map((t) => t.name))
}

describe('skill professor-lousia', () => {
  it('SKILL.md tem nome e descrição no cabeçalho', () => {
    const skill = readFileSync(join(PASTA_SKILL, 'SKILL.md'), 'utf8')
    // \r? : o checkout no Windows pode trazer CRLF
    expect(skill).toMatch(/^---\r?\nname: professor-lousia\r?\ndescription: .{50,}\r?\n---/)
  })

  it('só cita ferramentas que existem no servidor (a skill não ensina chamada inexistente)', async () => {
    const existentes = await nomesDasFerramentas()
    const citadas = new Set(arquivosMd(PASTA_SKILL).flatMap((f) => readFileSync(f, 'utf8').match(/\b(?:lousa|obsidian)_[a-z_]+\b/g) ?? []))
    // padrões de id/forma que não são ferramentas
    const naoFerramentas = new Set(['lousa_tmp_'])
    const inexistentes = [...citadas].filter((n) => !existentes.has(n) && !naoFerramentas.has(n))
    expect(inexistentes).toEqual([])
  })

  it('todo arquivo de referência citado no SKILL.md existe', () => {
    const skill = readFileSync(join(PASTA_SKILL, 'SKILL.md'), 'utf8')
    const citados = skill.match(/(?:referencias|exemplos)\/[a-z-]*\.?[a-z]*/g) ?? []
    for (const c of citados.filter((c) => c.endsWith('.md'))) expect(statSync(join(PASTA_SKILL, c)).isFile()).toBe(true)
  })
})
