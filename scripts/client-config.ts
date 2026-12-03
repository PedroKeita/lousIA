/**
 * `npm run mcp:config`: prints how to connect each client to the LousIA service (one server, many chats).
 * Claude Desktop speaks stdio, so it goes through `mcp-remote` (https://www.npmjs.com/package/mcp-remote),
 * a thin stdio ↔ HTTP proxy: it keeps no state and never starts a second board.
 * Claude Code speaks HTTP and connects directly.
 */
import { DEFAULT_PORT } from '../shared/board.ts'

export const mcpUrl = (port: number) => `http://127.0.0.1:${port}/mcp`

/** Pure: the `mcpServers` entry for claude_desktop_config.json. */
export function desktopEntry(port: number): Record<string, { command: string; args: string[] }> {
  return { lousia: { command: 'npx', args: ['-y', 'mcp-remote', mcpUrl(port)] } }
}

/** Pure: the Claude Code command (HTTP transport, user scope = every project). */
export const claudeCodeCommand = (port: number) => `claude mcp add --scope user --transport http lousia ${mcpUrl(port)}`

const DESKTOP_CONFIG: Record<string, string> = {
  win32: String.raw`%APPDATA%\Claude\claude_desktop_config.json`,
  darwin: '~/Library/Application Support/Claude/claude_desktop_config.json',
  linux: '~/.config/Claude/claude_desktop_config.json',
}

function main(): void {
  const port = Number(process.env.LOUSA_PORT ?? DEFAULT_PORT)
  const out = [
    'Antes: deixe o servidor de pé como serviço (npm run service install) e confira http://127.0.0.1:' + port + '/health',
    '',
    `Claude Desktop → em ${DESKTOP_CONFIG[process.platform] ?? DESKTOP_CONFIG.linux}, dentro de "mcpServers":`,
    JSON.stringify(desktopEntry(port), null, 2),
    '',
    'Claude Code → rode uma vez:',
    claudeCodeCommand(port),
  ]
  process.stdout.write(`${out.join('\n')}\n`)
}

// run only from the command line (tests import the pure functions)
if (process.argv[1]?.endsWith('client-config.ts')) main()
