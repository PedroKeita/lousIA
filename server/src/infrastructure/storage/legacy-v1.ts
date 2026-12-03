/**
 * Reading files saved by LousIA before the English refactor (file version 1, Portuguese field and
 * enum names). They are converted to the current shape (version 2) on read; the result is still
 * validated by the regular schemas, so a broken old file is rejected the same way as before.
 */

type Obj = Record<string, unknown>

const obj = (v: unknown): Obj => (v !== null && typeof v === 'object' ? (v as Obj) : {})
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const translate = (v: unknown, table: Record<string, string>): unknown => (typeof v === 'string' && Object.hasOwn(table, v) ? table[v] : v)
/** Adds the key only when the value is present (keeps optional fields optional). */
const optional = (key: string, v: unknown): Obj => (v === undefined ? {} : { [key]: v })

const NODE_KIND = { ator: 'actor', processo: 'process', dado: 'data', conceito: 'concept', externo: 'external', imagem: 'image' }
const NOTE_STYLE = { 'palavra-chave': 'keyword', lista: 'list', formula: 'formula' }
const TEXT_SIZE = { pequeno: 'small', medio: 'medium', grande: 'large', titulo: 'title' }
const MARKUP_KIND = { desenho: 'drawing', texto: 'text', forma: 'shape', seta: 'arrow', outro: 'other' }
const CARD_SOURCE = { vocabulario: 'vocabulary', correcao: 'correction', conceito: 'concept', extra: 'extra' }

/** Images used to be served under /imagens/; the route is /images/ now. */
const imageSrc = (src: unknown): unknown => (typeof src === 'string' ? src.replace(/^\/imagens\//, '/images/') : src)

function node(v: unknown): Obj {
  const n = obj(v)
  const image = n.imagem === undefined ? undefined : { ...obj(n.imagem), src: imageSrc(obj(n.imagem).src) }
  return { id: n.id, label: n.rotulo, kind: translate(n.tipo, NODE_KIND), ...optional('image', image), ...optional('color', n.cor) }
}

const edge = (v: unknown): Obj => {
  const e = obj(v)
  return { from: e.de, to: e.para, ...optional('label', e.rotulo) }
}

const note = (v: unknown): Obj => {
  const n = obj(v)
  return {
    id: n.id,
    text: n.texto,
    style: translate(n.estilo, NOTE_STYLE),
    size: translate(n.tamanho ?? 'medio', TEXT_SIZE),
    ...optional('color', n.cor),
  }
}

const correction = (v: unknown): Obj => {
  const c = obj(v)
  return { id: c.id, wrong: c.errado, right: c.certo, ...optional('explanation', c.explicacao), language: c.idioma }
}

const vocabulary = (v: unknown): Obj => {
  const w = obj(v)
  return { id: w.id, word: w.palavra, translation: w.traducao, example: w.exemplo, language: w.idioma }
}

const markup = (v: unknown): Obj => {
  const m = obj(v)
  return {
    id: m.id,
    kind: translate(m.tipo, MARKUP_KIND),
    ...optional('text', m.texto),
    covers: m.cobre,
    touches: m.toca,
    near: m.perto ?? [],
    anchor: m.ancora ?? [],
    createdAt: m.criadaEm ?? 0,
    shape: m.shape,
  }
}

const table = (v: unknown): Obj => {
  const t = obj(v)
  return { id: t.id, ...optional('title', t.titulo), columns: t.colunas, rows: t.linhas }
}

/** Version-1 board state → current shape. */
function migrateBoardStateV1(v: unknown): Obj {
  const s = obj(v)
  return {
    lessonId: s.aulaId,
    title: s.titulo,
    nodes: list(s.nos).map(node),
    edges: list(s.ligacoes).map(edge),
    notes: list(s.notas).map(note),
    corrections: list(s.correcoes).map(correction),
    vocabulary: list(s.vocabulario).map(vocabulary),
    hidden: list(s.ocultos),
    markups: list(s.marcacoes).map(markup),
    positions: obj(s.posicoes),
    tables: list(s.tabelas).map(table),
  }
}

/** lousa.json / archive file: converts version 1 and leaves anything else untouched. */
export function migrateStorageFile(json: unknown): unknown {
  const f = obj(json)
  if (f.versao !== 1) return json
  return { version: 2, savedAt: f.salvoEm, state: migrateBoardStateV1(f.estado) }
}

const card = (v: unknown): Obj => {
  const c = obj(v)
  const s = obj(c.agenda)
  return {
    id: c.id,
    front: c.frente,
    back: c.verso,
    source: translate(c.origem, CARD_SOURCE),
    lesson: c.aula,
    createdAt: c.criadoEm,
    schedule: { interval: s.intervalo, ease: s.facilidade, repetitions: s.repeticoes, next: s.proxima },
  }
}

/** flashcards.json: converts version 1 and leaves anything else untouched. */
export function migrateDeckFile(json: unknown): unknown {
  const f = obj(json)
  if (f.versao !== 1) return json
  return { version: 2, cards: list(f.cards).map(card) }
}
