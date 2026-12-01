import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { CORES, ESTILOS_DESTAQUE, ESTILOS_NOTA, MAX_NOS, TAMANHOS_IMAGEM, TAMANHOS_TEXTO, TIPOS_NO } from '../../../shared/board.ts'
import type { BoardStore } from '../board/store.ts'
import { acrescentarDiagrama, acrescentarImagem, apagar, editar, escrever, idsCriados, limpar, todosOsIds, verificarEspacoParaImagem, type BoardState, type ResultadoApagar, type ResultadoEditar, type Result } from '../board/state.ts'
import { carregarIlustracao, carregarImagem, dependenciasPadrao, type Dependencias, type ImagemPronta } from '../imagens/carregar.ts'
import { MAX_SVG_BYTES } from '../imagens/svg.ts'
import { resumirLousa } from '../board/resumo.ts'

/**
 * As descrições abaixo são o "manual do professor" que o Claude lê.
 */

const ID = z
  .string()
  .regex(/^[a-z0-9_]{1,32}$/, 'use snake_case: só letras minúsculas, números e _ (até 32 caracteres)')
  .describe('Identificador curto em snake_case, ex.: "cliente", "banco_dados". Reutilize-o em ligações e em chamadas seguintes.')

const palavras = (max: number) => (s: string) => s.trim().split(/\s+/).length <= max

const LIMPAR_DESC = `Apaga a lousa e começa uma aula nova com este título.
Chame UMA vez no início de cada explicação, antes de desenhar qualquer coisa.
Depois, vá desenhando aos poucos com lousa_diagrama e lousa_escrever enquanto explica.`

const DIAGRAMA_DESC = `ACRESCENTA nós e ligações ao diagrama atual da lousa. O layout é calculado automaticamente: você NUNCA passa coordenadas, tamanhos ou cores.

Como um bom professor, desenhe AOS POUCOS:
1. Explique uma ideia em 1–2 frases.
2. Chame esta ferramenta só com os 1–3 nós (e as ligações) dessa ideia.
3. Continue a explicação e chame de novo para a próxima parte.
Não mande o diagrama inteiro de uma vez.

Regras:
- Máximo de ${MAX_NOS} nós no diagrama inteiro. Se o assunto for maior, agrupe conceitos ou divida em duas aulas (lousa_limpar).
- Ligações podem citar ids criados nesta chamada ou em chamadas anteriores.
- Ids repetidos são ignorados (não duplicam o nó).
- tipo: "ator" (pessoa/sistema que age), "processo" (algo que faz/transforma), "dado" (informação/armazenamento), "conceito" (ideia abstrata), "externo" (serviço de fora).`

const ESCREVER_DESC = `Escreve um item na coluna de anotações à direita do diagrama, abaixo do que já existe.
- "palavra-chave": um termo importante (1–4 palavras).
- "lista": um passo ou item curto (UM item por chamada).
- "formula": uma expressão, ex.: "E = m·c²" ou "status 2xx = sucesso".
Escreva junto com a explicação, não tudo no final.`

const IMAGEM_GUIA = `Use imagem só quando ela ajuda a entender (mapa, foto de um objeto, esquema pronto, gráfico), JUNTO da explicação daquela ideia, nunca solta no final.
Uma imagem por ideia; não encha a lousa. A imagem vira um nó do diagrama: conta no limite de ${MAX_NOS} nós e pode ser ligada a outros nós com lousa_diagrama usando o id dela (ligacoes de/para o id).`

const IMAGEM_DESC = `Coloca uma IMAGEM na lousa, com legenda, como um nó do diagrama (o layout é automático).
${IMAGEM_GUIA}
origem: URL https pública do ARQUIVO de imagem (não da página), de preferência de fontes estáveis como a Wikimedia Commons (https://upload.wikimedia.org/...); ou caminho de arquivo local, se o usuário tiver liberado a pasta.
Formatos: png, jpg, webp, gif, svg. Limite 5 MB. Se der erro, leia a mensagem e tente outra imagem.`

const ILUSTRACAO_DESC = `Desenha uma ILUSTRAÇÃO simples feita por você em SVG, quando não houver uma imagem boa disponível. Vira um nó do diagrama, igual a lousa_imagem.
${IMAGEM_GUIA}
SVG: até 20 KB, com viewBox (ex.: viewBox="0 0 300 200"), só formas, caminhos e <text>. Sem scripts, eventos, imagens externas ou links (são removidos). Prefira traços simples e poucas cores.`

const APAGAR_DESC = `Apaga elementos da lousa pelo id (nós, imagens, ilustrações ou anotações) e recalcula o layout.
Apagar um nó também apaga as ligações dele. Ids que não existem voltam como aviso, não como erro.
Prefira apagar o que não serve mais a chamar lousa_limpar: assim o resto da explicação continua na lousa.`

const EDITAR_DESC = `Altera um elemento que já está na lousa, sem apagar nada: o texto de uma anotação, o rótulo de um nó, a legenda de uma imagem, o tamanho ou a cor de uma anotação, ou a cor de um nó.
Use para corrigir ou refinar o que já foi desenhado (ex.: o usuário entendeu errado e você reescreve a anotação) em vez de apagar e criar de novo.`

const DESTACAR_DESC = `Destaca por ~3 s um elemento da lousa (circula, sublinha ou faz piscar) sem mudar nada no desenho.
Use quando for falar de algo que JÁ está na lousa: destaque o item que você está explicando naquele momento, para o usuário saber para onde olhar.`

const LER_DESC = `Lê o que está na lousa agora: título, elementos com seus ids, ligações, anotações e as MARCAÇÕES que o usuário desenhou ou escreveu à mão, com os ids dos elementos que cada marcação cobre ou toca.
Use quando o usuário perguntar sobre algo que marcou ("o que é isso?", "explica essa parte que eu circulei") ou antes de editar/apagar, para saber os ids.`

const ZOOM_DESC = `Move a câmera da lousa para o usuário ver de perto um elemento (pelo id) enquanto você fala dele, ou "tudo" para voltar à visão geral.
Use quando o diagrama estiver grande e você for explicar um detalhe; depois de ~15 s a lousa volta a se enquadrar sozinha.`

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
): void {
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
