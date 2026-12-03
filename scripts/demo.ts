/**
 * Faz o papel do Claude: sobe a LousIA via stdio (como o Claude Desktop/Code faria)
 * e dá uma aula de API REST em partes pequenas, com pausas.
 * Use com `npm run dev` aberto: esta instância publica na lousa que já está no ar.
 */
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

const PAUSE_MS = Number(process.env.DEMO_PAUSE_MS ?? 1200)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

type Call = [name: string, args: Record<string, unknown>]

const JSON_SVG = `<svg viewBox="0 0 220 140" xmlns="http://www.w3.org/2000/svg">
  <rect x="8" y="8" width="204" height="124" rx="14" fill="#fff7e6" stroke="#e8590c" stroke-width="4"/>
  <text x="26" y="52" font-family="monospace" font-size="22" fill="#e8590c">{</text>
  <text x="44" y="80" font-family="monospace" font-size="18" fill="#333">"nome": "Ana",</text>
  <text x="44" y="104" font-family="monospace" font-size="18" fill="#333">"idade": 21</text>
  <text x="26" y="126" font-family="monospace" font-size="22" fill="#e8590c">}</text>
</svg>`

const AULA: Call[] = [
  ['lousa_limpar', { titulo: 'Como funciona uma API REST' }],
  [
    'lousa_diagrama',
    {
      nos: [
        { id: 'cliente', rotulo: 'Cliente', tipo: 'ator' },
        { id: 'api', rotulo: 'Servidor da API', tipo: 'processo' },
      ],
      ligacoes: [{ de: 'cliente', para: 'api', rotulo: 'requisição HTTP' }],
    },
  ],
  ['lousa_escrever', { texto: 'HTTP', estilo: 'palavra-chave' }],
  // imagem real (Wikimedia Commons). Sem internet, a ferramenta devolve erro e a demo segue.
  [
    'lousa_imagem',
    {
      id: 'modelo',
      origem: 'https://upload.wikimedia.org/wikipedia/commons/c/c9/Client-server-model.svg',
      legenda: 'Modelo cliente-servidor',
      tamanho: 'pequena',
    },
  ],
  ['lousa_diagrama', { nos: [], ligacoes: [{ de: 'modelo', para: 'cliente', rotulo: 'exemplo' }] }],
  // lousa_passo: uma ideia inteira (nó + ligação + anotação + destaque) numa chamada só — menos tokens
  [
    'lousa_passo',
    {
      nos: [{ id: 'rotas', rotulo: 'Rotas / recursos', tipo: 'conceito' }],
      ligacoes: [{ de: 'api', para: 'rotas', rotulo: 'roteia' }],
      notas: [{ texto: 'GET lê · POST cria · PUT atualiza · DELETE apaga', estilo: 'lista' }],
      destacar: 'rotas',
    },
  ],
  [
    'lousa_diagrama',
    { nos: [{ id: 'banco', rotulo: 'Banco de dados', tipo: 'dado' }], ligacoes: [{ de: 'rotas', para: 'banco', rotulo: 'consulta' }] },
  ],
  [
    'lousa_diagrama',
    {
      nos: [{ id: 'json', rotulo: 'Resposta JSON', tipo: 'dado' }],
      ligacoes: [
        { de: 'rotas', para: 'json', rotulo: 'gera' },
        { de: 'json', para: 'cliente', rotulo: 'status + corpo' },
      ],
    },
  ],
  // ilustração em SVG feita "pelo Claude" (não precisa de internet)
  ['lousa_ilustracao', { id: 'json_icone', legenda: 'Corpo em JSON', tamanho: 'pequena', svg: JSON_SVG }],
  ['lousa_diagrama', { nos: [], ligacoes: [{ de: 'json', para: 'json_icone', rotulo: 'formato' }] }],
  ['lousa_escrever', { id: 'status', texto: '2xx = sucesso, 4xx = erro', estilo: 'formula' }],
  // destaque e zoom: o professor aponta para o que está explicando
  ['lousa_destacar', { id: 'rotas', estilo: 'circular' }],
  ['lousa_zoom', { alvo: 'rotas' }],
  ['lousa_escrever', { id: 'stateless', texto: 'Sem estado (stateless)', estilo: 'palavra-chave', tamanho: 'grande', cor: 'red' }],
  ['lousa_destacar', { id: 'stateless', estilo: 'sublinhar' }],
  // editar em vez de apagar e recriar
  ['lousa_editar', { id: 'status', texto: '2xx = sucesso, 4xx = erro do cliente, 5xx = erro do servidor' }],
  ['lousa_editar', { id: 'banco', cor: 'red' }],
  // apagar o que não serve mais (a imagem leva a ligação dela junto)
  ['lousa_apagar', { ids: ['modelo'] }],
  ['lousa_zoom', { alvo: 'tudo' }],
  ['lousa_destacar', { id: 'json', estilo: 'piscar' }],
  ['lousa_ler', {}],
  // modo prova: esconde 2 partes, o usuário tenta completar, depois revela
  ['lousa_prova', { ids: ['rotas', 'status'] }],
  ['lousa_revelar', { ids: ['rotas'] }],
  ['lousa_revelar', { ids: 'tudo' }],
  // modo idiomas: o usuário pratica inglês; cada erro vira correção, cada palavra nova vira vocabulário
  ['lousa_limpar', { titulo: 'English practice: talking about yourself' }],
  [
    'lousa_correcao',
    { errado: 'I have 20 years', certo: 'I am 20 years old', explicacao: 'Idade usa "to be" em inglês, não "to have".', idioma: 'en' },
  ],
  [
    'lousa_correcao',
    { errado: "She don't like coffee", certo: "She doesn't like coffee", explicacao: "He/she/it no presente: does/doesn't.", idioma: 'en' },
  ],
  [
    'lousa_vocabulario',
    { palavra: 'however', traducao: 'porém, contudo', exemplo: 'It was late; however, we kept studying.', idioma: 'en' },
  ],
  [
    'lousa_vocabulario',
    { palavra: 'to look forward to', traducao: 'estar ansioso por', exemplo: 'I look forward to our next class.', idioma: 'en' },
  ],
  ['lousa_destacar', { id: 'correcao_1', estilo: 'circular' }],
  // fim da aula: vira flashcards (revisão com repetição espaçada no botão "Revisar" da página)
  ['lousa_flashcards', { extras: [{ frente: 'Como dizer a idade em inglês?', verso: 'I am 20 (years old) — com "to be".' }] }],
]

async function main(): Promise<void> {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['--import', 'tsx', 'server/src/index.ts'],
    // o demo usa ferramentas de todos os modos (inclusive as avulsas)
    env: { ...process.env, LOUSA_MODOS: process.env.LOUSA_MODOS ?? 'tudo' } as Record<string, string>,
    stderr: 'inherit',
  })
  const client = new Client({ name: 'lousia-demo', version: '0.1.0' })
  await client.connect(transport)

  const { tools } = await client.listTools()
  process.stdout.write(`ferramentas: ${tools.map((t) => t.name).join(', ')}\n`)

  for (const [name, args] of AULA) {
    const res = await client.callTool({ name, arguments: args })
    const text = (res.content as { type: string; text?: string }[]).map((c) => c.text ?? '').join(' ')
    process.stdout.write(`${res.isError ? '✗' : '✓'} ${name}: ${text}\n`)
    await sleep(PAUSE_MS)
  }

  await client.close()
}

main().catch((err) => {
  process.stderr.write(`${err instanceof Error ? err.stack : String(err)}\n`)
  process.exit(1)
})
