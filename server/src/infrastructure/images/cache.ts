import { createHash } from 'node:crypto'
import { mkdir, writeFile, access } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { projectRoot } from '../project-root.ts'
import type { Ext } from './image-type.ts'

/** File name accepted on the /imagens/ route: sha256 + a known extension. Nothing else gets through. */
export const CACHE_FILE_NAME = /^[a-f0-9]{64}\.(png|jpg|webp|gif|svg)$/

/**
 * Cache folder: LOUSA_CACHE_DIR or <project root>/.lousa-cache/imagens.
 * The root is found from this file, so dev (server/src) and build (dist) use the SAME folder:
 * that is what makes relay mode work (the primary instance serves what the other one wrote).
 */
export function cacheDir(): string {
  if (process.env.LOUSA_CACHE_DIR) return resolve(process.env.LOUSA_CACHE_DIR)
  const root = projectRoot()
  return join(root, '.lousa-cache', 'imagens')
}

/** Writes by content hash (idempotent) and returns the file name. */
export async function saveToCache(bytes: Uint8Array, ext: Ext, dir = cacheDir()): Promise<string> {
  const name = `${createHash('sha256').update(bytes).digest('hex')}.${ext}`
  const file = join(dir, name)
  await mkdir(dir, { recursive: true })
  const fileExists = await access(file).then(
    () => true,
    () => false,
  )
  if (!fileExists) await writeFile(file, bytes)
  return name
}
