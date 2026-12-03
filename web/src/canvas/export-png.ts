import { exportToBlob } from '@excalidraw/excalidraw'
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types'
import { containerOf } from './board-scene.ts'
import { isTemporaryId } from './ids.ts'

/**
 * Builds a PNG of the whole board (the user's markups included, temporary highlights left out)
 * and hands it to the server for obsidian_save_lesson.
 */
export async function exportPng(api: ExcalidrawImperativeAPI, request: string): Promise<void> {
  const elements = api.getSceneElements().filter((e) => !isTemporaryId(e.id) && !isTemporaryId(containerOf(e) ?? ''))
  if (elements.length === 0) return
  const blob = await exportToBlob({
    elements,
    files: api.getFiles(),
    appState: { ...api.getAppState(), exportBackground: true },
    mimeType: 'image/png',
    exportPadding: 32,
  })
  const res = await fetch(`/api/export/${request}`, { method: 'POST', headers: { 'Content-Type': 'image/png' }, body: blob })
  if (!res.ok) throw new Error(`o servidor recusou o PNG (${res.status})`)
}
