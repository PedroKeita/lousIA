import { createShapeId, type TLShapeId } from 'tldraw'

/** Every shape the board draws starts with this prefix (user drawings never do). */
export const PREFIX = 'lousa_'

export const nodeId = (id: string): TLShapeId => createShapeId(`${PREFIX}no_${id}`)
export const edgeId = (de: string, para: string): TLShapeId => createShapeId(`${PREFIX}lig_${de}__${para}`)
export const noteId = (id: string): TLShapeId => createShapeId(`${PREFIX}nota_${id}`)
export const captionShapeId = (id: string): TLShapeId => createShapeId(`${PREFIX}leg_${id}`)
export const vocabShapeId = (id: string): TLShapeId => createShapeId(`${PREFIX}voc_${id}`)
/** "?" card over a hidden image in exam mode. */
export const provaShapeId = (id: string): TLShapeId => createShapeId(`${PREFIX}pv_${id}`)
/** A correction is up to 3 texts: ~e (wrong), ~c (right), ~x (explanation). */
export const correcaoShapeId = (id: string, parte: string): TLShapeId => createShapeId(`${PREFIX}cor_${id}~${parte}`)

export const TITLE_ID = createShapeId(`${PREFIX}titulo`)
export const NOTES_HEADER_ID = createShapeId(`${PREFIX}notas_titulo`)
export const CORRECOES_HEADER_ID = createShapeId(`${PREFIX}cabecalho_correcoes`)
