import { imageSize } from 'image-size'
import type { Result } from '../../domain/board/lesson.ts'

export const MAX_BYTES = 5 * 1024 * 1024

export const FORMATOS = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
} as const
export type Ext = keyof typeof FORMATOS

export interface ImagemDetectada {
  ext: Ext
  mime: (typeof FORMATOS)[Ext]
  /** Dimensões intrínsecas (px). */
  w: number
  h: number
}

const ACEITOS = 'png, jpg, webp, gif ou svg'
const SVG_DEFAULT = 512

/** Descobre o tipo pelos BYTES (nunca pela extensão ou Content-Type) e lê as dimensões. */
export function detectarImagem(bytes: Uint8Array): Result<ImagemDetectada> {
  if (bytes.byteLength === 0) return { ok: false, error: 'O arquivo está vazio.' }
  if (bytes.byteLength > MAX_BYTES) return { ok: false, error: tamanhoExcedido(bytes.byteLength) }
  let info: ReturnType<typeof imageSize>
  try {
    info = imageSize(bytes)
  } catch {
    return { ok: false, error: `Isso não parece ser uma imagem válida. Use ${ACEITOS}.` }
  }
  const ext = (info.type === 'jpeg' ? 'jpg' : info.type) as string
  if (!(ext in FORMATOS)) return { ok: false, error: `Formato "${info.type}" não aceito. Use ${ACEITOS}.` }
  const w = info.width ?? (ext === 'svg' ? SVG_DEFAULT : 0)
  const h = info.height ?? (ext === 'svg' ? SVG_DEFAULT : 0)
  if (!w || !h) return { ok: false, error: 'Não consegui ler as dimensões da imagem.' }
  return { ok: true, value: { ext: ext as Ext, mime: FORMATOS[ext as Ext], w, h } }
}

export function tamanhoExcedido(bytes: number): string {
  return `A imagem tem ${(bytes / 1024 / 1024).toFixed(1)} MB (limite 5 MB). Escolha uma versão menor (ex.: miniatura da Wikimedia com /thumb/…/800px-).`
}
