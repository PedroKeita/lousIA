import { realpath, stat, readFile } from 'node:fs/promises'
import { isAbsolute, relative, resolve } from 'node:path'
import type { Result } from '../../domain/board/lesson.ts'
import { MAX_BYTES, tamanhoExcedido } from './image-type.ts'

/** Pastas de LOUSA_PASTAS_IMAGENS (separadas por ;). */
function pastasPermitidas(env = process.env.LOUSA_PASTAS_IMAGENS): string[] {
  return (env ?? '')
    .split(';')
    .map((p) => p.trim())
    .filter(Boolean)
}

const dentro = (pasta: string, alvo: string) => {
  const rel = relative(pasta, alvo)
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

/** Lê um arquivo local SOMENTE se ele (resolvido, inclusive symlinks) estiver dentro de uma pasta permitida. */
export async function lerArquivoLocal(caminho: string, pastas: string[] = pastasPermitidas()): Promise<Result<Uint8Array>> {
  if (pastas.length === 0) {
    return {
      ok: false,
      error:
        'Arquivos locais estão desativados. Defina LOUSA_PASTAS_IMAGENS (pastas separadas por ;) na configuração do servidor, ou use uma URL https.',
    }
  }
  let real: string
  try {
    real = await realpath(resolve(caminho))
  } catch {
    return { ok: false, error: `Arquivo não encontrado: ${caminho}` }
  }
  const raizes = await Promise.all(pastas.map((p) => realpath(resolve(p)).catch(() => null)))
  if (!raizes.some((r) => r && dentro(r, real))) {
    return { ok: false, error: `Esse arquivo está fora das pastas permitidas (${pastas.join('; ')}).` }
  }
  const info = await stat(real)
  if (!info.isFile()) return { ok: false, error: 'O caminho não é um arquivo.' }
  if (info.size > MAX_BYTES) return { ok: false, error: tamanhoExcedido(info.size) }
  return { ok: true, value: new Uint8Array(await readFile(real)) }
}
