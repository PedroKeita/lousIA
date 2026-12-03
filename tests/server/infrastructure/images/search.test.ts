import { describe, expect, it } from 'vitest'
import { searchImages, cleanUrl, formatCandidates } from '../../../../server/src/infrastructure/images/search.ts'

const answer = (pages: unknown) =>
  new Response(JSON.stringify({ query: { pages: pages } }), { status: 200, headers: { 'Content-Type': 'application/json' } })

describe('image search (Wikimedia Commons)', () => {
  it('returns candidates with a clean url, a license and only accepted formats', async () => {
    const fetcher = (async () =>
      answer({
        '1': {
          title: 'Ficheiro:Brazil location map.svg',
          index: 1,
          imageinfo: [
            {
              url: 'https://upload.wikimedia.org/a/Brazil.svg?utm_source=x',
              descriptionurl: 'https://commons.wikimedia.org/wiki/File:Brazil.svg',
              size: 500_000,
              mime: 'image/svg+xml',
              width: 2000,
              height: 1984,
              extmetadata: { LicenseShortName: { value: 'CC BY-SA 4.0' } },
            },
          ],
        },
        '2': {
          title: 'File:Video.webm',
          index: 2,
          imageinfo: [
            { url: 'https://upload.wikimedia.org/v.webm', descriptionurl: 'x', size: 1000, mime: 'video/webm', width: 1, height: 1 },
          ],
        },
        '3': {
          title: 'File:Enorme.png',
          index: 3,
          imageinfo: [
            { url: 'https://upload.wikimedia.org/e.png', descriptionurl: 'x', size: 9_000_000, mime: 'image/png', width: 1, height: 1 },
          ],
        },
      })) as unknown as typeof fetch
    const r = await searchImages('brazil map', fetcher)
    expect(r).toEqual([
      {
        titulo: 'Brazil location map.svg',
        url: 'https://upload.wikimedia.org/a/Brazil.svg',
        largura: 2000,
        altura: 1984,
        licenca: 'CC BY-SA 4.0',
        pagina: 'https://commons.wikimedia.org/wiki/File:Brazil.svg',
      },
    ])
  })

  it('without results: the message suggests trying other terms', async () => {
    const fetcher = (async () => answer(undefined)) as unknown as typeof fetch
    const r = await searchImages('xyzzy', fetcher)
    expect(formatCandidates('xyzzy', r)).toMatch(/Nenhuma imagem livre encontrada/)
  })

  it('turns an API error into a clear exception', async () => {
    const fetcher = (async () => new Response('x', { status: 503 })) as unknown as typeof fetch
    await expect(searchImages('mapa', fetcher)).rejects.toThrow(/503/)
  })

  it('cleanUrl strips the tracking and keeps the path', () => {
    expect(cleanUrl('https://upload.wikimedia.org/x/y.png?utm_source=a&utm_campaign=b')).toBe('https://upload.wikimedia.org/x/y.png')
  })
})
