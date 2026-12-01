import { randomBytes } from 'node:crypto'
import { readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import type { BoardStore } from '../board/store.ts'

export const ESPERA_PNG_MS = 10_000
const INTERVALO_MS = 200
export const PEDIDO = /^[a-f0-9]{16}$/

export const arquivoDoPedido = (pasta: string, pedido: string) => join(pasta, `${pedido}.png`)

/**
 * Pede à página um PNG da lousa e espera o arquivo aparecer em <pasta>/<pedido>.png.
 * A página manda o PNG ao servidor PRINCIPAL, que grava nessa pasta compartilhada —
 * assim funciona mesmo quando esta instância é um relay. Sem página aberta → null.
 */
export async function pedirPng(store: BoardStore, pasta: string, esperaMs = ESPERA_PNG_MS): Promise<Uint8Array | null> {
  const pedido = randomBytes(8).toString('hex')
  await store.comando({ type: 'exportar_png', pedido })
  const arquivo = arquivoDoPedido(pasta, pedido)
  const fim = Date.now() + esperaMs
  while (Date.now() < fim) {
    try {
      const png = new Uint8Array(await readFile(arquivo))
      await rm(arquivo, { force: true })
      return png
    } catch {
      await new Promise((r) => setTimeout(r, INTERVALO_MS))
    }
  }
  return null
}
