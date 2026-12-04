import { describe, expect, it } from 'vitest'
import { readEnv } from '../../../../server/src/infrastructure/config/env.ts'

describe('readEnv', () => {
  it('reads the English name', () => {
    expect(readEnv('LOUSA_MODES', { LOUSA_MODES: 'all' })).toBe('all')
  })

  it('falls back to the older Portuguese name', () => {
    expect(readEnv('LOUSA_MODES', { LOUSA_MODOS: 'exam' })).toBe('exam')
    expect(readEnv('LOUSA_IMAGE_DIRS', { LOUSA_PASTAS_IMAGENS: 'C:/x' })).toBe('C:/x')
  })

  it('prefers the English name when both are set, and ignores empty values', () => {
    expect(readEnv('LOUSA_DATA_DIR', { LOUSA_DATA_DIR: '/a', LOUSA_DADOS_DIR: '/b' })).toBe('/a')
    expect(readEnv('LOUSA_ORIGINS', { LOUSA_ORIGINS: '', LOUSA_ORIGENS: 'https://x' })).toBe('https://x')
    expect(readEnv('LOUSA_ORIGINS', {})).toBeUndefined()
  })
})
