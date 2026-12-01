import type { Editor } from 'tldraw'

/**
 * Formas que representam um elemento inteiro da aula: apagar qualquer uma delas apaga o elemento.
 * Legendas de imagem (leg) e cartões da prova (pv) ficam de fora: apagá-los não deve sumir com a imagem
 * nem com a resposta escondida.
 */
const FORMA_DE_ELEMENTO = /^shape:lousa_(no|nota|voc|cor|tab)_([a-z0-9_]+)(?:~[a-z0-9]+)?$/

/** Ids dos elementos da aula a partir das formas que o usuário removeu (sem repetição). */
export function idsApagadosPeloUsuario(formasRemovidas: readonly string[]): string[] {
  const ids = formasRemovidas.flatMap((forma) => {
    const m = FORMA_DE_ELEMENTO.exec(forma)
    return m ? [m[2]] : []
  })
  return [...new Set(ids)]
}

/**
 * Observa só o que o USUÁRIO apaga (source "user"); o que o renderer faz entra via mergeRemoteChanges.
 * Sem avisar o servidor, o próximo snapshot traria o elemento de volta.
 */
export function vigiarExclusoes(editor: Editor, enviar: (ids: string[]) => void): () => void {
  return editor.store.listen(
    ({ changes }) => {
      const ids = idsApagadosPeloUsuario(Object.keys(changes.removed))
      if (ids.length) enviar(ids)
    },
    { source: 'user', scope: 'document' },
  )
}
