import { describe, expect, it } from 'vitest'
import { isAllowedRequest } from '../../../../server/src/interfaces/http/request-guard.ts'

const PORT = 5175

describe('isAllowedRequest (DNS rebinding and cross-site requests)', () => {
  it('accepts local hosts with no Origin (MCP clients, relays, page navigation)', () => {
    for (const host of ['localhost:5175', '127.0.0.1:5175', '[::1]:5175', 'localhost:5173'])
      expect(isAllowedRequest({ host }, PORT, [])).toBe(true)
  })

  it('accepts the page itself and the Vite dev page as Origin', () => {
    expect(isAllowedRequest({ host: '127.0.0.1:5175', origin: 'http://localhost:5175' }, PORT, [])).toBe(true)
    expect(isAllowedRequest({ host: 'localhost:5173', origin: 'http://localhost:5173' }, PORT, [])).toBe(true)
  })

  it('rejects a rebound DNS name pointing at 127.0.0.1', () => {
    expect(isAllowedRequest({ host: 'evil.example:5175', origin: 'http://evil.example:5175' }, PORT, [])).toBe(false)
    expect(isAllowedRequest({ host: 'evil.example:5175' }, PORT, [])).toBe(false)
  })

  it('rejects another website talking to localhost (WebSocket or fetch)', () => {
    expect(isAllowedRequest({ host: 'localhost:5175', origin: 'https://evil.example' }, PORT, [])).toBe(false)
    expect(isAllowedRequest({ host: 'localhost:5175', origin: 'null' }, PORT, [])).toBe(false)
  })

  it('rejects a request with no Host header', () => {
    expect(isAllowedRequest({}, PORT, [])).toBe(false)
  })

  it('accepts the remote-access hosts listed in LOUSA_ORIGINS', () => {
    const extra = ['https://pc.tail1.ts.net']
    expect(isAllowedRequest({ host: 'pc.tail1.ts.net', origin: 'https://pc.tail1.ts.net' }, PORT, extra)).toBe(true)
    expect(isAllowedRequest({ host: 'other.tail1.ts.net' }, PORT, extra)).toBe(false)
  })
})
