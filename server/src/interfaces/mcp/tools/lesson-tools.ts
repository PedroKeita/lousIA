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
  /** The short reminder goes only with the first lousa_limpar of each connection. */
  let reminded = false
  server.registerTool(
    'lousa_limpar',
    {
      description: CLEAR_DESC,
      inputSchema: { titulo: z.string().trim().min(1).max(80) },
    },
    async ({ titulo }) => {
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
        (s) => ({ ok: true, value: clearBoard(s, titulo) }),
        () => `Lousa limpa. Título: "${titulo}".${note}`,
      )
    },
  )
}

function registerStep({ server, store }: ToolContext): void {
  server.registerTool(
    'lousa_passo',
    {
      description: STEP_DESC,
      inputSchema: {
        nos: z.array(NODE).max(MAX_NODES).default([]),
        ligacoes: z.array(EDGE).default([]),
        notas: z.array(NOTE).max(6).default([]),
        destacar: ELEMENT_ID.optional().describe('id'),
        zoom: ELEMENT_ID.optional().describe('id ou "tudo"'),
      },
    },
    async ({ nos, ligacoes, notas, destacar, zoom }) => {
      if (nos.length + ligacoes.length + notas.length === 0 && !destacar && !zoom)
        return error('Passo vazio: envie nós, ligações, anotações, destacar ou zoom.')
      let before: BoardState = store.getState()
      // one operation: either the whole step goes in or nothing changes (and the error names the failing part)
      const result = await store.apply((s) => {
        before = s
        let current = s
        if (nos.length || ligacoes.length) {
          const r = addDiagram(current, nos, ligacoes)
          if (!r.ok) return { ok: false, error: `nos/ligacoes: ${r.error}` }
          current = r.value
        }
        for (const [i, note] of notas.entries()) {
          const r = writeNote(current, note)
          if (!r.ok) return { ok: false, error: `notas[${i}]: ${r.error}` }
          current = r.value
        }
        const ids = allIds(current)
        if (destacar && !ids.includes(destacar)) return { ok: false, error: `destacar: o id '${destacar}' não está na lousa.` }
        if (zoom && zoom !== 'tudo' && !ids.includes(zoom)) return { ok: false, error: `zoom: o id '${zoom}' não está na lousa.` }
        return { ok: true, value: current }
      })
      if (!result.ok) return error(`Nada foi aplicado. ${result.error}`)
      await store.whenPublished()
      if (zoom) await store.sendCommand({ type: 'camera', alvo: zoom })
      if (destacar) await store.sendCommand({ type: 'destaque', id: destacar, estilo: 'circular' })
      const created = createdIds(before, result.value)
      return ok(`ok${created.length ? ` · ids: ${created.join(', ')}` : ''} · ${result.value.nos.length}/${MAX_NODES} nós`)
    },
  )
}

/** Optional "avulsas" mode: pieces of lousa_passo as separate tools. */
function registerLooseTools({ register, store }: ToolContext): void {
  register('avulsas')(
    'lousa_diagrama',
    {
      description: DIAGRAM_DESC,
      inputSchema: {
        nos: z.array(NODE).max(MAX_NODES),
        ligacoes: z.array(EDGE).default([]),
      },
    },
    ({ nos, ligacoes }) =>
      respond(
        store,
        (s) =>
          nos.length === 0 && ligacoes.length === 0
            ? { ok: false, error: 'Envie ao menos um nó ou uma ligação.' }
            : addDiagram(s, nos, ligacoes),
        (s) => `Diagrama: ${s.nos.length}/${MAX_NODES} nós, ${s.ligacoes.length} ligações.`,
      ),
  )

  register('avulsas')(
    'lousa_escrever',
    {
      description: WRITE_DESC,
      inputSchema: {
        id: ID.optional(),
        texto: z.string().trim().min(1).max(200),
        estilo: z.enum(NOTE_STYLES),
        tamanho: TEXT_SIZE.optional(),
        cor: COLOR.optional(),
      },
    },
    ({ id, texto, estilo, tamanho, cor }) => {
      const hasTitleAlready = tamanho === 'titulo' && store.getState().notas.some((n) => n.tamanho === 'titulo')
      const warning = hasTitleAlready ? ' Aviso: já existe um texto "titulo" nesta aula; use "titulo" só uma vez.' : ''
      return respond(
        store,
        (s) => writeNote(s, { id, texto, estilo, tamanho, cor }),
        (s) =>
          `Anotação escrita (${estilo}${tamanho ? `, ${tamanho}` : ''}${cor ? `, ${cor}` : ''}); ${s.notas.length} na coluna.${warning}`,
      )
    },
  )
}

function registerTable({ server, store }: ToolContext): void {
  server.registerTool(
    'lousa_tabela',
    {
      description: TABLE_DESC,
      inputSchema: {
        id: ID,
        titulo: z.string().trim().min(1).max(80).optional(),
        colunas: z.array(z.string().trim().max(MAX_CELL)).min(2).max(MAX_COLUMNS).describe('cabeçalho; 1ª vazia = coluna de rótulos'),
        linhas: z
          .array(z.array(z.string().trim().max(MAX_CELL)).max(MAX_COLUMNS))
          .min(1)
          .max(MAX_TABLE_ROWS),
      },
    },
    ({ id, titulo, colunas, linhas }) =>
      respond(
        store,
        (s) => setTable(s, { id, ...(titulo ? { titulo } : {}), colunas, linhas }),
        () => `Tabela '${id}' na lousa (${colunas.length} colunas × ${linhas.length} linhas). Para mudar, reenvie com o mesmo id.`,
      ),
  )
}

function registerDelete({ server, store }: ToolContext): void {
  server.registerTool(
    'lousa_apagar',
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
      const parts = [r.apagados.length ? `Apagados: ${r.apagados.join(', ')}.` : 'Nada foi apagado.']
      if (r.ligacoesRemovidas) parts.push(`${r.ligacoesRemovidas} ligação(ões) removida(s) junto.`)
      if (r.inexistentes.length) parts.push(`Aviso: estes ids não existem na lousa: ${r.inexistentes.join(', ')}.`)
      return ok(parts.join(' '))
    },
  )
}

function registerEdit({ server, store }: ToolContext): void {
  server.registerTool(
    'lousa_editar',
    {
      description: EDIT_DESC,
      inputSchema: {
        id: ELEMENT_ID,
        texto: z.string().trim().min(1).max(200).optional(),
        tamanho: TEXT_SIZE.optional(),
        ajuste: z.enum(['aumentar', 'diminuir']).optional(),
        cor: COLOR.optional(),
        lugar: PLACE.optional(),
        ao_lado_de: ELEMENT_ID.optional(),
        abaixo_de: ELEMENT_ID.optional(),
        automatico: z.boolean().optional(),
      },
    },
    async ({ id, texto, tamanho, ajuste, cor, lugar, ao_lado_de, abaixo_de, automatico }) => {
      const destinations = [lugar, ao_lado_de, abaixo_de, automatico || undefined].filter((d) => d !== undefined)
      if (destinations.length > 1) return error('Use só um de: lugar, ao_lado_de, abaixo_de, automatico.')
      let position: Position | null | undefined
      if (automatico) position = null
      else if (destinations.length === 1) {
        // the position depends on the current layout: wait for queued operations before reading the view
        await store.settle()
        const destination: Destination = lugar ? { lugar } : ao_lado_de ? { ao_lado_de } : { abaixo_de: abaixo_de! }
        const resolved = resolvePosition(store.getView(), id, destination)
        if (!resolved.ok) return error(resolved.error)
        position = resolved.value
      }
      let info: EditResult | null = null
      const result = await store.apply((s) => {
        const r = editElement(s, id, { texto, tamanho, ajuste, cor, ...(position !== undefined ? { posicao: position } : {}) })
        if (!r.ok) return r
        info = r.value
        return { ok: true, value: r.value.state }
      })
      if (!result.ok) return error(result.error)
      await store.whenPublished()
      const r = info as EditResult | null
      const what = r?.alterado === 'nota' ? 'Anotação' : r?.alterado === 'imagem' ? 'Imagem' : 'Nó'
      const warnings = r?.avisos.length ? ` Aviso: ${r.avisos.join(' ')}` : ''
      return ok(`${what} '${id}' alterado(a).${warnings}`)
    },
  )
}
