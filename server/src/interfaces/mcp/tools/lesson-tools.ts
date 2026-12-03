import { z } from 'zod'
import { NOTE_STYLES, MAX_CELL, MAX_COLUMNS, MAX_TABLE_ROWS, MAX_NODES } from '../../../../../shared/board.ts'
import { addDiagram } from '../../../domain/board/diagram.ts'
import { deleteElements, editElement, type DeleteResult, type EditResult } from '../../../domain/board/editing.ts'
import { setTable } from '../../../domain/board/tables.ts'
import { writeNote } from '../../../domain/board/notes.ts'
import { createdIds, clearBoard, allIds, type BoardState, type Position } from '../../../domain/board/lesson.ts'
import { resolvePosition, type Destination } from '../../../domain/layout/positions.ts'
import { DELETE_DESC, DIAGRAM_DESC, EDIT_DESC, WRITE_DESC, REMINDER, CLEAR_DESC, STEP_DESC, TABLE_DESC } from '../instructions.ts'
import { error, ok, respond, type ToolContext } from './context.ts'
import { layoutWarning } from './layout-warning.ts'
import { COLOR, ELEMENT_ID, ID, EDGE, PLACE, NODE, NOTE, TEXT_SIZE } from './schemas.ts'

/** Tools that change the lesson content: start, step, diagram, notes, tables, delete and edit. */
export function registerLessonTools(ctx: ToolContext): void {
  registerClear(ctx)
  registerStep(ctx)
  registerLooseTools(ctx)
  registerTable(ctx)
  registerDelete(ctx)
  registerEdit(ctx)
}

function registerClear({ server, store, archive, boardUrl }: ToolContext): void {
  /** The short reminder goes only with the first board_clear of each connection. */
  let reminded = false
  server.registerTool(
    'board_clear',
    {
      description: CLEAR_DESC,
      inputSchema: { title: z.string().trim().min(1).max(80) },
    },
    async ({ title }) => {
      let file: string | null = null
      try {
        file = await archive(store.getState())
      } catch (err) {
        return error(
          `Não consegui arquivar a aula anterior, então não limpei a lousa (${err instanceof Error ? err.message : String(err)}).`,
        )
      }
      const note = (file ? ' A aula anterior foi arquivada no histórico.' : '') + ` Lousa: ${boardUrl()}` + (reminded ? '' : ` ${REMINDER}`)
      reminded = true
      return respond(
        store,
        (s) => ({ ok: true, value: clearBoard(s, title) }),
        () => `Lousa limpa. Título: "${title}".${note}`,
      )
    },
  )
}

function registerStep({ server, store }: ToolContext): void {
  server.registerTool(
    'board_step',
    {
      description: STEP_DESC,
      inputSchema: {
        nodes: z.array(NODE).max(MAX_NODES).default([]),
        edges: z.array(EDGE).default([]),
        notes: z.array(NOTE).max(6).default([]),
        highlight: ELEMENT_ID.optional().describe('id'),
        zoom: ELEMENT_ID.optional().describe('id ou "all"'),
      },
    },
    async ({ nodes, edges, notes, highlight, zoom }) => {
      if (nodes.length + edges.length + notes.length === 0 && !highlight && !zoom)
        return error('Passo vazio: envie nós, ligações, anotações, destacar ou zoom.')
      let before: BoardState = store.getState()
      const since = store.now()
      // one operation: either the whole step goes in or nothing changes (and the error names the failing part)
      const result = await store.apply((s) => {
        before = s
        let current = s
        if (nodes.length || edges.length) {
          const r = addDiagram(current, nodes, edges)
          if (!r.ok) return { ok: false, error: `nodes/edges: ${r.error}` }
          current = r.value
        }
        for (const [i, note] of notes.entries()) {
          const r = writeNote(current, note)
          if (!r.ok) return { ok: false, error: `notes[${i}]: ${r.error}` }
          current = r.value
        }
        const ids = allIds(current)
        if (highlight && !ids.includes(highlight)) return { ok: false, error: `highlight: o id '${highlight}' não está na lousa.` }
        if (zoom && zoom !== 'all' && !ids.includes(zoom)) return { ok: false, error: `zoom: o id '${zoom}' não está na lousa.` }
        return { ok: true, value: current }
      })
      if (!result.ok) return error(`Nada foi aplicado. ${result.error}`)
      await store.whenPublished()
      if (zoom) await store.sendCommand({ type: 'camera', target: zoom })
      if (highlight) await store.sendCommand({ type: 'highlight', id: highlight, style: 'circle' })
      const created = createdIds(before, result.value)
      const warning = await layoutWarning(store, since)
      return ok(`ok${created.length ? ` · ids: ${created.join(', ')}` : ''} · ${result.value.nodes.length}/${MAX_NODES} nós${warning}`)
    },
  )
}

/** Optional "loose" mode: pieces of board_step as separate tools. */
function registerLooseTools({ register, store }: ToolContext): void {
  register('loose')(
    'board_diagram',
    {
      description: DIAGRAM_DESC,
      inputSchema: {
        nodes: z.array(NODE).max(MAX_NODES),
        edges: z.array(EDGE).default([]),
      },
    },
    ({ nodes, edges }) =>
      respond(
        store,
        (s) =>
          nodes.length === 0 && edges.length === 0
            ? { ok: false, error: 'Envie ao menos um nó ou uma ligação.' }
            : addDiagram(s, nodes, edges),
        (s) => `Diagrama: ${s.nodes.length}/${MAX_NODES} nós, ${s.edges.length} ligações.`,
      ),
  )

  register('loose')(
    'board_write',
    {
      description: WRITE_DESC,
      inputSchema: {
        id: ID.optional(),
        text: z.string().trim().min(1).max(200),
        style: z.enum(NOTE_STYLES),
        size: TEXT_SIZE.optional(),
        color: COLOR.optional(),
      },
    },
    ({ id, text, style, size, color }) => {
      const hasTitleAlready = size === 'title' && store.getState().notes.some((n) => n.size === 'title')
      const warning = hasTitleAlready ? ' Aviso: já existe um texto "title" nesta aula; use "title" só uma vez.' : ''
      return respond(
        store,
        (s) => writeNote(s, { id, text, style, size, color }),
        (s) => `Anotação escrita (${style}${size ? `, ${size}` : ''}${color ? `, ${color}` : ''}); ${s.notes.length} na coluna.${warning}`,
      )
    },
  )
}

function registerTable({ server, store }: ToolContext): void {
  server.registerTool(
    'board_table',
    {
      description: TABLE_DESC,
      inputSchema: {
        id: ID,
        title: z.string().trim().min(1).max(80).optional(),
        columns: z.array(z.string().trim().max(MAX_CELL)).min(2).max(MAX_COLUMNS).describe('cabeçalho; 1ª vazia = coluna de rótulos'),
        rows: z
          .array(z.array(z.string().trim().max(MAX_CELL)).max(MAX_COLUMNS))
          .min(1)
          .max(MAX_TABLE_ROWS),
      },
    },
    ({ id, title, columns, rows }) =>
      respond(
        store,
        (s) => setTable(s, { id, ...(title ? { title } : {}), columns, rows }),
        () => `Tabela '${id}' na lousa (${columns.length} colunas × ${rows.length} linhas). Para mudar, reenvie com o mesmo id.`,
      ),
  )
}

function registerDelete({ server, store }: ToolContext): void {
  server.registerTool(
    'board_delete',
    {
      description: DELETE_DESC,
      inputSchema: { ids: z.array(ELEMENT_ID).min(1).max(20) },
    },
    async ({ ids }) => {
      let info: DeleteResult | null = null
      const result = await store.apply((s) => {
        info = deleteElements(s, ids)
        return { ok: true, value: info.state }
      })
      if (!result.ok || !info) return error('Não consegui apagar.')
      await store.whenPublished()
      const r: DeleteResult = info
      const parts = [r.deleted.length ? `Apagados: ${r.deleted.join(', ')}.` : 'Nada foi apagado.']
      if (r.removedEdges) parts.push(`${r.removedEdges} ligação(ões) removida(s) junto.`)
      if (r.missing.length) parts.push(`Aviso: estes ids não existem na lousa: ${r.missing.join(', ')}.`)
      return ok(parts.join(' '))
    },
  )
}

function registerEdit({ server, store }: ToolContext): void {
  server.registerTool(
    'board_edit',
    {
      description: EDIT_DESC,
      inputSchema: {
        id: ELEMENT_ID,
        text: z.string().trim().min(1).max(200).optional(),
        size: TEXT_SIZE.optional(),
        adjust: z.enum(['increase', 'decrease']).optional(),
        color: COLOR.optional(),
        place: PLACE.optional(),
        next_to: ELEMENT_ID.optional(),
        below: ELEMENT_ID.optional(),
        auto: z.boolean().optional(),
      },
    },
    async ({ id, text, size, adjust, color, place, next_to, below, auto }) => {
      const destinations = [place, next_to, below, auto || undefined].filter((d) => d !== undefined)
      if (destinations.length > 1) return error('Use só um de: place, next_to, below, auto.')
      let position: Position | null | undefined
      if (auto) position = null
      else if (destinations.length === 1) {
        // the position depends on the current layout: wait for queued operations before reading the view
        await store.settle()
        const destination: Destination = place ? { place } : next_to ? { next_to } : { below: below! }
        const resolved = resolvePosition(store.getView(), id, destination)
        if (!resolved.ok) return error(resolved.error)
        position = resolved.value
      }
      const since = store.now()
      let info: EditResult | null = null
      const result = await store.apply((s) => {
        const r = editElement(s, id, { text, size, adjust, color, ...(position !== undefined ? { position } : {}) })
        if (!r.ok) return r
        info = r.value
        return { ok: true, value: r.value.state }
      })
      if (!result.ok) return error(result.error)
      await store.whenPublished()
      const r = info as EditResult | null
      const what = r?.changed === 'note' ? 'Anotação' : r?.changed === 'image' ? 'Imagem' : 'Nó'
      const warnings = r?.warnings.length ? ` Aviso: ${r.warnings.join(' ')}` : ''
      return ok(`${what} '${id}' alterado(a).${warnings}${await layoutWarning(store, since)}`)
    },
  )
}
