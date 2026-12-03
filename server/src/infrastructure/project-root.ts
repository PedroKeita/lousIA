import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PACKAGE_NAME = 'lousia'

/**
 * Project root (the folder with LousIA's package.json), found by walking up from this file.
 * Works the same from the sources (server/src/...) and from the bundle (dist/server.js),
 * so dev and build share the same data folders.
 */
export function projectRoot(from: string = fileURLToPath(import.meta.url)): string {
  let dir = dirname(from)
  for (;;) {
    const manifest = join(dir, 'package.json')
    if (existsSync(manifest) && (JSON.parse(readFileSync(manifest, 'utf8')) as { name?: string }).name === PACKAGE_NAME) return dir
    const parent = dirname(dir)
    if (parent === dir) throw new Error(`Could not find the ${PACKAGE_NAME} project root above ${from}`)
    dir = parent
  }
}
