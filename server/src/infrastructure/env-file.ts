import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { homeDir, isInstalledPackage, projectRoot } from './project-root.ts'

/**
 * Loads `<project root>/.env` (or `~/.lousia/.env` for an installed package) when it exists. Variables already set (e.g. by the "env" block of the
 * Claude Desktop configuration) win: Node's loadEnvFile never overrides them.
 * Returns the loaded path, or null when there is no .env file.
 */
export function loadEnvFile(root: string = defaultEnvDir()): string | null {
  const file = join(root, '.env')
  if (!existsSync(file)) return null
  process.loadEnvFile(file)
  return file
}

function defaultEnvDir(): string {
  const root = projectRoot()
  return isInstalledPackage(root) ? homeDir(root) : root
}
