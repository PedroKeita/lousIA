import { serializeAsJSON } from '@excalidraw/excalidraw'
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types'
import { containerOf } from './board-scene.ts'
import { isTemporaryId } from './ids.ts'

/**
 * The whole board as an .excalidraw file (the user's markups included, temporary highlights left out),
 * handed to the server for GET /api/boards/<id>/export.excalidraw.
 */
export async function exportExcalidraw(api: ExcalidrawImperativeAPI, request: string): Promise<void> {
  const elements = api.getSceneElements().filter((e) => !isTemporaryId(e.id) && !isTemporaryId(containerOf(e) ?? ''))
  const json = serializeAsJSON(elements, api.getAppState(), api.getFiles(), 'local')
  const res = await fetch(`/api/export/${request}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: json })
  if (!res.ok) throw new Error(`the server refused the scene (${res.status})`)
}
