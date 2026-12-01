import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { log } from '../log.ts'
import { BoardStateSchema } from './schema.ts'
import type { BoardState } from './state.ts'

export const DEBOUNCE_MS = 500
const VERSAO_ARQUIVO = 1

const ArquivoSchema = z.object({ versao: z.literal(VERSAO_ARQUIVO), salvoEm: z.string(), estado: BoardStateSchema })

/**
 * Pasta de dados da lousa: LOUSA_DADOS_DIR ou <raiz do projeto>/.lousa-cache.
 * Mesma regra do cache de imagens: dev (server/src) e build (dist) apontam para a MESMA pasta.
 */
export function pastaDados(): string {
  if (process.env.LOUSA_DADOS_DIR) return resolve(process.env.LOUSA_DADOS_DIR)
  const here = dirname(fileURLToPath(import.meta.url))
  const raiz = here.includes(join('server', 'src')) ? resolve(here, '..', '..', '..') : resolve(here, '..')
  return join(raiz, '.lousa-cache')
}

export const temConteudo = (s: BoardState) =>
  s.titulo !== null || s.nos.length > 0 || s.notas.length > 0 || s.correcoes.length > 0 || s.vocabulario.length > 0 || s.tabelas.length > 0

/** "Como funciona uma API REST!" → "como-funciona-uma-api-rest" */
export function slug(texto: string): string {
  const s = texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return s || 'sem-titulo'
}

const doisDigitos = (n: number) => String(n).padStart(2, '0')
const carimbo = (d: Date) =>
  `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}_${doisDigitos(d.getHours())}${doisDigitos(d.getMinutes())}${doisDigitos(d.getSeconds())}`

async function escreverAtomico(arquivo: string, conteudo: string): Promise<void> {
  await mkdir(dirname(arquivo), { recursive: true })
  const tmp = `${arquivo}.${process.pid}.tmp`
  await writeFile(tmp, conteudo, 'utf8')
  await rename(tmp, arquivo)
}

/**
 * Salva a lousa em <dados>/lousa.json (com debounce e escrita atômica), carrega ao iniciar
 * e arquiva aulas em <dados>/historico/ antes de lousa_limpar.
 */
export class Persistencia {
  private timer: ReturnType<typeof setTimeout> | undefined
  private pendente: BoardState | null = null
  private gravando: Promise<void> = Promise.resolve()

  constructor(
    readonly pasta: string = pastaDados(),
    private readonly debounceMs = DEBOUNCE_MS,
    private readonly agora: () => Date = () => new Date(),
  ) {}

  get arquivo(): string {
    return join(this.pasta, 'lousa.json')
  }

  /** Lê e valida. Arquivo ausente → null. Corrompido → renomeia para .bad, registra no stderr e devolve null. */
  async carregar(): Promise<BoardState | null> {
    let texto: string
    try {
      texto = await readFile(this.arquivo, 'utf8')
    } catch {
      return null
    }
    let json: unknown = null
    try {
      json = JSON.parse(texto)
    } catch {
      /* cai na validação abaixo */
    }
    const parsed = ArquivoSchema.safeParse(json)
    if (parsed.success) return parsed.data.estado
    const ruim = `${this.arquivo}.bad`
    log(`lousa.json inválido; começando vazia. O arquivo foi guardado em ${ruim}`)
    await rename(this.arquivo, ruim).catch((err) => log('não consegui renomear o arquivo inválido', err))
    return null
  }

  /** Agenda a gravação (debounce). Várias mudanças seguidas viram uma escrita só. */
  salvar(state: BoardState): void {
    this.pendente = state
    clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.flush(), this.debounceMs)
  }

  /** Grava agora o que estiver pendente (também usado ao encerrar). */
  async flush(): Promise<void> {
    clearTimeout(this.timer)
    const state = this.pendente
    this.pendente = null
    if (!state) return this.gravando
    const conteudo = JSON.stringify({ versao: VERSAO_ARQUIVO, salvoEm: this.agora().toISOString(), estado: state }, null, 2)
    this.gravando = this.gravando.then(() => escreverAtomico(this.arquivo, conteudo)).catch((err) => log('falha ao salvar lousa.json', err))
    return this.gravando
  }

  /** Arquiva a aula em historico/<data>_<titulo>.json. Aula vazia não é arquivada. Devolve o caminho. */
  async arquivar(state: BoardState): Promise<string | null> {
    if (!temConteudo(state)) return null
    const nome = `${carimbo(this.agora())}_${slug(state.titulo ?? 'sem-titulo')}.json`
    const arquivo = join(this.pasta, 'historico', nome)
    await escreverAtomico(arquivo, JSON.stringify({ versao: VERSAO_ARQUIVO, salvoEm: this.agora().toISOString(), estado: state }, null, 2))
    return arquivo
  }

  private get pastaHistorico(): string {
    return join(this.pasta, 'historico')
  }

  /** Aulas arquivadas, da mais recente para a mais antiga. Arquivo ilegível é ignorado. */
  async listarHistorico(): Promise<ItemHistorico[]> {
    let nomes: string[]
    try {
      nomes = await readdir(this.pastaHistorico)
    } catch {
      return []
    }
    const itens = await Promise.all(nomes.filter(nomeValido).map((nome) => lerItemHistorico(join(this.pastaHistorico, nome), nome)))
    return itens.filter((i): i is ItemHistorico => i !== null).sort((a, b) => b.nome.localeCompare(a.nome))
  }

  /** Apaga UMA aula arquivada pelo nome exato da listagem. Nome com caminho é recusado. */
  async apagarHistorico(nome: string): Promise<boolean> {
    if (!nomeValido(nome)) return false
    try {
      await rm(join(this.pastaHistorico, nome))
      return true
    } catch (err) {
      // só "não existe" vira false; arquivo travado (EBUSY/EPERM no Windows) sobe como erro de verdade
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return false
      throw err
    }
  }

  /** Apaga todo o histórico. Devolve quantas aulas foram apagadas. */
  async apagarTodoHistorico(): Promise<number> {
    let apagadas = 0
    for (const item of await this.listarHistorico()) {
      if (await this.apagarHistorico(item.nome)) apagadas++
    }
    return apagadas
  }
}

export interface ItemHistorico {
  nome: string
  titulo: string | null
  salvoEm: string
}

/** Só nomes simples de arquivo .json (sem barras, sem "..") saem da pasta do histórico. */
const NOME_ARQUIVO = /^[a-z0-9_.-]+\.json$/i
const nomeValido = (nome: string): boolean => NOME_ARQUIVO.test(nome) && !nome.includes('..')

async function lerItemHistorico(arquivo: string, nome: string): Promise<ItemHistorico | null> {
  try {
    const parsed = ArquivoSchema.safeParse(JSON.parse(await readFile(arquivo, 'utf8')))
    if (!parsed.success) return null
    return { nome, titulo: parsed.data.estado.titulo, salvoEm: parsed.data.salvoEm }
  } catch {
    return null
  }
}
