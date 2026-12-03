import { useEffect, useRef, useState } from 'react'
import { Tldraw, type Editor } from 'tldraw'
import 'tldraw/tldraw.css'
import type { BoardView, Command, Markup } from '../../../shared/board.ts'
import { BoardRenderer } from '../board/renderer.ts'
import { BoardCamera, pauseOnInteraction } from '../interaction/camera.ts'
import { watchDeletions } from '../interaction/deletions.ts'
import { circleAt, highlight } from '../interaction/highlight.ts'
import { exportPng } from '../board/export-png.ts'
import { bringMarkupsToFront, reclassify, restoreMarkups, watchMarkups } from '../interaction/markups.ts'
import { connectBoard, type ConnectionStatus } from '../sync/connection.ts'
import { Review } from '../review/Review.tsx'
import './app.css'

const TLDRAW_COMPONENTS = { StylePanel: null }
/** Restacks the notes once more after each snapshot (a font that arrives late). */
const RESTACK_FALLBACK_MS = 800

const STATUS_LABEL: Record<ConnectionStatus, string> = {
  conectando: 'conectando…',
  conectado: 'ao vivo',
  desconectado: 'servidor desligado: reconectando…',
}

/** An error while drawing must not bring the page down: log it and wait for the next message. */
function safely(label: string, fn: () => void): void {
  try {
    fn()
  } catch (err) {
    console.error(`[lousa] falha ao ${label}; aguardando a próxima mensagem`, err)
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
    const detachGestures = pauseOnInteraction(containerRef.current, editor, camera)

    let lessonId: string | null = null
    let last: BoardView | null = null
    /** Last known markups (from the server or sent): they keep the anchor and the creation time. */
    let markups: readonly Markup[] = []
    let connection: ReturnType<typeof connectBoard> | null = null
    const sendMarkups = (items: Markup[]) => {
      markups = items
      if (lessonId !== null) connection?.enviar({ type: 'marcacoes', aulaId: lessonId, itens: items })
    }

    const draw = (board: BoardView, animate: boolean) => {
      // what comes from the server enters as "remote": so the deletion watcher only sees what the USER deletes
      editor.store.mergeRemoteChanges(() => renderer.render(board, animate))
      restoreMarkups(editor, board.marcacoes)
      bringMarkupsToFront(editor) // user strokes always above newly created nodes/images
      // the layout may have moved the elements: reclassify keeping the anchor
      const fresh = reclassify(editor, markups)
      if (fresh) sendMarkups(fresh)
    }

    const onSnapshot = (board: BoardView, first: boolean) =>
      safely('desenhar o snapshot', () => {
        lessonId = board.aulaId
        last = board
        markups = board.marcacoes
        draw(board, !first)
        camera.afterSnapshot(board, !first)
        restackWhenFontsReady()
      })

    // Notes are stacked by measuring the text's real height: when the handwriting font finishes
    // loading, the heights change. Redraws (without animating) to restack without overlap.
    const restack = () =>
      safely('reempilhar após carregar as fontes', () => {
        if (!last) return
        renderer.remeasureTexts() // tldraw does not re-measure on its own when the font arrives
        draw(last, false)
      })
    /**
     * After each snapshot: waits for tldraw to load the fonts used ON THE PAGE (the handwriting one is only
     * requested when the first text appears) and restacks. A fallback restack covers the rest.
     */
    let safety: ReturnType<typeof setTimeout> | undefined
    const restackWhenFontsReady = () => {
      void editor.fonts.loadRequiredFontsForCurrentPage().then(restack, restack)
      clearTimeout(safety)
      safety = setTimeout(restack, RESTACK_FALLBACK_MS)
    }
    document.fonts?.addEventListener('loadingdone', restack)

    const onCommand = (c: Command) =>
      safely(`executar o comando ${c.type}`, () => {
        if (c.type === 'exportar_png') {
          exportPng(editor, c.pedido).catch((err) => console.error('[lousa] falha ao exportar o PNG da lousa', err))
          return
        }
        const target = c.type === 'camera' ? c.alvo : c.id
        const ok =
          c.type === 'camera'
            ? camera.goTo(c.alvo, renderer.shapeIdsFor(c.alvo), c.nivel)
            : c.type === 'circular'
              ? circleAt(editor, renderer.shapeIdsFor(c.id), c.x, c.y, c.raio)
              : highlight(editor, renderer.shapeIdsFor(c.id), c.estilo)
        if (!ok) console.warn(`[lousa] elemento '${target}' não está na lousa`)
      })

    connection = connectBoard({ onSnapshot, onComando: onCommand, onStatus: setStatus })
    const stopWatching = watchMarkups(editor, sendMarkups, () => markups)
    // the user deleted a lesson element by hand: the server removes it from the state (otherwise the snapshot recreates it)
    const stopDeletions = watchDeletions(editor, (ids) => {
      if (lessonId !== null) connection?.enviar({ type: 'apagar', aulaId: lessonId, ids })
    })
    return () => {
      stopDeletions()
      document.fonts?.removeEventListener('loadingdone', restack)
      clearTimeout(safety)
      stopWatching()
      connection?.fechar()
      detachGestures()
    }
  }, [editor])

  return (
    <div className="app" ref={containerRef}>
      <Tldraw onMount={setEditor} components={TLDRAW_COMPONENTS} />
      <Review />
      <div className={`status status-${status}`} role="status">
        <span className="dot" aria-hidden /> LousIA · {STATUS_LABEL[status]}
      </div>
    </div>
  )
}
