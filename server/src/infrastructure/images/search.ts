import { MAX_BYTES } from './image-type.ts'

/** Wikimedia Commons public API (no key). LousIA identifies itself in the User-Agent. */
const API = 'https://commons.wikimedia.org/w/api.php'
const USER_AGENT = 'LousIA/0.1 (lousa local de estudo)'
const MAX_CANDIDATES = 5
const TIMEOUT_MS = 20_000
const ACCEPTED_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml'])

export interface ImageCandidate {
  title: string
  /** Direct file address (without tracking parameters). Goes to board_image. */
  url: string
  width: number
  height: number
  license: string
  page: string
}

/** Strips the "?utm_..." the API appends: the address stays stable and clean. */
export function cleanUrl(url: string): string {
  const u = new URL(url)
  u.search = ''
  return u.toString()
}

/**
 * Searches files on Wikimedia Commons and returns candidates ready for board_image.
 * Only image files the board accepts and within the size limit; in Commons' own order.
 */
export async function searchImages(term: string, fetcher: typeof fetch = fetch): Promise<ImageCandidate[]> {
  const search = new URL(API)
  search.search = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: `${term} filetype:bitmap|drawing`,
    gsrnamespace: '6',
    gsrlimit: String(MAX_CANDIDATES * 2),
    prop: 'imageinfo',
    iiprop: 'url|size|mime|extmetadata',
    format: 'json',
    origin: '*',
  }).toString()

  const res = await fetcher(search, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`a Wikimedia respondeu ${res.status}`)
  const json = (await res.json()) as { query?: { pages?: Record<string, CommonsPage> } }
  const pages = Object.values(json.query?.pages ?? {})

  return pages
    .map((p) => ({ p, info: p.imageinfo?.[0] }))
    .filter(({ info }) => info && ACCEPTED_MIMES.has(info.mime) && info.size <= MAX_BYTES && info.url)
    .sort((a, b) => (a.p.index ?? 0) - (b.p.index ?? 0))
    .slice(0, MAX_CANDIDATES)
    .map(({ p, info }) => ({
      title: (p.title ?? '').replace(/^Ficheiro:|^File:/, ''),
      url: cleanUrl(info!.url),
      width: info!.width,
      height: info!.height,
      license: info!.extmetadata?.LicenseShortName?.value ?? 'licença não informada',
      page: info!.descriptionurl,
    }))
}

interface CommonsPage {
  title?: string
  index?: number
  imageinfo?: {
    url: string
    descriptionurl: string
    size: number
    mime: string
    width: number
    height: number
    extmetadata?: { LicenseShortName?: { value: string } }
  }[]
}

/** Text for Claude to pick a candidate. */
export function formatCandidates(term: string, candidates: ImageCandidate[]): string {
  if (candidates.length === 0) return `Nenhuma imagem livre encontrada para "${term}". Tente outros termos em inglês.`
  const lines = candidates.map((c, i) => `${i + 1}. ${c.title} (${c.width}×${c.height}, ${c.license})\n   url: ${c.url}`)
  return `Candidatos para "${term}" (escolha um e chame board_image com a url; cite a licença):\n${lines.join('\n')}`
}
