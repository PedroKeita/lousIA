import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { projectRoot } from '../../../../server/src/infrastructure/project-root.ts'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { registerTools } from '../../../../server/src/interfaces/mcp/tools.ts'

const SKILL_DIR = join(projectRoot(), 'skills', 'professor-lousia')

function markdownFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((fileName) => {
    const path = join(dir, fileName)
    if (statSync(path).isDirectory()) return markdownFiles(path)
    return fileName.endsWith('.md') ? [path] : []
  })
}

async function toolNames(): Promise<Set<string>> {
  const mcp = new McpServer({ name: 't', version: '0' })
  const archive = { listar: async () => [], apagar: async () => false, apagarTudo: async () => 0 }
  registerTools(mcp, new BoardStore(), () => 'x', undefined, undefined, null, { pastaExportes: null }, archive)
  const [a, b] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 't', version: '0' })
  await Promise.all([mcp.connect(a), client.connect(b)])
  return new Set((await client.listTools()).tools.map((t) => t.name))
}

describe('skill professor-lousia', () => {
  it('SKILL.md has a name and a description in its header', () => {
    const skill = readFileSync(join(SKILL_DIR, 'SKILL.md'), 'utf8')
    // \r? : a Windows checkout may bring CRLF
    expect(skill).toMatch(/^---\r?\nname: professor-lousia\r?\ndescription: .{50,}\r?\n---/)
  })

  it('only cites tools that exist on the server (the skill never teaches a call that does not exist)', async () => {
    const existing = await toolNames()
    const cited = new Set(markdownFiles(SKILL_DIR).flatMap((f) => readFileSync(f, 'utf8').match(/\b(?:lousa|obsidian)_[a-z_]+\b/g) ?? []))
    // id/shape patterns that are not tools
    const nonTools = new Set(['lousa_tmp_'])
    const missing = [...cited].filter((n) => !existing.has(n) && !nonTools.has(n))
    expect(missing).toEqual([])
  })

  it('every reference file cited in SKILL.md exists', () => {
    const skill = readFileSync(join(SKILL_DIR, 'SKILL.md'), 'utf8')
    const cited = skill.match(/(?:referencias|exemplos)\/[a-z-]*\.?[a-z]*/g) ?? []
    for (const c of cited.filter((c) => c.endsWith('.md'))) expect(statSync(join(SKILL_DIR, c)).isFile()).toBe(true)
  })
})
