import DOMPurify from 'isomorphic-dompurify'
import type { Result } from '../board/state.ts'

export const MAX_SVG_BYTES = 20 * 1024

const PROIBIDO = /<\s*(script|foreignObject|iframe|embed|object)\b|\son[a-z]+\s*=|javascript:/i
const HREF_EXTERNO = /(?:xlink:)?href\s*=\s*["'](?!#)/i

/**
 * Sanitiza um SVG: sem script, sem foreignObject, sem eventos on*, sem href externo.
 * Depois verifica de novo o resultado; se sobrou algo proibido, recusa.
 */
export function sanitizarSvg(svg: string, limite = MAX_SVG_BYTES): Result<string> {
  const bytes = Buffer.byteLength(svg, 'utf8')
  if (bytes > limite) return { ok: false, error: `O SVG tem ${Math.ceil(bytes / 1024)} KB (limite ${Math.round(limite / 1024)} KB). Simplifique o desenho.` }
  if (!/<svg[\s>]/i.test(svg)) return { ok: false, error: 'Envie um documento SVG começando com <svg ...>.' }

  const limpo = DOMPurify.sanitize(svg, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'embed', 'object', 'use'],
    FORBID_ATTR: ['style'],
    ALLOW_UNKNOWN_PROTOCOLS: false,
  })
  // remove qualquer href que não seja âncora interna
  const semHref = limpo.replace(/\s(?:xlink:)?href\s*=\s*(["'])(?!#)[^"']*\1/gi, '')

  if (!/<svg[\s>]/i.test(semHref)) return { ok: false, error: 'O SVG ficou vazio depois da limpeza. Use só formas, caminhos e texto.' }
  if (PROIBIDO.test(semHref) || HREF_EXTERNO.test(semHref)) {
    return { ok: false, error: 'O SVG contém conteúdo não permitido (script, eventos ou links externos).' }
  }
  return { ok: true, value: semHref.startsWith('<svg') ? withNamespace(semHref) : semHref }
}

/** <img> exige o namespace para renderizar SVG. */
function withNamespace(svg: string): string {
  return /xmlns\s*=/.test(svg.slice(0, 300)) ? svg : svg.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"')
}
