// [SP_VIS_02_07] Writing SVG: elements, XML escaping, numbers with at most one decimal, the document
// with its viewBox, and the data URI an embedded SVG is drawn from ([SP_VIS_DEC_08]). Pure: the same
// input gives the same bytes.

/** An attribute value; null and undefined leave the attribute out. */
export type AttrValue = string | number | null | undefined

/** [SP_VIS_02_07] A number with at most one decimal; `-0` is `0`. */
export function num(n: number): string {
  const r = Math.round(n * 10) / 10
  return Object.is(r, -0) ? '0' : String(r)
}

/**
 * [SP_VIS_02_07] Text escaped for XML (`& < > " '`). A character XML 1.0 does not allow (a control
 * character other than tab, line feed and carriage return, a lone surrogate, U+FFFE, U+FFFF) becomes
 * U+FFFD, so a renderer never rejects the document.
 */
export function esc(text: string): string {
  let out = ''
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    if (c >= 0xd800 && c <= 0xdbff) {
      const d = text.charCodeAt(i + 1)
      if (d >= 0xdc00 && d <= 0xdfff) {
        out += text[i]! + text[i + 1]!
        i++
      } else out += '\uFFFD'
      continue
    }
    if ((c >= 0xdc00 && c <= 0xdfff) || c === 0xfffe || c === 0xffff || (c < 0x20 && c !== 0x09 && c !== 0x0a && c !== 0x0d)) {
      out += '\uFFFD'
      continue
    }
    switch (c) {
      case 0x26: out += '&amp;'; break
      case 0x3c: out += '&lt;'; break
      case 0x3e: out += '&gt;'; break
      case 0x22: out += '&quot;'; break
      case 0x27: out += '&apos;'; break
      default: out += text[i]
    }
  }
  return out
}

/** Attributes in their written order: numbers by `num`, strings escaped. */
function attrs(list: Record<string, AttrValue>): string {
  let out = ''
  for (const [name, value] of Object.entries(list)) {
    if (value === null || value === undefined) continue
    out += ` ${name}="${typeof value === 'number' ? num(value) : esc(value)}"`
  }
  return out
}

/** An element; `content` is markup already written (escape text with `esc`). No content: self-closed. */
export function el(tag: string, list: Record<string, AttrValue>, content?: string): string {
  return content === undefined ? `<${tag}${attrs(list)}/>` : `<${tag}${attrs(list)}>${content}</${tag}>`
}

/** Markup moved by (x, y); no group when it stays in place. */
export function translate(x: number, y: number, body: string): string {
  if (body === '') return ''
  return num(x) === '0' && num(y) === '0' ? body : `<g transform="translate(${num(x)},${num(y)})">${body}</g>`
}

/** [SP_VIS_02_07] The smallest scale of the content; wider still makes the drawing wider. */
export const MIN_SCALE = 0.6

/** [SP_VIS_02_07] Markup scaled by s (one decimal); no group at scale 1. */
export function scale(s: number, body: string): string {
  return s === 1 || body === '' ? body : `<g transform="scale(${num(s)})">${body}</g>`
}

/** Fonts and background of the document. */
export type DocumentStyle = { background: string; fontFamily: string; fontSize: number }

/**
 * [SP_VIS_02_07] An SVG 1.1 document of W × H with the theme's background and fonts in attributes.
 * `xlink` is declared for the embedded SVG images ([SP_VIS_DEC_08]).
 */
export function svgDocument(width: number, height: number, body: string, style: DocumentStyle): string {
  const root = attrs({
    xmlns: 'http://www.w3.org/2000/svg',
    'xmlns:xlink': 'http://www.w3.org/1999/xlink',
    version: '1.1',
    viewBox: `0 0 ${num(width)} ${num(height)}`,
    width,
    height,
    'font-family': style.fontFamily,
    'font-size': style.fontSize,
  })
  return `<svg${root}>${el('rect', { width, height, fill: style.background })}${body}</svg>`
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

/** Base64 of bytes (RFC 4648, with padding); own code, so no dependence on `btoa` and its Latin-1 input. */
export function base64(bytes: Uint8Array): string {
  let out = ''
  let i = 0
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8) | bytes[i + 2]!
    out += ALPHABET[n >> 18]! + ALPHABET[(n >> 12) & 63]! + ALPHABET[(n >> 6) & 63]! + ALPHABET[n & 63]!
  }
  const rest = bytes.length - i
  if (rest === 1) {
    const n = bytes[i]! << 16
    out += `${ALPHABET[n >> 18]!}${ALPHABET[(n >> 12) & 63]!}==`
  } else if (rest === 2) {
    const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8)
    out += `${ALPHABET[n >> 18]!}${ALPHABET[(n >> 12) & 63]!}${ALPHABET[(n >> 6) & 63]!}=`
  }
  return out
}

/** [SP_VIS_DEC_08] The data URI an SVG text is embedded as: `data:image/svg+xml;base64,…` of its UTF-8. */
export function svgDataUri(svg: string): string {
  return `data:image/svg+xml;base64,${base64(new TextEncoder().encode(svg))}`
}
