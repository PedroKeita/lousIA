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

const AULA: Call[] = [
  ['lousa_limpar', { titulo: 'Como funciona uma API REST' }],
  ['lousa_diagrama', { nos: [{ id: 'cliente', rotulo: 'Cliente', tipo: 'ator' }, { id: 'api', rotulo: 'Servidor da API', tipo: 'processo' }], ligacoes: [{ de: 'cliente', para: 'api', rotulo: 'requisição HTTP' }] }],
  ['lousa_escrever', { texto: 'HTTP', estilo: 'palavra-chave' }],
  ['lousa_diagrama', { nos: [{ id: 'rotas', rotulo: 'Rotas / recursos', tipo: 'conceito' }], ligacoes: [{ de: 'api', para: 'rotas', rotulo: 'roteia' }] }],
  ['lousa_escrever', { texto: 'GET lê · POST cria · PUT atualiza · DELETE apaga', estilo: 'lista' }],
  ['lousa_diagrama', { nos: [{ id: 'banco', rotulo: 'Banco de dados', tipo: 'dado' }], ligacoes: [{ de: 'rotas', para: 'banco', rotulo: 'consulta' }] }],
  ['lousa_diagrama', { nos: [{ id: 'json', rotulo: 'Resposta JSON', tipo: 'dado' }], ligacoes: [{ de: 'rotas', para: 'json', rotulo: 'gera' }, { de: 'json', para: 'cliente', rotulo: 'status + corpo' }] }],
  ['lousa_escrever', { texto: '2xx = sucesso, 4xx = erro do cliente', estilo: 'formula' }],
  ['lousa_escrever', { texto: 'Sem estado (stateless)', estilo: 'palavra-chave' }],
]

async function main(): Promise<void> {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['--import', 'tsx', 'server/src/index.ts'],
    env: { ...process.env } as Record<string, string>,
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
