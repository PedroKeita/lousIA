import { ServerMsgSchema, WS_PATH, type BoardView } from '../../../shared/board.ts'

export type ConnectionStatus = 'conectando' | 'conectado' | 'desconectado'

const RETRY_MS = 1500

/**
 * Conecta ao servidor da lousa e entrega cada snapshot validado.
 * Reconecta sozinho; ao reconectar, o servidor manda o estado completo.
 * Devolve uma função para encerrar.
 */
export function connectBoard(onSnapshot: (board: BoardView) => void, onStatus: (s: ConnectionStatus) => void): () => void {
  let socket: WebSocket | null = null
  let stopped = false
  let lastVersion = -1
  let retry: ReturnType<typeof setTimeout> | undefined

  const connect = () => {
    onStatus('conectando')
    const proto = location.protocol === 'https:' ? 'wss' : 'ws'
    socket = new WebSocket(`${proto}://${location.host}${WS_PATH}`)
    socket.onopen = () => {
      lastVersion = -1
      onStatus('conectado')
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
        console.warn('[lousa] snapshot inválido ignorado', parsed.error.issues)
        return
      }
      if (parsed.data.version < lastVersion) return
      lastVersion = parsed.data.version
      onSnapshot(parsed.data.board)
    }
    socket.onclose = () => {
      if (stopped) return
      onStatus('desconectado')
      retry = setTimeout(connect, RETRY_MS)
    }
  }

  connect()
  return () => {
    stopped = true
    clearTimeout(retry)
    socket?.close()
  }
}
