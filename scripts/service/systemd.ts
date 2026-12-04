/**
 * Linux service with systemd, as a USER service (no root): runs with your permissions, so it sees
 * your image folders and Obsidian vault. `loginctl enable-linger` makes it start at boot without a login.
 */
import { execFileSync } from 'node:child_process'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { ServiceConfig } from './winsw.ts'

const UNIT = 'lousia.service'
const unitPath = () => join(process.env.XDG_CONFIG_HOME ?? join(homedir(), '.config'), 'systemd', 'user', UNIT)

/**
 * systemd needs quotes around paths with spaces, and reads % (specifiers) and $ (variables) itself:
 * doubled, a folder named "50%" or "$HOME" stays literal.
 */
const quote = (s: string) => {
  const escaped = s.replace(/%/g, '%%').replace(/\$/g, '$$$$')
  return /\s/.test(escaped) ? `"${escaped.replace(/"/g, '\\"')}"` : escaped
}

/** Pure: the systemd unit for LousIA. */
export function systemdUnit({ root, node }: ServiceConfig): string {
  return `[Unit]
Description=LousIA (lousa + MCP em http://127.0.0.1:5175)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=${quote(root)}
ExecStart=${quote(node)} dist/server.js
Environment=LOUSA_KEEPALIVE=1
Restart=on-failure
RestartSec=2
TimeoutStopSec=10
# hardening that does not get in the way of reading your folders
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=default.target
`
}

const systemctl = (...args: string[]) => execFileSync('systemctl', ['--user', ...args], { stdio: 'inherit' })

/** Runs a service command through `systemctl --user`. */
export async function systemd(command: string, config: ServiceConfig): Promise<void> {
  if (command === 'install') {
    await mkdir(join(unitPath(), '..'), { recursive: true })
    await writeFile(unitPath(), systemdUnit(config))
    systemctl('daemon-reload')
    systemctl('enable', '--now', UNIT)
    console.error(`instalado em ${unitPath()}.`)
    console.error('Para subir no boot mesmo sem login: loginctl enable-linger "$USER"')
    console.error('Logs do serviço: journalctl --user -u lousia -f')
    return
  }
  if (command === 'uninstall') {
    systemctl('disable', '--now', UNIT)
    await rm(unitPath(), { force: true })
    systemctl('daemon-reload')
    return
  }
  systemctl(command, UNIT)
}
