import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MAX_DURATION_MS, Handwriting, MS_PER_LETTER, lettersPerStep } from '../../../web/src/board/handwriting.ts'

/** Fake editor: keeps the (plain) text of each shape. */
function fakeEditor() {
  const texts = new Map<string, string>([['shape:a', 'cheio']])
  const plan = (rich: { content?: { content?: { text?: string }[] }[] }) =>
    (rich.content ?? []).map((p) => (p.content ?? []).map((t) => t.text ?? '').join('')).join('\n')
  return {
    textos: texts,
    getShape: (id: string) => (texts.has(id) ? { id, type: 'text' } : undefined),
    updateShape: (p: { id: string; props: { richText: never } }) => texts.set(p.id, plan(p.props.richText)),
  }
}

describe('Escrita (texto letra por letra)', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('erases and rewrites letter by letter up to the full text', () => {
    const ed = fakeEditor()
    new Handwriting(ed as never, () => true).start([{ id: 'shape:a' as never, type: 'text', texto: 'Olá' }])
    expect(ed.textos.get('shape:a')).toBe('')
    vi.advanceTimersByTime(MS_PER_LETTER)
    expect(ed.textos.get('shape:a')).toBe('O')
    vi.advanceTimersByTime(MS_PER_LETTER * 2)
    expect(ed.textos.get('shape:a')).toBe('Olá')
  })

  it('a long text finishes in at most ~1.5 s', () => {
    const ed = fakeEditor()
    const long = 'x'.repeat(400)
    new Handwriting(ed as never, () => true).start([{ id: 'shape:a' as never, type: 'text', texto: long }])
    vi.advanceTimersByTime(MAX_DURATION_MS + MS_PER_LETTER)
    expect(ed.textos.get('shape:a')).toBe(long)
    expect(lettersPerStep(400)).toBeGreaterThan(1)
    expect(lettersPerStep(5)).toBe(1)
  })

  it('cancelling midway leaves the final text', () => {
    const ed = fakeEditor()
    const e = new Handwriting(ed as never, () => true)
    e.start([{ id: 'shape:a' as never, type: 'text', texto: 'abcdef' }])
    vi.advanceTimersByTime(MS_PER_LETTER * 2)
    e.cancel('shape:a' as never, 'novo texto')
    vi.advanceTimersByTime(1000)
    expect(ed.textos.get('shape:a')).toBe('novo texto')
  })

  it('turned off (prefers-reduced-motion): leaves the text alone', () => {
    const ed = fakeEditor()
    new Handwriting(ed as never, () => false).start([{ id: 'shape:a' as never, type: 'text', texto: 'Olá' }])
    expect(ed.textos.get('shape:a')).toBe('cheio')
  })
})
