import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { projectRoot } from '../project-root.ts'
import { z } from 'zod'
import { log } from '../log.ts'
import { BoardStateSchema } from '../../domain/board/schema.ts'
import type { BoardState } from '../../domain/board/lesson.ts'

const DEBOUNCE_MS = 500
const FILE_VERSION = 1

const StorageFileSchema = z.object({ versao: z.literal(FILE_VERSION), salvoEm: z.string(), estado: BoardStateSchema })

/**
 * Board data folder: LOUSA_DADOS_DIR or <project root>/.lousa-cache.
 * Same rule as the image cache: dev (server/src) and build (dist) point to the SAME folder.
 */
export function dataDir(): string {
  if (process.env.LOUSA_DADOS_DIR) return resolve(process.env.LOUSA_DADOS_DIR)
  const root = projectRoot()
  return join(root, '.lousa-cache')
}

const hasContent = (s: BoardState) =>
  s.titulo !== null || s.nos.length > 0 || s.notas.length > 0 || s.correcoes.length > 0 || s.vocabulario.length > 0 || s.tabelas.length > 0

/** "Como funciona uma API REST!" → "como-funciona-uma-api-rest" */
export function slug(text: string): string {
  const s = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return s || 'sem-titulo'
}

const twoDigits = (n: number) => String(n).padStart(2, '0')
const stamp = (d: Date) =>
  `${d.getFullYear()}-${twoDigits(d.getMonth() + 1)}-${twoDigits(d.getDate())}_${twoDigits(d.getHours())}${twoDigits(d.getMinutes())}${twoDigits(d.getSeconds())}`

async function writeAtomically(file: string, content: string): Promise<void> {
  await mkdir(dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  await writeFile(tmp, content, 'utf8')
  await rename(tmp, file)
}

/**
 * Saves the board to <data>/lousa.json (debounced, atomic write), loads it on start
 * and archives lessons into <data>/historico/ before lousa_limpar.
 */
export class Storage {
  private timer: ReturnType<typeof setTimeout> | undefined
  private pending: BoardState | null = null
  private writing: Promise<void> = Promise.resolve()

  constructor(
    readonly dir: string = dataDir(),
    private readonly debounceMs = DEBOUNCE_MS,
    private readonly now: () => Date = () => new Date(),
  ) {}

  get file(): string {
    return join(this.dir, 'lousa.json')
  }

  /** Reads and validates. Missing file → null. Corrupted → renamed to .bad, logged to stderr, returns null. */
  async load(): Promise<BoardState | null> {
    let text: string
    try {
      text = await readFile(this.file, 'utf8')
    } catch {
      return null
    }
    let json: unknown = null
    try {
      json = JSON.parse(text)
    } catch {
      /* falls through to the validation below */
    }
    const parsed = StorageFileSchema.safeParse(json)
    if (parsed.success) return parsed.data.estado
    const bad = `${this.file}.bad`
    log(`lousa.json inválido; começando vazia. O arquivo foi guardado em ${bad}`)
    await rename(this.file, bad).catch((err) => log('não consegui renomear o arquivo inválido', err))
    return null
  }

  /** Schedules the write (debounce). Several changes in a row become a single write. */
  save(state: BoardState): void {
    this.pending = state
    clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.flush(), this.debounceMs)
  }

  /** Writes whatever is pending right now (also used on shutdown). */
  async flush(): Promise<void> {
    clearTimeout(this.timer)
    const state = this.pending
    this.pending = null
    if (!state) return this.writing
    const content = JSON.stringify({ versao: FILE_VERSION, salvoEm: this.now().toISOString(), estado: state }, null, 2)
    this.writing = this.writing.then(() => writeAtomically(this.file, content)).catch((err) => log('falha ao salvar lousa.json', err))
    return this.writing
  }

  /** Archives the lesson into historico/<date>_<title>.json. An empty lesson is not archived. Returns the path. */
  async archiveLesson(state: BoardState): Promise<string | null> {
    if (!hasContent(state)) return null
    const name = `${stamp(this.now())}_${slug(state.titulo ?? 'sem-titulo')}.json`
    const file = join(this.dir, 'historico', name)
    await writeAtomically(file, JSON.stringify({ versao: FILE_VERSION, salvoEm: this.now().toISOString(), estado: state }, null, 2))
    return file
  }

  private get archiveDir(): string {
    return join(this.dir, 'historico')
  }

  /** Archived lessons, newest first. Unreadable files are skipped. */
  async listArchive(): Promise<ArchiveItem[]> {
    let names: string[]
    try {
      names = await readdir(this.archiveDir)
    } catch {
      return []
    }
    const items = await Promise.all(names.filter(isValidName).map((fileName) => readArchiveItem(join(this.archiveDir, fileName), fileName)))
    return items.filter((i): i is ArchiveItem => i !== null).sort((a, b) => b.nome.localeCompare(a.nome))
  }

  /** Deletes ONE archived lesson by the exact name from the listing. A name with a path is refused. */
  async deleteArchived(fileName: string): Promise<boolean> {
    if (!isValidName(fileName)) return false
    try {
      await rm(join(this.archiveDir, fileName))
      return true
    } catch (err) {
      // only "does not exist" becomes false; a locked file (EBUSY/EPERM on Windows) surfaces as a real error
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return false
      throw err
    }
  }

  /** Deletes the whole archive. Returns how many lessons were deleted. */
  async deleteAllArchived(): Promise<number> {
    let deleted = 0
    for (const item of await this.listArchive()) {
      if (await this.deleteArchived(item.nome)) deleted++
    }
    return deleted
  }
}

export interface ArchiveItem {
  nome: string
  titulo: string | null
  salvoEm: string
}

/** Only plain .json file names (no slashes, no "..") leave the archive folder. */
const ARCHIVE_FILE_NAME = /^[a-z0-9_.-]+\.json$/i
const isValidName = (fileName: string): boolean => ARCHIVE_FILE_NAME.test(fileName) && !fileName.includes('..')

async function readArchiveItem(file: string, fileName: string): Promise<ArchiveItem | null> {
  try {
    const parsed = StorageFileSchema.safeParse(JSON.parse(await readFile(file, 'utf8')))
    if (!parsed.success) return null
    return { nome: fileName, titulo: parsed.data.estado.titulo, salvoEm: parsed.data.salvoEm }
  } catch {
    return null
  }
}
