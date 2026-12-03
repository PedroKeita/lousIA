import { imageSize } from 'image-size'
import type { Result } from '../../domain/board/lesson.ts'

export const MAX_BYTES = 5 * 1024 * 1024

export const FORMATS = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
} as const
export type Ext = keyof typeof FORMATS

export interface DetectedImage {
  ext: Ext
  mime: (typeof FORMATS)[Ext]
  /** Intrinsic dimensions (px). */
  w: number
  h: number
}

const ACCEPTED = 'png, jpg, webp, gif ou svg'
const SVG_DEFAULT = 512

/** Finds the type from the BYTES (never from the extension or Content-Type) and reads the dimensions. */
export function detectImage(bytes: Uint8Array): Result<DetectedImage> {
  if (bytes.byteLength === 0) return { ok: false, error: 'O arquivo está vazio.' }
  if (bytes.byteLength > MAX_BYTES) return { ok: false, error: sizeExceededMessage(bytes.byteLength) }
  let info: ReturnType<typeof imageSize>
  try {
    info = imageSize(bytes)
  } catch {
    return { ok: false, error: `Isso não parece ser uma imagem válida. Use ${ACCEPTED}.` }
  }
  const ext = (info.type === 'jpeg' ? 'jpg' : info.type) as string
  if (!(ext in FORMATS)) return { ok: false, error: `Formato "${info.type}" não aceito. Use ${ACCEPTED}.` }
  const w = info.width ?? (ext === 'svg' ? SVG_DEFAULT : 0)
  const h = info.height ?? (ext === 'svg' ? SVG_DEFAULT : 0)
  if (!w || !h) return { ok: false, error: 'Não consegui ler as dimensões da imagem.' }
  return { ok: true, value: { ext: ext as Ext, mime: FORMATS[ext as Ext], w, h } }
}

export function sizeExceededMessage(bytes: number): string {
  return `A imagem tem ${(bytes / 1024 / 1024).toFixed(1)} MB (limite 5 MB). Escolha uma versão menor (ex.: miniatura da Wikimedia com /thumb/…/800px-).`
}
