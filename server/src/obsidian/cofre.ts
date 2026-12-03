import { lstat, mkdir, readdir, readFile, realpath, writeFile } from 'node:fs/promises'
import { basename, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import type { Result } from '../board/state.ts'

export const MAX_ARQUIVOS = 5000
export const MAX_BYTES_NOTA = 1024 * 1024
export const MAX_RESULTADOS = 5
const TRECHO = 300
const IGNORAR = new Set(['.obsidian', '.trash', '.git', 'node_modules'])
export const PASTA_LOUSIA = 'LousIA'

/** Caminho do cofre (LOUSA_OBSIDIAN), resolvido. Erro claro se não configurado ou inexistente. */
export async function abrirCofre(env = process.env.LOUSA_OBSIDIAN): Promise<Result<string>> {
  if (!env?.trim()) {
    return {
      ok: false,
      error:
        'O cofre do Obsidian não está configurado. Defina LOUSA_OBSIDIAN com o caminho do cofre na configuração do servidor (ex.: "C:\\\\Users\\\\voce\\\\Documents\\\\MeuCofre").',
    }
  }
  try {
    const raiz = await realpath(resolve(env.trim()))
    if (!(await lstat(raiz)).isDirectory()) return { ok: false, error: `LOUSA_OBSIDIAN não é uma pasta: ${env}` }
    return { ok: true, value: raiz }
  } catch {
    return { ok: false, error: `Não encontrei o cofre em "${env}". Confira LOUSA_OBSIDIAN.` }
  }
}

/** `alvo` (já resolvido com realpath) está dentro de `raiz`? */
export function dentro(raiz: string, alvo: string): boolean {
  const rel = relative(raiz, alvo)
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

/** "Fotossíntese, ação!" → ["fotossintese", "acao"] (sem acentos, minúsculas, palavras ≥ 2 letras). */
export function termos(texto: string): string[] {
  return normalizar(texto)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2)
}
const normalizar = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/** Lista as notas .md do cofre, sem seguir symlinks nem entrar em pastas ignoradas. */
async function listarNotas(raiz: string): Promise<string[]> {
  const notas: string[] = []
  const pilha = [raiz]
  while (pilha.length && notas.length < MAX_ARQUIVOS) {
    const pasta = pilha.pop()!
    let itens
    try {
      itens = await readdir(pasta, { withFileTypes: true })
    } catch {
      continue
    }
    for (const item of itens) {
      if (item.isSymbolicLink()) continue // nunca segue links (poderiam apontar para fora do cofre)
      const caminho = join(pasta, item.name)
      if (item.isDirectory()) {
        if (!IGNORAR.has(item.name) && !item.name.startsWith('.')) pilha.push(caminho)
      } else if (item.isFile() && extname(item.name).toLowerCase() === '.md') {
        notas.push(caminho)
        if (notas.length >= MAX_ARQUIVOS) break
      }
    }
  }
  return notas
}

export interface Achado {
  nota: string
  caminho: string
  pontos: number
  trechos: string[]
}

/** Trechos ao redor das ocorrências (até 2 por nota). */
function trechos(conteudo: string, ts: readonly string[]): string[] {
  const norm = normalizar(conteudo)
  const posicoes = ts
    .map((t) => norm.indexOf(t))
    .filter((p) => p >= 0)
    .sort((a, b) => a - b)
  const out: string[] = []
  let fimAnterior = -1
  for (const p of posicoes) {
    if (out.length >= 2 || p < fimAnterior) continue
    const ini = Math.max(0, p - TRECHO / 3)
    const fim = Math.min(conteudo.length, ini + TRECHO)
    out.push(`${ini > 0 ? '…' : ''}${conteudo.slice(ini, fim).replace(/\s+/g, ' ').trim()}${fim < conteudo.length ? '…' : ''}`)
    fimAnterior = fim
  }
  return out
}

/** Busca por título (peso 3) e conteúdo; devolve as melhores notas com trechos. Só lê dentro do cofre. */
export async function buscar(raiz: string, consulta: string): Promise<Achado[]> {
  const ts = termos(consulta)
  if (ts.length === 0) return []
  const achados: Achado[] = []
  for (const arquivo of await listarNotas(raiz)) {
    try {
      const real = await realpath(arquivo)
      if (!dentro(raiz, real)) continue
      if ((await lstat(real)).size > MAX_BYTES_NOTA) continue
      const conteudo = await readFile(real, 'utf8')
      const titulo = normalizar(basename(arquivo, '.md'))
      const corpo = normalizar(conteudo)
      let pontos = 0
      for (const t of ts) {
        if (titulo.includes(t)) pontos += 3
        pontos += Math.min(5, corpo.split(t).length - 1)
      }
      if (pontos > 0)
        achados.push({
          nota: basename(arquivo, '.md'),
          caminho: relative(raiz, real).split(sep).join('/'),
          pontos,
          trechos: trechos(conteudo, ts),
        })
    } catch {
      /* arquivo sumiu ou sem permissão: ignora */
    }
  }
  return achados.sort((a, b) => b.pontos - a.pontos || a.nota.localeCompare(b.nota)).slice(0, MAX_RESULTADOS)
}

/** Nome de arquivo seguro (Windows/macOS/Linux). */
export function nomeSeguro(texto: string): string {
  const limpo = texto
    // caracteres de controle são inválidos em nomes de arquivo: removê-los é o objetivo
    // oxlint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '')
    .slice(0, 80)
  return limpo || 'Aula'
}

/**
 * Grava a nota (e o PNG, se houver) em <cofre>/LousIA/, sem sobrescrever nada.
 * Recusa se a pasta LousIA (ou anexos) resolver para fora do cofre (ex.: symlink).
 */
export async function salvarNoCofre(
  raiz: string,
  nomeBase: string,
  montar: (anexo: string | null) => string,
  png: Uint8Array | null,
): Promise<Result<{ nota: string; anexo: string | null }>> {
  const pasta = join(raiz, PASTA_LOUSIA)
  const anexos = join(pasta, 'anexos')
  await mkdir(png ? anexos : pasta, { recursive: true })
  for (const p of png ? [pasta, anexos] : [pasta]) {
    if (!dentro(raiz, await realpath(p))) return { ok: false, error: `A pasta ${p} aponta para fora do cofre; não vou gravar nela.` }
  }
  const base = nomeSeguro(nomeBase)
  let nome = base
  for (let i = 2; await existe(join(pasta, `${nome}.md`)); i++) nome = `${base} (${i})`
  let anexo: string | null = null
  if (png) {
    anexo = `${nome}.png`
    await writeFile(join(anexos, anexo), png, { flag: 'wx' })
  }
  await writeFile(join(pasta, `${nome}.md`), montar(anexo), { encoding: 'utf8', flag: 'wx' }) // wx: nunca sobrescreve
  return { ok: true, value: { nota: `${PASTA_LOUSIA}/${nome}.md`, anexo: anexo ? `${PASTA_LOUSIA}/anexos/${anexo}` : null } }
}

async function existe(p: string): Promise<boolean> {
  try {
    await lstat(p)
    return true
  } catch {
    return false
  }
}
