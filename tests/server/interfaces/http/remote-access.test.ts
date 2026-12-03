import { describe, expect, it } from 'vitest'
import { extraOrigins, isProxied } from '../../../../server/src/interfaces/http/remote-access.ts'

describe('remote access', () => {
  it('detects requests that came through a proxy such as tailscale serve', () => {
    expect(isProxied({ 'x-forwarded-for': '100.64.0.2' })).toBe(true)
    expect(isProxied({ 'tailscale-user-login': 'ana@example.com' })).toBe(true)
    expect(isProxied({ host: '127.0.0.1:5175' })).toBe(false)
  })

  it('accepts only https origins from LOUSA_ORIGENS', () => {
    expect(extraOrigins(' https://pc.tail1.ts.net/ , http://evil.com, javascript:x, https://a.b:8443')).toEqual([
      'https://pc.tail1.ts.net',
      'https://a.b:8443',
    ])
    expect(extraOrigins(undefined)).toEqual([])
  })
})
