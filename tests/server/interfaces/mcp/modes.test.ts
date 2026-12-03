import { describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { registerTools } from '../../../../server/src/interfaces/mcp/tools.ts'
import { instructions, parseModes, type Mode } from '../../../../server/src/interfaces/mcp/instructions.ts'

async function connect(modes: Set<Mode>) {
  const mcp = new McpServer({ name: 't', version: '0' }, { instructions: instructions(modes) })
  const archive = { listar: async () => [], apagar: async () => false, apagarTudo: async () => 0 }
  registerTools(mcp, new BoardStore(), () => 'x', undefined, undefined, null, { pastaExportes: null, modos: modes }, archive)
  const [a, b] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 't', version: '0' })
  await Promise.all([mcp.connect(a), client.connect(b)])
  return client
}

describe('LOUSA_MODOS', () => {
  it('default = basic only; "tudo" turns everything on; invalid names become a warning', () => {
    expect([...parseModes(undefined).modos]).toEqual(['basico'])
    expect([...parseModes(' Idiomas , prova ').modos].sort()).toEqual(['basico', 'idiomas', 'prova'])
    expect(parseModes('tudo').modos.size).toBe(6)
    expect(parseModes('basico,klingon').invalidos).toEqual(['klingon'])
  })

  it('basic mode: only the lesson tools, and far fewer tokens', async () => {
    const client = await connect(parseModes(undefined).modos)
    const { tools } = await client.listTools()
    expect(tools.map((t) => t.name).sort()).toEqual(
      [
        'lousa_apagar',
        'lousa_destacar',
        'lousa_editar',
        'lousa_buscar_imagem',
        'lousa_circular',
        'lousa_ilustracao',
        'lousa_imagem',
        'lousa_ler',
        'lousa_limpar',
        'lousa_passo',
        'lousa_historico',
        'lousa_tabela',
        'lousa_ver',
        'lousa_zoom',
      ].sort(),
    )
    expect(JSON.stringify(tools).length).toBeLessThanOrEqual(2600 * 3.5) // ~2,600 tokens (with lousa_tabela; lousa_diagrama and lousa_escrever moved to the "avulsas" mode)
    expect(client.getInstructions()).not.toMatch(/MODO IDIOMAS|MODO PROVA|OBSIDIAN/)
  })

  it('turning a mode on registers only its tools and its part of the manual', async () => {
    const client = await connect(parseModes('idiomas').modos)
    const names = (await client.listTools()).tools.map((t) => t.name)
    expect(names).toEqual(expect.arrayContaining(['lousa_correcao', 'lousa_vocabulario']))
    expect(names).not.toContain('lousa_prova')
    expect(names).not.toContain('obsidian_buscar')
    expect(client.getInstructions()).toMatch(/MODO IDIOMAS/)
    expect(client.getInstructions()).not.toMatch(/MODO PROVA/)
  })
})
