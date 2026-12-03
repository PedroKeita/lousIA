import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sanitizarSvg } from '../../../../server/src/infrastructure/images/svg.ts'
import { detectarImagem } from '../../../../server/src/infrastructure/images/image-type.ts'
import { lerArquivoLocal } from '../../../../server/src/infrastructure/images/local-files.ts'
import { carregarIlustracao, carregarImagem, tamanhoExibicao } from '../../../../server/src/infrastructure/images/load.ts'
import { NOME_CACHE, salvarNoCache } from '../../../../server/src/infrastructure/images/cache.ts'
import { pngHeader } from '../../../fixtures/images.ts'

describe('sanitizarSvg', () => {
  const ok = (svg: string) => {
    const r = sanitizarSvg(svg)
    if (!r.ok) throw new Error(r.error)
    return r.value
  }

  it('remove script, eventos on*, foreignObject e href externo; mantém âncora interna', () => {
    const out = ok(`<svg viewBox="0 0 10 10" onload="alert(1)">
      <script>alert(1)</script>
      <foreignObject><div>x</div></foreignObject>
      <defs><linearGradient id="g"/></defs>
      <a href="https://evil.example"><circle r="3" onclick="steal()"/></a>
      <rect fill="url(#g)" width="5" height="5"/>
      <image href="https://evil.example/x.png"/>
    </svg>`)
    expect(out).not.toMatch(/script|onload|onclick|foreignObject|evil\.example/i)
    expect(out).toMatch(/<rect/)
    expect(out).toMatch(/url\(#g\)/)
    expect(out).toMatch(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/)
  })

  it('remove javascript: em href', () => {
    expect(ok('<svg viewBox="0 0 1 1"><a href="javascript:alert(1)"><rect/></a></svg>')).not.toMatch(/javascript/i)
  })

  it('mantém <use> apontando para dentro do próprio SVG e as cores em style', () => {
    const out = ok(
      '<svg viewBox="0 0 10 10"><defs><circle id="c" r="2"/></defs><use href="#c"/><rect style="fill:red" width="5" height="5"/></svg>',
    )
    expect(out).toMatch(/<use/)
    expect(out).toMatch(/style="fill:red"/)
  })

  it('recusa url() externa dentro de style (não é só âncora interna)', () => {
    expect(
      sanitizarSvg('<svg viewBox="0 0 1 1"><rect style="fill:url(https://evil.example/x.svg#a)" width="1" height="1"/></svg>').ok,
    ).toBe(false)
  })

  it('SVG sem viewBox nem width/height ganha viewBox padrão (não é recusado)', () => {
    expect(ok('<svg><rect width="5" height="5"/></svg>')).toMatch(/viewBox="0 0 512 512"/)
  })

  it('recusa acima de 20 KB e o que não é SVG', () => {
    expect(sanitizarSvg(`<svg>${'x'.repeat(21 * 1024)}</svg>`).ok).toBe(false)
    expect(sanitizarSvg('<html><body/></html>').ok).toBe(false)
  })
})

describe('detectarImagem', () => {
  it('detecta pelo conteúdo, não pela extensão', () => {
    const r = detectarImagem(pngHeader(400, 200))
    expect(r).toEqual({ ok: true, value: { ext: 'png', mime: 'image/png', w: 400, h: 200 } })
  })

  it('recusa o que não é imagem (tipo errado)', () => {
    const r = detectarImagem(new TextEncoder().encode('%PDF-1.7 não sou imagem'))
    expect(r.ok).toBe(false)
  })

  it('recusa maior que 5 MB', () => {
    const r = detectarImagem(new Uint8Array(5 * 1024 * 1024 + 1))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/limite 5 MB/)
  })
})

describe('arquivo local + cache', () => {
  let raiz: string
  let liberada: string
  let fora: string

  beforeAll(async () => {
    raiz = await mkdtemp(join(tmpdir(), 'lousa-'))
    liberada = join(raiz, 'liberada')
    fora = join(raiz, 'fora')
    await mkdir(liberada)
    await mkdir(fora)
    await writeFile(join(liberada, 'mapa.png'), pngHeader(300, 600))
    await writeFile(join(fora, 'segredo.png'), pngHeader(10, 10))
    await writeFile(join(liberada, 'grande.png'), Buffer.alloc(5 * 1024 * 1024 + 10))
  })
  afterAll(() => rm(raiz, { recursive: true, force: true }))

  it('lê arquivo dentro da pasta liberada', async () => {
    expect((await lerArquivoLocal(join(liberada, 'mapa.png'), [liberada])).ok).toBe(true)
  })

  it('recusa fora da pasta, inclusive com ..', async () => {
    expect((await lerArquivoLocal(join(fora, 'segredo.png'), [liberada])).ok).toBe(false)
    expect((await lerArquivoLocal(join(liberada, '..', 'fora', 'segredo.png'), [liberada])).ok).toBe(false)
  })

  it('recusa quando nenhuma pasta foi liberada', async () => {
    const r = await lerArquivoLocal(join(liberada, 'mapa.png'), [])
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/LOUSA_PASTAS_IMAGENS/)
  })

  it('recusa arquivo local maior que 5 MB', async () => {
    expect((await lerArquivoLocal(join(liberada, 'grande.png'), [liberada])).ok).toBe(false)
  })

  it('cache por hash: mesmo conteúdo → mesmo arquivo', async () => {
    const pasta = join(raiz, 'cache')
    const a = await salvarNoCache(pngHeader(1, 1), 'png', pasta)
    const b = await salvarNoCache(pngHeader(1, 1), 'png', pasta)
    expect(a).toBe(b)
    expect(a).toMatch(NOME_CACHE)
    expect((await readFile(join(pasta, a))).byteLength).toBeGreaterThan(0)
  })

  it('carregarImagem mantém a proporção no tamanho de exibição', async () => {
    const pasta = join(raiz, 'cache2')
    const r = await carregarImagem(join(liberada, 'mapa.png'), 'media', {
      baixar: async () => ({ ok: false, error: 'sem rede' }),
      lerLocal: (c) => lerArquivoLocal(c, [liberada]),
      salvar: (bytes, ext) => salvarNoCache(bytes, ext, pasta),
    })
    expect(r.ok && { w: r.value.w, h: r.value.h }).toEqual({ w: 130, h: 260 })
    expect(r.ok && r.value.src).toMatch(/^\/imagens\/[a-f0-9]{64}\.png$/)
  })

  it('carregarIlustracao sanitiza e salva como svg', async () => {
    const pasta = join(raiz, 'cache3')
    const r = await carregarIlustracao('<svg viewBox="0 0 200 100"><script>x</script><circle cx="50" cy="50" r="40"/></svg>', 'grande', {
      salvar: (bytes, ext) => salvarNoCache(bytes, ext, pasta),
    })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.value).toMatchObject({ mime: 'image/svg+xml', w: 380, h: 190 })
    const salvo = await readFile(join(pasta, r.value.src.split('/').pop()!), 'utf8')
    expect(salvo).not.toMatch(/script/)
  })

  it('tamanhoExibicao: lado maior por tamanho', () => {
    expect(tamanhoExibicao(1000, 500, 'pequena')).toEqual({ w: 160, h: 80 })
    expect(tamanhoExibicao(500, 1000, 'grande')).toEqual({ w: 190, h: 380 })
  })
})
