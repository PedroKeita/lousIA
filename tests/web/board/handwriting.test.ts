import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DURACAO_MAX_MS, Escrita, MS_POR_LETRA, letrasPorPasso } from '../../../web/src/board/handwriting.ts'

/** Editor falso: guarda o texto (plano) de cada forma. */
function fakeEditor() {
  const textos = new Map<string, string>([['shape:a', 'cheio']])
  const plano = (rich: { content?: { content?: { text?: string }[] }[] }) =>
    (rich.content ?? []).map((p) => (p.content ?? []).map((t) => t.text ?? '').join('')).join('\n')
  return {
    textos,
    getShape: (id: string) => (textos.has(id) ? { id, type: 'text' } : undefined),
    updateShape: (p: { id: string; props: { richText: never } }) => textos.set(p.id, plano(p.props.richText)),
  }
}

describe('Escrita (texto letra por letra)', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('apaga e reescreve letra por letra até o texto completo', () => {
    const ed = fakeEditor()
    new Escrita(ed as never, () => true).iniciar([{ id: 'shape:a' as never, type: 'text', texto: 'Olá' }])
    expect(ed.textos.get('shape:a')).toBe('')
    vi.advanceTimersByTime(MS_POR_LETRA)
    expect(ed.textos.get('shape:a')).toBe('O')
    vi.advanceTimersByTime(MS_POR_LETRA * 2)
    expect(ed.textos.get('shape:a')).toBe('Olá')
  })

  it('texto longo termina em no máximo ~1,5 s', () => {
    const ed = fakeEditor()
    const longo = 'x'.repeat(400)
    new Escrita(ed as never, () => true).iniciar([{ id: 'shape:a' as never, type: 'text', texto: longo }])
    vi.advanceTimersByTime(DURACAO_MAX_MS + MS_POR_LETRA)
    expect(ed.textos.get('shape:a')).toBe(longo)
    expect(letrasPorPasso(400)).toBeGreaterThan(1)
    expect(letrasPorPasso(5)).toBe(1)
  })

  it('cancelar no meio deixa o texto final', () => {
    const ed = fakeEditor()
    const e = new Escrita(ed as never, () => true)
    e.iniciar([{ id: 'shape:a' as never, type: 'text', texto: 'abcdef' }])
    vi.advanceTimersByTime(MS_POR_LETRA * 2)
    e.cancelar('shape:a' as never, 'novo texto')
    vi.advanceTimersByTime(1000)
    expect(ed.textos.get('shape:a')).toBe('novo texto')
  })

  it('desligada (prefers-reduced-motion): não mexe no texto', () => {
    const ed = fakeEditor()
    new Escrita(ed as never, () => false).iniciar([{ id: 'shape:a' as never, type: 'text', texto: 'Olá' }])
    expect(ed.textos.get('shape:a')).toBe('cheio')
  })
})
