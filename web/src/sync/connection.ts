import { ServerMsgSchema, WS_PATH, type BoardView, type Command, type DeleteMsg, type MarkupsMsg } from '../../../shared/board.ts'

export type ConnectionStatus = 'conectando' | 'conectado' | 'desconectado'

export interface BoardHandlers {
  /** `first` = first snapshot of this connection (reload/reconnect): do not animate. */
  onSnapshot: (board: BoardView, first: boolean) => void
  onComando: (command: Command) => void
  onStatus: (s: ConnectionStatus) => void
}

const RETRY_MS = 1500

/**
 * Connects to the board server and delivers validated snapshots and commands.
 * Reconnects on its own; on reconnect the server sends the full state.
 * Returns a function to close the connection.
 */
export interface BoardConnection {
  /** Sends the user's markups (ignored while disconnected: the next send carries the full list). */
  enviar: (msg: MarkupsMsg | DeleteMsg) => void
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
      const first = lastVersion === -1
      lastVersion = msg.version
      handlers.onSnapshot(msg.board, first)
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
