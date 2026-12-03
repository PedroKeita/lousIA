import { realpath, stat, readFile } from 'node:fs/promises'
import { isAbsolute, relative, resolve } from 'node:path'
import type { Result } from '../../domain/board/lesson.ts'
import { MAX_BYTES, sizeExceededMessage } from './image-type.ts'

/** Folders from LOUSA_PASTAS_IMAGENS (separated by ;). */
function allowedDirs(env = process.env.LOUSA_PASTAS_IMAGENS): string[] {
  return (env ?? '')
    .split(';')
    .map((p) => p.trim())
    .filter(Boolean)
}

const isInside = (dir: string, target: string) => {
  const rel = relative(dir, target)
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

/** Reads a local file ONLY if it (resolved, symlinks included) is inside an allowed folder. */
export async function readLocalFile(path: string, dirs: string[] = allowedDirs()): Promise<Result<Uint8Array>> {
  if (dirs.length === 0) {
    return {
      ok: false,
      error:
        'Arquivos locais estão desativados. Defina LOUSA_PASTAS_IMAGENS (pastas separadas por ;) na configuração do servidor, ou use uma URL https.',
    }
  }
  let real: string
  try {
    real = await realpath(resolve(path))
  } catch {
    return { ok: false, error: `Arquivo não encontrado: ${path}` }
  }
  const roots = await Promise.all(dirs.map((p) => realpath(resolve(p)).catch(() => null)))
  if (!roots.some((r) => r && isInside(r, real))) {
    return { ok: false, error: `Esse arquivo está fora das pastas permitidas (${dirs.join('; ')}).` }
  }
  const info = await stat(real)
  if (!info.isFile()) return { ok: false, error: 'O caminho não é um arquivo.' }
  if (info.size > MAX_BYTES) return { ok: false, error: sizeExceededMessage(info.size) }
  return { ok: true, value: new Uint8Array(await readFile(real)) }
}
