import { lstat, mkdir, readdir, readFile, realpath, writeFile } from 'node:fs/promises'
import { basename, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import type { Result } from '../../domain/board/lesson.ts'

const MAX_FILES = 5000
const MAX_NOTE_BYTES = 1024 * 1024
const MAX_RESULTS = 5
const EXCERPT = 300
const IGNORE = new Set(['.obsidian', '.trash', '.git', 'node_modules'])
const LOUSIA_DIR = 'LousIA'

/** Vault path (LOUSA_OBSIDIAN), resolved. Clear error when not configured or missing. */
export async function openVault(env = process.env.LOUSA_OBSIDIAN): Promise<Result<string>> {
  if (!env?.trim()) {
    return {
      ok: false,
      error:
        'O cofre do Obsidian não está configurado. Defina LOUSA_OBSIDIAN com o caminho do cofre na configuração do servidor (ex.: "C:\\\\Users\\\\voce\\\\Documents\\\\MeuCofre").',
    }
  }
  try {
    const root = await realpath(resolve(env.trim()))
    if (!(await lstat(root)).isDirectory()) return { ok: false, error: `LOUSA_OBSIDIAN não é uma pasta: ${env}` }
    return { ok: true, value: root }
  } catch {
    return { ok: false, error: `Não encontrei o cofre em "${env}". Confira LOUSA_OBSIDIAN.` }
  }
}

/** Is `target` (already resolved with realpath) inside `root`? */
function isInside(root: string, target: string): boolean {
  const rel = relative(root, target)
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

/** "Fotossíntese, ação!" → ["fotossintese", "acao"] (no accents, lower case, words ≥ 2 letters). */
export function terms(text: string): string[] {
  return normalize(text)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2)
}
const normalize = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/** Lists the vault's .md notes, without following symlinks or entering ignored folders. */
async function listNotes(root: string): Promise<string[]> {
  const notes: string[] = []
  const stack = [root]
  while (stack.length && notes.length < MAX_FILES) {
    const dir = stack.pop()!
    let items
    try {
      items = await readdir(dir, { withFileTypes: true })
    } catch {
      continue
    }
    for (const item of items) {
      if (item.isSymbolicLink()) continue // never follows links (they could point outside the vault)
      const path = join(dir, item.name)
      if (item.isDirectory()) {
        if (!IGNORE.has(item.name) && !item.name.startsWith('.')) stack.push(path)
      } else if (item.isFile() && extname(item.name).toLowerCase() === '.md') {
        notes.push(path)
        if (notes.length >= MAX_FILES) break
      }
    }
  }
  return notes
}

export interface VaultMatch {
  note: string
  path: string
  points: number
  excerpts: string[]
}

/** Excerpts around the matches (up to 2 per note). */
function excerpts(content: string, ts: readonly string[]): string[] {
  const norm = normalize(content)
  const positions = ts
    .map((t) => norm.indexOf(t))
    .filter((p) => p >= 0)
    .sort((a, b) => a - b)
  const out: string[] = []
  let previousEnd = -1
  for (const p of positions) {
    if (out.length >= 2 || p < previousEnd) continue
    const ini = Math.max(0, p - EXCERPT / 3)
    const end = Math.min(content.length, ini + EXCERPT)
    out.push(`${ini > 0 ? '…' : ''}${content.slice(ini, end).replace(/\s+/g, ' ').trim()}${end < content.length ? '…' : ''}`)
    previousEnd = end
  }
  return out
}

/** Searches by title (weight 3) and content; returns the best notes with excerpts. Reads only inside the vault. */
export async function searchVault(root: string, query: string): Promise<VaultMatch[]> {
  const ts = terms(query)
  if (ts.length === 0) return []
  const matches: VaultMatch[] = []
  // compare real paths on both sides (on macOS the temp folder itself is a symlink: /var -> /private/var)
  const realRoot = await realpath(root)
  for (const file of await listNotes(root)) {
    try {
      const real = await realpath(file)
      if (!isInside(realRoot, real)) continue
      if ((await lstat(real)).size > MAX_NOTE_BYTES) continue
      const content = await readFile(real, 'utf8')
      const title = normalize(basename(file, '.md'))
      const body = normalize(content)
      let points = 0
      for (const t of ts) {
        if (title.includes(t)) points += 3
        points += Math.min(5, body.split(t).length - 1)
      }
      if (points > 0)
        matches.push({
          note: basename(file, '.md'),
          path: relative(realRoot, real).split(sep).join('/'),
          points,
          excerpts: excerpts(content, ts),
        })
    } catch {
      /* file disappeared or no permission: skip it */
    }
  }
  return matches.sort((a, b) => b.points - a.points || a.note.localeCompare(b.note)).slice(0, MAX_RESULTS)
}

/** Safe file name (Windows/macOS/Linux). */
export function safeFileName(text: string): string {
  const clean = text
    // control characters are invalid in file names: removing them is the point
    // oxlint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '')
    .slice(0, 80)
  return clean || 'Aula'
}

/**
 * Writes the note (and the PNG, if any) to <vault>/LousIA/, never overwriting anything.
 * Refuses if the LousIA folder (or attachments) resolves outside the vault (e.g. a symlink).
 */
export async function saveToVault(
  root: string,
  baseName: string,
  setup: (attachment: string | null) => string,
  png: Uint8Array | null,
): Promise<Result<{ note: string; attachment: string | null }>> {
  const dir = join(root, LOUSIA_DIR)
  const attachments = join(dir, 'anexos')
  await mkdir(png ? attachments : dir, { recursive: true })
  const realRoot = await realpath(root)
  for (const p of png ? [dir, attachments] : [dir]) {
    if (!isInside(realRoot, await realpath(p))) return { ok: false, error: `A pasta ${p} aponta para fora do cofre; não vou gravar nela.` }
  }
  const base = safeFileName(baseName)
  let noteName = base
  for (let i = 2; await fileExists(join(dir, `${noteName}.md`)); i++) noteName = `${base} (${i})`
  let attachment: string | null = null
  if (png) {
    attachment = `${noteName}.png`
    await writeFile(join(attachments, attachment), png, { flag: 'wx' })
  }
  await writeFile(join(dir, `${noteName}.md`), setup(attachment), { encoding: 'utf8', flag: 'wx' }) // wx: nunca sobrescreve
  return { ok: true, value: { note: `${LOUSIA_DIR}/${noteName}.md`, attachment: attachment ? `${LOUSIA_DIR}/anexos/${attachment}` : null } }
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await lstat(p)
    return true
  } catch {
    return false
  }
}
