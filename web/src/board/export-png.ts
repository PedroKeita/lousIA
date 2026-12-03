import type { Editor } from 'tldraw'

/**
 * Builds a PNG of the whole board (everything on the page, the user's markups included)
 * and hands it to the server for obsidian_salvar_aula. Temporary highlight shapes are left out.
 */
export async function exportPng(editor: Editor, request: string): Promise<void> {
  const ids = [...editor.getCurrentPageShapeIds()].filter((id) => !id.startsWith('shape:lousa_tmp_'))
  if (ids.length === 0) return
  const { blob } = await editor.toImage(ids, { format: 'png', background: true, padding: 32, scale: 1 })
  const res = await fetch(`/api/exportar/${request}`, { method: 'POST', headers: { 'Content-Type': 'image/png' }, body: blob })
  if (!res.ok) throw new Error(`o servidor recusou o PNG (${res.status})`)
}
