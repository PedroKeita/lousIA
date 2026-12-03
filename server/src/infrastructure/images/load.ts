import type { ImageSize } from '../../../../shared/board.ts'
import type { Result } from '../../domain/board/lesson.ts'
import { saveToCache } from './cache.ts'
import { readLocalFile } from './local-files.ts'
import { downloadImage, type FetchOptions } from './network.ts'
import { sanitizeSvg } from './svg.ts'
import { detectImage, FORMATS, MAX_BYTES, type DetectedImage } from './image-type.ts'

/** Longest side shown on the board for each size. */
const LONGEST_SIDE: Record<ImageSize, number> = { pequena: 160, media: 260, grande: 380 }

export interface ReadyImage {
  /** Path served by the server itself, e.g. /imagens/<sha256>.png */
  src: string
  mime: string
  /** Display size (aspect ratio kept). */
  w: number
  h: number
}

export interface ImageDependencies {
  baixar: (url: string) => Promise<Result<Uint8Array>>
  lerLocal: (path: string) => Promise<Result<Uint8Array>>
  salvar: typeof saveToCache
}

export const defaultDependencies = (fetchOpts: FetchOptions = {}): ImageDependencies => ({
  baixar: (url) => downloadImage(url, fetchOpts),
  lerLocal: (c) => readLocalFile(c),
  salvar: saveToCache,
})

export function displaySize(w: number, h: number, size: ImageSize): { w: number; h: number } {
  const scale = LONGEST_SIDE[size] / Math.max(w, h)
  return { w: Math.round(w * scale), h: Math.round(h * scale) }
}

const looksLikeUrl = (s: string) => /^[a-z][a-z0-9+.-]*:\/\//i.test(s)

/** lousa_imagem: URL or local file → validated → cache → ready for the board. */
export async function loadImage(source: string, size: ImageSize, deps: ImageDependencies): Promise<Result<ReadyImage>> {
  const bytes = looksLikeUrl(source) ? await deps.baixar(source) : await deps.lerLocal(source)
  if (!bytes.ok) return bytes
  const kind = detectImage(bytes.value)
  if (!kind.ok) return kind
  if (kind.value.ext === 'svg') {
    const svg = sanitizeSvg(new TextDecoder().decode(bytes.value), MAX_BYTES)
    if (!svg.ok) return svg
    return finalize(new TextEncoder().encode(svg.value), kind.value, size, deps)
  }
  return finalize(bytes.value, kind.value, size, deps)
}

/** lousa_ilustracao: SVG written by Claude → sanitized → cache. */
export async function loadIllustration(svg: string, size: ImageSize, deps: Pick<ImageDependencies, 'salvar'>): Promise<Result<ReadyImage>> {
  const clean = sanitizeSvg(svg)
  if (!clean.ok) return clean
  const bytes = new TextEncoder().encode(clean.value)
  const kind = detectImage(bytes)
  if (!kind.ok) return { ok: false, error: 'SVG inválido. Inclua viewBox (ex.: viewBox="0 0 200 120") ou width/height.' }
  return finalize(bytes, { ...kind.value, ext: 'svg', mime: FORMATS.svg }, size, deps)
}

async function finalize(
  bytes: Uint8Array,
  kind: DetectedImage,
  size: ImageSize,
  deps: Pick<ImageDependencies, 'salvar'>,
): Promise<Result<ReadyImage>> {
  const name = await deps.salvar(bytes, kind.ext)
  return { ok: true, value: { src: `/imagens/${name}`, mime: kind.mime, ...displaySize(kind.w, kind.h, size) } }
}
