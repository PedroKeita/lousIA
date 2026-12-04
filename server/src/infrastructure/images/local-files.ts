import { realpath, stat, readFile } from 'node:fs/promises'
import { isAbsolute, relative, resolve } from 'node:path'
import type { Result } from '../../domain/board/lesson.ts'
import { MAX_BYTES, sizeExceededMessage } from './image-type.ts'
import { readEnv } from '../config/env.ts'

/** Folders from LOUSA_IMAGE_DIRS (or the older LOUSA_PASTAS_IMAGENS), separated by ;. */
function allowedDirs(env = readEnv('LOUSA_IMAGE_DIRS')): string[] {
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
        'Arquivos locais estão desativados. Defina LOUSA_IMAGE_DIRS (pastas separadas por ;) na configuração do servidor, ou use uma URL https.',
    }
  }
  // one message for "missing" and "outside": the answer must not reveal which files exist
  const refused: Result<Uint8Array> = {
    ok: false,
    error: `Arquivo não encontrado nas pastas permitidas (${dirs.join('; ')}).`,
  }
  // network paths (\\host\share, //host/share) are refused before any file system call: on Windows,
  // just opening one sends the user's credentials (NTLM hash) to that host
  if (/^[\\/]{2}/.test(path.trim())) return refused
  // lexical check first, so nothing outside the folders is ever opened; relative paths are tried in each folder
  const candidates = isAbsolute(path) ? [resolve(path)] : dirs.map((d) => resolve(d, path))
  const candidate = candidates.find((c) => dirs.some((d) => isInside(resolve(d), c)))
  if (!candidate) return refused
  let real: string
  try {
    real = await realpath(candidate)
  } catch {
    return refused
  }
  // and again after symlinks are followed
  const roots = await Promise.all(dirs.map((p) => realpath(resolve(p)).catch(() => null)))
  if (!roots.some((r) => r && isInside(r, real))) return refused
  const info = await stat(real)
  if (!info.isFile()) return { ok: false, error: 'O caminho não é um arquivo.' }
  if (info.size > MAX_BYTES) return { ok: false, error: sizeExceededMessage(info.size) }
  return { ok: true, value: new Uint8Array(await readFile(real)) }
}
