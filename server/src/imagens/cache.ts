import { createHash } from 'node:crypto'
import { mkdir, writeFile, access } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Ext } from './tipo.ts'

/** Nome de arquivo aceito na rota /imagens/: sha256 + extensão conhecida. Nada mais passa. */
export const NOME_CACHE = /^[a-f0-9]{64}\.(png|jpg|webp|gif|svg)$/

/**
 * Pasta do cache: LOUSA_CACHE_DIR ou <raiz do projeto>/.lousa-cache/imagens.
 * A raiz é achada a partir deste arquivo, então dev (server/src) e build (dist) usam a MESMA pasta:
 * assim o modo relay funciona (a instância principal serve o que a outra gravou).
 */
export function pastaCache(): string {
  if (process.env.LOUSA_CACHE_DIR) return resolve(process.env.LOUSA_CACHE_DIR)
  const here = dirname(fileURLToPath(import.meta.url))
  const raiz = here.includes(`${join('server', 'src')}`) ? resolve(here, '..', '..', '..') : resolve(here, '..')
  return join(raiz, '.lousa-cache', 'imagens')
}

/** Grava pelo hash do conteúdo (idempotente) e devolve o nome do arquivo. */
export async function salvarNoCache(bytes: Uint8Array, ext: Ext, pasta = pastaCache()): Promise<string> {
  const nome = `${createHash('sha256').update(bytes).digest('hex')}.${ext}`
  const arquivo = join(pasta, nome)
  await mkdir(pasta, { recursive: true })
  const existe = await access(arquivo).then(
    () => true,
    () => false,
  )
  if (!existe) await writeFile(arquivo, bytes)
  return nome
}
