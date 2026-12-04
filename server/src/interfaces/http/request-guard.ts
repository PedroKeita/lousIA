import type { IncomingHttpHeaders } from 'node:http'
import { localOrigins } from './api.ts'
import { extraOrigins } from './remote-access.ts'

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]'])

const hostnameOf = (host: string): string => host.replace(/:\d+$/, '').toLowerCase()

/**
 * Gate in front of every HTTP request and WebSocket upgrade.
 * - Host must be this machine (or a LOUSA_ORIGINS host): blocks DNS rebinding, where a site
 *   points its own name at 127.0.0.1 to become "same origin" with the board.
 * - Origin, when present, must be a LousIA page: browsers always send it on WebSockets and
 *   cross-site requests, while MCP clients and relays (Node) send none.
 */
export function isAllowedRequest(headers: IncomingHttpHeaders, port: number, extra: readonly string[] = extraOrigins()): boolean {
  const host = headers.host
  if (!host) return false
  const extraHosts = extra.map((o) => new URL(o).host.toLowerCase())
  const hostOk = LOCAL_HOSTNAMES.has(hostnameOf(host)) || extraHosts.includes(host.toLowerCase())
  if (!hostOk) return false
  const origin = headers.origin
  return origin === undefined || localOrigins(port).includes(origin) || extra.includes(origin)
}
