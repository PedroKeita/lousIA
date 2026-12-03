import { createShapeId, type TLShapeId } from 'tldraw'

/** Every shape the board draws starts with this prefix (user drawings never do). */
export const PREFIX = 'board_'

export const nodeId = (id: string): TLShapeId => createShapeId(`${PREFIX}node_${id}`)
export const edgeId = (de: string, to: string): TLShapeId => createShapeId(`${PREFIX}edge_${de}__${to}`)
export const noteId = (id: string): TLShapeId => createShapeId(`${PREFIX}note_${id}`)
export const captionShapeId = (id: string): TLShapeId => createShapeId(`${PREFIX}caption_${id}`)
export const vocabShapeId = (id: string): TLShapeId => createShapeId(`${PREFIX}vocab_${id}`)
/** "?" card over a hidden image in exam mode. */
export const examCardShapeId = (id: string): TLShapeId => createShapeId(`${PREFIX}exam_${id}`)
/** A correction is up to 3 texts: ~e (wrong), ~c (right), ~x (explanation). */
export const correctionShapeId = (id: string, part: string): TLShapeId => createShapeId(`${PREFIX}correction_${id}~${part}`)

export const TITLE_ID = createShapeId(`${PREFIX}title`)
export const NOTES_HEADER_ID = createShapeId(`${PREFIX}notes_header`)
export const CORRECTIONS_HEADER_ID = createShapeId(`${PREFIX}corrections_header`)
