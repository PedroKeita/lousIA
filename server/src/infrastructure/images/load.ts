import type { ImageSize } from '../../../../shared/board.ts'
import type { Result } from '../../domain/board/lesson.ts'
import { saveToCache } from './cache.ts'
import { readLocalFile } from './local-files.ts'
import { downloadImage, type FetchOptions } from './network.ts'
import { sanitizeSvg } from './svg.ts'
import { detectImage, FORMATS, MAX_BYTES, type DetectedImage } from './image-type.ts'

/** Longest side shown on the board for each size. */
const LONGEST_SIDE: Record<ImageSize, number> = { small: 160, medium: 260, large: 380 }

export interface ReadyImage {
  /** Path served by the server itself, e.g. /images/<sha256>.png */
  src: string
  mime: string
  /** Display size (aspect ratio kept). */
  w: number
  h: number
}

export interface ImageDependencies {
  download: (url: string) => Promise<Result<Uint8Array>>
  readLocal: (path: string) => Promise<Result<Uint8Array>>
  save: typeof saveToCache
}

export const defaultDependencies = (fetchOpts: FetchOptions = {}): ImageDependencies => ({
  download: (url) => downloadImage(url, fetchOpts),
  readLocal: (c) => readLocalFile(c),
  save: saveToCache,
})

export function displaySize(w: number, h: number, size: ImageSize): { w: number; h: number } {
  const scale = LONGEST_SIDE[size] / Math.max(w, h)
  return { w: Math.round(w * scale), h: Math.round(h * scale) }
}

const looksLikeUrl = (s: string) => /^[a-z][a-z0-9+.-]*:\/\//i.test(s)

/** board_image: URL or local file → validated → cache → ready for the board. */
export async function loadImage(source: string, size: ImageSize, deps: ImageDependencies): Promise<Result<ReadyImage>> {
  const bytes = looksLikeUrl(source) ? await deps.download(source) : await deps.readLocal(source)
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

/** board_image with svg: SVG written by Claude → sanitized → cache. */
export async function loadIllustration(svg: string, size: ImageSize, deps: Pick<ImageDependencies, 'save'>): Promise<Result<ReadyImage>> {
  const clean = sanitizeSvg(svg)
  if (!clean.ok) return clean
  const bytes = new TextEncoder().encode(clean.value)
  const kind = detectImage(bytes)
  if (!kind.ok) return { ok: false, error: 'Invalid SVG. Include a viewBox (e.g. viewBox="0 0 200 120") or width/height.' }
  return finalize(bytes, { ...kind.value, ext: 'svg', mime: FORMATS.svg }, size, deps)
}

async function finalize(
  bytes: Uint8Array,
  kind: DetectedImage,
  size: ImageSize,
  deps: Pick<ImageDependencies, 'save'>,
): Promise<Result<ReadyImage>> {
  const name = await deps.save(bytes, kind.ext)
  return { ok: true, value: { src: `/images/${name}`, mime: kind.mime, ...displaySize(kind.w, kind.h, size) } }
}
