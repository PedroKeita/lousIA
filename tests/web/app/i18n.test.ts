import { describe, expect, it } from 'vitest'
import { detectLang, textFor } from '../../../web/src/app/i18n.ts'

describe('page language', () => {
  it('follows the browser: Portuguese for any pt locale, English otherwise', () => {
    expect(detectLang(['pt-BR', 'en'])).toBe('pt-BR')
    expect(detectLang(['pt-PT'])).toBe('pt-BR')
    expect(detectLang(['en-US', 'pt-BR'])).toBe('en')
    expect(detectLang(['es'])).toBe('en')
    expect(detectLang([])).toBe('en')
  })

  it('has the same keys in every language', () => {
    expect(Object.keys(textFor('pt-BR')).sort()).toEqual(Object.keys(textFor('en')).sort())
    expect(textFor('en').notesHeader).toBe('Notes')
    expect(textFor('pt-BR').notesHeader).toBe('Anotações')
  })
})
