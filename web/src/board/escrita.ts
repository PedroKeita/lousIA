import { toRichText, type Editor, type TLShapeId } from 'tldraw'

export const MS_POR_LETRA = 30
/** Textos longos não demoram mais que isso (acelera em vez de arrastar a aula). */
export const DURACAO_MAX_MS = 1500

export interface TextoNovo {
  id: TLShapeId
  type: 'text' | 'geo'
  texto: string
}

/** Quantas letras mostrar a cada passo para caber em DURACAO_MAX_MS. */
export function letrasPorPasso(tamanho: number): number {
  const passos = Math.max(1, Math.floor(DURACAO_MAX_MS / MS_POR_LETRA))
  return Math.max(1, Math.ceil(tamanho / passos))
}

export const preferirMenosMovimento = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * "Escrita à mão": o texto já está criado completo (layout medido); aqui ele é apagado e
 * reescrito letra por letra. Só para formas da LousIA, então não vira marcação do usuário.
 */
export class Escrita {
  private readonly ativas = new Map<TLShapeId, ReturnType<typeof setInterval>>()

  constructor(
    private readonly editor: Editor,
    private readonly ligada: () => boolean = () => !preferirMenosMovimento(),
  ) {}

  iniciar(itens: readonly TextoNovo[]): void {
    if (!this.ligada()) return
    for (const item of itens) this.animar(item)
  }

  /** Interrompe a animação deixando o texto completo (ex.: o texto foi editado no meio). */
  cancelar(id: TLShapeId, textoFinal?: string): void {
    const timer = this.ativas.get(id)
    if (timer === undefined) return
    clearInterval(timer)
    this.ativas.delete(id)
    if (textoFinal !== undefined && this.editor.getShape(id)) this.definir(id, textoFinal)
  }

  cancelarTodas(): void {
    for (const timer of this.ativas.values()) clearInterval(timer)
    this.ativas.clear()
  }

  private animar({ id, texto }: TextoNovo): void {
    this.cancelar(id)
    if (!texto) return
    const passo = letrasPorPasso(texto.length)
    let mostradas = 0
    this.definir(id, '')
    const timer = setInterval(() => {
      if (!this.editor.getShape(id)) return this.cancelar(id)
      mostradas = Math.min(texto.length, mostradas + passo)
      this.definir(id, texto.slice(0, mostradas))
      if (mostradas >= texto.length) this.cancelar(id)
    }, MS_POR_LETRA)
    this.ativas.set(id, timer)
  }

  private definir(id: TLShapeId, texto: string): void {
    const shape = this.editor.getShape(id)
    if (!shape) return
    this.editor.updateShape({ id, type: shape.type, props: { richText: toRichText(texto) } } as never)
  }
}
