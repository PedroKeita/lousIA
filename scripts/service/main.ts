/**
 * `npm run service <command>` (or `lousia service <command>`): installs and controls LousIA as a background service.
 *   install | uninstall | start | stop | restart | status
 * Windows → WinSW. Linux → systemd (user service). macOS → launchd (LaunchAgent). The server then stays up on its own; Claude only connects to it.
 */
import { projectRoot } from '../../server/src/infrastructure/project-root.ts'
import { launchd } from './launchd.ts'
import { systemd } from './systemd.ts'
import { winsw, type ServiceConfig } from './winsw.ts'

export const SERVICE_COMMANDS = ['install', 'uninstall', 'start', 'stop', 'restart', 'status'] as const

export async function runService(command: string | undefined, usage = 'npm run service'): Promise<void> {
  if (!SERVICE_COMMANDS.includes(command as (typeof SERVICE_COMMANDS)[number])) {
    console.error(`usage: ${usage} <${SERVICE_COMMANDS.join('|')}>`)
    process.exit(2)
  }
  const config: ServiceConfig = { root: projectRoot(), node: process.execPath }
  if (process.platform === 'win32') return winsw(command as string, config)
  if (process.platform === 'linux') return systemd(command as string, config)
  if (process.platform === 'darwin') return launchd(command as string, config)
  throw new Error(`system not supported yet: ${process.platform}`)
}

// run only from the command line (the lousia CLI imports runService)
if (process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/service/main.ts'))
  runService(process.argv[2]).catch((err) => {
    console.error(err instanceof Error ? err.message : err)
    process.exit(1)
  })
