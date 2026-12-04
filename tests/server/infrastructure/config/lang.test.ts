import { describe, expect, it } from 'vitest'
import { contentLang } from '../../../../server/src/infrastructure/config/lang.ts'

describe('contentLang (LOUSA_LANG)', () => {
  it('is English by default and for anything that is not Portuguese', () => {
    expect(contentLang({})).toBe('en')
    expect(contentLang({ LOUSA_LANG: 'fr' })).toBe('en')
  })

  it('accepts pt, pt-BR and pt_BR in any case', () => {
    for (const v of ['pt', 'pt-BR', 'PT_br', ' pt-br ']) expect(contentLang({ LOUSA_LANG: v })).toBe('pt-BR')
  })
})
