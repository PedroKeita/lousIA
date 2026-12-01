import { AssetRecordType, createShapeId, toRichText, type Editor, type TLShapeId, type TLShapePartial } from 'tldraw'
import { Escrita, type TextoNovo } from './escrita.ts'
import { alturaEstimadaTexto } from './alturaTexto.ts'
import type { BoardView, Cor, EstiloNota, Imagem, TamanhoTexto, TipoNo } from '../../../shared/board.ts'

const MOVE_MS = 300
const NOTE_GAP = 14
const NOTES_HEADER_H = 56

type Geo = 'rectangle' | 'ellipse' | 'oval'
type Color = Cor
type Dash = 'draw' | 'solid' | 'dashed'
type Size = 's' | 'm' | 'l' | 'xl'
type Font = 'draw' | 'mono' | 'sans'

const TIPO_STYLE: Record<TipoNo, { geo: Geo; color: Color; dash: Dash }> = {
  ator: { geo: 'ellipse', color: 'blue', dash: 'draw' },
  processo: { geo: 'rectangle', color: 'green', dash: 'draw' },
  dado: { geo: 'oval', color: 'orange', dash: 'draw' },
  conceito: { geo: 'rectangle', color: 'violet', dash: 'draw' },
  externo: { geo: 'rectangle', color: 'grey', dash: 'dashed' },
}

const NOTA_STYLE: Record<EstiloNota, { prefix: string; color: Color; font: Font }> = {
  'palavra-chave': { prefix: '• ', color: 'violet', font: 'draw' },
  lista: { prefix: '– ', color: 'black', font: 'draw' },
  formula: { prefix: '', color: 'blue', font: 'mono' },
}

const TAMANHO_FONTE: Record<TamanhoTexto, Size> = { pequeno: 's', medio: 'm', grande: 'l', titulo: 'xl' }

const PREFIX = 'lousa_'
const nodeId = (id: string) => createShapeId(`${PREFIX}no_${id}`)
const edgeId = (de: string, para: string) => createShapeId(`${PREFIX}lig_${de}__${para}`)
const noteId = (id: string) => createShapeId(`${PREFIX}nota_${id}`)
const captionShapeId = (id: string) => createShapeId(`${PREFIX}leg_${id}`)
const CAPTION_GAP = 6
const TITLE_ID = createShapeId(`${PREFIX}titulo`)
const NOTES_HEADER_ID = createShapeId(`${PREFIX}notas_titulo`)

/**
 * Só renderiza: recebe a lousa inteira do servidor e deixa o tldraw igual a ela.
 * Cria o que é novo, anima o que mudou de lugar e apaga o que sumiu.
 */
export class BoardRenderer {
  private aulaId: string | null = null
  /** Último texto/estilo aplicado por forma (para só atualizar o que mudou). */
  private readonly textos = new Map<TLShapeId, { text: string; color: Color; size: Size; font: Font }>()
  /** Último rótulo/cor/tamanho aplicado por nó ou legenda. */
  private readonly nosAplicados = new Map<TLShapeId, string>()

  /** Textos criados neste render (para a escrita animada, depois que o layout já mediu tudo). */
  private novos: TextoNovo[] = []
  private readonly escrita: Escrita
  private tituloAplicado: string | null = null

  constructor(
    private readonly editor: Editor,
    escrita?: Escrita,
  ) {
    this.escrita = escrita ?? new Escrita(editor)
  }

  /** `animar` = false no primeiro snapshot (recarregar/reconectar): tudo aparece pronto. */
  render(board: BoardView, animar = true): void {
    this.novos = []
    this.editor.run(() => {
      if (board.aulaId !== this.aulaId) {
        this.clearAll()
        this.aulaId = board.aulaId
      }
      this.renderTitle(board)
      this.renderNodes(board)
      this.renderEdges(board)
      this.renderNotes(board)
    })
    if (animar) this.escrita.iniciar(this.novos)
  }

  /** Edição no meio da animação: para a animação (o updateShape seguinte grava o texto novo). */
  private textoMudou(id: TLShapeId, _texto: string): void {
    this.escrita.cancelar(id)
  }

  /**
   * O tldraw guarda a medida de cada texto em cache e não remede quando uma fonte termina de carregar.
   * Mexe na largura de forma imperceptível para forçar a nova medição (antes de reempilhar as anotações).
   */
  remedirTextos(): void {
    const textos = this.editor
      .getCurrentPageShapes()
      .filter((s) => s.type === 'text' && s.id.startsWith(`shape:${PREFIX}`) && 'w' in s.props)
    if (textos.length === 0) return
    this.editor.run(() => {
      for (const s of textos) {
        const w = (s.props as { w: number }).w
        const nova = Math.round(w) === w ? w + 0.01 : Math.round(w)
        this.editor.updateShape({ id: s.id, type: 'text', props: { w: nova } })
      }
    })
  }

  /** Formas do tldraw que representam um elemento da lousa (nó, imagem + legenda, anotação). */
  shapeIdsFor(id: string): TLShapeId[] {
    return [nodeId(id), captionShapeId(id), noteId(id)].filter((sid) => this.editor.getShape(sid))
  }

  private clearAll(): void {
    const ids = [...this.editor.getCurrentPageShapeIds()]
    if (ids.length) this.editor.deleteShapes(ids)
    this.escrita.cancelarTodas()
    this.tituloAplicado = null
    this.textos.clear()
    this.nosAplicados.clear()
  }

  private renderTitle(board: BoardView): void {
    if (!board.titulo) return
    const { x, y } = board.areas.titulo
    const richText = toRichText(board.titulo)
    if (this.editor.getShape(TITLE_ID)) {
      if (this.tituloAplicado !== board.titulo) {
        this.textoMudou(TITLE_ID, board.titulo)
        this.editor.updateShape({ id: TITLE_ID, type: 'text', props: { richText } })
      }
    } else {
      this.editor.createShape({ id: TITLE_ID, type: 'text', x, y, props: { richText, size: 'xl', color: 'blue', font: 'draw' } })
      this.novos.push({ id: TITLE_ID, type: 'text', texto: board.titulo })
    }
    this.tituloAplicado = board.titulo
  }

  private renderNodes(board: BoardView): void {
    const wanted = new Set<TLShapeId>()
    const moves: TLShapePartial[] = []
    for (const n of board.nos) {
      const id = nodeId(n.id)
      wanted.add(id)
      if (n.imagem) {
        moves.push(...this.upsertImageNode(n, n.imagem, wanted))
        continue
      }
      if (n.tipo === 'imagem') continue // imagem sem dados: nada a desenhar
      const existing = this.editor.getShape(id)
      const style = { ...TIPO_STYLE[n.tipo], ...(n.cor ? { color: n.cor } : {}) }
      const aplicado = `${n.rotulo}|${style.color}|${n.w}x${n.h}`
      if (!existing) {
        this.editor.createShape({
          id,
          type: 'geo',
          x: n.x,
          y: n.y,
          props: { ...style, w: n.w, h: n.h, fill: 'semi', size: 'm', font: 'draw', richText: toRichText(n.rotulo) },
        })
        this.novos.push({ id, type: 'geo', texto: n.rotulo })
      } else {
        // rótulo/cor editados (lousa_editar) ou caixa redimensionada pelo layout
        if (this.nosAplicados.get(id) !== aplicado) {
          this.textoMudou(id, n.rotulo)
          this.editor.updateShape({ id, type: 'geo', props: { color: style.color, w: n.w, h: n.h, richText: toRichText(n.rotulo) } })
        }
        if (existing.x !== n.x || existing.y !== n.y) moves.push({ id, type: 'geo', x: n.x, y: n.y })
      }
      this.nosAplicados.set(id, aplicado)
    }
    this.deleteMissing(`${PREFIX}no_`, wanted)
    this.deleteMissing(`${PREFIX}leg_`, wanted)
    if (moves.length) this.editor.animateShapes(moves, { animation: { duration: MOVE_MS } })
  }

  /**
   * Nó-imagem: asset (id estável pelo hash) + forma `image` centralizada na caixa do nó + legenda embaixo.
   * A forma da imagem usa o MESMO id de nó, então as setas se ligam a ela normalmente.
   */
  private upsertImageNode(n: BoardView['nos'][number], img: Imagem, wanted: Set<TLShapeId>): TLShapePartial[] {
    const hash = img.src.slice(img.src.lastIndexOf('/') + 1)
    const assetId = AssetRecordType.createId(hash)
    if (!this.editor.getAsset(assetId)) {
      this.editor.createAssets([
        {
          id: assetId,
          typeName: 'asset',
          type: 'image',
          props: { name: hash, src: `${location.origin}${img.src}`, w: img.w, h: img.h, mimeType: img.mime, isAnimated: img.mime === 'image/gif' },
          meta: {},
        },
      ])
    }

    const id = nodeId(n.id)
    const captionId = captionShapeId(n.id)
    wanted.add(captionId)
    const imgPos = { x: n.x + (n.w - img.w) / 2, y: n.y }
    const capPos = { x: n.x, y: n.y + img.h + CAPTION_GAP }
    const moves: TLShapePartial[] = []

    const existing = this.editor.getShape(id)
    if (!existing) {
      this.editor.createShape({ id, type: 'image', ...imgPos, props: { assetId, w: img.w, h: img.h, altText: n.rotulo } })
    } else if (existing.x !== imgPos.x || existing.y !== imgPos.y) {
      moves.push({ id, type: 'image', ...imgPos })
    }

    const caption = this.editor.getShape(captionId)
    if (!caption) {
      this.editor.createShape({
        id: captionId,
        type: 'text',
        ...capPos,
        props: { richText: toRichText(n.rotulo), size: 's', color: 'black', font: 'draw', textAlign: 'middle', autoSize: false, w: n.w },
      })
      this.novos.push({ id: captionId, type: 'text', texto: n.rotulo })
    } else {
      if (this.nosAplicados.get(captionId) !== n.rotulo) {
        this.textoMudou(captionId, n.rotulo)
        this.editor.updateShape({ id: captionId, type: 'text', props: { richText: toRichText(n.rotulo), w: n.w } })
      }
      if (caption.x !== capPos.x || caption.y !== capPos.y) moves.push({ id: captionId, type: 'text', ...capPos })
    }
    this.nosAplicados.set(captionId, n.rotulo)
    return moves
  }

  private renderEdges(board: BoardView): void {
    const wanted = new Set<TLShapeId>()
    const pos = new Map(board.nos.map((n) => [n.id, n]))
    for (const l of board.ligacoes) {
      const id = edgeId(l.de, l.para)
      wanted.add(id)
      if (this.editor.getShape(id)) {
        this.editor.updateShape({ id, type: 'arrow', props: { bend: l.bend } })
        continue
      }
      const from = pos.get(l.de)
      const to = pos.get(l.para)
      if (!from || !to) continue
      this.editor.createShape({
        id,
        type: 'arrow',
        x: 0,
        y: 0,
        props: {
          start: { x: from.x + from.w / 2, y: from.y + from.h / 2 },
          end: { x: to.x + to.w / 2, y: to.y + to.h / 2 },
          bend: l.bend,
          size: 's',
          color: 'black',
          font: 'draw',
          richText: toRichText(l.rotulo ?? ''),
        },
      })
      const anchor = { normalizedAnchor: { x: 0.5, y: 0.5 }, isExact: false, isPrecise: false }
      this.editor.createBindings([
        { type: 'arrow', fromId: id, toId: nodeId(l.de), props: { terminal: 'start', ...anchor } },
        { type: 'arrow', fromId: id, toId: nodeId(l.para), props: { terminal: 'end', ...anchor } },
      ])
    }
    this.deleteMissing(`${PREFIX}lig_`, wanted)
  }

  /** As notas são empilhadas medindo a altura real de cada texto (quebras de linha não sobrepõem). */
  private renderNotes(board: BoardView): void {
    const area = board.areas.notas
    if (board.notas.length === 0) {
      this.deleteMissing(`${PREFIX}nota`, new Set())
      return
    }
    this.upsertText(NOTES_HEADER_ID, area.x, area.y, 'Anotações', { color: 'grey', font: 'draw', size: 'l' }, area.w)

    const wanted = new Set<TLShapeId>([NOTES_HEADER_ID])
    let y = area.y + NOTES_HEADER_H
    for (const nota of board.notas) {
      const id = noteId(nota.id)
      wanted.add(id)
      const { prefix, color, font } = NOTA_STYLE[nota.estilo]
      const size = TAMANHO_FONTE[nota.tamanho]
      // "titulo" é um destaque grande: sem marcador de lista
      const texto = nota.tamanho === 'titulo' ? nota.texto : prefix + nota.texto
      this.upsertText(id, area.x, y, texto, { color: nota.cor ?? color, font, size }, area.w)
      // altura = maior entre a medida do tldraw (pode estar velha se a fonte não carregou) e a estimativa;
      // soma ao y de DESTINO (a forma pode estar no meio da animação, então maxY ainda seria o antigo)
      const medida = this.editor.getShapePageBounds(id)?.h ?? 0
      y += Math.max(medida, alturaEstimadaTexto(texto, size, area.w)) + NOTE_GAP
    }
    this.deleteMissing(`${PREFIX}nota`, wanted)
  }

  /** Cria, ou atualiza texto/estilo e anima a posição de um texto existente. */
  private upsertText(id: TLShapeId, x: number, y: number, text: string, style: { color: Color; font: Font; size: Size }, w: number): void {
    // props explícitas: o tldraw valida o schema e rejeita qualquer campo extra
    const { color, font, size } = style
    const existing = this.editor.getShape(id)
    if (!existing) {
      this.editor.createShape({ id, type: 'text', x, y, props: { richText: toRichText(text), color, font, size, autoSize: false, w } })
      this.textos.set(id, { text, color, size, font })
      if (id !== NOTES_HEADER_ID) this.novos.push({ id, type: 'text', texto: text })
      return
    }
    const atual = this.textos.get(id)
    if (!atual || atual.text !== text || atual.color !== color || atual.size !== size || atual.font !== font) {
      this.textoMudou(id, text)
      this.editor.updateShape({ id, type: 'text', props: { richText: toRichText(text), color, font, size } })
      this.textos.set(id, { text, color, size, font })
    }
    if (existing.x !== x || existing.y !== y) {
      this.editor.animateShape({ id, type: 'text', x, y }, { animation: { duration: MOVE_MS } })
    }
  }

  private deleteMissing(prefix: string, wanted: Set<TLShapeId>): void {
    const stale = [...this.editor.getCurrentPageShapeIds()].filter((id) => id.startsWith(`shape:${prefix}`) && !wanted.has(id))
    if (stale.length) this.editor.deleteShapes(stale)
  }
}
