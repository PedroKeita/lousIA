import { describe, expect, it } from 'vitest'
import { buscarImagens, enderecoLimpo, formatarCandidatos } from '../../../../server/src/infrastructure/images/search.ts'

const resposta = (paginas: unknown) =>
  new Response(JSON.stringify({ query: { pages: paginas } }), { status: 200, headers: { 'Content-Type': 'application/json' } })

describe('busca de imagens (Wikimedia Commons)', () => {
  it('devolve candidatos com url limpa, licença e só formatos aceitos', async () => {
    const fetcher = (async () =>
      resposta({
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
    const r = await buscarImagens('brazil map', fetcher)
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

  it('sem resultados: mensagem orienta a tentar outros termos', async () => {
    const fetcher = (async () => resposta(undefined)) as unknown as typeof fetch
    const r = await buscarImagens('xyzzy', fetcher)
    expect(formatarCandidatos('xyzzy', r)).toMatch(/Nenhuma imagem livre encontrada/)
  })

  it('erro da API vira exceção clara', async () => {
    const fetcher = (async () => new Response('x', { status: 503 })) as unknown as typeof fetch
    await expect(buscarImagens('mapa', fetcher)).rejects.toThrow(/503/)
  })

  it('enderecoLimpo tira o rastreio e mantém o caminho', () => {
    expect(enderecoLimpo('https://upload.wikimedia.org/x/y.png?utm_source=a&utm_campaign=b')).toBe('https://upload.wikimedia.org/x/y.png')
  })
})
