import { ServerMsgSchema, WS_PATH, type BoardView, type Comando, type ApagarMsg, type MarcacoesMsg } from '../../../shared/board.ts'

export type ConnectionStatus = 'conectando' | 'conectado' | 'desconectado'

export interface BoardHandlers {
  /** `primeiro` = primeiro snapshot desta conexão (recarregar/reconectar): não animar. */
  onSnapshot: (board: BoardView, primeiro: boolean) => void
  onComando: (comando: Comando) => void
  onStatus: (s: ConnectionStatus) => void
}

const RETRY_MS = 1500

/**
 * Conecta ao servidor da lousa e entrega snapshots e comandos validados.
 * Reconecta sozinho; ao reconectar, o servidor manda o estado completo.
 * Devolve uma função para encerrar.
 */
export interface BoardConnection {
  /** Manda as marcações do usuário (ignorado se desconectado: o próximo envio leva a lista completa). */
  enviar: (msg: MarcacoesMsg | ApagarMsg) => void
  fechar: () => void
}

export function connectBoard(handlers: BoardHandlers): BoardConnection {
  let socket: WebSocket | null = null
  let stopped = false
  let lastVersion = -1
  let retry: ReturnType<typeof setTimeout> | undefined

  const connect = () => {
    handlers.onStatus('conectando')
    const proto = location.protocol === 'https:' ? 'wss' : 'ws'
    socket = new WebSocket(`${proto}://${location.host}${WS_PATH}`)
    socket.onopen = () => {
      lastVersion = -1
      handlers.onStatus('conectado')
    }
    socket.onmessage = (ev) => {
      let json: unknown
      try {
        json = JSON.parse(String(ev.data))
      } catch {
        console.warn('[lousa] mensagem não-JSON ignorada')
        return
      }
      const parsed = ServerMsgSchema.safeParse(json)
      if (!parsed.success) {
        console.warn('[lousa] mensagem inválida ignorada', parsed.error.issues)
        return
      }
      const msg = parsed.data
      if (msg.type !== 'snapshot') {
        handlers.onComando(msg)
        return
      }
      if (msg.version < lastVersion) return
      const primeiro = lastVersion === -1
      lastVersion = msg.version
      handlers.onSnapshot(msg.board, primeiro)
    }
    socket.onclose = () => {
      if (stopped) return
      handlers.onStatus('desconectado')
      retry = setTimeout(connect, RETRY_MS)
    }
  }

  connect()
  return {
    enviar: (msg) => {
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(msg))
    },
    fechar: () => {
      stopped = true
      clearTimeout(retry)
      socket?.close()
    },
  }
}
