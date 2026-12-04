/**
 * `lousia setup`: connects Claude Desktop and Claude Code to LousIA in one go.
 * Claude Desktop: adds "lousia" to claude_desktop_config.json (keeping a .bak copy of the old file).
 * Claude Code: runs `claude mcp add --scope user` when the `claude` command exists.
 * Both start `dist/server.js` as a bridge, which starts the board in the background on the first chat.
 * `--dry-run` only prints what it would do.
 */
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { projectRoot } from '../server/src/infrastructure/project-root.ts'

export interface ServerCommand {
  readonly command: string
  readonly args: string[]
}

/** True when running from npx's temporary cache: that path changes, so clients must call npx instead. */
export const isNpxCache = (root: string): boolean => /[\\/]_npx[\\/]/.test(root)

/** Pure: how a client starts LousIA from this install. */
export function serverCommand(root: string, node: string): ServerCommand {
  if (isNpxCache(root)) return { command: 'npx', args: ['-y', 'lousia'] }
  return { command: node, args: [join(root, 'dist', 'server.js')] }
}

/** Pure: the Claude Desktop config with the "lousia" entry added or replaced; everything else is kept. */
export function withLousia(config: Record<string, unknown>, entry: ServerCommand): Record<string, unknown> {
  const servers = (config.mcpServers ?? {}) as Record<string, unknown>
  return { ...config, mcpServers: { ...servers, lousia: entry } }
}

/** Pure: arguments for `claude mcp add`. */
export const claudeCodeArgs = (entry: ServerCommand): string[] => [
  'mcp',
  'add',
  '--scope',
  'user',
  'lousia',
  '--',
  entry.command,
  ...entry.args,
]

export function desktopConfigPath(platform: string = process.platform, env = process.env, home = homedir()): string {
  if (platform === 'win32') return join(env.APPDATA ?? join(home, 'AppData', 'Roaming'), 'Claude', 'claude_desktop_config.json')
  if (platform === 'darwin') return join(home, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json')
  return join(env.XDG_CONFIG_HOME ?? join(home, '.config'), 'Claude', 'claude_desktop_config.json')
}

async function readConfig(file: string): Promise<Record<string, unknown>> {
  if (!existsSync(file)) return {}
  const text = (await readFile(file, 'utf8')).trim()
  if (!text) return {}
  try {
    return JSON.parse(text) as Record<string, unknown>
  } catch {
    throw new Error(`${file} is not valid JSON; fix it or move it away, then run setup again`)
  }
}

async function setupDesktop(entry: ServerCommand, dryRun: boolean, say: (t: string) => void): Promise<void> {
  const file = desktopConfigPath()
  const next = withLousia(await readConfig(file), entry)
  if (dryRun) return say(`Claude Desktop: would write to ${file}:\n${JSON.stringify(next, null, 2)}`)
  await mkdir(dirname(file), { recursive: true })
  if (existsSync(file)) await copyFile(file, `${file}.bak`)
  await writeFile(file, `${JSON.stringify(next, null, 2)}\n`)
  say(`Claude Desktop: added "lousia" to ${file} (old file kept as .bak). Restart Claude Desktop.`)
}

function setupClaudeCode(entry: ServerCommand, dryRun: boolean, say: (t: string) => void): void {
  const args = claudeCodeArgs(entry)
  if (dryRun) return say(`Claude Code: would run: claude ${args.join(' ')}`)
  const shell = process.platform === 'win32' // claude is a .cmd on Windows, so it goes through the shell
  const quoted = shell ? args.map((a) => (/\s/.test(a) ? `"${a}"` : a)) : args
  try {
    execFileSync('claude', ['mcp', 'remove', '--scope', 'user', 'lousia'], { stdio: 'ignore', shell })
  } catch {
    /* not there yet: fine */
  }
  try {
    execFileSync('claude', quoted, { stdio: 'ignore', shell })
    say('Claude Code: added "lousia" (user scope, every project).')
  } catch {
    say(`Claude Code: not found. If you use it, run: claude ${args.join(' ')}`)
  }
}

export async function runSetup(argv: string[], say = (t: string) => process.stdout.write(`${t}\n`)): Promise<void> {
  const dryRun = argv.includes('--dry-run')
  const entry = serverCommand(projectRoot(), process.execPath)
  await setupDesktop(entry, dryRun, say)
  setupClaudeCode(entry, dryRun, say)
  say(
    [
      '',
      'Done. Ask Claude to explain something and open http://127.0.0.1:5175 to watch the board.',
      'Optional: keep the board always on with `lousia service install` (admin terminal on Windows).',
    ].join('\n'),
  )
}
