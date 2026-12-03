import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

describe('log', () => {
  let dir: string | null = null
  afterEach(async () => {
    vi.restoreAllMocks()
    if (dir) await rm(dir, { recursive: true, force: true })
  })

  it('writes to stderr (never stdout) and, once started, a rotating JSON file', async () => {
    const { log, startFileLog } = await import('../../../server/src/infrastructure/log.ts')
    const stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true)
    const stdout = vi.spyOn(process.stdout, 'write')
    dir = await mkdtemp(join(tmpdir(), 'lousia-log-'))
    expect(await startFileLog(dir)).toContain('lousia')
    log('olá', 42)
    log('falhou', new Error('boom'))
    expect(stderr).toHaveBeenCalledWith('[lousia] olá 42\n')
    expect(stdout).not.toHaveBeenCalled()
    await new Promise((r) => setTimeout(r, 300)) // pino flushes asynchronously
    const [file] = await readdir(join(dir, 'logs'))
    const lines = (await readFile(join(dir, 'logs', file), 'utf8'))
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l))
    expect(lines[0]).toMatchObject({ level: 30, msg: 'olá 42' })
    expect(lines[1]).toMatchObject({ level: 50, err: { message: 'boom' } })
  })
})
