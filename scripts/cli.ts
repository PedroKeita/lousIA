#!/usr/bin/env node
/**
 * The `lousia` command (npm package bin).
 *   lousia                  the MCP server (what Claude starts; a bridge to the board)
 *   lousia setup [--dry-run]  connects Claude Desktop and Claude Code
 *   lousia service <cmd>    install | uninstall | start | stop | restart | status
 */
import { runService } from './service/main.ts'
import { runSetup } from './setup.ts'

const HELP = `usage:
  lousia                    start the MCP server (Claude runs this)
  lousia setup [--dry-run]  connect Claude Desktop and Claude Code
  lousia service <command>  install | uninstall | start | stop | restart | status
  lousia --version`

async function main(): Promise<void> {
  const [command, ...rest] = process.argv.slice(2)
  if (!command) {
    // the server lives in its own bundle, next to this file
    await import(new URL('./server.js', import.meta.url).href)
    return
  }
  if (command === 'setup') return runSetup(rest)
  if (command === 'service') return runService(rest[0], 'lousia service')
  if (command === '--version' || command === '-v') {
    const { VERSION } = await import('../server/src/interfaces/http/health.ts')
    process.stdout.write(`${VERSION}\n`)
    return
  }
  process.stdout.write(`${HELP}\n`)
  if (command !== 'help' && command !== '--help' && command !== '-h') process.exitCode = 2
}

main().catch((err) => {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`)
  process.exit(1)
})
