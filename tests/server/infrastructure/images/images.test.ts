import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtemp, mkdir, readdir, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sanitizeSvg } from '../../../../server/src/infrastructure/images/svg.ts'
import { detectImage } from '../../../../server/src/infrastructure/images/image-type.ts'
import { readLocalFile } from '../../../../server/src/infrastructure/images/local-files.ts'
import { loadIllustration, loadImage, displaySize } from '../../../../server/src/infrastructure/images/load.ts'
import { CACHE_FILE_NAME, saveToCache } from '../../../../server/src/infrastructure/images/cache.ts'
import { pngHeader } from '../../../fixtures/images.ts'

describe('sanitizarSvg', () => {
  const ok = (svg: string) => {
    const r = sanitizeSvg(svg)
    if (!r.ok) throw new Error(r.error)
    return r.value
  }

  it('removes script, on* events, foreignObject and external href; keeps internal anchors', () => {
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

  it('keeps <use> pointing inside the SVG itself and colours in style', () => {
    const out = ok(
      '<svg viewBox="0 0 10 10"><defs><circle id="c" r="2"/></defs><use href="#c"/><rect style="fill:red" width="5" height="5"/></svg>',
    )
    expect(out).toMatch(/<use/)
    expect(out).toMatch(/style="fill:red"/)
  })

  it('refuses an external url() inside style (not only an internal anchor)', () => {
    expect(sanitizeSvg('<svg viewBox="0 0 1 1"><rect style="fill:url(https://evil.example/x.svg#a)" width="1" height="1"/></svg>').ok).toBe(
      false,
    )
  })

  it('gives an SVG without viewBox or width/height a default viewBox (not refused)', () => {
    expect(ok('<svg><rect width="5" height="5"/></svg>')).toMatch(/viewBox="0 0 512 512"/)
  })

  it('refuses anything over 20 KB and anything that is not SVG', () => {
    expect(sanitizeSvg(`<svg>${'x'.repeat(21 * 1024)}</svg>`).ok).toBe(false)
    expect(sanitizeSvg('<html><body/></html>').ok).toBe(false)
  })
})

describe('detectarImagem', () => {
  it('detects by content, not by extension', () => {
    const r = detectImage(pngHeader(400, 200))
    expect(r).toEqual({ ok: true, value: { ext: 'png', mime: 'image/png', w: 400, h: 200 } })
  })

  it('refuses what is not an image (wrong type)', () => {
    const r = detectImage(new TextEncoder().encode('%PDF-1.7 não sou imagem'))
    expect(r.ok).toBe(false)
  })

  it('refuses anything over 5 MB', () => {
    const r = detectImage(new Uint8Array(5 * 1024 * 1024 + 1))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/limite 5 MB/)
  })
})

describe('arquivo local + cache', () => {
  let root: string
  let allowed: string
  let outside: string

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'lousa-'))
    allowed = join(root, 'liberada')
    outside = join(root, 'fora')
    await mkdir(allowed)
    await mkdir(outside)
    await writeFile(join(allowed, 'mapa.png'), pngHeader(300, 600))
    await writeFile(join(outside, 'segredo.png'), pngHeader(10, 10))
    await writeFile(join(allowed, 'grande.png'), Buffer.alloc(5 * 1024 * 1024 + 10))
  })
  afterAll(() => rm(root, { recursive: true, force: true }))

  it('reads a file inside the allowed folder', async () => {
    expect((await readLocalFile(join(allowed, 'mapa.png'), [allowed])).ok).toBe(true)
  })

  it('refuses outside the folder, including with ..', async () => {
    expect((await readLocalFile(join(outside, 'segredo.png'), [allowed])).ok).toBe(false)
    expect((await readLocalFile(join(allowed, '..', 'fora', 'segredo.png'), [allowed])).ok).toBe(false)
  })

  it('accepts a path relative to an allowed folder', async () => {
    expect((await readLocalFile('mapa.png', [allowed])).ok).toBe(true)
  })

  it('refuses UNC/network paths before touching the file system, with the same message as outside', async () => {
    const unc = await readLocalFile('\\\\attacker\\share\\x.png', [allowed])
    const slashes = await readLocalFile('//attacker/share/x.png', [allowed])
    const missing = await readLocalFile(join(outside, 'nao-existe.png'), [allowed])
    const outsideFile = await readLocalFile(join(outside, 'segredo.png'), [allowed])
    for (const r of [unc, slashes, missing]) expect(r).toEqual(outsideFile)
  })

  it('refuses when no folder was allowed', async () => {
    const r = await readLocalFile(join(allowed, 'mapa.png'), [])
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/LOUSA_PASTAS_IMAGENS/)
  })

  it('refuses a local file over 5 MB', async () => {
    expect((await readLocalFile(join(allowed, 'grande.png'), [allowed])).ok).toBe(false)
  })

  it('keeps the cache under its cap, evicting the least recently used image but never the new one', async () => {
    const dir = join(root, 'cache-lru')
    const old = await saveToCache(pngHeader(1, 1), 'png', dir, 1e9)
    const used = await saveToCache(pngHeader(2, 2), 'png', dir, 1e9)
    const past = new Date(2020, 0, 1)
    await utimes(join(dir, old), past, past)
    await utimes(join(dir, used), past, new Date(2020, 0, 2))
    await saveToCache(pngHeader(2, 2), 'png', dir, 1e9) // a hit makes it the most recent
    const size = (await stat(join(dir, old))).size
    const fresh = await saveToCache(pngHeader(3, 3), 'png', dir, size * 2)
    expect((await readdir(dir)).sort()).toEqual([fresh, used].sort())
  })

  it('caches by hash: same content → same file', async () => {
    const dir = join(root, 'cache')
    const a = await saveToCache(pngHeader(1, 1), 'png', dir)
    const b = await saveToCache(pngHeader(1, 1), 'png', dir)
    expect(a).toBe(b)
    expect(a).toMatch(CACHE_FILE_NAME)
    expect((await readFile(join(dir, a))).byteLength).toBeGreaterThan(0)
  })

  it('loadImage keeps the aspect ratio in the display size', async () => {
    const dir = join(root, 'cache2')
    const r = await loadImage(join(allowed, 'mapa.png'), 'medium', {
      download: async () => ({ ok: false, error: 'sem rede' }),
      readLocal: (c) => readLocalFile(c, [allowed]),
      save: (bytes, ext) => saveToCache(bytes, ext, dir),
    })
    expect(r.ok && { w: r.value.w, h: r.value.h }).toEqual({ w: 130, h: 260 })
    expect(r.ok && r.value.src).toMatch(/^\/images\/[a-f0-9]{64}\.png$/)
  })

  it('carregarIlustracao sanitiza e salva como svg', async () => {
    const dir = join(root, 'cache3')
    const r = await loadIllustration('<svg viewBox="0 0 200 100"><script>x</script><circle cx="50" cy="50" r="40"/></svg>', 'large', {
      save: (bytes, ext) => saveToCache(bytes, ext, dir),
    })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.value).toMatchObject({ mime: 'image/svg+xml', w: 380, h: 190 })
    const saved = await readFile(join(dir, r.value.src.split('/').pop()!), 'utf8')
    expect(saved).not.toMatch(/script/)
  })

  it('tamanhoExibicao: lado maior por tamanho', () => {
    expect(displaySize(1000, 500, 'small')).toEqual({ w: 160, h: 80 })
    expect(displaySize(500, 1000, 'large')).toEqual({ w: 190, h: 380 })
  })
})
