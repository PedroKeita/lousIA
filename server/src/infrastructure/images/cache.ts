import { createHash } from 'node:crypto'
import { mkdir, writeFile, readdir, stat, rm, utimes } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { projectRoot } from '../project-root.ts'
import type { Ext } from './image-type.ts'

/** File name accepted on the /images/ route: sha256 + a known extension. Nothing else gets through. */
export const CACHE_FILE_NAME = /^[a-f0-9]{64}\.(png|jpg|webp|gif|svg)$/

/** Cache size cap (LOUSA_CACHE_MAX_MB, default 500 MB): past it, the least recently used images go first. */
const DEFAULT_MAX_MB = 500
const BYTES_PER_MB = 1024 * 1024
const maxCacheBytes = () => (Number(process.env.LOUSA_CACHE_MAX_MB) || DEFAULT_MAX_MB) * BYTES_PER_MB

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
export async function saveToCache(bytes: Uint8Array, ext: Ext, dir = cacheDir(), maxBytes = maxCacheBytes()): Promise<string> {
  const name = `${createHash('sha256').update(bytes).digest('hex')}.${ext}`
  const file = join(dir, name)
  await mkdir(dir, { recursive: true })
  const now = new Date()
  // a hit refreshes the date, so images still in use are the last to be evicted
  const hit = await utimes(file, now, now).then(
    () => true,
    () => false,
  )
  if (hit) return name
  await writeFile(file, bytes)
  await pruneCache(dir, maxBytes, name)
  return name
}

/** Deletes the oldest cached images until the folder fits in maxBytes. Never deletes `keep`. */
async function pruneCache(dir: string, maxBytes: number, keep: string): Promise<void> {
  const names = (await readdir(dir)).filter((n) => CACHE_FILE_NAME.test(n))
  const files = await Promise.all(names.map(async (n) => ({ n, info: await stat(join(dir, n)) })))
  let total = files.reduce((sum, f) => sum + f.info.size, 0)
  for (const f of [...files].sort((a, b) => a.info.mtimeMs - b.info.mtimeMs)) {
    if (total <= maxBytes) return
    if (f.n === keep) continue
    await rm(join(dir, f.n), { force: true })
    total -= f.info.size
  }
}
