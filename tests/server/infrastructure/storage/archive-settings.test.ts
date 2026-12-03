import { describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { isArchiveEnabled } from '../../../../server/src/infrastructure/storage/archive-settings.ts'
import { registerTools } from '../../../../server/src/interfaces/mcp/tools.ts'

describe('archive setting (LOUSA_ARCHIVE)', () => {
  it('is off by default and only "1" or "true" turn it on', () => {
    expect(isArchiveEnabled(undefined)).toBe(false)
    expect(isArchiveEnabled('')).toBe(false)
    expect(isArchiveEnabled('0')).toBe(false)
    expect(isArchiveEnabled('1')).toBe(true)
    expect(isArchiveEnabled(' TRUE ')).toBe(true)
  })

  it('with the archive off, board_archive is not offered and board_clear archives nothing', async () => {
    const mcp = new McpServer({ name: 't', version: '0' })
    registerTools(mcp, new BoardStore(), () => 'http://x', undefined, undefined, null, { exportsDir: null }, null)
    const [a, b] = InMemoryTransport.createLinkedPair()
    const client = new Client({ name: 't', version: '0' })
    await Promise.all([mcp.connect(a), client.connect(b)])
    const names = (await client.listTools()).tools.map((t) => t.name)
    expect(names).not.toContain('board_archive')
    const r = (await client.callTool({ name: 'board_clear', arguments: { title: 'Nova aula' } })) as { content: { text: string }[] }
    expect(r.content[0].text).not.toMatch(/arquivada/)
  })
})
