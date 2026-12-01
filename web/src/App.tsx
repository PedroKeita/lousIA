import { useEffect, useRef, useState } from 'react'
import { Tldraw, type Editor } from 'tldraw'
import 'tldraw/tldraw.css'
import type { BoardView, Comando } from '../../shared/board.ts'
import { BoardRenderer } from './board/renderer.ts'
import { BoardCamera, pausarAoInteragir } from './board/camera.ts'
import { destacar } from './board/destaque.ts'
import { restaurarMarcacoes, vigiarMarcacoes } from './board/marcacoes.ts'
import { connectBoard, type ConnectionStatus } from './ws/connection.ts'
import './app.css'

const TLDRAW_COMPONENTS = { StylePanel: null }

const STATUS_LABEL: Record<ConnectionStatus, string> = {
  conectando: 'conectando…',
  conectado: 'ao vivo',
  desconectado: 'servidor desligado: reconectando…',
}

/** Um erro ao desenhar não pode derrubar a página: registra e espera a próxima mensagem. */
function seguro(rotulo: string, fn: () => void): void {
  try {
    fn()
  } catch (err) {
    console.error(`[lousa] falha ao ${rotulo}; aguardando a próxima mensagem`, err)
  }
}

export function App() {
  const containerRef = useRef<HTMLDivElement>(null)
  const [editor, setEditor] = useState<Editor | null>(null)
  const [status, setStatus] = useState<ConnectionStatus>('conectando')

  useEffect(() => {
    if (!editor || !containerRef.current) return
    const renderer = new BoardRenderer(editor)
    const camera = new BoardCamera(editor)
    const soltarGestos = pausarAoInteragir(containerRef.current, editor, camera)

    let aulaId: string | null = null
    const onSnapshot = (board: BoardView, primeiro: boolean) =>
      seguro('desenhar o snapshot', () => {
        aulaId = board.aulaId
        renderer.render(board, !primeiro)
        restaurarMarcacoes(editor, board.marcacoes)
        camera.aposSnapshot(board, !primeiro)
      })

    const onComando = (c: Comando) =>
      seguro(`executar o comando ${c.type}`, () => {
        const ok = c.type === 'camera' ? camera.irPara(c.alvo, renderer.shapeIdsFor(c.alvo)) : destacar(editor, renderer.shapeIdsFor(c.id), c.estilo)
        if (!ok) console.warn(`[lousa] elemento '${c.type === 'camera' ? c.alvo : c.id}' não está na lousa`)
      })

    const conexao = connectBoard({ onSnapshot, onComando, onStatus: setStatus })
    const pararDeVigiar = vigiarMarcacoes(editor, (itens) => {
      if (aulaId !== null) conexao.enviar({ type: 'marcacoes', aulaId, itens })
    })
    return () => {
      pararDeVigiar()
      conexao.fechar()
      soltarGestos()
    }
  }, [editor])

  return (
    <div className="app" ref={containerRef}>
      <Tldraw onMount={setEditor} components={TLDRAW_COMPONENTS} />
      <div className={`status status-${status}`} role="status">
        <span className="dot" aria-hidden /> LousIA · {STATUS_LABEL[status]}
      </div>
    </div>
  )
}
