import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtemp, rm, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Storage } from '../../../../server/src/infrastructure/storage/persistence.ts'
import { EMPTY_BOARD, type BoardState } from '../../../../server/src/domain/board/lesson.ts'

const lesson = (lessonId: string, title: string): BoardState => ({ ...EMPTY_BOARD, lessonId: lessonId, title: title })

describe('archive of lessons', () => {
  let dir: string
  let p: Storage

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'lousa-hist-'))
    p = new Storage(dir, 0, () => new Date(2026, 11, 1, 10, 0, 0))
    await p.archiveLesson(lesson('1', 'Fotossíntese'))
    await p.archiveLesson(lesson('2', 'Revolução Russa'))
  })
  afterEach(() => rm(dir, { recursive: true, force: true }))

  it('lists the archived lessons with title and file name', async () => {
    const items = await p.listArchive()
    expect(items.map((i) => i.title).sort()).toEqual(['Fotossíntese', 'Revolução Russa'])
    expect(items.every((i) => i.name.endsWith('.json'))).toBe(true)
  })

  it('deletes one archived lesson by name and leaves the others alone', async () => {
    const [first] = await p.listArchive()
    expect(await p.deleteArchived(first.name)).toBe(true)
    expect(await p.listArchive()).toHaveLength(1)
    expect(await p.deleteArchived(first.name)).toBe(false)
  })

  it('deletes everything that is archived', async () => {
    expect(await p.deleteAllArchived()).toBe(2)
    expect(await p.listArchive()).toEqual([])
    expect(await readdir(join(dir, 'historico'))).toEqual([])
  })

  it('refuses a name with a path: never deletes outside the archive folder', async () => {
    expect(await p.deleteArchived('../lousa.json')).toBe(false)
    expect(await p.deleteArchived(String.raw`..\lousa.json`)).toBe(false)
    expect(await p.deleteArchived('sub/../../x.json')).toBe(false)
  })
})
