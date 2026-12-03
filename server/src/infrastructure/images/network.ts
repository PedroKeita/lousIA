import http from 'node:http'
import https from 'node:https'
import { lookup as dnsLookup, type LookupAddress } from 'node:dns'
import type { LookupFunction } from 'node:net'
import ipaddr from 'ipaddr.js'
import type { Result } from '../../domain/board/lesson.ts'
import { MAX_BYTES, tamanhoExcedido } from './image-type.ts'

const TIMEOUT_MS = 10_000
const MAX_REDIRECTS = 3
const USER_AGENT = 'LousIA/0.1 (lousa local de estudo)'

/** Só endereços unicast públicos. Recusa loopback, privado, link-local, CGNAT, multicast, etc. */
export function enderecoPublico(ip: string): boolean {
  if (!ipaddr.isValid(ip)) return false
  let addr = ipaddr.parse(ip)
  if (addr.kind() === 'ipv6' && (addr as ipaddr.IPv6).isIPv4MappedAddress()) addr = (addr as ipaddr.IPv6).toIPv4Address()
  return addr.range() === 'unicast'
}

export type Resolver = (host: string, cb: (err: NodeJS.ErrnoException | null, addrs: LookupAddress[]) => void) => void

const resolverPadrao: Resolver = (host, cb) => dnsLookup(host, { all: true }, cb)

export interface OpcoesFetch {
  resolver?: Resolver
  timeoutMs?: number
  maxBytes?: number
  /** Só para testes (servidor local). Padrão: enderecoPublico. */
  ipPermitido?: (ip: string) => boolean
}

/** Valida a forma da URL antes de qualquer rede. */
export function validarUrl(raw: string): Result<URL> {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return { ok: false, error: 'URL inválida.' }
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return { ok: false, error: `Só http(s) é aceito (recebi "${url.protocol}").` }
  if (url.username || url.password) return { ok: false, error: 'URL com usuário/senha não é aceita.' }
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) return { ok: false, error: privada() }
  if (ipaddr.isValid(host) && !enderecoPublico(host)) return { ok: false, error: privada() }
  return { ok: true, value: url }
}

const privada = () =>
  'Endereços locais/privados (localhost, 10.x, 192.168.x, ::1…) não são permitidos. Use uma URL pública, ex.: da Wikimedia Commons.'

/**
 * Baixa uma imagem pública. O lookup DNS é validado e FIXADO na conexão (impede DNS rebinding).
 * Redirecionamentos são revalidados; corpo limitado a 5 MB; timeout total de 10 s.
 */
export async function baixarImagem(raw: string, opts: OpcoesFetch = {}): Promise<Result<Uint8Array>> {
  const deadline = Date.now() + (opts.timeoutMs ?? TIMEOUT_MS)
  const primeira = await baixarAte(raw, opts, deadline)
  if (primeira.ok || primeira.status !== 400) return primeira

  // Wikimedia recusa (400) larguras de miniatura fora do padrão: tenta as larguras padrão mais próximas
  const thumb = miniaturaWikimedia(raw)
  if (!thumb) return primeira
  for (const largura of thumb.alternativas.slice(0, MAX_TENTATIVAS_WIKIMEDIA)) {
    if (Date.now() >= deadline) break
    const r = await baixarAte(thumb.comLargura(largura), opts, deadline)
    if (r.ok || r.status !== 400) return r
  }
  return {
    ok: false,
    error: `${primeira.error} Tentei também as larguras padrão da Wikimedia (${thumb.alternativas.slice(0, MAX_TENTATIVAS_WIKIMEDIA).join(', ')} px), sem sucesso.`,
  }
}

/** Larguras de miniatura que a Wikimedia sempre gera. */
const LARGURAS_WIKIMEDIA = [250, 330, 500, 960, 1280] as const
const MAX_TENTATIVAS_WIKIMEDIA = 3

/**
 * Reconhece uma miniatura da Wikimedia: https://upload.wikimedia.org/.../thumb/.../<N>px-<arquivo>
 * Devolve as larguras padrão ordenadas da mais próxima para a mais distante de N.
 */
export function miniaturaWikimedia(raw: string): { largura: number; alternativas: number[]; comLargura: (w: number) => string } | null {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (!/(^|\.)wikimedia\.org$/.test(url.hostname) || !url.pathname.includes('/thumb/')) return null
  const m = /\/(\d+)px-([^/]+)$/.exec(url.pathname)
  if (!m) return null
  const largura = Number(m[1])
  const alternativas = LARGURAS_WIKIMEDIA.filter((w) => w !== largura).sort((a, b) => Math.abs(a - largura) - Math.abs(b - largura))
  return {
    largura,
    alternativas,
    comLargura: (w) => {
      const nova = new URL(url)
      nova.pathname = url.pathname.replace(/\/\d+px-([^/]+)$/, `/${w}px-$1`)
      return nova.toString()
    },
  }
}

type Download = { ok: true; value: Uint8Array } | { ok: false; error: string; status?: number }

async function baixarAte(raw: string, opts: OpcoesFetch, deadline: number): Promise<Download> {
  let atual = raw
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const url = validarUrl(atual)
    if (!url.ok) return url
    const res = await requisitar(url.value, opts, deadline)
    if (!res.ok) return res
    if ('redirect' in res.value) {
      atual = new URL(res.value.redirect, url.value).toString()
      continue
    }
    return { ok: true, value: res.value.body }
  }
  return { ok: false, error: 'Redirecionamentos demais. Use o link direto do arquivo de imagem.' }
}

type Resposta = { redirect: string } | { body: Uint8Array }
type Resultado<T> = { ok: true; value: T } | { ok: false; error: string; status?: number }

function requisitar(url: URL, opts: OpcoesFetch, deadline: number): Promise<Resultado<Resposta>> {
  const resolver = opts.resolver ?? resolverPadrao
  const maxBytes = opts.maxBytes ?? MAX_BYTES
  const permitido = opts.ipPermitido ?? enderecoPublico
  const lookup: LookupFunction = (host, options, cb) => {
    resolver(host, (err, addrs) => {
      if (err) return cb(err, '', 4)
      const bom = addrs.find((a) => permitido(a.address))
      if (!bom || addrs.some((a) => !permitido(a.address))) {
        const e = Object.assign(new Error('PRIVATE_ADDRESS'), { code: 'EPRIVATE' }) as NodeJS.ErrnoException
        return cb(e, '', 4)
      }
      // devolve TODOS os endereços (todos já validados): o Node tenta IPv4/IPv6 até um conectar
      if ((options as { all?: boolean }).all) return (cb as unknown as (e: null, a: LookupAddress[]) => void)(null, addrs)
      cb(null, bom.address, bom.family)
    })
  }

  return new Promise((resolve) => {
    const restante = deadline - Date.now()
    if (restante <= 0) return resolve({ ok: false, error: tempoEsgotado() })
    const lib = url.protocol === 'https:' ? https : http
    const req = lib.get(url, { lookup, headers: { 'User-Agent': USER_AGENT, Accept: 'image/*' }, timeout: restante }, (res) => {
      const status = res.statusCode ?? 0
      if (status >= 300 && status < 400 && res.headers.location) {
        res.resume()
        return resolve({ ok: true, value: { redirect: res.headers.location } })
      }
      if (status !== 200) {
        res.resume()
        return resolve({ ok: false, status, error: `O servidor respondeu ${status}. Confira se o link é direto para a imagem.` })
      }
      const declarado = Number(res.headers['content-length'] ?? 0)
      if (declarado > maxBytes) {
        res.destroy()
        return resolve({ ok: false, error: tamanhoExcedido(declarado) })
      }
      const partes: Buffer[] = []
      let total = 0
      res.on('data', (chunk: Buffer) => {
        total += chunk.length
        if (total > maxBytes) {
          res.destroy()
          resolve({ ok: false, error: tamanhoExcedido(total) })
          return
        }
        partes.push(chunk)
      })
      res.on('end', () => resolve({ ok: true, value: { body: new Uint8Array(Buffer.concat(partes)) } }))
      res.on('error', () => resolve({ ok: false, error: 'A conexão caiu durante o download.' }))
    })
    const timer = setTimeout(() => req.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })), restante)
    req.on('timeout', () => req.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })))
    req.on('close', () => clearTimeout(timer))
    req.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EPRIVATE') resolve({ ok: false, error: privada() })
      else if (err.code === 'ETIMEDOUT') resolve({ ok: false, error: tempoEsgotado() })
      else if (err.code === 'ENOTFOUND') resolve({ ok: false, error: `Domínio "${url.hostname}" não encontrado.` })
      else resolve({ ok: false, error: `Não consegui baixar a imagem (${err.code ?? err.message}).` })
    })
  })
}

const tempoEsgotado = () => 'O download passou de 10 s. Tente outra imagem ou uma versão menor.'
