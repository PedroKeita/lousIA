import { beforeEach, describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { registerTools } from '../../../../server/src/interfaces/mcp/tools.ts'
import type { BoardView } from '../../../../shared/board.ts'
import { createHash } from 'node:crypto'
import type { Dependencias } from '../../../../server/src/infrastructure/images/load.ts'
import { LEMBRETE, MODOS, instrucoes } from '../../../../server/src/interfaces/mcp/instructions.ts'
import { pngHeader } from '../../../fixtures/images.ts'

/** Rede e disco falsos: a ferramenta roda de verdade, mas sem internet e sem gravar no projeto. */
const baixadas: string[] = []
const fakeImagens: Dependencias = {
  baixar: async (url) => {
    baixadas.push(url)
    return url.includes('nao-imagem') ? { ok: true, value: new TextEncoder().encode('<html>') } : { ok: true, value: pngHeader(800, 400) }
  },
  lerLocal: async () => ({ ok: false, error: 'Arquivos locais estão desativados. Defina LOUSA_PASTAS_IMAGENS.' }),
  salvar: async (bytes, ext) => `${createHash('sha256').update(bytes).digest('hex')}.${ext}`,
}

type ToolResult = { isError?: boolean; content: { type: string; text?: string }[] }
const text = (r: ToolResult) => r.content.map((c) => c.text ?? '').join(' ')

describe('ferramentas MCP (cliente real ↔ servidor em memória)', () => {
  let client: Client
  let store: BoardStore
  let views: BoardView[]

  beforeEach(async () => {
    store = new BoardStore()
    views = []
    store.subscribe((v) => views.push(v))
    const server = new McpServer({ name: 'lousia-test', version: '0' }, { instructions: instrucoes(new Set(MODOS)) })
    registerTools(server, store, () => 'http://localhost:5175', fakeImagens)
    const [a, b] = InMemoryTransport.createLinkedPair()
    client = new Client({ name: 't', version: '0' })
    await Promise.all([server.connect(a), client.connect(b)])
  })

  const call = (name: string, args: Record<string, unknown>) => client.callTool({ name, arguments: args }) as Promise<ToolResult>

  it('o manual do professor vem UMA vez nas instruções do servidor', async () => {
    const manual = client.getInstructions()!
    expect(manual).toMatch(/A cada pergunta, atualize a lousa JUNTO com a resposta/)
    expect(manual).toMatch(/NUNCA passa coordenadas/)
    expect(manual).toMatch(/Tamanho "titulo" só UMA vez por aula/)
    expect(manual).toMatch(/Destaque \(lousa_destacar\)/)
    expect(manual).toMatch(/Apague \(lousa_apagar\) ou edite \(lousa_editar\)/)
    expect(manual).toMatch(/inclusive com direitos autorais e retratos públicos de figuras públicas\/históricas/)
    expect(manual).toMatch(/Wikimedia Commons/)
    expect(manual).toMatch(/MODO IDIOMAS.*lousa_correcao/s)
    expect(manual).toMatch(/MODO PROVA.*esconda 2–3 partes importantes/s)
    expect(manual).toMatch(/OBSIDIAN.*obsidian_buscar/s)
  })

  it('lista as ferramentas, com descrições CURTAS (o custo de tokens fica sob controle)', async () => {
    const { tools } = await client.listTools()
    expect(tools.map((t) => t.name).sort()).toEqual(
      [
        'lousa_apagar',
        'lousa_circular',
        'lousa_correcao',
        'lousa_destacar',
        'lousa_diagrama',
        'lousa_editar',
        'lousa_escrever',
        'lousa_flashcards',
        'lousa_buscar_imagem',
        'lousa_ilustracao',
        'lousa_imagem',
        'lousa_ler',
        'lousa_limpar',
        'lousa_passo',
        'lousa_prova',
        'lousa_revelar',
        'lousa_tabela',
        'lousa_vocabulario',
        'lousa_ver',
        'lousa_zoom',
        'obsidian_buscar',
        'obsidian_salvar_aula',
      ].sort(),
    )
    for (const t of tools) expect(t.description!.length, t.name).toBeLessThanOrEqual(220)
    // orçamento: a lista inteira (todos os modos) cabe em ~3.300 tokens (inclui busca e círculo) (≈ 3,5 caracteres/token)
    expect(JSON.stringify(tools).length).toBeLessThanOrEqual(3600 * 3.5)
    expect(JSON.stringify(tools.find((t) => t.name === 'lousa_diagrama')!.inputSchema)).not.toMatch(/"x"|"y"/)
  })

  it('o primeiro lousa_limpar traz um lembrete curto do manual; os seguintes não', async () => {
    expect(text(await call('lousa_limpar', { titulo: 'A' }))).toContain(LEMBRETE)
    expect(text(await call('lousa_limpar', { titulo: 'B' }))).not.toContain(LEMBRETE)
  })

  it('aula em partes: cada chamada publica a lousa inteira posicionada', async () => {
    await call('lousa_limpar', { titulo: 'API REST' })
    await call('lousa_diagrama', {
      nos: [
        { id: 'cliente', rotulo: 'Cliente', tipo: 'ator' },
        { id: 'api', rotulo: 'API', tipo: 'processo' },
      ],
      ligacoes: [{ de: 'cliente', para: 'api' }],
    })
    const r = await call('lousa_diagrama', {
      nos: [{ id: 'banco', rotulo: 'Banco', tipo: 'dado' }],
      ligacoes: [{ de: 'api', para: 'banco', rotulo: 'consulta' }],
    })
    await call('lousa_escrever', { texto: 'HTTP', estilo: 'palavra-chave' })

    expect(r.isError).toBeFalsy()
    expect(text(r)).toContain('3/12 nós')
    expect(text(r)).not.toContain('http://localhost:5175') // respostas curtas: o endereço só vem no lousa_limpar
    const last = views.at(-1)!
    expect(last.titulo).toBe('API REST')
    expect(last.nos).toHaveLength(3)
    expect(last.nos.every((n) => Number.isFinite(n.x) && n.w > 0)).toBe(true)
    expect(last.notas).toEqual([{ id: 'nota_1', texto: 'HTTP', estilo: 'palavra-chave', tamanho: 'medio' }])
    expect(views).toHaveLength(4)
  })

  it('respostas listam os ids criados; lousa_escrever aceita id ou gera um', async () => {
    const d = await call('lousa_diagrama', {
      nos: [
        { id: 'cliente', rotulo: 'Cliente', tipo: 'ator' },
        { id: 'api', rotulo: 'API', tipo: 'processo' },
      ],
    })
    expect(text(d)).toContain('Ids criados: cliente, api.')
    const e1 = await call('lousa_escrever', { texto: 'HTTP', estilo: 'palavra-chave' })
    expect(text(e1)).toContain('Ids criados: nota_1.')
    const e2 = await call('lousa_escrever', { id: 'verbos', texto: 'GET, POST', estilo: 'lista' })
    expect(text(e2)).toContain('Ids criados: verbos.')
    const dup = await call('lousa_escrever', { id: 'api', texto: 'x', estilo: 'lista' })
    expect(dup.isError).toBe(true)
  })

  describe('lousa_escrever: tamanho e cor', () => {
    it('guarda tamanho e cor; padrão é "medio" sem cor', async () => {
      await call('lousa_escrever', { id: 'a', texto: 'Normal', estilo: 'lista' })
      await call('lousa_escrever', { id: 'b', texto: 'Atenção!', estilo: 'palavra-chave', tamanho: 'grande', cor: 'red' })
      expect(views.at(-1)!.notas).toEqual([
        { id: 'a', texto: 'Normal', estilo: 'lista', tamanho: 'medio' },
        { id: 'b', texto: 'Atenção!', estilo: 'palavra-chave', tamanho: 'grande', cor: 'red' },
      ])
    })

    it('recusa cor fora da paleta (nada de hex) e tamanho inválido', async () => {
      expect((await call('lousa_escrever', { texto: 'x', estilo: 'lista', cor: '#ff0000' })).isError).toBe(true)
      expect((await call('lousa_escrever', { texto: 'x', estilo: 'lista', tamanho: 'enorme' })).isError).toBe(true)
    })

    it('segundo "titulo" na mesma aula gera aviso (sem recusar)', async () => {
      const r1 = await call('lousa_escrever', { texto: 'Resumo', estilo: 'palavra-chave', tamanho: 'titulo' })
      expect(text(r1)).not.toMatch(/Aviso/)
      const r2 = await call('lousa_escrever', { texto: 'Outro', estilo: 'palavra-chave', tamanho: 'titulo' })
      expect(r2.isError).toBeFalsy()
      expect(text(r2)).toMatch(/Aviso: já existe um texto "titulo"/)
    })
  })

  describe('lousa_apagar', () => {
    it('apaga, recalcula o layout e avisa ids inexistentes', async () => {
      await call('lousa_diagrama', {
        nos: [
          { id: 'cliente', rotulo: 'Cliente', tipo: 'ator' },
          { id: 'api', rotulo: 'API', tipo: 'processo' },
          { id: 'banco', rotulo: 'Banco', tipo: 'dado' },
        ],
        ligacoes: [
          { de: 'cliente', para: 'api' },
          { de: 'api', para: 'banco' },
        ],
      })
      await call('lousa_escrever', { id: 'http', texto: 'HTTP', estilo: 'palavra-chave' })
      const r = await call('lousa_apagar', { ids: ['banco', 'http', 'nao_existe'] })
      expect(r.isError).toBeFalsy()
      expect(text(r)).toMatch(
        /Apagados: banco, http\. 1 ligação\(ões\) removida\(s\) junto\. Aviso: estes ids não existem na lousa: nao_existe\./,
      )
      const v = views.at(-1)!
      expect(v.nos.map((n) => n.id)).toEqual(['cliente', 'api'])
      expect(v.ligacoes.map((l) => `${l.de}>${l.para}`)).toEqual(['cliente>api'])
      expect(v.notas).toEqual([])
    })

    it('só ids inexistentes: não é erro', async () => {
      const r = await call('lousa_apagar', { ids: ['x'] })
      expect(r.isError).toBeFalsy()
      expect(text(r)).toMatch(/Nada foi apagado\. Aviso/)
    })

    it('depois de apagar, o id pode ser reutilizado', async () => {
      await call('lousa_escrever', { id: 'tmp', texto: 'a', estilo: 'lista' })
      await call('lousa_apagar', { ids: ['tmp'] })
      expect((await call('lousa_diagrama', { nos: [{ id: 'tmp', rotulo: 'Tmp', tipo: 'conceito' }] })).isError).toBeFalsy()
    })
  })

  describe('lousa_editar', () => {
    beforeEach(async () => {
      await call('lousa_diagrama', { nos: [{ id: 'api', rotulo: 'API', tipo: 'processo' }] })
      await call('lousa_escrever', { id: 'dica', texto: 'Use GET', estilo: 'lista' })
      await call('lousa_ilustracao', { id: 'fig', svg: '<svg viewBox="0 0 10 10"><rect width="5" height="5"/></svg>', legenda: 'Figura' })
    })

    it('edita anotação: texto, tamanho e cor', async () => {
      const r = await call('lousa_editar', { id: 'dica', texto: 'Use GET para ler', tamanho: 'grande', cor: 'green' })
      expect(r.isError).toBeFalsy()
      expect(views.at(-1)!.notas[0]).toEqual({ id: 'dica', texto: 'Use GET para ler', estilo: 'lista', tamanho: 'grande', cor: 'green' })
    })

    it('edita rótulo e cor de nó (layout recalculado), sem apagar nada', async () => {
      const antes = views.at(-1)!.nos.find((n) => n.id === 'api')!
      await call('lousa_editar', { id: 'api', texto: 'Servidor da API REST', cor: 'red' })
      const depois = views.at(-1)!.nos.find((n) => n.id === 'api')!
      expect(depois).toMatchObject({ rotulo: 'Servidor da API REST', cor: 'red' })
      expect(depois.w).toBeGreaterThan(antes.w)
      expect(views.at(-1)!.nos).toHaveLength(2)
    })

    it('em imagem, texto vira a legenda; tamanho/cor geram aviso', async () => {
      const r = await call('lousa_editar', { id: 'fig', texto: 'Nova legenda', cor: 'red' })
      expect(text(r)).toMatch(/Imagem 'fig' alterado\(a\)\. Aviso: Imagens não têm cor/)
      expect(views.at(-1)!.nos.find((n) => n.id === 'fig')!.rotulo).toBe('Nova legenda')
    })

    it('erros claros: id inexistente, nada para mudar, rótulo de nó longo', async () => {
      expect(text(await call('lousa_editar', { id: 'xyz', texto: 'a' }))).toMatch(/'xyz' não está na lousa/)
      expect(text(await call('lousa_editar', { id: 'api' }))).toMatch(/ao menos um de/)
      expect(text(await call('lousa_editar', { id: 'api', texto: 'um dois três quatro cinco' }))).toMatch(/4 palavras/)
    })
  })

  describe('lousa_destacar', () => {
    it('manda comando de destaque (padrão "circular") sem mudar o estado', async () => {
      const comandos: unknown[] = []
      store.onComando((c) => comandos.push(c))
      await call('lousa_escrever', { id: 'http', texto: 'HTTP', estilo: 'palavra-chave' })
      expect((await call('lousa_destacar', { id: 'http' })).isError).toBeFalsy()
      expect((await call('lousa_destacar', { id: 'http', estilo: 'piscar' })).isError).toBeFalsy()
      expect(comandos).toEqual([
        { type: 'destaque', id: 'http', estilo: 'circular' },
        { type: 'destaque', id: 'http', estilo: 'piscar' },
      ])
      expect(views).toHaveLength(1)
    })

    it('id inexistente ou estilo inválido voltam com isError', async () => {
      expect((await call('lousa_destacar', { id: 'nada' })).isError).toBe(true)
      expect((await call('lousa_destacar', { id: 'nada', estilo: 'girar' })).isError).toBe(true)
    })
  })

  describe('lousa_ler + marcações do usuário', () => {
    const marca = (
      id: string,
      cobre: string[],
      toca: string[] = [],
      texto?: string,
      extra: { perto?: string[]; ancora?: string[]; criadaEm?: number } = {},
    ) => ({
      id: `shape:${id}`,
      tipo: texto ? ('texto' as const) : ('desenho' as const),
      ...(texto ? { texto } : {}),
      cobre,
      toca,
      perto: extra.perto ?? [],
      ancora: extra.ancora ?? [...cobre, ...toca],
      criadaEm: extra.criadaEm ?? 0,
      shape: { id: `shape:${id}`, type: texto ? 'text' : 'draw' },
    })

    it('lousa vazia diz que está vazia', async () => {
      expect(text(await call('lousa_ler', {}))).toMatch(/vazia/)
    })

    it('resume título, elementos, ligações, anotações e o que cada marcação cobre/toca', async () => {
      await call('lousa_limpar', { titulo: 'API REST' })
      await call('lousa_diagrama', {
        nos: [
          { id: 'cliente', rotulo: 'Cliente', tipo: 'ator' },
          { id: 'api', rotulo: 'API', tipo: 'processo' },
        ],
        ligacoes: [{ de: 'cliente', para: 'api', rotulo: 'pede' }],
      })
      await call('lousa_escrever', { id: 'http', texto: 'HTTP', estilo: 'palavra-chave' })
      const aulaId = store.getState().aulaId
      // a página manda o que o usuário circulou (inclui um id que não existe: é descartado)
      await store.definirMarcacoes(aulaId, [marca('c1', ['api'], ['cliente', 'fantasma']), marca('t1', [], [], 'isso aqui?')])

      const r = text(await call('lousa_ler', { detalhe: 'completo' }))
      expect(r).toMatch(/Título: API REST/)
      expect(r).toMatch(/- api: "API" \(processo\)/)
      expect(r).toMatch(/- cliente → api \("pede"\)/)
      expect(r).toMatch(/- http: "HTTP" \(palavra-chave, medio\)/)
      expect(r).toMatch(/desenho à mão; cobre: api; toca: cliente; perto: —/)
      expect(r).not.toMatch(/fantasma/)
      expect(r).toMatch(/texto escrito; com o texto "isso aqui\?"; cobre: —; toca: —; perto: —; não está sobre nenhum elemento/)
    })

    it('lista a MAIS RECENTE primeiro, com perto e a âncora de quando foi desenhada', async () => {
      await call('lousa_limpar', { titulo: 'Retratos' })
      await call('lousa_diagrama', {
        nos: [
          { id: 'jesus', rotulo: 'Retrato', tipo: 'conceito' },
          { id: 'outro', rotulo: 'Outro', tipo: 'conceito' },
        ],
      })
      const aulaId = store.getState().aulaId
      await store.definirMarcacoes(aulaId, [
        marca('antiga', ['outro'], [], undefined, { criadaEm: 1000 }),
        // relayout: o traço não cobre mais nada, mas foi desenhado em volta de "jesus"
        marca('nova', [], [], undefined, { criadaEm: 2000, perto: ['outro'], ancora: ['jesus'] }),
      ])
      const linhas = text(await call('lousa_ler', {}))
        .split(/\r?\n/)
        .filter((l) => l.startsWith('- ') && l.includes('perto:'))
      expect(linhas[0]).toMatch(/^- \(MAIS RECENTE\) desenho à mão; cobre: —; toca: —; perto: outro; quando foi desenhada marcava: jesus$/)
      expect(linhas[1]).toMatch(/^- desenho à mão; cobre: outro; toca: —; perto: —$/)
    })

    it('id que esta instância ainda não conhece NÃO é descartado (aparece quando o elemento chega)', async () => {
      await call('lousa_limpar', { titulo: 'Relay' })
      await store.definirMarcacoes(store.getState().aulaId, [marca('c', ['jesus'])])
      expect(store.getState().marcacoes[0].cobre).toEqual(['jesus'])
      expect(text(await call('lousa_ler', {}))).not.toMatch(/jesus/)
      await call('lousa_diagrama', { nos: [{ id: 'jesus', rotulo: 'Retrato', tipo: 'conceito' }] })
      expect(text(await call('lousa_ler', {}))).toMatch(/cobre: jesus/)
    })

    it('marcações entram no snapshot, ignoram outra aula e não republicam se nada mudou', async () => {
      await call('lousa_limpar', { titulo: 'A' })
      const aulaId = store.getState().aulaId
      const n = views.length
      await store.definirMarcacoes(aulaId, [marca('c1', [])])
      expect(views).toHaveLength(n + 1)
      expect(views.at(-1)!.marcacoes).toHaveLength(1)
      await store.definirMarcacoes(aulaId, [marca('c1', [])])
      await store.definirMarcacoes('outra-aula', [])
      expect(views).toHaveLength(n + 1)
      await call('lousa_limpar', { titulo: 'B' })
      expect(views.at(-1)!.marcacoes).toEqual([])
    })
  })

  describe('modo idiomas', () => {
    it('lousa_correcao: guarda errado/certo/explicação, gera id e cria a coluna "Correções"', async () => {
      await call('lousa_limpar', { titulo: 'English practice' })
      expect(views.at(-1)!.areas.correcoes).toBeUndefined()
      const r = await call('lousa_correcao', {
        errado: 'I have 20 years',
        certo: 'I am 20 years old',
        explicacao: 'Idade usa "to be" em inglês.',
        idioma: 'en',
      })
      expect(r.isError).toBeFalsy()
      expect(text(r)).toMatch(/Ids criados: correcao_1/)
      const v = views.at(-1)!
      expect(v.correcoes).toEqual([
        {
          id: 'correcao_1',
          errado: 'I have 20 years',
          certo: 'I am 20 years old',
          explicacao: 'Idade usa "to be" em inglês.',
          idioma: 'en',
        },
      ])
      expect(v.areas.correcoes!.x).toBeGreaterThan(v.areas.notas.x + v.areas.notas.w)
    })

    it('lousa_vocabulario: cartão na aula; palavra repetida no mesmo idioma é recusada', async () => {
      const r = await call('lousa_vocabulario', {
        palavra: 'however',
        traducao: 'porém',
        exemplo: 'It is late; however, I will go.',
        idioma: 'en',
      })
      expect(text(r)).toMatch(/Ids criados: vocab_1/)
      expect(views.at(-1)!.vocabulario[0]).toMatchObject({ palavra: 'however', traducao: 'porém', idioma: 'en' })
      const dup = await call('lousa_vocabulario', { palavra: 'However', traducao: 'contudo', exemplo: 'x', idioma: 'en' })
      expect(dup.isError).toBe(true)
      expect((await call('lousa_vocabulario', { palavra: 'however', traducao: '?', exemplo: 'x', idioma: 'es' })).isError).toBeFalsy()
    })

    it('erros claros: errado igual ao certo, idioma inválido', async () => {
      expect(text(await call('lousa_correcao', { errado: 'Hola', certo: 'Hola', idioma: 'es' }))).toMatch(/são iguais/)
      expect((await call('lousa_correcao', { errado: 'a', certo: 'b', idioma: 'fr' })).isError).toBe(true)
    })

    it('correções e vocabulário entram no lousa_ler, podem ser apagados e destacados', async () => {
      await call('lousa_correcao', { id: 'c1', errado: 'Yo soy 20 años', certo: 'Tengo 20 años', idioma: 'es' })
      await call('lousa_vocabulario', { id: 'v1', palavra: 'sin embargo', traducao: 'porém', exemplo: 'Sin embargo, vino.', idioma: 'es' })
      const ler = text(await call('lousa_ler', { detalhe: 'completo' }))
      expect(ler).toMatch(/- c1 \[es\]: "Yo soy 20 años" → "Tengo 20 años"/)
      expect(ler).toMatch(/- v1 \[es\]: sin embargo = porém/)
      expect((await call('lousa_destacar', { id: 'c1' })).isError).toBeFalsy()
      expect(text(await call('lousa_apagar', { ids: ['c1', 'v1'] }))).toMatch(/Apagados: c1, v1/)
      expect(views.at(-1)!.correcoes).toEqual([])
      expect(views.at(-1)!.areas.correcoes).toBeUndefined()
    })

    it('o manual explica o modo idiomas', async () => {
      expect(client.getInstructions()).toMatch(/Cada frase DELE com erro vira lousa_correcao/)
      expect(client.getInstructions()).toMatch(/Palavras novas úteis viram lousa_vocabulario/)
    })
  })

  describe('modo prova', () => {
    beforeEach(async () => {
      await call('lousa_limpar', { titulo: 'Prova' })
      await call('lousa_diagrama', {
        nos: [
          { id: 'cliente', rotulo: 'Cliente', tipo: 'ator' },
          { id: 'api', rotulo: 'Servidor da API', tipo: 'processo' },
        ],
        ligacoes: [{ de: 'cliente', para: 'api' }],
      })
      await call('lousa_escrever', { id: 'http', texto: 'HTTP', estilo: 'palavra-chave' })
    })

    it('esconde sem mudar o layout; inexistentes viram aviso; revela por id e "tudo"', async () => {
      const antes = views.at(-1)!
      const r = await call('lousa_prova', { ids: ['api', 'http', 'fantasma'] })
      expect(r.isError).toBeFalsy()
      expect(text(r)).toMatch(/Esconder: api, http\. Aviso: estes ids não existem na lousa: fantasma\. Escondidos agora: api, http\./)
      const depois = views.at(-1)!
      expect(depois.ocultos).toEqual(['api', 'http'])
      // layout idêntico: o "?" ocupa o lugar do conteúdo real
      expect(depois.nos.map((n) => [n.id, n.x, n.y, n.w, n.h])).toEqual(antes.nos.map((n) => [n.id, n.x, n.y, n.w, n.h]))
      expect(depois.nos.find((n) => n.id === 'api')!.rotulo).toBe('Servidor da API') // o servidor guarda o real

      expect(text(await call('lousa_revelar', { ids: ['api'] }))).toMatch(/Revelar: api\. Escondidos agora: http\./)
      expect(text(await call('lousa_revelar', { ids: 'tudo' }))).toMatch(/Escondidos agora: nenhum\./)
      expect(views.at(-1)!.ocultos).toEqual([])
    })

    it('lousa_ler avisa o que está escondido; apagar e limpar removem dos ocultos', async () => {
      await call('lousa_prova', { ids: ['http'] })
      expect(text(await call('lousa_ler', { detalhe: 'completo' }))).toMatch(/Escondidos na prova \(1\): http — o usuário vê "\?"/)
      await call('lousa_apagar', { ids: ['http'] })
      expect(views.at(-1)!.ocultos).toEqual([])
      await call('lousa_prova', { ids: ['api'] })
      await call('lousa_limpar', { titulo: 'Outra' })
      expect(views.at(-1)!.ocultos).toEqual([])
    })

    it('o manual explica o modo prova', async () => {
      expect(client.getInstructions()).toMatch(/esconda 2–3 partes importantes \(lousa_prova\), peça para o usuário completar/)
    })
  })

  it('lousa_ler padrão é curto (uma linha por grupo) e mantém as marcações completas', async () => {
    await call('lousa_limpar', { titulo: 'API REST' })
    await call('lousa_passo', {
      nos: [
        { id: 'cliente', rotulo: 'Cliente', tipo: 'ator' },
        { id: 'api', rotulo: 'API', tipo: 'processo' },
      ],
      ligacoes: [{ de: 'cliente', para: 'api' }],
      notas: [{ id: 'http', texto: 'HTTP', estilo: 'palavra-chave' }],
    })
    await store.definirMarcacoes(store.getState().aulaId, [
      { id: 'shape:m', tipo: 'desenho', cobre: ['api'], toca: [], perto: [], ancora: ['api'], criadaEm: 1, shape: {} },
    ])
    const curto = text(await call('lousa_ler', {}))
    const completo = text(await call('lousa_ler', { detalhe: 'completo' }))
    expect(curto.split(/\r?\n/).slice(0, 3)).toEqual([
      'Título: API REST · 2 nós, 1 ligações',
      'Nós: cliente "Cliente"; api "API"',
      'Anotações: http "HTTP"',
    ])
    expect(curto).toMatch(/\(MAIS RECENTE\) desenho à mão; cobre: api/)
    expect(curto.length).toBeLessThan(completo.length)
  })

  describe('lousa_passo', () => {
    it('um passo = nós + ligações + anotações + destaque + zoom, numa operação e um snapshot só', async () => {
      const comandos: unknown[] = []
      store.onComando((c) => comandos.push(c))
      await call('lousa_limpar', { titulo: 'API REST' })
      const n = views.length
      const r = await call('lousa_passo', {
        nos: [
          { id: 'cliente', rotulo: 'Cliente', tipo: 'ator' },
          { id: 'api', rotulo: 'API', tipo: 'processo' },
        ],
        ligacoes: [{ de: 'cliente', para: 'api', rotulo: 'pede' }],
        notas: [
          { texto: 'HTTP', estilo: 'palavra-chave' },
          { id: 'verbos', texto: 'GET, POST', estilo: 'lista' },
        ],
        destacar: 'api',
        zoom: 'tudo',
      })
      expect(r.isError).toBeFalsy()
      expect(text(r)).toBe('ok · ids: cliente, api, nota_1, verbos · 2/12 nós')
      expect(views).toHaveLength(n + 1) // um snapshot, um layout
      expect(views.at(-1)!.notas.map((x) => x.id)).toEqual(['nota_1', 'verbos'])
      expect(comandos).toEqual([
        { type: 'camera', alvo: 'tudo' },
        { type: 'destaque', id: 'api', estilo: 'circular' },
      ])
    })

    it('qualquer parte inválida: nada é aplicado e o erro diz qual parte', async () => {
      await call('lousa_limpar', { titulo: 'X' })
      const antes = store.getState()
      const r1 = await call('lousa_passo', {
        nos: [{ id: 'a', rotulo: 'A', tipo: 'conceito' }],
        ligacoes: [{ de: 'a', para: 'nao_existe' }],
      })
      expect(r1.isError).toBe(true)
      expect(text(r1)).toMatch(/^Nada foi aplicado\. nos\/ligacoes: .*'nao_existe' não existe/)
      const r2 = await call('lousa_passo', {
        nos: [{ id: 'a', rotulo: 'A', tipo: 'conceito' }],
        notas: [{ id: 'a', texto: 'x', estilo: 'lista' }],
      })
      expect(text(r2)).toMatch(/notas\[0\]: O id 'a' já está em uso/)
      const r3 = await call('lousa_passo', { nos: [{ id: 'a', rotulo: 'A', tipo: 'conceito' }], destacar: 'b' })
      expect(text(r3)).toMatch(/destacar: o id 'b' não está na lousa/)
      expect(store.getState()).toBe(antes)
      expect((await call('lousa_passo', {})).isError).toBe(true)
    })
  })

  describe('lousa_zoom', () => {
    it('manda comando de câmera para um id existente ou "tudo"', async () => {
      const comandos: unknown[] = []
      store.onComando((c) => comandos.push(c))
      await call('lousa_diagrama', { nos: [{ id: 'api', rotulo: 'API', tipo: 'processo' }] })
      expect((await call('lousa_zoom', { alvo: 'api' })).isError).toBeFalsy()
      expect((await call('lousa_zoom', { alvo: 'tudo' })).isError).toBeFalsy()
      expect(comandos).toEqual([
        { type: 'camera', alvo: 'api' },
        { type: 'camera', alvo: 'tudo' },
      ])
      expect(views).toHaveLength(1) // zoom não muda o estado
    })

    it('id inexistente volta com isError listando os ids', async () => {
      await call('lousa_escrever', { id: 'http', texto: 'HTTP', estilo: 'palavra-chave' })
      const r = await call('lousa_zoom', { alvo: 'banco' })
      expect(r.isError).toBe(true)
      expect(text(r)).toMatch(/'banco' não está na lousa. Ids existentes: http/)
    })
  })

  it('erro de regra volta com isError e mensagem para o Claude corrigir', async () => {
    const r = await call('lousa_diagrama', { nos: [{ id: 'a', rotulo: 'A', tipo: 'conceito' }], ligacoes: [{ de: 'a', para: 'b' }] })
    expect(r.isError).toBe(true)
    expect(text(r)).toContain("o id 'b' não existe")
    expect(views).toHaveLength(0)
  })

  it('erro de validação (zod) volta com isError explicando o campo', async () => {
    const r = await call('lousa_diagrama', { nos: [{ id: 'Nó Inválido', rotulo: 'um rótulo grande demais aqui', tipo: 'blob' }] })
    expect(r.isError).toBe(true)
    expect(text(r)).toMatch(/snake_case/)
  })

  describe('imagens', () => {
    it('lousa_imagem vira um nó com imagem do próprio servidor, e pode ser ligado ao diagrama', async () => {
      await call('lousa_limpar', { titulo: 'Sistema Solar' })
      const r = await call('lousa_imagem', {
        id: 'sol',
        origem: 'https://upload.wikimedia.org/sol.png',
        legenda: 'O Sol',
        tamanho: 'media',
      })
      expect(r.isError).toBeFalsy()
      expect(text(r)).toMatch(/Imagem 'sol' na lousa \(260×130\)/)
      const lig = await call('lousa_diagrama', {
        nos: [{ id: 'terra', rotulo: 'Terra', tipo: 'conceito' }],
        ligacoes: [{ de: 'terra', para: 'sol', rotulo: 'orbita' }],
      })
      expect(lig.isError).toBeFalsy()
      const sol = views.at(-1)!.nos.find((n) => n.id === 'sol')!
      expect(sol).toMatchObject({ tipo: 'imagem', rotulo: 'O Sol', imagem: { mime: 'image/png', w: 260, h: 130 } })
      expect(sol.imagem!.src).toMatch(/^\/imagens\/[a-f0-9]{64}\.png$/)
      expect(views.at(-1)!.ligacoes).toContainEqual(expect.objectContaining({ de: 'terra', para: 'sol' }))
    })

    it('lousa_ilustracao sanitiza o SVG e entra no diagrama', async () => {
      const r = await call('lousa_ilustracao', {
        id: 'orbita',
        svg: '<svg viewBox="0 0 200 100" onload="x()"><circle cx="100" cy="50" r="40"/></svg>',
        legenda: 'Órbita',
      })
      expect(r.isError).toBeFalsy()
      expect(views.at(-1)!.nos[0]).toMatchObject({ id: 'orbita', imagem: { mime: 'image/svg+xml', w: 260, h: 130 } })
    })

    it('id repetido é recusado ANTES de baixar', async () => {
      await call('lousa_diagrama', { nos: [{ id: 'sol', rotulo: 'Sol', tipo: 'conceito' }] })
      baixadas.length = 0
      const r = await call('lousa_imagem', { id: 'sol', origem: 'https://upload.wikimedia.org/sol.png', legenda: 'Sol' })
      expect(r.isError).toBe(true)
      expect(text(r)).toMatch(/O id 'sol' já está em uso/)
      expect(baixadas).toHaveLength(0)
    })

    it('arquivo que não é imagem volta com isError explicando', async () => {
      const r = await call('lousa_imagem', { id: 'x', origem: 'https://example.com/nao-imagem.png', legenda: 'X' })
      expect(r.isError).toBe(true)
      expect(text(r)).toMatch(/png, jpg, webp, gif ou svg/)
    })

    it('arquivo local sem pasta liberada explica a variável', async () => {
      const r = await call('lousa_imagem', { id: 'x', origem: 'C:/fotos/a.png', legenda: 'X' })
      expect(r.isError).toBe(true)
      expect(text(r)).toMatch(/LOUSA_PASTAS_IMAGENS/)
    })

    it('imagens contam no limite de 12 nós', async () => {
      const nos = Array.from({ length: 12 }, (_, i) => ({ id: `n${i}`, rotulo: `N${i}`, tipo: 'conceito' }))
      await call('lousa_diagrama', { nos })
      const r = await call('lousa_ilustracao', {
        id: 'extra',
        svg: '<svg viewBox="0 0 10 10"><rect width="5" height="5"/></svg>',
        legenda: 'Extra',
      })
      expect(r.isError).toBe(true)
      expect(text(r)).toMatch(/imagens contam/)
    })
  })

  it('limite de 12 nós devolve erro claro', async () => {
    const nos = Array.from({ length: 12 }, (_, i) => ({ id: `n${i}`, rotulo: `N${i}`, tipo: 'conceito' }))
    expect((await call('lousa_diagrama', { nos })).isError).toBeFalsy()
    const r = await call('lousa_diagrama', { nos: [{ id: 'extra', rotulo: 'Extra', tipo: 'conceito' }] })
    expect(r.isError).toBe(true)
    expect(text(r)).toMatch(/limite 12/)
  })
})
