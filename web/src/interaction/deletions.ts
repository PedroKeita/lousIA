import type { Editor } from 'tldraw'

/**
 * Shapes that stand for a whole lesson element: deleting any of them deletes the element.
 * Image captions (leg) and exam cards (pv) are left out: deleting them must not remove the image
 * or the hidden answer.
 */
const ELEMENT_SHAPE = /^shape:board_(node|note|vocab|correction|table)_([a-z0-9_]+)(?:~[a-z0-9]+)?$/

/** Ids of the lesson elements from the shapes the user removed (no repeats). */
export function idsDeletedByUser(removedShapes: readonly string[]): string[] {
  const ids = removedShapes.flatMap((shape) => {
    const m = ELEMENT_SHAPE.exec(shape)
    return m ? [m[2]] : []
  })
  return [...new Set(ids)]
}

/**
 * Watches only what the USER deletes (source "user"); what the renderer does comes in through mergeRemoteChanges.
 * Without telling the server, the next snapshot would bring the element back.
 */
export function watchDeletions(editor: Editor, send: (ids: string[]) => void): () => void {
  return editor.store.listen(
    ({ changes }) => {
      const ids = idsDeletedByUser(Object.keys(changes.removed))
      if (ids.length) send(ids)
    },
    { source: 'user', scope: 'document' },
  )
}
