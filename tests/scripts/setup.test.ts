import { describe, expect, it } from 'vitest'
import { join } from 'node:path'
import { claudeCodeArgs, desktopConfigPath, isNpxCache, serverCommand, withLousia } from '../../scripts/setup.ts'

describe('serverCommand', () => {
  it('runs dist/server.js with this node from a stable install', () => {
    const root = '/usr/lib/node_modules/lousia'
    expect(serverCommand(root, '/usr/bin/node')).toEqual({ command: '/usr/bin/node', args: [join(root, 'dist', 'server.js')] })
  })

  it('calls npx when running from the npx cache, whose path changes', () => {
    const root = String.raw`C:\Users\ana\AppData\Local\npm-cache\_npx\abc123\node_modules\lousia`
    expect(isNpxCache(root)).toBe(true)
    expect(serverCommand(root, 'node')).toEqual({ command: 'npx', args: ['-y', 'lousia'] })
  })
})

describe('withLousia', () => {
  it('adds the entry and keeps the other servers and settings', () => {
    const config = { theme: 'dark', mcpServers: { other: { command: 'x', args: [] } } }
    const next = withLousia(config, { command: 'node', args: ['s.js'] })
    expect(next).toEqual({ theme: 'dark', mcpServers: { other: { command: 'x', args: [] }, lousia: { command: 'node', args: ['s.js'] } } })
    expect(config.mcpServers).not.toHaveProperty('lousia')
  })

  it('creates mcpServers when the file had none', () => {
    expect(withLousia({}, { command: 'node', args: [] })).toEqual({ mcpServers: { lousia: { command: 'node', args: [] } } })
  })
})

describe('claudeCodeArgs', () => {
  it('adds the server at user scope', () => {
    expect(claudeCodeArgs({ command: 'node', args: ['s.js'] })).toEqual(['mcp', 'add', '--scope', 'user', 'lousia', '--', 'node', 's.js'])
  })
})

describe('desktopConfigPath', () => {
  it('follows each system', () => {
    expect(desktopConfigPath('win32', { APPDATA: 'C:/AppData' }, 'C:/home')).toBe(
      join('C:/AppData', 'Claude', 'claude_desktop_config.json'),
    )
    expect(desktopConfigPath('darwin', {}, '/Users/ana')).toBe(
      join('/Users/ana', 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json'),
    )
    expect(desktopConfigPath('linux', {}, '/home/ana')).toBe(join('/home/ana', '.config', 'Claude', 'claude_desktop_config.json'))
  })
})
