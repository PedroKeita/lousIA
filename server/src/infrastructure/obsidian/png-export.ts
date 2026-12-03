import { randomBytes } from 'node:crypto'
import { readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import type { BoardStore } from '../../application/board-store.ts'

const PNG_WAIT_MS = 10_000
const INTERVAL_MS = 200

export const exportFilePath = (dir: string, request: string) => join(dir, `${request}.png`)

/**
 * Asks the page for a PNG of the board and waits for the file to appear at <dir>/<request>.png.
 * The page sends the PNG to the PRIMARY server, which writes it into this shared folder —
 * so it works even when this instance is a relay. No page open → null.
 */
export async function requestPng(store: BoardStore, dir: string, waitMs = PNG_WAIT_MS): Promise<Uint8Array | null> {
  const request = randomBytes(8).toString('hex')
  await store.sendCommand({ type: 'exportar_png', pedido: request })
  const file = exportFilePath(dir, request)
  const end = Date.now() + waitMs
  while (Date.now() < end) {
    try {
      const png = new Uint8Array(await readFile(file))
      await rm(file, { force: true })
      return png
    } catch {
      await new Promise((r) => setTimeout(r, INTERVAL_MS))
    }
  }
  return null
}
