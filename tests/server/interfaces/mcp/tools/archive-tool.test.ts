import { describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { registerArchiveTool, type ArchiveAccess } from '../../../../../server/src/interfaces/mcp/tools/archive-tool.ts'

function fakeArchive(): { archive: ArchiveAccess; deleted: string[] } {
  const deleted: string[] = []
  const items = [{ name: '2026-12-01_10-00-00_fotossintese.json', title: 'Fotossíntese', savedAt: '2026-12-01T13:00:00Z' }]
  return {
    deleted,
    archive: {
      list: async () => items,
      delete: async (fileName) => {
        deleted.push(fileName)
        return fileName === items[0].name
      },
      deleteAll: async () => {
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

describe('board_archive', () => {
  it('lists the archived lessons with the name used to delete them', async () => {
    const { archive } = fakeArchive()
    const client = await connect(archive)
    const r = await client.callTool({ name: 'board_archive', arguments: { action: 'list' } })
    expect(text(r)).toMatch(/Fotossíntese.*2026-12-01_10-00-00_fotossintese\.json/)
  })

  it('deletes a lesson by the name from the listing', async () => {
    const f = fakeArchive()
    const client = await connect(f.archive)
    const r = await client.callTool({
      name: 'board_archive',
      arguments: { action: 'delete', file: '2026-12-01_10-00-00_fotossintese.json' },
    })
    expect(text(r)).toMatch(/permanently deleted/)
    expect(f.deleted).toEqual(['2026-12-01_10-00-00_fotossintese.json'])
  })

  it('refuses apagar without a file or tudo (never deletes anything by mistake)', async () => {
    const f = fakeArchive()
    const client = await connect(f.archive)
    const r = await client.callTool({ name: 'board_archive', arguments: { action: 'delete' } })
    expect((r as { isError?: boolean }).isError).toBe(true)
    expect(f.deleted).toEqual([])
  })

  it('tudo: true deletes the whole archive', async () => {
    const f = fakeArchive()
    const client = await connect(f.archive)
    const r = await client.callTool({ name: 'board_archive', arguments: { action: 'delete', all: true } })
    expect(text(r)).toMatch(/Deleted 1 archived lessons/)
    expect(f.deleted).toEqual(['*'])
  })

  it('warns about a file that does not exist', async () => {
    const f = fakeArchive()
    const client = await connect(f.archive)
    const r = await client.callTool({ name: 'board_archive', arguments: { action: 'delete', file: 'nada.json' } })
    expect((r as { isError?: boolean }).isError).toBe(true)
  })
})
