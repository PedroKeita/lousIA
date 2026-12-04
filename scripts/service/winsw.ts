/**
 * Windows service with WinSW (https://github.com/winsw/winsw): a small exe that runs
 * `node dist/server.js` as a real Windows service — starts at boot, restarts if it crashes,
 * and does not depend on any Claude chat being open.
 *
 * WinSW convention: `<name>.exe` + `<name>.xml` side by side. Both live in deploy/windows/bin (not committed).
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const WINSW_VERSION = 'v2.12.0'
const WINSW_URL = `https://github.com/winsw/winsw/releases/download/${WINSW_VERSION}/WinSW-x64.exe`
/** SHA-256 of WinSW-x64.exe v2.12.0: the exe runs as a service from an admin terminal, so a tampered download must not run. */
export const WINSW_SHA256 = '05b82d46ad331cc16bdc00de5c6332c1ef818df8ceefcd49c726553209b3a0da'

export const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')
const NAME = 'lousia-service'

export interface ServiceConfig {
  /** Project folder (where dist/server.js and .lousa-cache live). */
  readonly root: string
  /** Absolute path of the node executable. */
  readonly node: string
}

const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Pure: the WinSW configuration for LousIA. */
export function winswXml({ root, node }: ServiceConfig): string {
  const r = escapeXml(root)
  return String.raw`<?xml version="1.0" encoding="UTF-8"?>
<service>
  <id>lousia</id>
  <name>LousIA</name>
  <description>Lousa da LousIA (página, WebSocket e MCP em http://127.0.0.1:5175).</description>
  <executable>${escapeXml(node)}</executable>
  <arguments>dist\server.js</arguments>
  <workingdirectory>${r}</workingdirectory>
  <env name="LOUSA_KEEPALIVE" value="1"/>
  <startmode>Automatic</startmode>
  <delayedAutoStart>true</delayedAutoStart>
  <onfailure action="restart" delay="2 sec"/>
  <onfailure action="restart" delay="10 sec"/>
  <resetfailure>1 hour</resetfailure>
  <stoptimeout>10 sec</stoptimeout>
  <logpath>${r}\.lousa-cache\logs\service</logpath>
  <log mode="roll-by-size">
    <sizeThreshold>5120</sizeThreshold>
    <keepFiles>3</keepFiles>
  </log>
</service>
`
}

const binDir = (root: string) => join(root, 'deploy', 'windows', 'bin')
const exe = (root: string) => join(binDir(root), `${NAME}.exe`)

/** Downloads WinSW if missing, then checks the file (downloaded now or placed by hand) against the pinned hash. */
async function download(root: string): Promise<void> {
  if (!existsSync(exe(root))) await fetchExe(root)
  if (sha256(await readFile(exe(root))) !== WINSW_SHA256) {
    await rm(exe(root), { force: true })
    throw new Error(`o WinSW não confere com o SHA-256 esperado (${WINSW_SHA256}); apaguei o arquivo e não vou instalá-lo.`)
  }
}

async function fetchExe(root: string): Promise<void> {
  console.error(`baixando WinSW ${WINSW_VERSION}…`)
  try {
    const res = await fetch(WINSW_URL)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    await writeFile(exe(root), Buffer.from(await res.arrayBuffer()))
  } catch (err) {
    // on some networks Node cannot connect (e.g. it tries IPv6 first) while the system curl can
    const cause = err instanceof Error ? ((err.cause as Error | undefined)?.message ?? err.message) : String(err)
    console.error(`o Node não conseguiu baixar (${cause}); tentando com curl…`)
    try {
      execFileSync('curl.exe', ['-fsSL', '--retry', '2', '-o', exe(root), WINSW_URL], { stdio: 'inherit' })
    } catch {
      await rm(exe(root), { force: true })
      throw new Error(`não consegui baixar o WinSW. Baixe à mão ${WINSW_URL} e salve como ${exe(root)}; depois rode de novo.`)
    }
  }
}

/** Runs a WinSW command (install/uninstall/start/stop/restart/status). install/uninstall need an admin terminal. */
export async function winsw(command: string, config: ServiceConfig): Promise<void> {
  await mkdir(binDir(config.root), { recursive: true })
  if (command === 'install') {
    await download(config.root)
    await writeFile(join(binDir(config.root), `${NAME}.xml`), winswXml(config))
  }
  if (!existsSync(exe(config.root))) throw new Error('serviço não instalado: rode `npm run service install` num terminal de administrador')
  execFileSync(exe(config.root), [command], { stdio: 'inherit' })
  if (command === 'install') execFileSync(exe(config.root), ['start'], { stdio: 'inherit' })
}
