import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { IDIOMAS } from '../../../shared/board.ts'
import { CORES, ESTILOS_DESTAQUE, ESTILOS_NOTA, MAX_NOS, TAMANHOS_IMAGEM, TAMANHOS_TEXTO, TIPOS_NO } from '../../../shared/board.ts'
import type { BoardStore } from '../board/store.ts'
import { acrescentarVocabulario, corrigir, esconder, revelar, type ResultadoProva } from '../board/state.ts'
import { acrescentarDiagrama, acrescentarImagem, apagar, editar, escrever, idsCriados, limpar, todosOsIds, verificarEspacoParaImagem, type BoardState, type ResultadoApagar, type ResultadoEditar, type Result } from '../board/state.ts'
import { carregarIlustracao, carregarImagem, dependenciasPadrao, type Dependencias, type ImagemPronta } from '../imagens/carregar.ts'
import { MAX_SVG_BYTES } from '../imagens/svg.ts'
import { resumirLousa } from '../board/resumo.ts'
import { CORRECAO_DESC, FLASHCARDS_DESC, OBSIDIAN_BUSCAR_DESC, OBSIDIAN_SALVAR_DESC, PROVA_DESC, REVELAR_DESC, VOCABULARIO_DESC } from './manual.ts'
import { cardsDaAula, type Deck } from '../flashcards/deck.ts'
import { abrirCofre, buscar, salvarNoCofre } from '../obsidian/cofre.ts'
import { dataIso, montarNota } from '../obsidian/nota.ts'
import { pedirPng } from '../obsidian/png.ts'
import { APAGAR_DESC, DESTACAR_DESC, DIAGRAMA_DESC, EDITAR_DESC, ESCREVER_DESC, ILUSTRACAO_DESC, IMAGEM_DESC, LER_DESC, LIMPAR_DESC, ZOOM_DESC } from './manual.ts'

/** Schemas e handlers das ferramentas. O "manual do professor" (descrições) fica em manual.ts. */

const ID = z
  .string()
  .regex(/^[a-z0-9_]{1,32}$/, 'use snake_case: só letras minúsculas, números e _ (até 32 caracteres)')
  .describe('Identificador curto em snake_case, ex.: "cliente", "banco_dados". Reutilize-o em ligações e em chamadas seguintes.')

const palavras = (max: number) => (s: string) => s.trim().split(/\s+/).length <= max

const TAMANHO_TEXTO = z.enum(TAMANHOS_TEXTO).describe('"pequeno", "medio" (padrão), "grande" ou "titulo" (só uma vez por aula).')
const COR = z.enum(CORES).describe('Cor do texto (paleta da lousa). Omita para a cor padrão do estilo. Use cor para dar sentido (ex.: red = atenção), não para enfeitar.')

const TAMANHO = z.enum(TAMANHOS_IMAGEM).default('media').describe('"pequena", "media" (padrão) ou "grande".')
const LEGENDA = z.string().trim().min(1).max(80).describe('Legenda curta mostrada embaixo da imagem.')

export function registerTools(
  server: McpServer,
  store: BoardStore,
  boardUrl: () => string,
  imagens: Dependencias = dependenciasPadrao(),
  /** Arquiva a aula antes de lousa_limpar (Persistencia.arquivar). */
  arquivar: (s: BoardState) => Promise<string | null> = async () => null,
  deck: Deck | null = null,
  obsidian: { pastaExportes: string | null; cofre?: () => Promise<Result<string>>; esperaPngMs?: number; agora?: () => Date } = { pastaExportes: null },
): void {
  const abrir = obsidian.cofre ?? (() => abrirCofre())
  const agora = obsidian.agora ?? (() => new Date())

  const erro = (text: string) => ({ isError: true, content: [{ type: 'text' as const, text }] })
  const ok = (text: string) => ({ content: [{ type: 'text' as const, text: `${text} Lousa: ${boardUrl()}` }] })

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
    return { content: [{ type: 'text' as const, text: `${summary(result.value)}${ids} Lousa: ${boardUrl()}` }] }
  }

  server.registerTool(
    'lousa_limpar',
    {
      title: 'Limpar lousa',
      description: LIMPAR_DESC,
      inputSchema: { titulo: z.string().trim().min(1).max(80).describe('Título curto da aula, ex.: "Como funciona uma API REST".') },
    },
    async ({ titulo }) => {
      let arquivo: string | null = null
      try {
        arquivo = await arquivar(store.getState())
      } catch (err) {
        return erro(`Não consegui arquivar a aula anterior, então não limpei a lousa (${err instanceof Error ? err.message : String(err)}).`)
      }
      const nota = arquivo ? ' A aula anterior foi arquivada no histórico.' : ''
      return respond((s) => ({ ok: true, value: limpar(s, titulo) }), () => `Lousa limpa. Título: "${titulo}".${nota}`)
    },
  )

  server.registerTool(
    'lousa_diagrama',
    {
      title: 'Desenhar parte do diagrama',
      description: DIAGRAMA_DESC,
      inputSchema: {
        nos: z
          .array(
            z.object({
              id: ID,
              rotulo: z.string().trim().min(1).max(40).refine(palavras(4), 'rótulo com no máximo 4 palavras').describe('Texto do nó, até 4 palavras.'),
              tipo: z.enum(TIPOS_NO),
            }),
          )
          .max(MAX_NOS)
          .describe('Nós novos desta parte da explicação (de preferência 1–3).'),
        ligacoes: z
          .array(
            z.object({
              de: ID,
              para: ID,
              rotulo: z.string().trim().max(30).refine(palavras(3), 'rótulo da ligação com no máximo 3 palavras').optional().describe('Verbo curto, ex.: "envia", "consulta".'),
            }),
          )
          .default([])
          .describe('Ligações novas. Podem citar ids de chamadas anteriores.'),
      },
    },
    ({ nos, ligacoes }) =>
      respond(
        (s) => (nos.length === 0 && ligacoes.length === 0 ? { ok: false, error: 'Envie ao menos um nó ou uma ligação.' } : acrescentarDiagrama(s, nos, ligacoes)),
        (s) => `Diagrama: ${s.nos.length}/${MAX_NOS} nós, ${s.ligacoes.length} ligações.`,
      ),
  )

  server.registerTool(
    'lousa_escrever',
    {
      title: 'Escrever anotação',
      description: ESCREVER_DESC,
      inputSchema: {
        id: ID.optional().describe('Id opcional (snake_case) para editar/apagar/destacar depois. Se omitir, é gerado (nota_1, nota_2…).'),
        texto: z.string().trim().min(1).max(200).describe('O que escrever.'),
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
    'lousa_apagar',
    {
      title: 'Apagar elementos',
      description: APAGAR_DESC,
      inputSchema: {
        ids: z.array(z.string().trim().min(1).max(32)).min(1).max(20).describe('Ids a apagar (nós, imagens, ilustrações ou anotações).'),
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
      title: 'Editar elemento',
      description: EDITAR_DESC,
      inputSchema: {
        id: z.string().trim().min(1).max(32).describe('Id do elemento a alterar.'),
        texto: z.string().trim().min(1).max(200).optional().describe('Novo texto (anotação), rótulo (nó, até 4 palavras) ou legenda (imagem).'),
        tamanho: TAMANHO_TEXTO.optional(),
        cor: COR.optional(),
      },
    },
    async ({ id, texto, tamanho, cor }) => {
      let info: ResultadoEditar | null = null
      const result = await store.apply((s) => {
        const r = editar(s, id, { texto, tamanho, cor })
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
      title: 'Destacar elemento',
      description: DESTACAR_DESC,
      inputSchema: {
        id: z.string().trim().min(1).max(32).describe('Id do elemento que você está explicando agora.'),
        estilo: z.enum(ESTILOS_DESTAQUE).default('circular').describe('"circular" (padrão), "sublinhar" ou "piscar".'),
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
    { title: 'Ler a lousa', description: LER_DESC, inputSchema: {}, annotations: { readOnlyHint: true } },
    async () => {
      await store.aguardar() // lê depois das operações já enfileiradas
      return { content: [{ type: 'text' as const, text: resumirLousa(store.getState()) }] }
    },
  )

  const IDIOMA = z.enum(IDIOMAS).describe('"en" (inglês) ou "es" (espanhol).')
  const ID_OPCIONAL = ID.optional().describe('Id opcional (snake_case). Se omitir, é gerado.')

  server.registerTool(
    'lousa_correcao',
    {
      title: 'Corrigir frase (modo idiomas)',
      description: CORRECAO_DESC,
      inputSchema: {
        errado: z.string().trim().min(1).max(300).describe('A frase (ou trecho) como o usuário disse.'),
        certo: z.string().trim().min(1).max(300).describe('A forma correta.'),
        explicacao: z.string().trim().min(1).max(300).optional().describe('A regra em uma linha, em português.'),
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

  server.registerTool(
    'lousa_vocabulario',
    {
      title: 'Cartão de vocabulário (modo idiomas)',
      description: VOCABULARIO_DESC,
      inputSchema: {
        palavra: z.string().trim().min(1).max(80).describe('Palavra ou expressão no idioma praticado.'),
        traducao: z.string().trim().min(1).max(120).describe('Tradução para o português.'),
        exemplo: z.string().trim().min(1).max(300).describe('Frase curta de exemplo no idioma praticado.'),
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

  server.registerTool(
    'lousa_flashcards',
    {
      title: 'Gerar flashcards da aula',
      description: FLASHCARDS_DESC,
      inputSchema: {
        extras: z
          .array(z.object({ frente: z.string().trim().min(1).max(300), verso: z.string().trim().min(1).max(800) }))
          .max(20)
          .default([])
          .describe('Cards de conceito escritos por você (pergunta → resposta curta), além dos gerados automaticamente.'),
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

  server.registerTool(
    'lousa_prova',
    { title: 'Modo prova: esconder partes', description: PROVA_DESC, inputSchema: { ids: IDS.describe('Ids a esconder (2–3 partes importantes).') } },
    ({ ids }) => prova((s) => esconder(s, ids), 'esconder'),
  )

  server.registerTool(
    'lousa_revelar',
    {
      title: 'Modo prova: revelar',
      description: REVELAR_DESC,
      inputSchema: { ids: z.union([z.literal('tudo'), IDS]).describe('Ids a revelar, ou "tudo".') },
    },
    ({ ids }) => prova((s) => revelar(s, ids), 'revelar'),
  )

  server.registerTool(
    'obsidian_buscar',
    {
      title: 'Buscar nas notas do Obsidian',
      description: OBSIDIAN_BUSCAR_DESC,
      inputSchema: { consulta: z.string().trim().min(2).max(200).describe('Palavras-chave do assunto, ex.: "fotossíntese cloroplasto".') },
      annotations: { readOnlyHint: true },
    },
    async ({ consulta }) => {
      const cofre = await abrir()
      if (!cofre.ok) return erro(cofre.error)
      const achados = await buscar(cofre.value, consulta)
      if (achados.length === 0) return ok(`Nenhuma nota do cofre fala de "${consulta}". Explique do zero (e talvez salve a aula depois com obsidian_salvar_aula).`)
      const texto = achados
        .map((a, i) => `${i + 1}. [[${a.nota}]] (${a.caminho})\n${a.trechos.map((t) => `   > ${t}`).join('\n')}`)
        .join('\n\n')
      return { content: [{ type: 'text' as const, text: `Notas do usuário sobre "${consulta}" (cite como [[Nome da nota]]):\n\n${texto}` }] }
    },
  )

  server.registerTool(
    'obsidian_salvar_aula',
    {
      title: 'Salvar a aula no Obsidian',
      description: OBSIDIAN_SALVAR_DESC,
      inputSchema: { resumo: z.string().trim().max(4000).optional().describe('Resumo da aula em Markdown (3–8 linhas), escrito por você.') },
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
      const r = await salvarNoCofre(cofre.value, `${dataIso(data)} - ${s.titulo ?? 'Aula'}`, (anexo) => montarNota(s, { data, resumo, cards: cardsDaAula(s), anexo }), png)
      if (!r.ok) return erro(r.error)
      const imagem = r.value.anexo ? ` com a imagem da lousa (${r.value.anexo})` : ' (sem imagem: a página da lousa não estava aberta)'
      return ok(`Aula salva no Obsidian em ${r.value.nota}${imagem}.`)
    },
  )

  server.registerTool(
    'lousa_zoom',
    {
      title: 'Aproximar a lousa',
      description: ZOOM_DESC,
      inputSchema: {
        alvo: z.string().trim().min(1).max(32).describe('Id de um elemento da lousa, ou "tudo" para ver a lousa inteira.'),
      },
    },
    async ({ alvo }) => {
      const ids = todosOsIds(store.getState())
      if (alvo !== 'tudo' && !ids.includes(alvo)) {
        return erro(`O id '${alvo}' não está na lousa. Ids existentes: ${ids.join(', ') || '(nenhum)'}. Use "tudo" para ver a lousa inteira.`)
      }
      await store.comando({ type: 'camera', alvo })
      return ok(alvo === 'tudo' ? 'Mostrando a lousa inteira.' : `Aproximando '${alvo}' (o enquadramento automático volta em 15 s).`)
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
      (s) => `Imagem '${id}' na lousa (${img.value.w}×${img.value.h}). Diagrama: ${s.nos.length}/${MAX_NOS} nós. Ligue-a com lousa_diagrama usando o id '${id}'.`,
    )
  }

  server.registerTool(
    'lousa_imagem',
    {
      title: 'Colocar imagem',
      description: IMAGEM_DESC,
      inputSchema: {
        id: ID,
        origem: z.string().trim().min(1).max(2000).describe('URL https do arquivo de imagem, ou caminho local liberado.'),
        legenda: LEGENDA,
        tamanho: TAMANHO,
      },
    },
    ({ id, origem, legenda, tamanho }) => colocarImagem(id, legenda, () => carregarImagem(origem, tamanho, imagens)),
  )

  server.registerTool(
    'lousa_ilustracao',
    {
      title: 'Desenhar ilustração (SVG)',
      description: ILUSTRACAO_DESC,
      inputSchema: {
        id: ID,
        svg: z.string().min(1).max(MAX_SVG_BYTES).describe('Documento SVG completo, começando com <svg ... viewBox="...">.'),
        legenda: LEGENDA,
        tamanho: TAMANHO,
      },
    },
    ({ id, svg, legenda, tamanho }) => colocarImagem(id, legenda, () => carregarIlustracao(svg, tamanho, imagens)),
  )
}
