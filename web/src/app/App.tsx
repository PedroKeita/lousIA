import { useEffect, useRef, useState } from 'react'
import { CaptureUpdateAction, Excalidraw } from '@excalidraw/excalidraw'
import '@excalidraw/excalidraw/index.css'
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types'
import type { BoardView, Command, Markup } from '../../../shared/board.ts'
import { BoardScene } from '../canvas/board-scene.ts'
import { exportPng } from '../canvas/export-png.ts'
import { elementOfId } from '../canvas/ids.ts'
import type { SceneElement } from '../canvas/scene-diff.ts'
import { BoardCamera, pauseOnInteraction, type CameraPort } from '../interaction/camera.ts'
import { BLINK_MS, HIGHLIGHT_MS, circleInside, highlightSkeletons, unionBox } from '../interaction/highlight.ts'
import { boxesByElement, layoutReporter, measureBoard } from '../interaction/layout-report.ts'
import { watchUserChanges } from '../interaction/user-changes.ts'
import { connectBoard, type ConnectionStatus } from '../sync/connection.ts'
import { Review } from '../review/Review.tsx'
import './app.css'

const STATUS_LABEL: Record<ConnectionStatus, string> = {
  connecting: 'conectando…',
  connected: 'ao vivo',
  disconnected: 'servidor desligado: reconectando…',
}

/** An error while drawing must not bring the page down: log it and wait for the next message. */
function safely(label: string, fn: () => void): void {
  try {
    fn()
  } catch (err) {
    console.error(`[lousa] falha ao ${label}; aguardando a próxima mensagem`, err)
  }
}

const sceneOf = (api: ExcalidrawImperativeAPI) => api.getSceneElementsIncludingDeleted() as unknown as readonly SceneElement[]

function cameraPort(api: ExcalidrawImperativeAPI): CameraPort {
  return {
    viewport: () => {
      const s = api.getAppState()
      return { w: s.width, h: s.height }
    },
    set: ({ zoom, scrollX, scrollY }) =>
      api.updateScene({
        appState: { scrollX, scrollY, zoom: { value: zoom as never } },
        captureUpdate: CaptureUpdateAction.NEVER,
      }),
    contentBox: () => unionBox([...boxesByElement(sceneOf(api)).values()].flat()),
    boxesOf: (ids) => {
      const byElement = boxesByElement(sceneOf(api))
      return ids.flatMap((id) => byElement.get(id) ?? [])
    },
  }
}

/** Scene ids that belong to a lesson element (an image, its caption…). */
function sceneIdsOf(api: ExcalidrawImperativeAPI, element: string): Set<string> {
  return new Set(
    api
      .getSceneElements()
      .filter((e) => elementOfId(e.id)?.element === element)
      .map((e) => e.id),
  )
}

export function App() {
  const containerRef = useRef<HTMLDivElement>(null)
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null)
  const [status, setStatus] = useState<ConnectionStatus>('connecting')

  useEffect(() => {
    if (!api || !containerRef.current) return
    const scene = new BoardScene(api)
    const camera = new BoardCamera(cameraPort(api))
    const detachGestures = pauseOnInteraction(containerRef.current, () => api.getAppState().activeTool.type === 'hand', camera)

    let lessonId: string | null = null
    let last: BoardView | null = null
    let markups: readonly Markup[] = []
    let connection: ReturnType<typeof connectBoard> | null = null
    const send = (fn: (id: string) => Parameters<NonNullable<typeof connection>['send']>[0]) => {
      if (lessonId !== null) connection?.send(fn(lessonId))
    }

    const reporter = layoutReporter(
      () => (last && lessonId !== null ? { type: 'layout', lessonId, boxes: measureBoard(sceneOf(api), last) } : null),
      (msg) => connection?.send(msg),
    )

    const onSnapshot = (board: BoardView) =>
      safely('desenhar o snapshot', () => {
        lessonId = board.lessonId
        last = board
        markups = board.markups
        scene.render(board)
        camera.afterSnapshot(board)
        reporter.schedule()
      })

    const blink = (ids: Set<string>) => {
      const steps = Math.floor(HIGHLIGHT_MS / BLINK_MS)
      for (let i = 1; i <= steps; i++) setTimeout(() => scene.setOpacity(ids, i % 2 === 1 && i < steps ? 20 : 100), i * BLINK_MS)
    }

    const onCommand = (c: Command) =>
      safely(`executar o comando ${c.type}`, () => {
        if (c.type === 'export_png') {
          exportPng(api, c.pedido).catch((err) => console.error('[lousa] falha ao exportar o PNG da lousa', err))
          return
        }
        if (c.type === 'camera') {
          if (!camera.goTo(c.target, [c.target], c.level)) console.warn(`[lousa] elemento '${c.target}' não está na lousa`)
          return
        }
        const box = unionBox(boxesByElement(sceneOf(api)).get(c.id) ?? [])
        if (!box) {
          console.warn(`[lousa] elemento '${c.id}' não está na lousa`)
          return
        }
        if (c.type === 'circle') scene.addTemporary(circleInside(box, c.x, c.y, c.radius), HIGHLIGHT_MS)
        else if (c.style === 'blink') blink(sceneIdsOf(api, c.id))
        else scene.addTemporary(highlightSkeletons(box, c.style), HIGHLIGHT_MS)
      })

    // Texts are wrapped with the font available when drawn: when the handwriting font arrives later,
    // they become wider than their boxes and get clipped. Redraw (same board) to wrap them again.
    const rewrap = () =>
      safely('redesenhar após carregar as fontes', () => {
        if (!last) return
        scene.render(last)
        reporter.schedule()
      })
    document.fonts?.addEventListener('loadingdone', rewrap)

    connection = connectBoard({ onSnapshot, onCommand, onStatus: setStatus })

    const stopWatching = watchUserChanges(
      (onChange) => api.onChange(onChange),
      {
        scene: () => sceneOf(api),
        produced: () => scene.produced,
        busy: () => {
          const s = api.getAppState()
          return s.selectedElementsAreBeingDragged || s.isResizing || s.newElement !== null || s.editingTextElement !== null
        },
        board: () => last,
        markups: () => markups,
        acknowledge: (changed, removed) => scene.acknowledge(changed, removed),
      },
      {
        deleted: (ids) => send((id) => ({ type: 'delete', lessonId: id, ids })),
        moved: (moves) => send((id) => ({ type: 'move', lessonId: id, moves })),
        markups: (items) => {
          markups = items
          send((id) => ({ type: 'markups', lessonId: id, items }))
        },
      },
    )

    return () => {
      stopWatching()
      document.fonts?.removeEventListener('loadingdone', rewrap)
      reporter.cancel()
      connection?.close()
      detachGestures()
    }
  }, [api])

  return (
    <div className="app" ref={containerRef}>
      <Excalidraw excalidrawAPI={setApi} langCode="pt-BR" />
      <Review />
      <div className={`status status-${status}`} role="status">
        <span className="dot" aria-hidden /> LousIA · {STATUS_LABEL[status]}
      </div>
    </div>
  )
}
