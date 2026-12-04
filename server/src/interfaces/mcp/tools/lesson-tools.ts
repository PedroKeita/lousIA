import { z } from 'zod'
import { MAX_CELL, MAX_COLUMNS, MAX_TABLE_ROWS, MAX_TABLES, MAX_NODES } from '../../../../../shared/board.ts'
import { addDiagram } from '../../../domain/board/diagram.ts'
import { deleteElements, editElement, type DeleteResult, type EditResult } from '../../../domain/board/editing.ts'
import { setTable } from '../../../domain/board/tables.ts'
import { writeNote } from '../../../domain/board/notes.ts'
import { createdIds, clearBoard, allIds, type BoardState, type Position } from '../../../domain/board/lesson.ts'
import { resolvePosition, type Destination } from '../../../domain/layout/positions.ts'
import { DELETE_DESC, EDIT_DESC, REMINDER, CLEAR_DESC, STEP_DESC } from '../instructions.ts'
import { error, ok, respond, type ToolContext } from './context.ts'
import { layoutWarning } from './layout-warning.ts'
import { COLOR, ELEMENT_ID, ID, EDGE, PLACE, NODE, NOTE, TEXT_SIZE } from './schemas.ts'

const TABLE = z.object({
  id: ID,
  title: z.string().trim().min(1).max(80).optional(),
  columns: z.array(z.string().trim().max(MAX_CELL)).min(2).max(MAX_COLUMNS).describe('header; an empty first one = row-label column'),
  rows: z
    .array(z.array(z.string().trim().max(MAX_CELL)).max(MAX_COLUMNS))
    .min(1)
    .max(MAX_TABLE_ROWS),
})

/** Tools that change the lesson content: start, step (nodes, edges, notes, tables), delete and edit. */
export function registerLessonTools(ctx: ToolContext): void {
  registerClear(ctx)
  registerStep(ctx)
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
          `Could not archive the previous lesson, so the board was not cleared (${err instanceof Error ? err.message : String(err)}).`,
        )
      }
      const note = (file ? ' The previous lesson was archived.' : '') + ` Board: ${boardUrl()}` + (reminded ? '' : ` ${REMINDER}`)
      reminded = true
      return respond(
        store,
        (s) => ({ ok: true, value: clearBoard(s, title) }),
        () => `Board cleared. Title: "${title}".${note}`,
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
        tables: z.array(TABLE).max(MAX_TABLES).default([]).describe('the same id replaces the table'),
        highlight: ELEMENT_ID.optional().describe('id'),
        zoom: ELEMENT_ID.optional().describe('id or "all"'),
      },
    },
    async ({ nodes, edges, notes, tables, highlight, zoom }) => {
      if (nodes.length + edges.length + notes.length + tables.length === 0 && !highlight && !zoom)
        return error('Passo vazio: envie nodes, edges, notes, tables, highlight ou zoom.')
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
        for (const [i, table] of tables.entries()) {
          const r = setTable(current, table)
          if (!r.ok) return { ok: false, error: `tables[${i}]: ${r.error}` }
          current = r.value
        }
        const ids = allIds(current)
        if (highlight && !ids.includes(highlight)) return { ok: false, error: `highlight: the id '${highlight}' is not on the board.` }
        if (zoom && zoom !== 'all' && !ids.includes(zoom)) return { ok: false, error: `zoom: the id '${zoom}' is not on the board.` }
        return { ok: true, value: current }
      })
      if (!result.ok) return error(`Nothing was applied. ${result.error}`)
      await store.whenPublished()
      if (zoom) await store.sendCommand({ type: 'camera', target: zoom })
      if (highlight) await store.sendCommand({ type: 'highlight', id: highlight, style: 'circle' })
      const created = createdIds(before, result.value)
      const titleWarning = notes.some((n) => n.size === 'title') && before.notes.some((n) => n.size === 'title')
      const extra = titleWarning ? ' Warning: this lesson already has a "title" text; use "title" only once.' : ''
      const warning = await layoutWarning(store, since)
      return ok(
        `ok${created.length ? ` · ids: ${created.join(', ')}` : ''} · ${result.value.nodes.length}/${MAX_NODES} nodes${extra}${warning}`,
      )
    },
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
      if (!result.ok || !info) return error('Could not delete.')
      await store.whenPublished()
      const r: DeleteResult = info
      const parts = [r.deleted.length ? `Deleted: ${r.deleted.join(', ')}.` : 'Nothing was deleted.']
      if (r.removedEdges) parts.push(`${r.removedEdges} edge(s) removed with it.`)
      if (r.missing.length) parts.push(`Warning: these ids are not on the board: ${r.missing.join(', ')}.`)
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
      if (destinations.length > 1) return error('Use only one of: place, next_to, below, auto.')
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
      const what = r?.changed === 'note' ? 'Note' : r?.changed === 'image' ? 'Image' : 'Node'
      const warnings = r?.warnings.length ? ` Warning: ${r.warnings.join(' ')}` : ''
      return ok(`${what} '${id}' changed.${warnings}${await layoutWarning(store, since)}`)
    },
  )
}
