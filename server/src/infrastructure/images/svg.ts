import DOMPurify from 'isomorphic-dompurify'
import type { Result } from '../../domain/board/lesson.ts'

export const MAX_SVG_BYTES = 20 * 1024

const FORBIDDEN = /<\s*(script|foreignObject|iframe|embed|object)\b|\son[a-z]+\s*=|javascript:/i
const EXTERNAL_HREF = /(?:xlink:)?href\s*=\s*["'](?!#)/i
/**
 * url(...) may only point inside the SVG itself (e.g. gradient url(#g)); @import and
 * CSS escapes (backslash inside style) are rejected because they would get around that check.
 * Defence in depth: today the SVG is shown through <img> (which never fetches anything external), but
 * that would stop holding if someone inlined it into the HTML.
 */
const EXTERNAL_URL = /url\(\s*["']?(?!#)|@import|style\s*=\s*["'][^"']*\\/i
/** Reference size when the SVG declares neither viewBox nor width/height. */
const DEFAULT_VIEWBOX = '0 0 512 512'

/**
 * Sanitizes an SVG: no script, no foreignObject, no on* events, no external links/urls.
 * Keeps <use> and colours in style (with internal references). Without dimensions, uses a default viewBox.
 * Then checks the result again; if anything forbidden is left, rejects it.
 */
export function sanitizeSvg(svg: string, limit = MAX_SVG_BYTES): Result<string> {
  const bytes = Buffer.byteLength(svg, 'utf8')
  if (bytes > limit)
    return { ok: false, error: `O SVG tem ${Math.ceil(bytes / 1024)} KB (limite ${Math.round(limit / 1024)} KB). Simplifique o desenho.` }
  if (!/<svg[\s>]/i.test(svg)) return { ok: false, error: 'Send an SVG document starting with <svg ...>.' }

  const clean = DOMPurify.sanitize(svg, {
    USE_PROFILES: { svg: true, svgFilters: true },
    // DOMPurify's SVG profile has no <use>: we allow it (internal href is filtered below)
    ADD_TAGS: ['use'],
    // <style> stays out: @import and CSS escapes would get around the url() check; the style attribute stays
    FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'embed', 'object', 'style'],
    ALLOW_UNKNOWN_PROTOCOLS: false,
  })
  // removes any href that is not an internal anchor
  const withoutHref = clean.replace(/\s(?:xlink:)?href\s*=\s*(["'])(?!#)[^"']*\1/gi, '')

  if (!/<svg[\s>]/i.test(withoutHref)) return { ok: false, error: 'The SVG was empty after cleaning. Use only shapes, paths and text.' }
  if (FORBIDDEN.test(withoutHref) || EXTERNAL_HREF.test(withoutHref) || EXTERNAL_URL.test(withoutHref)) {
    return { ok: false, error: 'The SVG has content that is not allowed (scripts, events or external links/urls).' }
  }
  return { ok: true, value: withoutHref.startsWith('<svg') ? withDimensions(withNamespace(withoutHref)) : withoutHref }
}

/** <img> needs the namespace to render SVG. */
function withNamespace(svg: string): string {
  return /xmlns\s*=/.test(svg.slice(0, 300)) ? svg : svg.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"')
}

/** Without viewBox or width+height the SVG has no size to be displayed: use the default. */
function withDimensions(svg: string): string {
  const opening = svg.match(/<svg[^>]*>/i)?.[0] ?? ''
  const hasViewBox = /\sviewBox\s*=/i.test(opening)
  const hasSize = /\swidth\s*=/i.test(opening) && /\sheight\s*=/i.test(opening)
  return hasViewBox || hasSize ? svg : svg.replace(/<svg/i, `<svg viewBox="${DEFAULT_VIEWBOX}"`)
}
