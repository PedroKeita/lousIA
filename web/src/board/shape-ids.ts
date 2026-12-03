import { createShapeId, type TLShapeId } from 'tldraw'

/** Every shape the board draws starts with this prefix (user drawings never do). */
export const PREFIX = 'lousa_'

export const nodeId = (id: string): TLShapeId => createShapeId(`${PREFIX}no_${id}`)
export const edgeId = (de: string, to: string): TLShapeId => createShapeId(`${PREFIX}lig_${de}__${to}`)
export const noteId = (id: string): TLShapeId => createShapeId(`${PREFIX}nota_${id}`)
export const captionShapeId = (id: string): TLShapeId => createShapeId(`${PREFIX}leg_${id}`)
export const vocabShapeId = (id: string): TLShapeId => createShapeId(`${PREFIX}voc_${id}`)
/** "?" card over a hidden image in exam mode. */
export const examCardShapeId = (id: string): TLShapeId => createShapeId(`${PREFIX}pv_${id}`)
/** A correction is up to 3 texts: ~e (wrong), ~c (right), ~x (explanation). */
export const correctionShapeId = (id: string, part: string): TLShapeId => createShapeId(`${PREFIX}cor_${id}~${part}`)

export const TITLE_ID = createShapeId(`${PREFIX}titulo`)
export const NOTES_HEADER_ID = createShapeId(`${PREFIX}notas_titulo`)
export const CORRECTIONS_HEADER_ID = createShapeId(`${PREFIX}cabecalho_correcoes`)
