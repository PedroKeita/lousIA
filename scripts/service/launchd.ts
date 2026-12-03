/**
 * macOS service with launchd, as a per-user LaunchAgent (no root): runs with your permissions, so it sees
 * your image folders and Obsidian vault. It starts when you log in and restarts if it crashes.
 */
import { execFileSync } from 'node:child_process'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { homedir, userInfo } from 'node:os'
import { join } from 'node:path'
import type { ServiceConfig } from './winsw.ts'

const LABEL = 'dev.lousia.server'
const plistPath = () => join(homedir(), 'Library', 'LaunchAgents', `${LABEL}.plist`)
const logDir = (root: string) => join(root, '.lousa-cache', 'logs')

const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Pure: the LaunchAgent property list for LousIA. */
export function launchdPlist({ root, node }: ServiceConfig): string {
  const s = (v: string) => `<string>${escapeXml(v)}</string>`
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>${s(LABEL)}
  <key>ProgramArguments</key>
  <array>${s(node)}${s('dist/server.js')}</array>
  <key>WorkingDirectory</key>${s(root)}
  <key>EnvironmentVariables</key>
  <dict><key>LOUSA_KEEPALIVE</key>${s('1')}</dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>
  <key>ThrottleInterval</key><integer>2</integer>
  <key>StandardOutPath</key>${s(join(logDir(root), 'launchd.out.log'))}
  <key>StandardErrorPath</key>${s(join(logDir(root), 'launchd.err.log'))}
</dict>
</plist>
`
}

const launchctl = (...args: string[]) => execFileSync('launchctl', args, { stdio: 'inherit' })
const domain = () => `gui/${userInfo().uid}`

/** Runs a service command through `launchctl`. */
export async function launchd(command: string, config: ServiceConfig): Promise<void> {
  const target = `${domain()}/${LABEL}`
  switch (command) {
    case 'install':
      await mkdir(join(plistPath(), '..'), { recursive: true })
      await mkdir(logDir(config.root), { recursive: true })
      await writeFile(plistPath(), launchdPlist(config))
      launchctl('bootstrap', domain(), plistPath())
      console.error(`instalado em ${plistPath()}.`)
      console.error(`Logs do launchd: ${logDir(config.root)}`)
      return
    case 'uninstall':
      launchctl('bootout', target)
      await rm(plistPath(), { force: true })
      return
    case 'start':
      launchctl('kickstart', target)
      return
    case 'stop':
      launchctl('kill', 'SIGTERM', target)
      return
    case 'restart':
      launchctl('kickstart', '-k', target)
      return
    default:
      launchctl('print', target)
  }
}
