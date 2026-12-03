import { describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { registerTools } from '../../../../server/src/interfaces/mcp/tools.ts'
import { instructions, parseModes, type Mode } from '../../../../server/src/interfaces/mcp/instructions.ts'

async function connect(modes: Set<Mode>) {
  const mcp = new McpServer({ name: 't', version: '0' }, { instructions: instructions(modes) })
  const archive = { list: async () => [], delete: async () => false, deleteAll: async () => 0 }
  registerTools(mcp, new BoardStore(), () => 'x', undefined, undefined, null, { exportsDir: null, modes: modes }, archive)
  const [a, b] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 't', version: '0' })
  await Promise.all([mcp.connect(a), client.connect(b)])
  return client
}

describe('LOUSA_MODOS', () => {
  it('default = basic only; "all" turns everything on; invalid names become a warning', () => {
    expect([...parseModes(undefined).modes]).toEqual(['basic'])
    expect([...parseModes(' Idiomas , prova ').modes].sort()).toEqual(['basic', 'exam', 'languages'])
    expect(parseModes('all').modes.size).toBe(6)
    expect(parseModes('basico,klingon').invalid).toEqual(['klingon'])
  })

  it('basic mode: only the lesson tools, and far fewer tokens', async () => {
    const client = await connect(parseModes(undefined).modes)
    const { tools } = await client.listTools()
    expect(tools.map((t) => t.name).sort()).toEqual(
      [
        'board_delete',
        'board_highlight',
        'board_edit',
        'board_search_image',
        'board_circle',
        'board_illustration',
        'board_image',
        'board_read',
        'board_clear',
        'board_step',
        'board_archive',
        'board_table',
        'board_view',
        'board_zoom',
      ].sort(),
    )
    expect(JSON.stringify(tools).length).toBeLessThanOrEqual(2600 * 3.5) // ~2,600 tokens (with board_table; board_diagram and board_write moved to the "loose" mode)
    expect(client.getInstructions()).not.toMatch(/MODO IDIOMAS|MODO PROVA|OBSIDIAN/)
  })

  it('turning a mode on registers only its tools and its part of the manual', async () => {
    const client = await connect(parseModes('languages').modes)
    const names = (await client.listTools()).tools.map((t) => t.name)
    expect(names).toEqual(expect.arrayContaining(['board_correction', 'board_vocabulary']))
    expect(names).not.toContain('board_hide')
    expect(names).not.toContain('obsidian_search')
    expect(client.getInstructions()).toMatch(/MODO IDIOMAS/)
    expect(client.getInstructions()).not.toMatch(/MODO PROVA/)
  })
})
