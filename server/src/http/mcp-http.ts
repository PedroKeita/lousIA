import { randomUUID } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { log } from '../log.ts'

export const MCP_PATH = '/mcp'
const MAX_CORPO = 1024 * 1024

/** Lê o corpo JSON de um pedido MCP (limitado). */
async function lerJson(req: IncomingMessage): Promise<unknown> {
  let total = 0
  const partes: Buffer[] = []
  for await (const chunk of req) {
    total += (chunk as Buffer).length
    if (total > MAX_CORPO) throw new Error('corpo grande demais')
    partes.push(chunk as Buffer)
  }
  return partes.length ? JSON.parse(Buffer.concat(partes).toString('utf8')) : undefined
}

/**
 * Endpoint MCP (Streamable HTTP) na própria lousa principal.
 * Cada conexão de cliente ganha sessão própria, mas TODAS compartilham o mesmo estado da lousa:
 * por isso o `criar` monta as ferramentas sobre a mesma store/persistência.
 * Desta forma, um chat novo que se conecta pelo puente não depende do processo que o Desktop iniciou.
 */
export function criarRotaMcp(criar: () => McpServer) {
  const sessoes = new Map<string, StreamableHTTPServerTransport>()

  return async function tratar(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const sessaoId = req.headers['mcp-session-id']
    const existente = typeof sessaoId === 'string' ? sessoes.get(sessaoId) : undefined

    if (req.method === 'DELETE' && existente) {
      sessoes.delete(sessaoId as string)
      await existente.close()
      res.writeHead(200).end()
      return
    }

    // corpo: lido uma vez e passado ao transporte (já parseado)
    const corpo = req.method === 'POST' ? await lerJson(req) : undefined

    if (existente) {
      await existente.handleRequest(req, res, corpo)
      return
    }
    // sem sessão válida: só um "initialize" abre uma sessão nova
    const ehInicio = (corpo as { method?: string } | undefined)?.method === 'initialize'
    if (!ehInicio) {
      res
        .writeHead(sessaoId ? 404 : 400, { 'Content-Type': 'application/json' })
        .end(
          JSON.stringify({
            jsonrpc: '2.0',
            error: { code: -32000, message: sessaoId ? 'Sessão expirada; refaça a conexão.' : 'Envie initialize primeiro.' },
            id: null,
          }),
        )
      return
    }

    const transporte = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID(),
      enableJsonResponse: true, // respostas em JSON simples (o puente não precisa de streaming)
      onsessioninitialized: (id) => {
        sessoes.set(id, transporte)
        log(`cliente MCP conectado por HTTP (sessão ${id.slice(0, 8)}; ${sessoes.size} ativa(s))`)
      },
    })
    transporte.onclose = () => {
      if (transporte.sessionId) sessoes.delete(transporte.sessionId)
    }
    await criar().connect(transporte)
    await transporte.handleRequest(req, res, corpo)
  }
}
