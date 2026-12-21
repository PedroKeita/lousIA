import {
  ServerMsgSchema,
  WS_PATH,
  type BoardView,
  type Command,
  type DeleteMsg,
  type LayoutMsg,
  type MarkupsMsg,
  type MoveMsg,
} from '../../../shared/board.ts'

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected'

export interface BoardHandlers {
  /** `first` = first snapshot of this connection (reload/reconnect): do not animate. */
  onSnapshot: (board: BoardView, first: boolean) => void
  onCommand: (command: Command) => void
  onStatus: (s: ConnectionStatus) => void
}

const RETRY_MS = 1500

/** Which board this page shows: /board/<id> or ?board=<id>; none = the main board. */
export function boardFromLocation(loc: { pathname: string; search: string } = location): string | null {
  const fromPath = /^\/board\/([a-z0-9][a-z0-9_-]{0,63})\/?$/i.exec(loc.pathname)?.[1]
  const fromQuery = new URLSearchParams(loc.search).get('board')
  const id = fromPath ?? fromQuery
  return id && /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(id) ? id.toLowerCase() : null
}
const boardQuery = () => {
  const id = boardFromLocation()
  return id ? `?board=${encodeURIComponent(id)}` : ''
}

/**
 * Connects to the board server and delivers validated snapshots and commands.
 * Reconnects on its own; on reconnect the server sends the full state.
 * Returns a function to close the connection.
 */
export interface BoardConnection {
  /** Sends the user's markups (ignored while disconnected: the next send carries the full list). */
  send: (msg: MarkupsMsg | DeleteMsg | LayoutMsg | MoveMsg) => void
  close: () => void
}

export function connectBoard(handlers: BoardHandlers): BoardConnection {
  let socket: WebSocket | null = null
  let stopped = false
  let lastVersion = -1
  let retry: ReturnType<typeof setTimeout> | undefined

  const connect = () => {
    handlers.onStatus('connecting')
    const proto = location.protocol === 'https:' ? 'wss' : 'ws'
    socket = new WebSocket(`${proto}://${location.host}${WS_PATH}${boardQuery()}`)
    socket.onopen = () => {
      lastVersion = -1
      handlers.onStatus('connected')
    }
    socket.onmessage = (ev) => {
      let json: unknown
      try {
        json = JSON.parse(String(ev.data))
      } catch {
        console.warn('[lousa] non-JSON message ignored')
        return
      }
      const parsed = ServerMsgSchema.safeParse(json)
      if (!parsed.success) {
        console.warn('[lousa] invalid message ignored', parsed.error.issues)
        return
      }
      const msg = parsed.data
      if (msg.type !== 'snapshot') {
        handlers.onCommand(msg)
        return
      }
      if (msg.version < lastVersion) return
      const first = lastVersion === -1
      lastVersion = msg.version
      handlers.onSnapshot(msg.board, first)
    }
    socket.onclose = () => {
      if (stopped) return
      handlers.onStatus('disconnected')
      retry = setTimeout(connect, RETRY_MS)
    }
  }

  connect()
  return {
    send: (msg) => {
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(msg))
    },
    close: () => {
      stopped = true
      clearTimeout(retry)
      socket?.close()
    },
  }
}
