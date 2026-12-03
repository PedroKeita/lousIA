import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { IDIOMAS } from '../../../../shared/board.ts'
import {
  CORES,
  ESTILOS_DESTAQUE,
  ESTILOS_NOTA,
  MAX_CELULA,
  MAX_COLUNAS,
  MAX_LINHAS_TABELA,
  MAX_NOS,
  NIVEL_ZOOM_MAX,
  NIVEL_ZOOM_MIN,
  TAMANHOS_IMAGEM,
  TAMANHOS_TEXTO,
  TIPOS_NO,
} from '../../../../shared/board.ts'
import type { BoardStore } from '../../application/board-store.ts'
import { acrescentarVocabulario, corrigir, esconder, revelar, type ResultadoProva } from '../../domain/board/lesson.ts'
import {
  acrescentarDiagrama,
  acrescentarImagem,
  apagar,
  definirTabela,
  editar,
  escrever,
  idsCriados,
  limpar,
  todosOsIds,
  verificarEspacoParaImagem,
  type BoardState,
  type Posicao,
  type ResultadoApagar,
  type ResultadoEditar,
  type Result,
} from '../../domain/board/lesson.ts'
import {
  carregarIlustracao,
  carregarImagem,
  dependenciasPadrao,
  type Dependencias,
  type ImagemPronta,
} from '../../infrastructure/images/load.ts'
import { MAX_SVG_BYTES } from '../../infrastructure/images/svg.ts'
import { buscarImagens, formatarCandidatos } from '../../infrastructure/images/search.ts'
import { BUSCAR_IMAGEM_DESC } from './instructions.ts'
import { resumirLousa } from '../../domain/board/summary.ts'
import { LUGARES, pontoDe, type Lugar } from '../../domain/board/places.ts'
import { resolverPosicao, type Destino } from '../../domain/layout/positions.ts'
import { CIRCULAR_DESC, LEMBRETE, MODOS, PASSO_DESC, type Modo } from './instructions.ts'
import {
  CORRECAO_DESC,
  FLASHCARDS_DESC,
  OBSIDIAN_BUSCAR_DESC,
  OBSIDIAN_SALVAR_DESC,
  PROVA_DESC,
  REVELAR_DESC,
  VOCABULARIO_DESC,
} from './instructions.ts'
import { cardsDaAula, type Deck } from '../../infrastructure/flashcards/deck.ts'
import { abrirCofre, buscar, salvarNoCofre } from '../../infrastructure/obsidian/vault.ts'
import { dataIso, montarNota } from '../../infrastructure/obsidian/note.ts'
import { pedirPng } from '../../infrastructure/obsidian/png-export.ts'
import { registrarHistorico, type Historico } from './archive-tool.ts'
import {
  APAGAR_DESC,
  DESTACAR_DESC,
  DIAGRAMA_DESC,
  EDITAR_DESC,
  ESCREVER_DESC,
  ILUSTRACAO_DESC,
  IMAGEM_DESC,
  LER_DESC,
  LIMPAR_DESC,
  TABELA_DESC,
  VER_DESC,
  ZOOM_DESC,
} from './instructions.ts'

/** Schemas e handlers das ferramentas. O "manual do professor" (descrições) fica em manual.ts. */

/** Validação no servidor via refine: a regra NÃO vai no schema enviado ao Claude (economiza tokens; o manual já explica). */
const ID = z.string().refine((v) => /^[a-z0-9_]{1,32}$/.test(v), 'use snake_case: só letras minúsculas, números e _ (até 32 caracteres)')

const palavras = (max: number) => (s: string) => s.trim().split(/\s+/).length <= max

const TAMANHO_TEXTO = z.enum(TAMANHOS_TEXTO)
const NO = z.object({
  id: ID,
  rotulo: z.string().trim().min(1).max(40).refine(palavras(4), 'rótulo com no máximo 4 palavras').describe('até 4 palavras'),
  tipo: z.enum(TIPOS_NO),
})
const LIGACAO = z.object({
  de: ID,
  para: ID,
  rotulo: z.string().trim().max(30).refine(palavras(3), 'rótulo da ligação com no máximo 3 palavras').optional().describe('verbo curto'),
})
const COR = z.enum(CORES)
const NOTA = z.object({
  id: ID.optional(),
  texto: z.string().trim().min(1).max(200),
  estilo: z.enum(ESTILOS_NOTA),
  tamanho: z.enum(TAMANHOS_TEXTO).optional(),
  cor: z.enum(CORES).optional(),
})

const TAMANHO = z.enum(TAMANHOS_IMAGEM).default('media')
const LEGENDA = z.string().trim().min(1).max(80)

export function registerTools(
  server: McpServer,
  store: BoardStore,
  boardUrl: () => string,
  imagens: Dependencias = dependenciasPadrao(),
  /** Arquiva a aula antes de lousa_limpar (Persistencia.arquivar). */
  arquivar: (s: BoardState) => Promise<string | null> = async () => null,
  deck: Deck | null = null,
  obsidian: {
    pastaExportes: string | null
    cofre?: () => Promise<Result<string>>
    esperaPngMs?: number
    agora?: () => Date
    modos?: ReadonlySet<Modo>
  } = {
    pastaExportes: null,
  },
  /** Aulas arquivadas (listar e apagar); sem ele, lousa_historico não é registrada. */
  historico: Historico | null = null,
): void {
  if (historico) registrarHistorico(server, historico)
  const abrir = obsidian.cofre ?? (() => abrirCofre())
  /** Modos desligados (LOUSA_MODOS) não registram as ferramentas deles: menos tokens em toda mensagem. */
  const modos = obsidian.modos ?? new Set(MODOS)
  const nada = (() => undefined) as unknown as typeof server.registerTool
  const registrar = (modo: Modo): typeof server.registerTool => (modos.has(modo) ? server.registerTool.bind(server) : nada)

  /** O lembrete curto do manual vai só no primeiro lousa_limpar de cada conexão. */
  let lembrado = false
  const agora = obsidian.agora ?? (() => new Date())

  const erro = (text: string) => ({ isError: true, content: [{ type: 'text' as const, text }] })
  // respostas curtas: o endereço da lousa só aparece no lousa_limpar (cada resposta fica no contexto do Claude)
  const ok = (text: string) => ({ content: [{ type: 'text' as const, text }] })

  /** Aplica a operação e responde com resumo + ids criados (calculados comparando antes/depois). */
  const respond = async (op: (s: BoardState) => Result<BoardState>, summary: (s: BoardState) => string) => {
    let antes: BoardState = store.getState()
    const result = await store.apply((s) => {
      antes = s
      return op(s)
    })
    if (!result.ok) return { isError: true, content: [{ type: 'text' as const, text: result.error }] }
    await store.publicado()
    const criados = idsCriados(antes, result.value)
    const ids = criados.length ? ` Ids criados: ${criados.join(', ')}.` : ''
    return { content: [{ type: 'text' as const, text: `${summary(result.value)}${ids}` }] }
  }

  server.registerTool(
    'lousa_limpar',
    {
      description: LIMPAR_DESC,
      inputSchema: { titulo: z.string().trim().min(1).max(80) },
    },
    async ({ titulo }) => {
      let arquivo: string | null = null
      try {
        arquivo = await arquivar(store.getState())
      } catch (err) {
        return erro(
          `Não consegui arquivar a aula anterior, então não limpei a lousa (${err instanceof Error ? err.message : String(err)}).`,
        )
      }
      const nota =
        (arquivo ? ' A aula anterior foi arquivada no histórico.' : '') + ` Lousa: ${boardUrl()}` + (lembrado ? '' : ` ${LEMBRETE}`)
      lembrado = true
      return respond(
        (s) => ({ ok: true, value: limpar(s, titulo) }),
        () => `Lousa limpa. Título: "${titulo}".${nota}`,
      )
    },
  )

  server.registerTool(
    'lousa_passo',
    {
      description: PASSO_DESC,
      inputSchema: {
        nos: z.array(NO).max(MAX_NOS).default([]),
        ligacoes: z.array(LIGACAO).default([]),
        notas: z.array(NOTA).max(6).default([]),
        destacar: z.string().trim().min(1).max(32).optional().describe('id'),
        zoom: z.string().trim().min(1).max(32).optional().describe('id ou "tudo"'),
      },
    },
    async ({ nos, ligacoes, notas, destacar, zoom }) => {
      if (nos.length + ligacoes.length + notas.length === 0 && !destacar && !zoom)
        return erro('Passo vazio: envie nós, ligações, anotações, destacar ou zoom.')
      let antes: BoardState = store.getState()
      // tudo numa operação: ou o passo inteiro entra, ou nada muda (e o erro diz qual parte falhou)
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
      return {
        content: [
          {
            type: 'text' as const,
            text: `ok${criados.length ? ` · ids: ${criados.join(', ')}` : ''} · ${result.value.nos.length}/${MAX_NOS} nós`,
          },
        ],
      }
    },
  )

  registrar('avulsas')(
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
        (s) =>
          nos.length === 0 && ligacoes.length === 0
            ? { ok: false, error: 'Envie ao menos um nó ou uma ligação.' }
            : acrescentarDiagrama(s, nos, ligacoes),
        (s) => `Diagrama: ${s.nos.length}/${MAX_NOS} nós, ${s.ligacoes.length} ligações.`,
      ),
  )

  registrar('avulsas')(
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
        (s) => escrever(s, { id, texto, estilo, tamanho, cor }),
        (s) => `Anotação escrita (${estilo}${tamanho ? `, ${tamanho}` : ''}${cor ? `, ${cor}` : ''}); ${s.notas.length} na coluna.${aviso}`,
      )
    },
  )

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
        (s) => definirTabela(s, { id, ...(titulo ? { titulo } : {}), colunas, linhas }),
        () => `Tabela '${id}' na lousa (${colunas.length} colunas × ${linhas.length} linhas). Para mudar, reenvie com o mesmo id.`,
      ),
  )

  server.registerTool(
    'lousa_apagar',
    {
      description: APAGAR_DESC,
      inputSchema: {
        ids: z.array(z.string().trim().min(1).max(32)).min(1).max(20),
      },
    },
    async ({ ids }) => {
      let info: ResultadoApagar | null = null
      const result = await store.apply((s) => {
        info = apagar(s, ids)
        return { ok: true, value: info.state }
      })
      if (!result.ok || !info) return erro('Não consegui apagar.')
      await store.publicado()
      await store.publicado()
      const r: ResultadoApagar = info
      const partes = [r.apagados.length ? `Apagados: ${r.apagados.join(', ')}.` : 'Nada foi apagado.']
      if (r.ligacoesRemovidas) partes.push(`${r.ligacoesRemovidas} ligação(ões) removida(s) junto.`)
      if (r.inexistentes.length) partes.push(`Aviso: estes ids não existem na lousa: ${r.inexistentes.join(', ')}.`)
      return ok(partes.join(' '))
    },
  )

  server.registerTool(
    'lousa_editar',
    {
      description: EDITAR_DESC,
      inputSchema: {
        id: z.string().trim().min(1).max(32),
        texto: z.string().trim().min(1).max(200).optional(),
        tamanho: TAMANHO_TEXTO.optional(),
        ajuste: z.enum(['aumentar', 'diminuir']).optional(),
        cor: COR.optional(),
        lugar: z.enum(Object.keys(LUGARES) as [Lugar, ...Lugar[]]).optional(),
        ao_lado_de: z.string().trim().min(1).max(32).optional(),
        abaixo_de: z.string().trim().min(1).max(32).optional(),
        automatico: z.boolean().optional(),
      },
    },
    async ({ id, texto, tamanho, ajuste, cor, lugar, ao_lado_de, abaixo_de, automatico }) => {
      const destinos = [lugar, ao_lado_de, abaixo_de, automatico || undefined].filter((d) => d !== undefined)
      if (destinos.length > 1) return erro('Use só um de: lugar, ao_lado_de, abaixo_de, automatico.')
      let posicao: Posicao | null | undefined
      if (automatico) posicao = null
      else if (destinos.length === 1) {
        // a posição depende do layout atual: espera as operações em andamento antes de ler a view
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

  server.registerTool(
    'lousa_destacar',
    {
      description: DESTACAR_DESC,
      // só realça por alguns segundos na tela: não altera a aula (o cliente pode liberar "sempre")
      annotations: { readOnlyHint: true },
      inputSchema: {
        id: z.string().trim().min(1).max(32),
        estilo: z.enum(ESTILOS_DESTAQUE).default('circular'),
      },
    },
    async ({ id, estilo }) => {
      const ids = todosOsIds(store.getState())
      if (!ids.includes(id)) return erro(`O id '${id}' não está na lousa. Ids existentes: ${ids.join(', ') || '(nenhum)'}.`)
      await store.comando({ type: 'destaque', id, estilo })
      return ok(`Destacando '${id}' (${estilo}, ~3 s).`)
    },
  )

  server.registerTool(
    'lousa_ler',
    {
      description: LER_DESC,
      inputSchema: { detalhe: z.enum(['resumo', 'completo']).default('resumo') },
      annotations: { readOnlyHint: true },
    },
    async ({ detalhe }) => {
      await store.aguardar() // lê depois das operações já enfileiradas
      return { content: [{ type: 'text' as const, text: resumirLousa(store.getState(), detalhe) }] }
    },
  )

  const IDIOMA = z.enum(IDIOMAS)
  const ID_OPCIONAL = ID.optional()

  registrar('idiomas')(
    'lousa_correcao',
    {
      description: CORRECAO_DESC,
      inputSchema: {
        errado: z.string().trim().min(1).max(300),
        certo: z.string().trim().min(1).max(300),
        explicacao: z.string().trim().min(1).max(300).optional().describe('regra em 1 linha, em português'),
        idioma: IDIOMA,
        id: ID_OPCIONAL,
      },
    },
    ({ errado, certo, explicacao, idioma, id }) =>
      respond(
        (s) => corrigir(s, { errado, certo, idioma, ...(explicacao ? { explicacao } : {}), ...(id ? { id } : {}) }),
        (s) => `Correção escrita (${idioma}); ${s.correcoes.length} nesta aula.`,
      ),
  )

  registrar('idiomas')(
    'lousa_vocabulario',
    {
      description: VOCABULARIO_DESC,
      inputSchema: {
        palavra: z.string().trim().min(1).max(80),
        traducao: z.string().trim().min(1).max(120),
        exemplo: z.string().trim().min(1).max(300),
        idioma: IDIOMA,
        id: ID_OPCIONAL,
      },
    },
    ({ palavra, traducao, exemplo, idioma, id }) =>
      respond(
        (s) => acrescentarVocabulario(s, { palavra, traducao, exemplo, idioma, ...(id ? { id } : {}) }),
        (s) => `Vocabulário "${palavra}" na lousa; ${s.vocabulario.length} nesta aula.`,
      ),
  )

  registrar('flashcards')(
    'lousa_flashcards',
    {
      description: FLASHCARDS_DESC,
      inputSchema: {
        extras: z
          .array(z.object({ frente: z.string().trim().min(1).max(300), verso: z.string().trim().min(1).max(800) }))
          .max(20)
          .default([]),
      },
    },
    async ({ extras }) => {
      if (!deck) return erro('Flashcards indisponíveis nesta instância.')
      await store.aguardar()
      const s = store.getState()
      const cards = cardsDaAula(s, extras)
      if (cards.length === 0) {
        return erro('Esta aula ainda não tem vocabulário, correções nem conceitos ligados. Desenhe/explique algo antes, ou passe "extras".')
      }
      const r = await deck.acrescentar(cards, s.titulo ?? 'Sem título')
      const porTipo = (o: string) => cards.filter((c) => c.origem === o).length
      return ok(
        `Flashcards: ${r.novos} novo(s) (${porTipo('vocabulario')} vocabulário, ${porTipo('correcao')} correções, ${porTipo('conceito')} conceitos, ${porTipo('extra')} extras; ${r.existentes} já existiam). ` +
          `Baralho: ${r.total} cards. Para revisar, o usuário clica em "Revisar" na lousa. Exportar para o Anki: ${boardUrl()}/api/flashcards.csv`,
      )
    },
  )

  /** Esconder/revelar: aplica, e responde com o que mudou + aviso de ids inexistentes. */
  const prova = async (op: (s: BoardState) => ResultadoProva, verbo: string) => {
    let info: ResultadoProva | null = null
    const result = await store.apply((s) => {
      info = op(s)
      return { ok: true, value: info.state }
    })
    if (!result.ok || !info) return erro(`Não consegui ${verbo}.`)
    await store.publicado()
    const r: ResultadoProva = info
    const partes = [r.alterados.length ? `${verbo[0].toUpperCase()}${verbo.slice(1)}: ${r.alterados.join(', ')}.` : `Nada para ${verbo}.`]
    if (r.inexistentes.length) partes.push(`Aviso: estes ids não existem na lousa: ${r.inexistentes.join(', ')}.`)
    partes.push(`Escondidos agora: ${result.value.ocultos.join(', ') || 'nenhum'}.`)
    return ok(partes.join(' '))
  }

  const IDS = z.array(z.string().trim().min(1).max(32)).min(1).max(20)

  registrar('prova')('lousa_prova', { description: PROVA_DESC, inputSchema: { ids: IDS } }, ({ ids }) =>
    prova((s) => esconder(s, ids), 'esconder'),
  )

  registrar('prova')(
    'lousa_revelar',
    {
      description: REVELAR_DESC,
      inputSchema: { ids: z.union([z.literal('tudo'), IDS]) },
    },
    ({ ids }) => prova((s) => revelar(s, ids), 'revelar'),
  )

  registrar('obsidian')(
    'obsidian_buscar',
    {
      description: OBSIDIAN_BUSCAR_DESC,
      inputSchema: { consulta: z.string().trim().min(2).max(200) },
      annotations: { readOnlyHint: true },
    },
    async ({ consulta }) => {
      const cofre = await abrir()
      if (!cofre.ok) return erro(cofre.error)
      const achados = await buscar(cofre.value, consulta)
      if (achados.length === 0)
        return ok(`Nenhuma nota do cofre fala de "${consulta}". Explique do zero (e talvez salve a aula depois com obsidian_salvar_aula).`)
      const texto = achados
        .map((a, i) => `${i + 1}. [[${a.nota}]] (${a.caminho})\n${a.trechos.map((t) => `   > ${t}`).join('\n')}`)
        .join('\n\n')
      return {
        content: [{ type: 'text' as const, text: `Notas do usuário sobre "${consulta}" (cite como [[Nome da nota]]):\n\n${texto}` }],
      }
    },
  )

  registrar('obsidian')(
    'obsidian_salvar_aula',
    {
      description: OBSIDIAN_SALVAR_DESC,
      inputSchema: { resumo: z.string().trim().max(4000).optional().describe('3–8 linhas em Markdown') },
    },
    async ({ resumo }) => {
      const cofre = await abrir()
      if (!cofre.ok) return erro(cofre.error)
      await store.aguardar()
      const s = store.getState()
      if (s.titulo === null && s.nos.length === 0 && s.notas.length === 0 && s.correcoes.length === 0 && s.vocabulario.length === 0) {
        return erro('A lousa está vazia: não há aula para salvar.')
      }
      const png = obsidian.pastaExportes ? await pedirPng(store, obsidian.pastaExportes, obsidian.esperaPngMs) : null
      const data = agora()
      const r = await salvarNoCofre(
        cofre.value,
        `${dataIso(data)} - ${s.titulo ?? 'Aula'}`,
        (anexo) => montarNota(s, { data, resumo, cards: cardsDaAula(s), anexo }),
        png,
      )
      if (!r.ok) return erro(r.error)
      const imagem = r.value.anexo ? ` com a imagem da lousa (${r.value.anexo})` : ' (sem imagem: a página da lousa não estava aberta)'
      return ok(`Aula salva no Obsidian em ${r.value.nota}${imagem}.`)
    },
  )

  server.registerTool(
    'lousa_buscar_imagem',
    { description: BUSCAR_IMAGEM_DESC, inputSchema: { termo: z.string().trim().min(2).max(100) }, annotations: { readOnlyHint: true } },
    async ({ termo }) => {
      try {
        const candidatos = await buscarImagens(termo)
        return ok(formatarCandidatos(termo, candidatos))
      } catch (err) {
        return erro(
          `Não consegui pesquisar imagens agora (${err instanceof Error ? err.message : String(err)}). Tente de novo ou peça ao usuário o endereço da imagem.`,
        )
      }
    },
  )

  server.registerTool(
    'lousa_circular',
    {
      description: CIRCULAR_DESC,
      inputSchema: {
        id: z.string().trim().min(1).max(32),
        lugar: z.enum(Object.keys(LUGARES) as [Lugar, ...Lugar[]]).optional(),
        x: z.number().min(0).max(1).optional(),
        y: z.number().min(0).max(1).optional(),
        raio: z.number().min(0.02).max(0.5).default(0.15),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ id, lugar, x, y, raio }) => {
      const ids = todosOsIds(store.getState())
      if (!ids.includes(id)) return erro(`O id '${id}' não está na lousa. Ids existentes: ${ids.join(', ') || '(nenhum)'}.`)
      const ponto = pontoDe(lugar, x, y)
      if (!ponto) return erro('Informe o lugar (ex.: "canto_superior_direito") ou x e y entre 0 e 1 dentro da imagem.')
      await store.comando({ type: 'circular', id, x: ponto.x, y: ponto.y, raio })
      return ok(
        `Circulando um ponto dentro de '${id}' (${lugar ?? `x=${ponto.x}, y=${ponto.y}`}). Se não estiver no lugar certo, diga o ajuste (ex.: "um pouco mais à direita") e circule de novo.`,
      )
    },
  )

  server.registerTool(
    'lousa_zoom',
    {
      description: ZOOM_DESC,
      // só move a câmera: não altera a aula (o cliente pode liberar "sempre")
      annotations: { readOnlyHint: true },
      inputSchema: {
        alvo: z.string().trim().min(1).max(32).describe('id ou "tudo"'),
        nivel: z.number().min(NIVEL_ZOOM_MIN).max(NIVEL_ZOOM_MAX).optional().describe('zoom exato: 1 = 100%, 2 = 200%'),
      },
    },
    async ({ alvo, nivel }) => {
      const ids = todosOsIds(store.getState())
      if (alvo !== 'tudo' && !ids.includes(alvo)) {
        return erro(
          `O id '${alvo}' não está na lousa. Ids existentes: ${ids.join(', ') || '(nenhum)'}. Use "tudo" para ver a lousa inteira.`,
        )
      }
      await store.comando({ type: 'camera', alvo, ...(nivel !== undefined ? { nivel } : {}) })
      const quanto = nivel !== undefined ? ` no zoom ${Math.round(nivel * 100)}%` : ''
      return ok(
        alvo === 'tudo'
          ? `Mostrando a lousa inteira${quanto}.`
          : `Aproximando '${alvo}'${quanto} (o enquadramento automático volta em 15 s).`,
      )
    },
  )

  server.registerTool(
    'lousa_ver',
    {
      description: VER_DESC,
      annotations: { readOnlyHint: true },
    },
    async () => {
      if (!obsidian.pastaExportes) return erro('Não consigo capturar a lousa agora (pasta de exportação indisponível).')
      const png = await pedirPng(store, obsidian.pastaExportes, obsidian.esperaPngMs)
      if (!png)
        return erro('Não consegui capturar a lousa: a página da lousa não estava aberta. Peça ao usuário para abrir http://localhost:5175.')
      return { content: [{ type: 'image' as const, data: Buffer.from(png).toString('base64'), mimeType: 'image/png' }] }
    },
  )

  /** Fluxo comum: checa espaço (antes de baixar) → carrega → acrescenta o nó-imagem. */
  const colocarImagem = async (id: string, legenda: string, carregar: () => Promise<Result<ImagemPronta>>) => {
    const espaco = verificarEspacoParaImagem(store.getState(), id)
    if (!espaco.ok) return { isError: true, content: [{ type: 'text' as const, text: espaco.error }] }
    const img = await carregar()
    if (!img.ok) return { isError: true, content: [{ type: 'text' as const, text: img.error }] }
    return respond(
      (s) => acrescentarImagem(s, id, legenda, img.value),
      (s) =>
        `Imagem '${id}' na lousa (${img.value.w}×${img.value.h}). Diagrama: ${s.nos.length}/${MAX_NOS} nós. Ligue-a com lousa_passo usando o id '${id}'.`,
    )
  }

  server.registerTool(
    'lousa_imagem',
    {
      description: IMAGEM_DESC,
      inputSchema: {
        id: ID,
        origem: z.string().trim().min(1).max(2000),
        legenda: LEGENDA,
        tamanho: TAMANHO,
      },
    },
    ({ id, origem, legenda, tamanho }) => colocarImagem(id, legenda, () => carregarImagem(origem, tamanho, imagens)),
  )

  server.registerTool(
    'lousa_ilustracao',
    {
      description: ILUSTRACAO_DESC,
      inputSchema: {
        id: ID,
        svg: z.string().min(1).max(MAX_SVG_BYTES),
        legenda: LEGENDA,
        tamanho: TAMANHO,
      },
    },
    ({ id, svg, legenda, tamanho }) => colocarImagem(id, legenda, () => carregarIlustracao(svg, tamanho, imagens)),
  )
}
