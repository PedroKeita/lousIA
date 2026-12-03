import { z } from 'zod'
import { ESTILOS_NOTA, MAX_CELULA, MAX_COLUNAS, MAX_LINHAS_TABELA, MAX_NOS } from '../../../../../shared/board.ts'
import { acrescentarDiagrama } from '../../../domain/board/diagram.ts'
import { apagar, editar, type ResultadoApagar, type ResultadoEditar } from '../../../domain/board/editing.ts'
import { definirTabela } from '../../../domain/board/tables.ts'
import { escrever } from '../../../domain/board/notes.ts'
import { idsCriados, limpar, todosOsIds, type BoardState, type Posicao } from '../../../domain/board/lesson.ts'
import { resolverPosicao, type Destino } from '../../../domain/layout/positions.ts'
import { APAGAR_DESC, DIAGRAMA_DESC, EDITAR_DESC, ESCREVER_DESC, LEMBRETE, LIMPAR_DESC, PASSO_DESC, TABELA_DESC } from '../instructions.ts'
import { erro, ok, respond, type ToolContext } from './context.ts'
import { COR, ELEMENT_ID, ID, LIGACAO, LUGAR, NO, NOTA, TAMANHO_TEXTO } from './schemas.ts'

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
  let lembrado = false
  server.registerTool(
    'lousa_limpar',
    {
      description: LIMPAR_DESC,
      inputSchema: { titulo: z.string().trim().min(1).max(80) },
    },
    async ({ titulo }) => {
      let arquivo: string | null = null
      try {
        arquivo = await archive(store.getState())
      } catch (err) {
        return erro(
          `Não consegui arquivar a aula anterior, então não limpei a lousa (${err instanceof Error ? err.message : String(err)}).`,
        )
      }
      const nota =
        (arquivo ? ' A aula anterior foi arquivada no histórico.' : '') + ` Lousa: ${boardUrl()}` + (lembrado ? '' : ` ${LEMBRETE}`)
      lembrado = true
      return respond(
        store,
        (s) => ({ ok: true, value: limpar(s, titulo) }),
        () => `Lousa limpa. Título: "${titulo}".${nota}`,
      )
    },
  )
}

function registerStep({ server, store }: ToolContext): void {
  server.registerTool(
    'lousa_passo',
    {
      description: PASSO_DESC,
      inputSchema: {
        nos: z.array(NO).max(MAX_NOS).default([]),
        ligacoes: z.array(LIGACAO).default([]),
        notas: z.array(NOTA).max(6).default([]),
        destacar: ELEMENT_ID.optional().describe('id'),
        zoom: ELEMENT_ID.optional().describe('id ou "tudo"'),
      },
    },
    async ({ nos, ligacoes, notas, destacar, zoom }) => {
      if (nos.length + ligacoes.length + notas.length === 0 && !destacar && !zoom)
        return erro('Passo vazio: envie nós, ligações, anotações, destacar ou zoom.')
      let antes: BoardState = store.getState()
      // one operation: either the whole step goes in or nothing changes (and the error names the failing part)
      const result = await store.apply((s) => {
        antes = s
        let atual = s
        if (nos.length || ligacoes.length) {
          const r = acrescentarDiagrama(atual, nos, ligacoes)
          if (!r.ok) return { ok: false, error: `nos/ligacoes: ${r.error}` }
          atual = r.value
        }
        for (const [i, nota] of notas.entries()) {
          const r = escrever(atual, nota)
          if (!r.ok) return { ok: false, error: `notas[${i}]: ${r.error}` }
          atual = r.value
        }
        const ids = todosOsIds(atual)
        if (destacar && !ids.includes(destacar)) return { ok: false, error: `destacar: o id '${destacar}' não está na lousa.` }
        if (zoom && zoom !== 'tudo' && !ids.includes(zoom)) return { ok: false, error: `zoom: o id '${zoom}' não está na lousa.` }
        return { ok: true, value: atual }
      })
      if (!result.ok) return erro(`Nada foi aplicado. ${result.error}`)
      await store.publicado()
      if (zoom) await store.comando({ type: 'camera', alvo: zoom })
      if (destacar) await store.comando({ type: 'destaque', id: destacar, estilo: 'circular' })
      const criados = idsCriados(antes, result.value)
      return ok(`ok${criados.length ? ` · ids: ${criados.join(', ')}` : ''} · ${result.value.nos.length}/${MAX_NOS} nós`)
    },
  )
}

/** Optional "avulsas" mode: pieces of lousa_passo as separate tools. */
function registerLooseTools({ register, store }: ToolContext): void {
  register('avulsas')(
    'lousa_diagrama',
    {
      description: DIAGRAMA_DESC,
      inputSchema: {
        nos: z.array(NO).max(MAX_NOS),
        ligacoes: z.array(LIGACAO).default([]),
      },
    },
    ({ nos, ligacoes }) =>
      respond(
        store,
        (s) =>
          nos.length === 0 && ligacoes.length === 0
            ? { ok: false, error: 'Envie ao menos um nó ou uma ligação.' }
            : acrescentarDiagrama(s, nos, ligacoes),
        (s) => `Diagrama: ${s.nos.length}/${MAX_NOS} nós, ${s.ligacoes.length} ligações.`,
      ),
  )

  register('avulsas')(
    'lousa_escrever',
    {
      description: ESCREVER_DESC,
      inputSchema: {
        id: ID.optional(),
        texto: z.string().trim().min(1).max(200),
        estilo: z.enum(ESTILOS_NOTA),
        tamanho: TAMANHO_TEXTO.optional(),
        cor: COR.optional(),
      },
    },
    ({ id, texto, estilo, tamanho, cor }) => {
      const jaTemTitulo = tamanho === 'titulo' && store.getState().notas.some((n) => n.tamanho === 'titulo')
      const aviso = jaTemTitulo ? ' Aviso: já existe um texto "titulo" nesta aula; use "titulo" só uma vez.' : ''
      return respond(
        store,
        (s) => escrever(s, { id, texto, estilo, tamanho, cor }),
        (s) => `Anotação escrita (${estilo}${tamanho ? `, ${tamanho}` : ''}${cor ? `, ${cor}` : ''}); ${s.notas.length} na coluna.${aviso}`,
      )
    },
  )
}

function registerTable({ server, store }: ToolContext): void {
  server.registerTool(
    'lousa_tabela',
    {
      description: TABELA_DESC,
      inputSchema: {
        id: ID,
        titulo: z.string().trim().min(1).max(80).optional(),
        colunas: z.array(z.string().trim().max(MAX_CELULA)).min(2).max(MAX_COLUNAS).describe('cabeçalho; 1ª vazia = coluna de rótulos'),
        linhas: z
          .array(z.array(z.string().trim().max(MAX_CELULA)).max(MAX_COLUNAS))
          .min(1)
          .max(MAX_LINHAS_TABELA),
      },
    },
    ({ id, titulo, colunas, linhas }) =>
      respond(
        store,
        (s) => definirTabela(s, { id, ...(titulo ? { titulo } : {}), colunas, linhas }),
        () => `Tabela '${id}' na lousa (${colunas.length} colunas × ${linhas.length} linhas). Para mudar, reenvie com o mesmo id.`,
      ),
  )
}

function registerDelete({ server, store }: ToolContext): void {
  server.registerTool(
    'lousa_apagar',
    {
      description: APAGAR_DESC,
      inputSchema: { ids: z.array(ELEMENT_ID).min(1).max(20) },
    },
    async ({ ids }) => {
      let info: ResultadoApagar | null = null
      const result = await store.apply((s) => {
        info = apagar(s, ids)
        return { ok: true, value: info.state }
      })
      if (!result.ok || !info) return erro('Não consegui apagar.')
      await store.publicado()
      const r: ResultadoApagar = info
      const partes = [r.apagados.length ? `Apagados: ${r.apagados.join(', ')}.` : 'Nada foi apagado.']
      if (r.ligacoesRemovidas) partes.push(`${r.ligacoesRemovidas} ligação(ões) removida(s) junto.`)
      if (r.inexistentes.length) partes.push(`Aviso: estes ids não existem na lousa: ${r.inexistentes.join(', ')}.`)
      return ok(partes.join(' '))
    },
  )
}

function registerEdit({ server, store }: ToolContext): void {
  server.registerTool(
    'lousa_editar',
    {
      description: EDITAR_DESC,
      inputSchema: {
        id: ELEMENT_ID,
        texto: z.string().trim().min(1).max(200).optional(),
        tamanho: TAMANHO_TEXTO.optional(),
        ajuste: z.enum(['aumentar', 'diminuir']).optional(),
        cor: COR.optional(),
        lugar: LUGAR.optional(),
        ao_lado_de: ELEMENT_ID.optional(),
        abaixo_de: ELEMENT_ID.optional(),
        automatico: z.boolean().optional(),
      },
    },
    async ({ id, texto, tamanho, ajuste, cor, lugar, ao_lado_de, abaixo_de, automatico }) => {
      const destinos = [lugar, ao_lado_de, abaixo_de, automatico || undefined].filter((d) => d !== undefined)
      if (destinos.length > 1) return erro('Use só um de: lugar, ao_lado_de, abaixo_de, automatico.')
      let posicao: Posicao | null | undefined
      if (automatico) posicao = null
      else if (destinos.length === 1) {
        // the position depends on the current layout: wait for queued operations before reading the view
        await store.aguardar()
        const destino: Destino = lugar ? { lugar } : ao_lado_de ? { ao_lado_de } : { abaixo_de: abaixo_de! }
        const resolvida = resolverPosicao(store.getView(), id, destino)
        if (!resolvida.ok) return erro(resolvida.error)
        posicao = resolvida.value
      }
      let info: ResultadoEditar | null = null
      const result = await store.apply((s) => {
        const r = editar(s, id, { texto, tamanho, ajuste, cor, ...(posicao !== undefined ? { posicao } : {}) })
        if (!r.ok) return r
        info = r.value
        return { ok: true, value: r.value.state }
      })
      if (!result.ok) return erro(result.error)
      await store.publicado()
      const r = info as ResultadoEditar | null
      const oque = r?.alterado === 'nota' ? 'Anotação' : r?.alterado === 'imagem' ? 'Imagem' : 'Nó'
      const avisos = r?.avisos.length ? ` Aviso: ${r.avisos.join(' ')}` : ''
      return ok(`${oque} '${id}' alterado(a).${avisos}`)
    },
  )
}
