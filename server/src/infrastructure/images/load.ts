import type { TamanhoImagem } from '../../../../shared/board.ts'
import type { Result } from '../../domain/board/lesson.ts'
import { salvarNoCache } from './cache.ts'
import { lerArquivoLocal } from './local-files.ts'
import { baixarImagem, type OpcoesFetch } from './network.ts'
import { sanitizarSvg } from './svg.ts'
import { detectarImagem, FORMATOS, MAX_BYTES, type ImagemDetectada } from './image-type.ts'

/** Lado maior exibido na lousa para cada tamanho. */
const LADO_MAIOR: Record<TamanhoImagem, number> = { pequena: 160, media: 260, grande: 380 }

export interface ImagemPronta {
  /** Caminho servido pelo próprio servidor, ex.: /imagens/<sha256>.png */
  src: string
  mime: string
  /** Tamanho de exibição (proporção preservada). */
  w: number
  h: number
}

export interface Dependencias {
  baixar: (url: string) => Promise<Result<Uint8Array>>
  lerLocal: (caminho: string) => Promise<Result<Uint8Array>>
  salvar: typeof salvarNoCache
}

export const dependenciasPadrao = (fetchOpts: OpcoesFetch = {}): Dependencias => ({
  baixar: (url) => baixarImagem(url, fetchOpts),
  lerLocal: (c) => lerArquivoLocal(c),
  salvar: salvarNoCache,
})

export function tamanhoExibicao(w: number, h: number, tamanho: TamanhoImagem): { w: number; h: number } {
  const escala = LADO_MAIOR[tamanho] / Math.max(w, h)
  return { w: Math.round(w * escala), h: Math.round(h * escala) }
}

const pareceUrl = (s: string) => /^[a-z][a-z0-9+.-]*:\/\//i.test(s)

/** lousa_imagem: URL ou arquivo local → validado → cache → pronto para a lousa. */
export async function carregarImagem(origem: string, tamanho: TamanhoImagem, deps: Dependencias): Promise<Result<ImagemPronta>> {
  const bytes = pareceUrl(origem) ? await deps.baixar(origem) : await deps.lerLocal(origem)
  if (!bytes.ok) return bytes
  const tipo = detectarImagem(bytes.value)
  if (!tipo.ok) return tipo
  if (tipo.value.ext === 'svg') {
    const svg = sanitizarSvg(new TextDecoder().decode(bytes.value), MAX_BYTES)
    if (!svg.ok) return svg
    return finalizar(new TextEncoder().encode(svg.value), tipo.value, tamanho, deps)
  }
  return finalizar(bytes.value, tipo.value, tamanho, deps)
}

/** lousa_ilustracao: SVG escrito pelo Claude → sanitizado → cache. */
export async function carregarIlustracao(
  svg: string,
  tamanho: TamanhoImagem,
  deps: Pick<Dependencias, 'salvar'>,
): Promise<Result<ImagemPronta>> {
  const limpo = sanitizarSvg(svg)
  if (!limpo.ok) return limpo
  const bytes = new TextEncoder().encode(limpo.value)
  const tipo = detectarImagem(bytes)
  if (!tipo.ok) return { ok: false, error: 'SVG inválido. Inclua viewBox (ex.: viewBox="0 0 200 120") ou width/height.' }
  return finalizar(bytes, { ...tipo.value, ext: 'svg', mime: FORMATOS.svg }, tamanho, deps)
}

async function finalizar(
  bytes: Uint8Array,
  tipo: ImagemDetectada,
  tamanho: TamanhoImagem,
  deps: Pick<Dependencias, 'salvar'>,
): Promise<Result<ImagemPronta>> {
  const nome = await deps.salvar(bytes, tipo.ext)
  return { ok: true, value: { src: `/imagens/${nome}`, mime: tipo.mime, ...tamanhoExibicao(tipo.w, tipo.h, tamanho) } }
}
