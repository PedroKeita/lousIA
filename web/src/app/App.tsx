import { useEffect, useRef, useState } from 'react'
import { Tldraw, type Editor } from 'tldraw'
import 'tldraw/tldraw.css'
import type { BoardView, Comando, Marcacao } from '../../../shared/board.ts'
import { BoardRenderer } from '../board/renderer.ts'
import { BoardCamera, pausarAoInteragir } from '../interaction/camera.ts'
import { vigiarExclusoes } from '../interaction/deletions.ts'
import { circularEm, destacar } from '../interaction/highlight.ts'
import { exportarPng } from '../board/export-png.ts'
import { marcacoesNaFrente, reclassificar, restaurarMarcacoes, vigiarMarcacoes } from '../interaction/markups.ts'
import { connectBoard, type ConnectionStatus } from '../sync/connection.ts'
import { Revisao } from '../review/Review.tsx'
import './app.css'

const TLDRAW_COMPONENTS = { StylePanel: null }
/** Reempilha as anotações mais uma vez depois de cada snapshot (fonte que chega atrasada). */
const REEMPILHAR_SEGURANCA_MS = 800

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
    let ultimo: BoardView | null = null
    /** Últimas marcações conhecidas (do servidor ou enviadas): preservam âncora e horário de criação. */
    let marcacoes: readonly Marcacao[] = []
    let conexao: ReturnType<typeof connectBoard> | null = null
    const enviarMarcacoes = (itens: Marcacao[]) => {
      marcacoes = itens
      if (aulaId !== null) conexao?.enviar({ type: 'marcacoes', aulaId, itens })
    }

    const desenhar = (board: BoardView, animar: boolean) => {
      // o que vem do servidor entra como "remote": assim o vigia de exclusões só vê o que o USUÁRIO apaga
      editor.store.mergeRemoteChanges(() => renderer.render(board, animar))
      restaurarMarcacoes(editor, board.marcacoes)
      marcacoesNaFrente(editor) // traços do usuário sempre acima de nós/imagens recém-criados
      // o layout pode ter movido os elementos: reclassifica mantendo a âncora
      const novas = reclassificar(editor, marcacoes)
      if (novas) enviarMarcacoes(novas)
    }

    const onSnapshot = (board: BoardView, primeiro: boolean) =>
      seguro('desenhar o snapshot', () => {
        aulaId = board.aulaId
        ultimo = board
        marcacoes = board.marcacoes
        desenhar(board, !primeiro)
        camera.aposSnapshot(board, !primeiro)
        reempilharQuandoFontesProntas()
      })

    // As anotações são empilhadas medindo a altura real do texto: quando a fonte manuscrita termina
    // de carregar, as alturas mudam. Redesenha (sem animar) para reempilhar sem sobreposição.
    const reempilhar = () =>
      seguro('reempilhar após carregar as fontes', () => {
        if (!ultimo) return
        renderer.remedirTextos() // o tldraw não remede sozinho quando a fonte chega
        desenhar(ultimo, false)
      })
    /**
     * Depois de cada snapshot: espera o tldraw carregar as fontes usadas NA PÁGINA (a manuscrita só é
     * pedida quando o primeiro texto aparece) e reempilha. Um reempilhamento de segurança cobre o resto.
     */
    let seguranca: ReturnType<typeof setTimeout> | undefined
    const reempilharQuandoFontesProntas = () => {
      void editor.fonts.loadRequiredFontsForCurrentPage().then(reempilhar, reempilhar)
      clearTimeout(seguranca)
      seguranca = setTimeout(reempilhar, REEMPILHAR_SEGURANCA_MS)
    }
    document.fonts?.addEventListener('loadingdone', reempilhar)

    const onComando = (c: Comando) =>
      seguro(`executar o comando ${c.type}`, () => {
        if (c.type === 'exportar_png') {
          exportarPng(editor, c.pedido).catch((err) => console.error('[lousa] falha ao exportar o PNG da lousa', err))
          return
        }
        const alvo = c.type === 'camera' ? c.alvo : c.id
        const ok =
          c.type === 'camera'
            ? camera.irPara(c.alvo, renderer.shapeIdsFor(c.alvo), c.nivel)
            : c.type === 'circular'
              ? circularEm(editor, renderer.shapeIdsFor(c.id), c.x, c.y, c.raio)
              : destacar(editor, renderer.shapeIdsFor(c.id), c.estilo)
        if (!ok) console.warn(`[lousa] elemento '${alvo}' não está na lousa`)
      })

    conexao = connectBoard({ onSnapshot, onComando, onStatus: setStatus })
    const pararDeVigiar = vigiarMarcacoes(editor, enviarMarcacoes, () => marcacoes)
    // o usuário apagou um elemento da aula à mão: o servidor tira do estado (senão o snapshot o recria)
    const pararExclusoes = vigiarExclusoes(editor, (ids) => {
      if (aulaId !== null) conexao?.enviar({ type: 'apagar', aulaId, ids })
    })
    return () => {
      pararExclusoes()
      document.fonts?.removeEventListener('loadingdone', reempilhar)
      clearTimeout(seguranca)
      pararDeVigiar()
      conexao?.fechar()
      soltarGestos()
    }
  }, [editor])

  return (
    <div className="app" ref={containerRef}>
      <Tldraw onMount={setEditor} components={TLDRAW_COMPONENTS} />
      <Revisao />
      <div className={`status status-${status}`} role="status">
        <span className="dot" aria-hidden /> LousIA · {STATUS_LABEL[status]}
      </div>
    </div>
  )
}
