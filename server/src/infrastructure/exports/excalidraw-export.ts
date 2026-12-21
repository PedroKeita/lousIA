import { randomBytes } from 'node:crypto'
import { readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import type { BoardStore } from '../../application/board-store.ts'

const WAIT_MS = 10_000
const INTERVAL_MS = 200

export const excalidrawFilePath = (dir: string, request: string) => join(dir, `${request}.excalidraw`)

/**
 * Asks an open page of the board for its scene as an .excalidraw file (the page builds the real Excalidraw
 * elements) and waits for it at <dir>/<request>.excalidraw. No page open → null.
 */
export async function requestExcalidraw(store: BoardStore, dir: string, waitMs = WAIT_MS): Promise<string | null> {
  const request = randomBytes(8).toString('hex')
  await store.sendCommand({ type: 'export_excalidraw', pedido: request })
  const file = excalidrawFilePath(dir, request)
  const end = Date.now() + waitMs
  while (Date.now() < end) {
    try {
      const text = await readFile(file, 'utf8')
      await rm(file, { force: true })
      return text
    } catch {
      await new Promise((r) => setTimeout(r, INTERVAL_MS))
    }
  }
  return null
}
