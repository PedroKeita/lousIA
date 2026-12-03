/**
 * Puente: o processo que o Claude Desktop inicia em CADA conversa (stdio).
 * Ele não guarda estado: repassa cada mensagem JSON-RPC para a lousa principal (POST /mcp na porta 5175).
 * Se a lousa não estiver de pé, inicia `dist/server.js` em segundo plano, que sobrevive ao fechamento do chat.
 * Logs vão só para stderr: stdout é o canal do protocolo MCP.
 */
import { spawn } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { pastaDados } from '../../infrastructure/storage/persistence.ts'

const PORTA = Number(process.env.LOUSA_PORT ?? 5175)
const URL_MCP = `http://127.0.0.1:${PORTA}/mcp`
const ESPERA_INICIO_MS = 15_000

const log = (...a: unknown[]) => process.stderr.write(`[puente] ${a.map(String).join(' ')}\n`)

/**
 * Diário deste processo, em disco: uma linha por etapa (início, mensagens recebidas, respostas, saída).
 * Serve para descobrir, quando um chat não conecta, se a mensagem inicial do Desktop chegou aqui.
 */
const DIARIO = `${pastaDados()}/puente.log`
const diario = (evento: string) => {
  try {
    appendFileSync(DIARIO, `${new Date().toISOString()} pid=${process.pid} ${evento}\n`)
  } catch {
    /* o registro é opcional: nunca pode derrubar a ponte */
  }
}

type Msg = { jsonrpc: '2.0'; id?: number | string | null; method?: string; params?: unknown; result?: unknown; error?: unknown }

let sessao: string | undefined
/** initialize e a notificação "initialized" guardados para refazer a sessão se a lousa reiniciar. */
let pedidoInicial: Msg | undefined
let notificacaoInicial: Msg | undefined

const emitir = (m: unknown) => process.stdout.write(`${JSON.stringify(m)}\n`)

async function lousaDisponivel(): Promise<boolean> {
  try {
    // GET no endpoint responde (405/400) quando o servidor está de pé; recusa de conexão = desligado
    await fetch(URL_MCP, { method: 'GET', signal: AbortSignal.timeout(1500) })
    return true
  } catch {
    return false
  }
}

/** Sobe a lousa em segundo plano (sem janela, sem vínculo com este processo) e espera ela responder. */
async function garantirLousa(): Promise<void> {
  if (await lousaDisponivel()) return
  log('lousa não está de pé; iniciando em segundo plano')
  const servidor = fileURLToPath(new URL('./server.js', import.meta.url))
  const filho = spawn(process.execPath, [servidor], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
    env: { ...process.env, LOUSA_KEEPALIVE: '1' }, // não encerra quando este puente fechar
  })
  filho.unref()
  const fim = Date.now() + ESPERA_INICIO_MS
  while (Date.now() < fim) {
    if (await lousaDisponivel()) return
    await new Promise((r) => setTimeout(r, 300))
  }
  throw new Error(`a lousa não respondeu em ${ESPERA_INICIO_MS / 1000}s`)
}

/** Envia uma mensagem à lousa. Devolve a resposta (ou undefined para notificações aceitas). */
async function enviar(msg: Msg): Promise<{ status: number; corpo: Msg[]; sessao?: string }> {
  const cabecalhos: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }
  if (sessao) cabecalhos['mcp-session-id'] = sessao
  const res = await fetch(URL_MCP, { method: 'POST', headers: cabecalhos, body: JSON.stringify(msg), signal: AbortSignal.timeout(60_000) })
  const novaSessao = res.headers.get('mcp-session-id') ?? undefined
  const tipo = res.headers.get('content-type') ?? ''
  const texto = await res.text()
  let corpo: Msg[] = []
  if (texto.trim()) {
    if (tipo.includes('text/event-stream')) {
      // respostas em SSE: cada linha "data: {...}" é uma mensagem
      corpo = texto
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => JSON.parse(l.slice(5).trim()) as Msg)
    } else if (!tipo.includes('application/json')) {
      // a porta responde com HTML: é uma lousa de versão antiga, sem o endpoint /mcp
      throw new Error('a lousa que está na porta é de uma versão antiga; reinicie a LousIA (npm run build e reabrir o Claude Desktop)')
    } else {
      const j = JSON.parse(texto) as Msg | Msg[]
      corpo = Array.isArray(j) ? j : [j]
    }
  }
  return { status: res.status, corpo, sessao: novaSessao }
}

/** Refaz a sessão do zero (a lousa reiniciou e não conhece mais a sessão antiga). */
async function refazerSessao(): Promise<void> {
  sessao = undefined
  if (!pedidoInicial) return
  const r = await enviar(pedidoInicial)
  sessao = r.sessao ?? sessao
  if (notificacaoInicial) await enviar(notificacaoInicial)
}

async function tratar(msg: Msg): Promise<void> {
  if (msg.method === 'initialize') {
    pedidoInicial = msg
    sessao = undefined
  }
  if (msg.method === 'notifications/initialized') notificacaoInicial = msg

  try {
    let r = await enviar(msg)
    if (r.status === 404 && msg.method !== 'initialize') {
      // sessão perdida (a lousa reiniciou): refaz e tenta de novo, uma vez
      log('sessão perdida; refazendo a conexão com a lousa')
      await refazerSessao()
      r = await enviar(msg)
    }
    if (msg.method === 'initialize') sessao = r.sessao ?? sessao
    diario(`respondido ${msg.method ?? `resposta ${msg.id}`} status=${r.status} mensagens=${r.corpo.length}`)
    for (const m of r.corpo) emitir(m)
    if (r.status >= 400 && msg.id !== undefined && r.corpo.length === 0) {
      emitir({ jsonrpc: '2.0', id: msg.id, error: { code: -32000, message: `A lousa respondeu ${r.status}.` } })
    }
  } catch (err) {
    log('falha ao falar com a lousa:', err instanceof Error ? err.message : err)
    if (msg.id !== undefined)
      emitir({ jsonrpc: '2.0', id: msg.id, error: { code: -32000, message: 'A lousa não respondeu. Ela está rodando?' } })
  }
}

/** Modo puente: ponte entre o stdio deste processo (o Desktop) e a lousa principal. Não cria estado próprio. */
export async function executarPuente(): Promise<void> {
  diario(`inicio argv=${process.argv.slice(2).join(' ')} porta=${PORTA}`)
  try {
    await garantirLousa()
    diario('lousa disponivel')
  } catch (err) {
    diario(`lousa indisponivel: ${err instanceof Error ? err.message : String(err)}`)
    log(err instanceof Error ? err.message : String(err))
    // ainda assim responde ao cliente: cada pedido vai receber o erro explicando
  }
  // as mensagens são processadas em ordem, uma de cada vez
  let fila: Promise<void> = Promise.resolve()
  createInterface({ input: process.stdin }).on('line', (linha) => {
    if (!linha.trim()) return
    diario(`recebido: ${linha.slice(0, 160)}`)
    let msg: Msg
    try {
      msg = JSON.parse(linha) as Msg
    } catch {
      log('linha inválida ignorada')
      return
    }
    fila = fila.then(() => tratar(msg))
  })
  // stdin fechou (o Claude fechou o chat): espera o que está pendente e sai sem forçar encerramento
  process.stdin.on('close', () => {
    diario('stdin fechou (o Desktop encerrou esta conexao)')
    void fila.finally(() => {
      process.exitCode = 0
    })
  })
}
