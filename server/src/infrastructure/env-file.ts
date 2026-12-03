import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { projectRoot } from './project-root.ts'

/**
 * Loads `<project root>/.env` when it exists. Variables already set (e.g. by the "env" block of the
 * Claude Desktop configuration) win: Node's loadEnvFile never overrides them.
 * Returns the loaded path, or null when there is no .env file.
 */
export function loadEnvFile(root: string = projectRoot()): string | null {
  const file = join(root, '.env')
  if (!existsSync(file)) return null
  process.loadEnvFile(file)
  return file
}
