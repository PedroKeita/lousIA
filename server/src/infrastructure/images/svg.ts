import DOMPurify from 'isomorphic-dompurify'
import type { Result } from '../../domain/board/lesson.ts'

export const MAX_SVG_BYTES = 20 * 1024

const PROIBIDO = /<\s*(script|foreignObject|iframe|embed|object)\b|\son[a-z]+\s*=|javascript:/i
const HREF_EXTERNO = /(?:xlink:)?href\s*=\s*["'](?!#)/i
/**
 * url(...) só pode apontar para dentro do próprio SVG (ex.: gradiente url(#g)); @import e
 * escapes CSS (barra invertida dentro de style) são recusados, pois driblariam essa checagem.
 * Defesa em profundidade: hoje o SVG é exibido via <img> (que nunca busca nada externo), mas
 * isso deixaria de valer se alguém o embutisse no HTML.
 */
const URL_EXTERNA = /url\(\s*["']?(?!#)|@import|style\s*=\s*["'][^"']*\\/i
/** Tamanho de referência quando o SVG não declara viewBox nem width/height. */
const VIEWBOX_PADRAO = '0 0 512 512'

/**
 * Sanitiza um SVG: sem script, sem foreignObject, sem eventos on*, sem links/url externos.
 * Mantém <use> e cores em style (com referências internas). Sem dimensões, usa um viewBox padrão.
 * Depois verifica de novo o resultado; se sobrou algo proibido, recusa.
 */
export function sanitizarSvg(svg: string, limite = MAX_SVG_BYTES): Result<string> {
  const bytes = Buffer.byteLength(svg, 'utf8')
  if (bytes > limite)
    return { ok: false, error: `O SVG tem ${Math.ceil(bytes / 1024)} KB (limite ${Math.round(limite / 1024)} KB). Simplifique o desenho.` }
  if (!/<svg[\s>]/i.test(svg)) return { ok: false, error: 'Envie um documento SVG começando com <svg ...>.' }

  const limpo = DOMPurify.sanitize(svg, {
    USE_PROFILES: { svg: true, svgFilters: true },
    // o perfil SVG do DOMPurify não traz <use>: liberamos (href interno é filtrado abaixo)
    ADD_TAGS: ['use'],
    // <style> fica de fora: @import e escapes CSS escapariam da checagem de url(); o atributo style fica
    FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'embed', 'object', 'style'],
    ALLOW_UNKNOWN_PROTOCOLS: false,
  })
  // remove qualquer href que não seja âncora interna
  const semHref = limpo.replace(/\s(?:xlink:)?href\s*=\s*(["'])(?!#)[^"']*\1/gi, '')

  if (!/<svg[\s>]/i.test(semHref)) return { ok: false, error: 'O SVG ficou vazio depois da limpeza. Use só formas, caminhos e texto.' }
  if (PROIBIDO.test(semHref) || HREF_EXTERNO.test(semHref) || URL_EXTERNA.test(semHref)) {
    return { ok: false, error: 'O SVG contém conteúdo não permitido (script, eventos ou links/url externos).' }
  }
  return { ok: true, value: semHref.startsWith('<svg') ? withDimensoes(withNamespace(semHref)) : semHref }
}

/** <img> exige o namespace para renderizar SVG. */
function withNamespace(svg: string): string {
  return /xmlns\s*=/.test(svg.slice(0, 300)) ? svg : svg.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"')
}

/** Sem viewBox nem width+height, o SVG não tem tamanho para ser exibido: usa o padrão. */
function withDimensoes(svg: string): string {
  const abertura = svg.match(/<svg[^>]*>/i)?.[0] ?? ''
  const temViewBox = /\sviewBox\s*=/i.test(abertura)
  const temTamanho = /\swidth\s*=/i.test(abertura) && /\sheight\s*=/i.test(abertura)
  return temViewBox || temTamanho ? svg : svg.replace(/<svg/i, `<svg viewBox="${VIEWBOX_PADRAO}"`)
}
