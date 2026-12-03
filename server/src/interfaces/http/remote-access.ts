import type { IncomingHttpHeaders } from 'node:http'

/**
 * Remote access (e.g. `tailscale serve`) reaches the server through a local proxy, so the socket is
 * still 127.0.0.1 — but the proxy adds these headers. Only the page goes out that way: the MCP endpoint
 * (which can change the board and read files) stays for clients on this machine.
 */
const PROXY_HEADERS = ['x-forwarded-for', 'x-forwarded-host', 'forwarded', 'tailscale-user-login'] as const

export const isProxied = (headers: IncomingHttpHeaders): boolean => PROXY_HEADERS.some((h) => headers[h] !== undefined)

/**
 * Extra page origins allowed to write (flashcard answers, PNG export), from LOUSA_ORIGENS:
 * comma-separated https origins, e.g. "https://meu-pc.tail1234.ts.net". Anything else is ignored.
 */
export function extraOrigins(env: string | undefined = process.env.LOUSA_ORIGENS): string[] {
  return (env ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter((o) => /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(o))
}
