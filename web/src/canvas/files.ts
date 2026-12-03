import type { BinaryFileData, DataURL, ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types'
import type { FileId } from '@excalidraw/excalidraw/element/types'
import type { BoardView } from '../../../shared/board.ts'
import { fileIdOf } from './build-nodes.ts'

const loading = new Set<string>()

function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error('falha ao ler a imagem'))
    reader.readAsDataURL(blob)
  })
}

/**
 * Excalidraw draws images from files it holds in memory (data URLs). The server serves each image
 * at /images/<hash>; this loads the ones the scene does not have yet. The image appears when it arrives.
 */
export async function ensureImageFiles(api: ExcalidrawImperativeAPI, board: BoardView): Promise<void> {
  const have = api.getFiles()
  const missing = board.nodes.flatMap((n) => (n.image && !have[fileIdOf(n.image)] && !loading.has(fileIdOf(n.image)) ? [n.image] : []))
  await Promise.all(
    missing.map(async (img) => {
      const id = fileIdOf(img)
      loading.add(id)
      try {
        const res = await fetch(img.src)
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const dataURL = (await toDataUrl(await res.blob())) as DataURL
        const file: BinaryFileData = { id: id as FileId, mimeType: img.mime as BinaryFileData['mimeType'], dataURL, created: Date.now() }
        api.addFiles([file])
      } catch (err) {
        console.warn(`[lousa] não consegui carregar a imagem ${img.src}`, err)
      } finally {
        loading.delete(id)
      }
    }),
  )
}
