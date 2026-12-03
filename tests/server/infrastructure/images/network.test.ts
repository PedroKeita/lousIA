import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import {
  downloadImage,
  isPublicAddress,
  wikimediaThumbnail,
  validateUrl,
  type Resolver,
} from '../../../../server/src/infrastructure/images/network.ts'
import { pngHeader } from '../../../fixtures/images.ts'

const resolveTo =
  (...ips: string[]): Resolver =>
  (_host, cb) =>
    cb(
      null,
      ips.map((address) => ({ address, family: address.includes(':') ? 6 : 4 })),
    )

describe('validarUrl / enderecoPublico', () => {
  it('accepts public https and http', () => {
    expect(validateUrl('https://upload.wikimedia.org/a.png').ok).toBe(true)
    expect(validateUrl('http://example.com/a.jpg').ok).toBe(true)
  })

  it.each([
    'http://localhost/a.png',
    'https://127.0.0.1/a.png',
    'http://10.0.0.5/a.png',
    'http://192.168.1.10/x.png',
    'http://[::1]/a.png',
    'http://169.254.169.254/latest',
    'http://foo.local/a.png',
  ])('recusa endereço local/privado: %s', (url) => {
    const r = validateUrl(url)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/privados/)
  })

  it('recusa outros protocolos e credenciais', () => {
    expect(validateUrl('ftp://example.com/a.png').ok).toBe(false)
    expect(validateUrl('file:///etc/passwd').ok).toBe(false)
    expect(validateUrl('https://user:pw@example.com/a.png').ok).toBe(false)
  })

  it('classifica IPs', () => {
    expect(isPublicAddress('93.184.216.34')).toBe(true)
    for (const ip of [
      '127.0.0.1',
      '10.1.2.3',
      '172.16.0.1',
      '192.168.0.1',
      '100.64.0.1',
      '169.254.1.1',
      '::1',
      'fc00::1',
      'fe80::1',
      '::ffff:127.0.0.1',
      '0.0.0.0',
    ]) {
      expect(isPublicAddress(ip), ip).toBe(false)
    }
  })
})

describe('baixarImagem', () => {
  let server: Server
  let base: string
  const big = Buffer.alloc(6 * 1024 * 1024, 1)

  beforeAll(async () => {
    server = createServer((req, res) => {
      if (req.url === '/ok.png') return res.end(Buffer.from(pngHeader(400, 200)))
      if (req.url === '/big.png') return res.end(big) // no reliable content-length: chunked
      if (req.url === '/redirect') return res.writeHead(302, { Location: '/ok.png' }).end()
      if (req.url === '/redirect-private') return res.writeHead(302, { Location: 'http://127.0.0.1/x.png' }).end()
      if (req.url === '/slow') return setTimeout(() => res.end('x'), 2000)
      res.writeHead(404).end()
    })
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    base = `http://img.test:${(server.address() as AddressInfo).port}`
  })
  afterAll(() => new Promise<void>((r) => server.close(() => r())))

  // fake DNS: img.test → 127.0.0.1; ipPermitido lets the local test server through
  const opts = { resolver: resolveTo('127.0.0.1'), ipPermitido: () => true }

  it('downloads an image', async () => {
    const r = await downloadImage(`${base}/ok.png`, opts)
    expect(r.ok).toBe(true)
  })

  it('segue redirecionamento e revalida o destino', async () => {
    expect((await downloadImage(`${base}/redirect`, opts)).ok).toBe(true)
    const r = await downloadImage(`${base}/redirect-private`, opts)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/privados/)
  })

  it('cuts off a file over 5 MB', async () => {
    const r = await downloadImage(`${base}/big.png`, opts)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/limite 5 MB/)
  })

  it('respeita o timeout', async () => {
    const r = await downloadImage(`${base}/slow`, { ...opts, timeoutMs: 300 })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/10 s|passou/)
  })

  it('refuses a domain that resolves to a private IP (DNS protection)', async () => {
    const r = await downloadImage(`${base}/ok.png`, { resolver: resolveTo('127.0.0.1') })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/privados/)
  })

  it('refuses if ANY resolved address is private', async () => {
    const r = await downloadImage('http://misto.test/a.png', { resolver: resolveTo('93.184.216.34', '10.0.0.1') })
    expect(r.ok).toBe(false)
  })

  it('erro claro em 404', async () => {
    const r = await downloadImage(`${base}/nada.png`, opts)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/404/)
  })
})

describe('Wikimedia thumbnail fallback', () => {
  it('recognises thumbnails and orders the standard widths by proximity', () => {
    const t = wikimediaThumbnail('https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Sol.png/400px-Sol.png')
    expect(t?.largura).toBe(400)
    expect(t?.alternativas).toEqual([330, 500, 250, 960, 1280])
    expect(t?.comLargura(330)).toBe('https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Sol.png/330px-Sol.png')
    expect(wikimediaThumbnail('https://upload.wikimedia.org/wikipedia/commons/a/ab/Sol.png')).toBeNull()
    expect(wikimediaThumbnail('https://example.com/thumb/a/400px-Sol.png')).toBeNull()
  })

  describe('download', () => {
    let server: Server
    let port: number
    const requests: string[] = []
    beforeAll(async () => {
      server = createServer((req, res) => {
        requests.push(req.url ?? '')
        if (req.url?.endsWith('/330px-Sol.png')) return res.end(Buffer.from(pngHeader(330, 330)))
        if (req.url?.includes('/thumb/')) return res.writeHead(400).end('bad width')
        res.writeHead(404).end()
      })
      await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
      port = (server.address() as AddressInfo).port
    })
    afterAll(() => new Promise<void>((r) => server.close(() => r())))
    const opts = { resolver: resolveTo('127.0.0.1'), ipPermitido: () => true }

    it('400 at the requested width → tries the nearest standard width', async () => {
      requests.length = 0
      const r = await downloadImage(`http://upload.wikimedia.org:${port}/wikipedia/commons/thumb/a/ab/Sol.png/400px-Sol.png`, opts)
      expect(r.ok).toBe(true)
      expect(requests).toEqual([
        '/wikipedia/commons/thumb/a/ab/Sol.png/400px-Sol.png',
        '/wikipedia/commons/thumb/a/ab/Sol.png/330px-Sol.png',
      ])
    })

    it('when no width works, the error explains what was tried (max. 3 attempts)', async () => {
      requests.length = 0
      const r = await downloadImage(`http://upload.wikimedia.org:${port}/wikipedia/commons/thumb/a/ab/Lua.png/1000px-Lua.png`, opts)
      expect(r.ok).toBe(false)
      if (!r.ok) expect(r.error).toMatch(/larguras padrão da Wikimedia \(960, 1280, 500 px\)/)
      expect(requests).toHaveLength(4)
    })

    it('outside Wikimedia, 400 is just an error (no extra attempts)', async () => {
      requests.length = 0
      const r = await downloadImage(`http://img.test:${port}/x/thumb/400px-A.png`, opts)
      expect(r.ok).toBe(false)
      expect(requests).toHaveLength(1)
    })
  })
})
