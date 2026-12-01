import type { Editor } from 'tldraw'

/**
 * Gera um PNG da lousa inteira (tudo da página, inclusive as marcações do usuário)
 * e entrega ao servidor para obsidian_salvar_aula. Formas temporárias de destaque ficam de fora.
 */
export async function exportarPng(editor: Editor, pedido: string): Promise<void> {
  const ids = [...editor.getCurrentPageShapeIds()].filter((id) => !id.startsWith('shape:lousa_tmp_'))
  if (ids.length === 0) return
  const { blob } = await editor.toImage(ids, { format: 'png', background: true, padding: 32, scale: 1 })
  const res = await fetch(`/api/exportar/${pedido}`, { method: 'POST', headers: { 'Content-Type': 'image/png' }, body: blob })
  if (!res.ok) throw new Error(`o servidor recusou o PNG (${res.status})`)
}
