import { MAX_BYTES } from './tipo.ts'

/** API pública da Wikimedia Commons (sem chave). Identificamos a LousIA no User-Agent. */
const API = 'https://commons.wikimedia.org/w/api.php'
const USER_AGENT = 'LousIA/0.1 (lousa local de estudo)'
export const MAX_CANDIDATOS = 5
const TIMEOUT_MS = 20_000
const MIMES_ACEITOS = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml'])

export interface Candidato {
  titulo: string
  /** Endereço direto do arquivo (sem parâmetros de rastreio). Vai para lousa_imagem. */
  url: string
  largura: number
  altura: number
  licenca: string
  pagina: string
}

/** Tira o "?utm_..." que a API acrescenta: o endereço fica estável e limpo. */
export function enderecoLimpo(url: string): string {
  const u = new URL(url)
  u.search = ''
  return u.toString()
}

/**
 * Pesquisa arquivos na Wikimedia Commons e devolve candidatos prontos para lousa_imagem.
 * Só arquivos de imagem aceitos pela lousa e dentro do limite de tamanho; ordem da própria Commons.
 */
export async function buscarImagens(termo: string, fetcher: typeof fetch = fetch): Promise<Candidato[]> {
  const busca = new URL(API)
  busca.search = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: `${termo} filetype:bitmap|drawing`,
    gsrnamespace: '6',
    gsrlimit: String(MAX_CANDIDATOS * 2),
    prop: 'imageinfo',
    iiprop: 'url|size|mime|extmetadata',
    format: 'json',
    origin: '*',
  }).toString()

  const res = await fetcher(busca, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`a Wikimedia respondeu ${res.status}`)
  const json = (await res.json()) as { query?: { pages?: Record<string, PaginaCommons> } }
  const paginas = Object.values(json.query?.pages ?? {})

  return paginas
    .map((p) => ({ p, info: p.imageinfo?.[0] }))
    .filter(({ info }) => info && MIMES_ACEITOS.has(info.mime) && info.size <= MAX_BYTES && info.url)
    .sort((a, b) => (a.p.index ?? 0) - (b.p.index ?? 0))
    .slice(0, MAX_CANDIDATOS)
    .map(({ p, info }) => ({
      titulo: (p.title ?? '').replace(/^Ficheiro:|^File:/, ''),
      url: enderecoLimpo(info!.url),
      largura: info!.width,
      altura: info!.height,
      licenca: info!.extmetadata?.LicenseShortName?.value ?? 'licença não informada',
      pagina: info!.descriptionurl,
    }))
}

interface PaginaCommons {
  title?: string
  index?: number
  imageinfo?: {
    url: string
    descriptionurl: string
    size: number
    mime: string
    width: number
    height: number
    extmetadata?: { LicenseShortName?: { value: string } }
  }[]
}

/** Texto para o Claude escolher um candidato. */
export function formatarCandidatos(termo: string, candidatos: Candidato[]): string {
  if (candidatos.length === 0) return `Nenhuma imagem livre encontrada para "${termo}". Tente outros termos em inglês.`
  const linhas = candidatos.map((c, i) => `${i + 1}. ${c.titulo} (${c.largura}×${c.altura}, ${c.licenca})\n   url: ${c.url}`)
  return `Candidatos para "${termo}" (escolha um e chame lousa_imagem com a url; cite a licença):\n${linhas.join('\n')}`
}
