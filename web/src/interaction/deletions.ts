/**
 * Elements that stand for a whole lesson element: deleting any of them deletes the element.
 * Image captions and exam cards are left out: deleting them must not remove the image or the hidden answer.
 * Bound texts (`~label`) and other parts (`~e`, `~1x2`) map to their element.
 */
const ELEMENT_ID = /^board_(node|note|vocab|correction|table)_([a-z0-9_]+?)(?:~[a-z0-9]+)*$/

/** Ids of the lesson elements from the board elements the user removed (no repeats). */
export function idsDeletedByUser(removedIds: readonly string[]): string[] {
  const ids = removedIds.flatMap((id) => {
    const m = ELEMENT_ID.exec(id)
    return m ? [m[2]] : []
  })
  return [...new Set(ids)]
}
