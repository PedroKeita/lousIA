import http from 'node:http'
import https from 'node:https'
import { lookup as dnsLookup, type LookupAddress } from 'node:dns'
import type { LookupFunction } from 'node:net'
import ipaddr from 'ipaddr.js'
import type { Result } from '../../domain/board/lesson.ts'
import { MAX_BYTES, sizeExceededMessage } from './image-type.ts'

const TIMEOUT_MS = 10_000
const MAX_REDIRECTS = 3
const USER_AGENT = 'LousIA/0.1 (lousa local de estudo)'

/** Public unicast addresses only. Rejects loopback, private, link-local, CGNAT, multicast, etc. */
export function isPublicAddress(ip: string): boolean {
  if (!ipaddr.isValid(ip)) return false
  let addr = ipaddr.parse(ip)
  if (addr.kind() === 'ipv6' && (addr as ipaddr.IPv6).isIPv4MappedAddress()) addr = (addr as ipaddr.IPv6).toIPv4Address()
  return addr.range() === 'unicast'
}

export type Resolver = (host: string, cb: (err: NodeJS.ErrnoException | null, addrs: LookupAddress[]) => void) => void

const defaultResolver: Resolver = (host, cb) => dnsLookup(host, { all: true }, cb)

export interface FetchOptions {
  resolver?: Resolver
  timeoutMs?: number
  maxBytes?: number
  /** Tests only (local server). Default: isPublicAddress. */
  ipPermitido?: (ip: string) => boolean
}

/** Validates the URL's shape before touching the network. */
export function validateUrl(raw: string): Result<URL> {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return { ok: false, error: 'URL inválida.' }
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return { ok: false, error: `Só http(s) é aceito (recebi "${url.protocol}").` }
  if (url.username || url.password) return { ok: false, error: 'URL com usuário/senha não é aceita.' }
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) return { ok: false, error: isPrivate() }
  if (ipaddr.isValid(host) && !isPublicAddress(host)) return { ok: false, error: isPrivate() }
  return { ok: true, value: url }
}

const isPrivate = () =>
  'Endereços locais/privados (localhost, 10.x, 192.168.x, ::1…) não são permitidos. Use uma URL pública, ex.: da Wikimedia Commons.'

/**
 * Downloads a public image. The DNS lookup is validated and PINNED on the connection (prevents DNS rebinding).
 * Redirects are revalidated; body capped at 5 MB; 10 s total timeout.
 */
export async function downloadImage(raw: string, opts: FetchOptions = {}): Promise<Result<Uint8Array>> {
  const deadline = Date.now() + (opts.timeoutMs ?? TIMEOUT_MS)
  const first = await downloadCapped(raw, opts, deadline)
  if (first.ok || first.status !== 400) return first

  // Wikimedia rejects (400) non-standard thumbnail widths: try the nearest standard widths
  const thumb = wikimediaThumbnail(raw)
  if (!thumb) return first
  for (const width of thumb.alternativas.slice(0, MAX_WIKIMEDIA_ATTEMPTS)) {
    if (Date.now() >= deadline) break
    const r = await downloadCapped(thumb.comLargura(width), opts, deadline)
    if (r.ok || r.status !== 400) return r
  }
  return {
    ok: false,
    error: `${first.error} Tentei também as larguras padrão da Wikimedia (${thumb.alternativas.slice(0, MAX_WIKIMEDIA_ATTEMPTS).join(', ')} px), sem sucesso.`,
  }
}

/** Thumbnail widths Wikimedia always generates. */
const WIKIMEDIA_WIDTHS = [250, 330, 500, 960, 1280] as const
const MAX_WIKIMEDIA_ATTEMPTS = 3

/**
 * Recognises a Wikimedia thumbnail: https://upload.wikimedia.org/.../thumb/.../<N>px-<file>
 * Returns the standard widths ordered from nearest to farthest from N.
 */
export function wikimediaThumbnail(raw: string): { largura: number; alternativas: number[]; comLargura: (w: number) => string } | null {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (!/(^|\.)wikimedia\.org$/.test(url.hostname) || !url.pathname.includes('/thumb/')) return null
  const m = /\/(\d+)px-([^/]+)$/.exec(url.pathname)
  if (!m) return null
  const width = Number(m[1])
  const alternatives = WIKIMEDIA_WIDTHS.filter((w) => w !== width).sort((a, b) => Math.abs(a - width) - Math.abs(b - width))
  return {
    largura: width,
    alternativas: alternatives,
    comLargura: (w) => {
      const created = new URL(url)
      created.pathname = url.pathname.replace(/\/\d+px-([^/]+)$/, `/${w}px-$1`)
      return created.toString()
    },
  }
}

type Download = { ok: true; value: Uint8Array } | { ok: false; error: string; status?: number }

async function downloadCapped(raw: string, opts: FetchOptions, deadline: number): Promise<Download> {
  let current = raw
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const url = validateUrl(current)
    if (!url.ok) return url
    const res = await request(url.value, opts, deadline)
    if (!res.ok) return res
    if ('redirect' in res.value) {
      current = new URL(res.value.redirect, url.value).toString()
      continue
    }
    return { ok: true, value: res.value.body }
  }
  return { ok: false, error: 'Redirecionamentos demais. Use o link direto do arquivo de imagem.' }
}

type Answer = { redirect: string } | { body: Uint8Array }
type ReviewOutcome<T> = { ok: true; value: T } | { ok: false; error: string; status?: number }

function request(url: URL, opts: FetchOptions, deadline: number): Promise<ReviewOutcome<Answer>> {
  const resolver = opts.resolver ?? defaultResolver
  const maxBytes = opts.maxBytes ?? MAX_BYTES
  const allowed = opts.ipPermitido ?? isPublicAddress
  const lookup: LookupFunction = (host, options, cb) => {
    resolver(host, (err, addrs) => {
      if (err) return cb(err, '', 4)
      const good = addrs.find((a) => allowed(a.address))
      if (!good || addrs.some((a) => !allowed(a.address))) {
        const e = Object.assign(new Error('PRIVATE_ADDRESS'), { code: 'EPRIVATE' }) as NodeJS.ErrnoException
        return cb(e, '', 4)
      }
      // returns ALL addresses (all already validated): Node tries IPv4/IPv6 until one connects
      if ((options as { all?: boolean }).all) return (cb as unknown as (e: null, a: LookupAddress[]) => void)(null, addrs)
      cb(null, good.address, good.family)
    })
  }

  return new Promise((resolve) => {
    const remaining = deadline - Date.now()
    if (remaining <= 0) return resolve({ ok: false, error: timedOut() })
    const lib = url.protocol === 'https:' ? https : http
    const req = lib.get(url, { lookup, headers: { 'User-Agent': USER_AGENT, Accept: 'image/*' }, timeout: remaining }, (res) => {
      const status = res.statusCode ?? 0
      if (status >= 300 && status < 400 && res.headers.location) {
        res.resume()
        return resolve({ ok: true, value: { redirect: res.headers.location } })
      }
      if (status !== 200) {
        res.resume()
        return resolve({ ok: false, status, error: `O servidor respondeu ${status}. Confira se o link é direto para a imagem.` })
      }
      const declared = Number(res.headers['content-length'] ?? 0)
      if (declared > maxBytes) {
        res.destroy()
        return resolve({ ok: false, error: sizeExceededMessage(declared) })
      }
      const parts: Buffer[] = []
      let total = 0
      res.on('data', (chunk: Buffer) => {
        total += chunk.length
        if (total > maxBytes) {
          res.destroy()
          resolve({ ok: false, error: sizeExceededMessage(total) })
          return
        }
        parts.push(chunk)
      })
      res.on('end', () => resolve({ ok: true, value: { body: new Uint8Array(Buffer.concat(parts)) } }))
      res.on('error', () => resolve({ ok: false, error: 'A conexão caiu durante o download.' }))
    })
    const timer = setTimeout(() => req.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })), remaining)
    req.on('timeout', () => req.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })))
    req.on('close', () => clearTimeout(timer))
    req.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EPRIVATE') resolve({ ok: false, error: isPrivate() })
      else if (err.code === 'ETIMEDOUT') resolve({ ok: false, error: timedOut() })
      else if (err.code === 'ENOTFOUND') resolve({ ok: false, error: `Domínio "${url.hostname}" não encontrado.` })
      else resolve({ ok: false, error: `Não consegui baixar a imagem (${err.code ?? err.message}).` })
    })
  })
}

const timedOut = () => 'O download passou de 10 s. Tente outra imagem ou uma versão menor.'
