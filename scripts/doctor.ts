/**
 * `npm run doctor`: checks that this machine can run LousIA and says how to fix what is missing.
 * The checks are pure (see `diagnose`); `main` only gathers the facts from disk, env and network.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readEnv } from '../server/src/infrastructure/config/env.ts'

export const MIN_NODE_MAJOR = 22
const DEFAULT_PORT = 5175
const HEALTH_TIMEOUT_MS = 1500

export interface Facts {
  nodeVersion: string
  hasNodeModules: boolean
  hasServerBuild: boolean
  hasPageBuild: boolean
  envFile: 'missing' | 'ok' | 'invalid'
  port: number
  /** What answers on the port: LousIA's /health, something else, or nothing. */
  health: { kind: 'lousia'; version: string } | { kind: 'other' } | { kind: 'free' }
  obsidian: { path: string; exists: boolean } | null
  imageFolders: { path: string; exists: boolean }[]
}

export interface Check {
  status: 'ok' | 'warn' | 'fail'
  label: string
  hint?: string
}

const major = (version: string) => Number(version.replace(/^v/, '').split('.')[0])

/** Pure: turns the facts into checks, each with a hint when something needs fixing. */
export function diagnose(f: Facts): Check[] {
  const checks: Check[] = []
  const nodeOk = major(f.nodeVersion) >= MIN_NODE_MAJOR
  checks.push(
    nodeOk
      ? { status: 'ok', label: `Node.js ${f.nodeVersion}` }
      : { status: 'fail', label: `Node.js ${f.nodeVersion}`, hint: `instale o Node.js ${MIN_NODE_MAJOR} ou mais novo (veja .nvmrc)` },
  )
  checks.push(
    f.hasNodeModules
      ? { status: 'ok', label: 'dependências instaladas' }
      : { status: 'fail', label: 'dependências', hint: 'rode npm install' },
  )
  checks.push(
    f.hasServerBuild && f.hasPageBuild
      ? { status: 'ok', label: 'build (dist/server.js e web/dist)' }
      : { status: 'fail', label: 'build', hint: 'rode npm run build' },
  )
  if (f.envFile === 'invalid')
    checks.push({ status: 'fail', label: '.env', hint: 'o arquivo .env não pôde ser lido: compare com .env.example' })
  else checks.push({ status: 'ok', label: f.envFile === 'ok' ? '.env carregado' : 'sem .env (usando os padrões)' })

  if (f.health.kind === 'lousia') checks.push({ status: 'ok', label: `LousIA ${f.health.version} respondendo na porta ${f.port}` })
  else if (f.health.kind === 'other')
    checks.push({ status: 'fail', label: `porta ${f.port} ocupada por outro programa`, hint: 'feche o programa ou mude LOUSA_PORT' })
  else
    checks.push({
      status: 'warn',
      label: `nada rodando na porta ${f.port}`,
      hint: 'normal se o Claude inicia o servidor; para deixá-lo sempre de pé: npm run service install',
    })

  if (f.obsidian)
    checks.push(
      f.obsidian.exists
        ? { status: 'ok', label: `cofre do Obsidian: ${f.obsidian.path}` }
        : { status: 'fail', label: `cofre do Obsidian não encontrado: ${f.obsidian.path}`, hint: 'corrija LOUSA_OBSIDIAN' },
    )
  for (const folder of f.imageFolders)
    checks.push(
      folder.exists
        ? { status: 'ok', label: `pasta de imagens: ${folder.path}` }
        : {
            status: 'warn',
            label: `pasta de imagens não encontrada: ${folder.path}`,
            hint: 'corrija LOUSA_IMAGE_DIRS (caminho completo)',
          },
    )
  return checks
}

const ICON: Record<Check['status'], string> = { ok: '✔', warn: '!', fail: '✘' }

/** Pure: the report printed on the terminal. */
export function report(checks: readonly Check[]): string {
  return checks.map((c) => `${ICON[c.status]} ${c.label}${c.hint ? `\n    → ${c.hint}` : ''}`).join('\n')
}

function loadEnv(root: string): Facts['envFile'] {
  const file = join(root, '.env')
  if (!existsSync(file)) return 'missing'
  try {
    process.loadEnvFile(file)
    return 'ok'
  } catch {
    return 'invalid'
  }
}

async function probe(port: number): Promise<Facts['health']> {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS) })
    const body = (await res.json().catch(() => null)) as { name?: string; version?: string } | null
    return body?.name === 'lousia' ? { kind: 'lousia', version: body.version ?? '?' } : { kind: 'other' }
  } catch (err) {
    // refused = nothing listening; anything else (a timeout, a non-HTTP answer) = something else is there
    const code = (err as { cause?: { code?: string } }).cause?.code
    return code === 'ECONNREFUSED' ? { kind: 'free' } : { kind: 'other' }
  }
}

async function main(): Promise<void> {
  const root = fileURLToPath(new URL('..', import.meta.url))
  const envFile = loadEnv(root)
  const port = Number(process.env.LOUSA_PORT ?? DEFAULT_PORT)
  const folders = (readEnv('LOUSA_IMAGE_DIRS') ?? '')
    .split(';')
    .map((p) => p.trim())
    .filter(Boolean)
  const vault = process.env.LOUSA_OBSIDIAN?.trim()
  const checks = diagnose({
    nodeVersion: process.version,
    hasNodeModules: existsSync(join(root, 'node_modules')),
    hasServerBuild: existsSync(join(root, 'dist', 'server.js')),
    hasPageBuild: existsSync(join(root, 'web', 'dist', 'index.html')),
    envFile,
    port,
    health: await probe(port),
    obsidian: vault ? { path: vault, exists: existsSync(vault) } : null,
    imageFolders: folders.map((path) => ({ path, exists: existsSync(path) })),
  })
  console.log(report(checks))
  if (checks.some((c) => c.status === 'fail')) process.exitCode = 1
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) void main()
