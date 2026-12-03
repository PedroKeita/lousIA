/**
 * `npm run service <command>`: installs and controls LousIA as a background service.
 *   install | uninstall | start | stop | restart | status
 * Windows → WinSW. Linux → systemd (user service). macOS → launchd (LaunchAgent). The server then stays up on its own; Claude only connects to it.
 */
import { fileURLToPath } from 'node:url'
import { launchd } from './launchd.ts'
import { systemd } from './systemd.ts'
import { winsw, type ServiceConfig } from './winsw.ts'

const COMMANDS = ['install', 'uninstall', 'start', 'stop', 'restart', 'status'] as const

async function main(): Promise<void> {
  const command = process.argv[2]
  if (!COMMANDS.includes(command as (typeof COMMANDS)[number])) {
    console.error(`uso: npm run service <${COMMANDS.join('|')}>`)
    process.exit(2)
  }
  const config: ServiceConfig = { root: fileURLToPath(new URL('../..', import.meta.url)).replace(/[\\/]$/, ''), node: process.execPath }
  if (process.platform === 'win32') return winsw(command, config)
  if (process.platform === 'linux') return systemd(command, config)
  if (process.platform === 'darwin') return launchd(command, config)
  throw new Error(`sistema ainda não suportado: ${process.platform}`)
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
