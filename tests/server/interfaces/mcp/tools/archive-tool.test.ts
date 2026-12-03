import { describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { registerArchiveTool, type ArchiveAccess } from '../../../../../server/src/interfaces/mcp/tools/archive-tool.ts'

function fakeArchive(): { historico: ArchiveAccess; apagados: string[] } {
  const deleted: string[] = []
  const items = [{ nome: '2026-12-01_10-00-00_fotossintese.json', titulo: 'Fotossíntese', salvoEm: '2026-12-01T13:00:00Z' }]
  return {
    apagados: deleted,
    historico: {
      listar: async () => items,
      apagar: async (fileName) => {
        deleted.push(fileName)
        return fileName === items[0].nome
      },
      apagarTudo: async () => {
        deleted.push('*')
        return items.length
      },
    },
  }
}

async function connect(archive: ArchiveAccess) {
  const mcp = new McpServer({ name: 't', version: '0' })
  registerArchiveTool(mcp, archive)
  const [a, b] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 't', version: '0' })
  await Promise.all([mcp.connect(a), client.connect(b)])
  return client
}

const text = (r: unknown) => (r as { content: { text: string }[] }).content[0].text

describe('lousa_historico', () => {
  it('lists the archived lessons with the name used to delete them', async () => {
    const { historico } = fakeArchive()
    const client = await connect(historico)
    const r = await client.callTool({ name: 'lousa_historico', arguments: { acao: 'listar' } })
    expect(text(r)).toMatch(/Fotossíntese.*2026-12-01_10-00-00_fotossintese\.json/)
  })

  it('deletes a lesson by the name from the listing', async () => {
    const f = fakeArchive()
    const client = await connect(f.historico)
    const r = await client.callTool({
      name: 'lousa_historico',
      arguments: { acao: 'apagar', arquivo: '2026-12-01_10-00-00_fotossintese.json' },
    })
    expect(text(r)).toMatch(/apagada de vez/)
    expect(f.apagados).toEqual(['2026-12-01_10-00-00_fotossintese.json'])
  })

  it('refuses apagar without a file or tudo (never deletes anything by mistake)', async () => {
    const f = fakeArchive()
    const client = await connect(f.historico)
    const r = await client.callTool({ name: 'lousa_historico', arguments: { acao: 'apagar' } })
    expect((r as { isError?: boolean }).isError).toBe(true)
    expect(f.apagados).toEqual([])
  })

  it('tudo: true deletes the whole archive', async () => {
    const f = fakeArchive()
    const client = await connect(f.historico)
    const r = await client.callTool({ name: 'lousa_historico', arguments: { acao: 'apagar', tudo: true } })
    expect(text(r)).toMatch(/Apagadas 1 aulas/)
    expect(f.apagados).toEqual(['*'])
  })

  it('warns about a file that does not exist', async () => {
    const f = fakeArchive()
    const client = await connect(f.historico)
    const r = await client.callTool({ name: 'lousa_historico', arguments: { acao: 'apagar', arquivo: 'nada.json' } })
    expect((r as { isError?: boolean }).isError).toBe(true)
  })
})
