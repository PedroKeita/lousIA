import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadEnvFile } from '../../../server/src/infrastructure/env-file.ts'

describe('loadEnvFile', () => {
  let dir: string
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'lousa-env-'))
  })
  afterEach(async () => {
    delete process.env.LOUSA_TEST_FROM_FILE
    delete process.env.LOUSA_TEST_ALREADY_SET
    await rm(dir, { recursive: true, force: true })
  })

  it('loads variables from <root>/.env', async () => {
    await writeFile(join(dir, '.env'), 'LOUSA_TEST_FROM_FILE=yes\n')
    expect(loadEnvFile(dir)).toBe(join(dir, '.env'))
    expect(process.env.LOUSA_TEST_FROM_FILE).toBe('yes')
  })

  it('never overrides a variable that is already set (the Claude Desktop config wins)', async () => {
    process.env.LOUSA_TEST_ALREADY_SET = 'desktop'
    await writeFile(join(dir, '.env'), 'LOUSA_TEST_ALREADY_SET=file\n')
    loadEnvFile(dir)
    expect(process.env.LOUSA_TEST_ALREADY_SET).toBe('desktop')
  })

  it('returns null without a .env file', () => {
    expect(loadEnvFile(dir)).toBeNull()
  })
})
