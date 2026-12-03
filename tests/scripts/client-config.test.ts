import { describe, expect, it } from 'vitest'
import { claudeCodeCommand, desktopEntry } from '../../scripts/client-config.ts'

describe('client config', () => {
  it('points Claude Desktop at the service through mcp-remote', () => {
    expect(desktopEntry(5175)).toEqual({ lousia: { command: 'npx', args: ['-y', 'mcp-remote', 'http://127.0.0.1:5175/mcp'] } })
  })

  it('connects Claude Code directly over HTTP', () => {
    expect(claudeCodeCommand(6000)).toBe('claude mcp add --scope user --transport http lousia http://127.0.0.1:6000/mcp')
  })
})
