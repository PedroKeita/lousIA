import { useEffect, useState } from 'react'
import { Tldraw, type Editor } from 'tldraw'
import 'tldraw/tldraw.css'
import { BoardRenderer } from './board/renderer.ts'
import { connectBoard, type ConnectionStatus } from './ws/connection.ts'
import './app.css'

const TLDRAW_COMPONENTS = { StylePanel: null }

const STATUS_LABEL: Record<ConnectionStatus, string> = {
  conectando: 'conectando…',
  conectado: 'ao vivo',
  desconectado: 'servidor desligado: reconectando…',
}

export function App() {
  const [editor, setEditor] = useState<Editor | null>(null)
  const [status, setStatus] = useState<ConnectionStatus>('conectando')

  useEffect(() => {
    if (!editor) return
    const renderer = new BoardRenderer(editor)
    const render = (board: Parameters<BoardRenderer['render']>[0]) => {
      try {
        renderer.render(board)
      } catch (err) {
        console.error('[lousa] falha ao desenhar o snapshot; aguardando o próximo', err)
      }
    }
    return connectBoard(render, setStatus)
  }, [editor])

  return (
    <div className="app">
      <Tldraw onMount={setEditor} components={TLDRAW_COMPONENTS} />
      <div className={`status status-${status}`} role="status">
        <span className="dot" aria-hidden /> LousIA · {STATUS_LABEL[status]}
      </div>
    </div>
  )
}
