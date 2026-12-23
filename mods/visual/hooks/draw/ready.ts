// [SP_VIS_02_08] Ready formats: `Svg` and `Diagram` as images from data ([SP_VIS_DEC_08]) — scripts and
// handlers inside them never run and their styles never leak into the drawing. A `Diagram` takes the
// SVG its converter gave (§02_09: the drawing never runs a program); without one it is drawn as code
// with the reason.

import { IMAGE_MAX, TEXT_MAX } from '../constants'
import type { TreeNode } from '../notation/validate'
import { codeBlock, codeNeed } from './blocks'
import type { Block, DrawCtx, Drawer } from './draw'
import { exactly, type Need, type Needer, NOTICE_NEED, roomy } from './need'
import { textOf } from './nodes'
import { el, svgDataUri, translate } from './svg'
import { lineHeight, textExtent, textLines, wrap } from './text'
import { IMAGE_BACKING } from './theme'

/** [SP_VIS_02_09] The program that draws each format of `Diagram`. */
export const PROGRAMS: Readonly<Record<string, string>> = { mermaid: 'mmdc', dot: 'dot', d2: 'd2', plantuml: 'plantuml' }

/** [SP_VIS_02_09] The key of a converter outcome (and of its cache file's hash): `<format>\n<source>`. */
export function diagramKey(format: string, source: string): string {
  return `${format}\n${source}`
}

/** Size of an SVG when its root names none: the default size of a replaced element. */
const DEFAULT_SIZE = { width: 300, height: 150 }
/** [SP_VIS_02_08] An image frame is at most this many times as high as it is wide: a huge size stays finite. */
const IMAGE_MAX_RATIO = 10
const REASON_SIZE = 12

/** Natural size of an SVG document. */
export type SvgSize = { width: number; height: number }

const SPACE = new Set([' ', '\t', '\n', '\r'])

/**
 * [SP_VIS_02_08] The size of an SVG document, or null when its root element is not `svg` (any prefix).
 * Only the prolog (declaration, comments, processing instructions, doctype) and the root's start tag are
 * read, by an index scan. Size: `width`/`height` without a unit or in `px`; otherwise from `viewBox`
 * (one of the two scales the other); otherwise 300 × 150.
 */
export function svgSize(source: string): SvgSize | null {
  let i = source.startsWith('\uFEFF') ? 1 : 0
  for (;;) {
    while (i < source.length && SPACE.has(source[i]!)) i++
    if (source.startsWith('<?', i)) {
      const end = source.indexOf('?>', i + 2)
      if (end < 0) return null
      i = end + 2
    } else if (source.startsWith('<!--', i)) {
      const end = source.indexOf('-->', i + 4)
      if (end < 0) return null
      i = end + 3
    } else if (source.startsWith('<!', i)) {
      const end = declarationEnd(source, i + 2)
      if (end < 0) return null
      i = end + 1
    } else break
  }
  if (source[i] !== '<') return null
  let j = i + 1
  while (j < source.length && !SPACE.has(source[j]!) && source[j] !== '>' && source[j] !== '/') j++
  const name = source.slice(i + 1, j)
  if (name.slice(name.lastIndexOf(':') + 1) !== 'svg') return null
  const attrs = startTagAttrs(source, j)
  if (!attrs) return null
  const width = length(attrs.get('width'))
  const height = length(attrs.get('height'))
  const box = viewBox(attrs.get('viewBox'))
  if (width !== null && height !== null) return { width, height }
  if (box && width !== null) return drawable({ width, height: (width * box.height) / box.width })
  if (box && height !== null) return drawable({ width: (height * box.width) / box.height, height })
  if (box) return box
  return { width: width ?? DEFAULT_SIZE.width, height: height ?? DEFAULT_SIZE.height }
}

/** A size scaled by a `viewBox` that left the double range (Infinity, or 0): 300 × 150 in its place. */
function drawable(size: SvgSize): SvgSize {
  return Number.isFinite(size.width) && Number.isFinite(size.height) && size.width > 0 && size.height > 0 ? size : DEFAULT_SIZE
}

/** End (`>`) of a `<!…>` declaration from `from`, past quotes and an internal subset `[…]`; -1 when open. */
function declarationEnd(source: string, from: number): number {
  let depth = 0
  for (let k = from; k < source.length; k++) {
    const ch = source[k]
    if (ch === '"' || ch === "'") {
      const close = source.indexOf(ch, k + 1)
      if (close < 0) return -1
      k = close
    } else if (ch === '[') depth++
    else if (ch === ']') depth--
    else if (ch === '>' && depth <= 0) return k
  }
  return -1
}

/** Attributes of a start tag from just after its name, by local name; null when the tag is malformed. */
function startTagAttrs(source: string, from: number): Map<string, string> | null {
  const attrs = new Map<string, string>()
  let k = from
  for (;;) {
    while (k < source.length && SPACE.has(source[k]!)) k++
    if (k >= source.length) return null
    if (source[k] === '>' || source.startsWith('/>', k)) return attrs
    const nameStart = k
    while (k < source.length && !SPACE.has(source[k]!) && source[k] !== '=' && source[k] !== '>' && source[k] !== '/') k++
    const name = source.slice(nameStart, k)
    while (k < source.length && SPACE.has(source[k]!)) k++
    if (name === '' || source[k] !== '=') return null
    k++
    while (k < source.length && SPACE.has(source[k]!)) k++
    const quote = source[k]
    if (quote !== '"' && quote !== "'") return null
    const close = source.indexOf(quote, k + 1)
    if (close < 0) return null
    const local = name.slice(name.lastIndexOf(':') + 1)
    if (!attrs.has(local)) attrs.set(local, source.slice(k + 1, close))
    k = close + 1
  }
}

/** A length without a unit or in `px`, above 0; anything else (`%`, `em`, …) is null. */
function length(value: string | undefined): number | null {
  if (value === undefined) return null
  let body = value.trim()
  if (body.endsWith('px')) body = body.slice(0, -2).trim()
  const n = Number(body)
  return body !== '' && Number.isFinite(n) && n > 0 ? n : null
}

/** The width and height of a `viewBox` of four numbers, both above 0; else null. */
function viewBox(value: string | undefined): SvgSize | null {
  if (value === undefined) return null
  let normal = value
  for (const ch of [',', '\t', '\n', '\r']) normal = normal.replaceAll(ch, ' ')
  const parts = normal.split(' ').filter(p => p !== '').map(Number)
  if (parts.length !== 4 || parts.some(n => !Number.isFinite(n))) return null
  const [, , width, height] = parts as [number, number, number, number]
  return width > 0 && height > 0 ? { width, height } : null
}

/**
 * [SP_VIS_DEC_08] [SP_VIS_02_08] An SVG as an image from data, fitted into the width keeping its
 * proportions, never enlarged, centred; the frame at most IMAGE_MAX_RATIO × its width high, where `meet`
 * fits the whole picture, narrower; on a light backing that the dark style leaves light (§01_08).
 */
function imageBlock(svg: string, size: SvgSize, width: number): Block {
  const s = Math.min(1, width / size.width)
  const w = size.width * s
  const h = Math.min(size.height * s, IMAGE_MAX_RATIO * w)
  const x = (width - w) / 2
  const backing = el('rect', { x, y: 0, width: w, height: h, fill: IMAGE_BACKING })
  const image = el('image', { x, y: 0, width: w, height: h, preserveAspectRatio: 'xMidYMid meet', 'xlink:href': svgDataUri(svg) })
  return { w: width, h, svg: backing + image }
}

/** [SP_VIS_02_08] Svg: `source` read as SVG; a root other than `svg` is `type-mismatch` on `/source` and the component is removed. */
const drawSvg: Drawer = (node, width, ctx) => {
  const source = textOf(node.args.source)
  const size = svgSize(source)
  if (!size) {
    ctx.report(node, 'type-mismatch', 'error', '/source', 'Svg/source is not an SVG document: its root element is not <svg> or its start tag is broken; Svg is removed')
    return null
  }
  return imageBlock(source, size, width)
}

/** What a `Diagram` shows: the SVG its converter gave with its size, or why there is none. */
function diagramOf(node: TreeNode, ctx: DrawCtx): { svg: string; size: SvgSize } | { reason: string } {
  const outcome = ctx.converted.get(diagramKey(textOf(node.args.format), textOf(node.args.source)))
  if (!outcome) return { reason: 'not converted' }
  if ('reason' in outcome) return outcome
  const size = svgSize(outcome.svg)
  return size ? { svg: outcome.svg, size } : { reason: 'its output is not SVG' }
}

/** The line over the source of a `Diagram` without its picture. */
const reasonLine = (format: string, reason: string): string => `${format} needs ${PROGRAMS[format] ?? format}: ${reason}`

/**
 * [SP_VIS_02_08] Diagram: the SVG its converter gave, embedded as `Svg` is; otherwise a `Code` block of
 * the source under the line `<format> needs <program>: <reason>`.
 */
const drawDiagram: Drawer = (node, width, ctx) => {
  const shown = diagramOf(node, ctx)
  return 'svg' in shown ? imageBlock(shown.svg, shown.size, width) : fallback(textOf(node.args.format), textOf(node.args.source), shown.reason, width, ctx)
}

function fallback(format: string, source: string, reason: string, width: number, ctx: DrawCtx): Block {
  const lines = wrap(reasonLine(format, reason), width, REASON_SIZE)
  const head = textLines(0, 0, lines, { size: REASON_SIZE, fill: ctx.theme.muted })
  const top = lines.length * lineHeight(REASON_SIZE) + 6
  const code = codeBlock(source, format, width, ctx.theme)
  return { w: width, h: top + code.h, svg: head + translate(0, top, code.svg) }
}

/** [SP_VIS_01_15] An embedded picture at its own size, within IMAGE_MAX. */
const imageNeed = (size: SvgSize): Need => exactly(Math.max(1, Math.min(Math.ceil(size.width), IMAGE_MAX)))

const svgNeed: Needer = node => {
  const size = svgSize(textOf(node.args.source))
  return size ? imageNeed(size) : NOTICE_NEED
}

const diagramNeed: Needer = (node, ctx) => {
  const shown = diagramOf(node, ctx)
  if ('svg' in shown) return imageNeed(shown.size)
  const code = codeNeed(textOf(node.args.source), ctx.theme)
  const reason = textExtent(reasonLine(textOf(node.args.format), shown.reason), REASON_SIZE)
  return { min: Math.max(code.min, Math.min(roomy(reason.word), TEXT_MAX)), want: Math.max(code.want, Math.min(roomy(reason.line), TEXT_MAX)) }
}

/** [SP_VIS_01_15] Needs of the ready formats. */
export const READY_NEEDS: Readonly<Record<string, Needer>> = {
  Svg: svgNeed,
  Diagram: diagramNeed,
}

/** Drawers of the ready formats. */
export const READY_DRAWERS: Readonly<Record<string, Drawer>> = {
  Svg: drawSvg,
  Diagram: drawDiagram,
}
