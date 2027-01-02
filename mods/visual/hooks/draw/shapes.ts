// [SP_VIS_02_08] The geometry the diagrams share: rectangles and points, lines with rounded bends,
// arrowheads, edge labels, and the node of a Flow with its shape and tone (a Tree item is drawn as one:
// «тони — як у вузлів потоку»).

import { el, num } from './svg'
import { textLines, textWidth, wrap } from './text'
import { ACTIVE_FILL, tint, type Theme } from './theme'

export type Point = { x: number; y: number }
export type Rect = { x: number; y: number; w: number; h: number }

export type Tone = 'normal' | 'active' | 'done' | 'muted' | 'error'
export type Shape = 'box' | 'round' | 'diamond' | 'cylinder' | 'cloud'

/** [SP_VIS_02_08] Flow step 6: a label wraps at 200, at most 3 lines; 14 on lines of 20. */
const NODE_TEXT_MAX = 200
const NODE_MAX_LINES = 3
export const NODE_SIZE = 14
export const NODE_LINE = 20
const NODE_MIN_W = 96
const NODE_MIN_H = 40
/** The least scale of a diamond over the rectangle of its text. */
const DIAMOND = 1.4
/** The half height of a cylinder's top and bottom ellipses. */
const CYLINDER_RY = 5
/** Text size of an edge label, its plate's padding, and the label's height with the plate. */
export const LABEL_SIZE = 12
const LABEL_PAD = 3
export const LABEL_H = LABEL_SIZE * 1.4 + 2 * LABEL_PAD
/** [SP_VIS_02_08] Flow step 8: the arrowhead, a filled triangle of 8; `dashed` is 6/4. */
export const ARROW = 8
const DASH = '6 4'
/** The radius of a rounded bend. */
const BEND = 6

/** How a node looks: its label lines, size by shape, and tone. */
export type NodeLook = { lines: string[]; w: number; h: number; shape: Shape; tone: Tone }

/**
 * [SP_VIS_02_08] Flow step 6: the label wrapped at 200 in at most 3 lines (`…` past them), a rectangle
 * `max(96, text + 24)` × `max(40, lines × 20 + 16)`; `diamond` × max(1.4, tw / w + th / h) both ways, so
 * the corners of the text lie inside its outline; `cylinder` 10 higher. Step 11: a `done` node shows `✓ `
 * before its label.
 */
export function nodeLook(label: string, shape: Shape, tone: Tone): NodeLook {
  const lines = wrap(tone === 'done' ? `✓ ${label}` : label, NODE_TEXT_MAX, NODE_SIZE, NODE_MAX_LINES)
  const text = Math.max(0, ...lines.map(line => textWidth(line, NODE_SIZE)))
  let w = Math.max(NODE_MIN_W, text + 24)
  let h = Math.max(NODE_MIN_H, lines.length * NODE_LINE + 16)
  if (shape === 'diamond') {
    const k = Math.max(DIAMOND, text / w + (lines.length * NODE_LINE) / h)
    w *= k
    h *= k
  }
  if (shape === 'cylinder') h += 10
  return { lines, w, h, shape, tone }
}

/** The shape of an enum value; `box` for anything else. */
export function shapeOf(value: unknown): Shape {
  return value === 'round' || value === 'diamond' || value === 'cylinder' || value === 'cloud' ? value : 'box'
}

/** The tone of an enum value; `normal` for anything else. */
export function toneOf(value: unknown): Tone {
  return value === 'active' || value === 'done' || value === 'muted' || value === 'error' ? value : 'normal'
}

/**
 * [SP_VIS_02_08] Flow step 11: `active` — a border of 2.5 in its colour and a light fill of it; `done` —
 * a border of `done`; `muted` — a dashed border and muted text; `error` — a border of `error`; `normal` —
 * a muted border on the background.
 */
export function nodeSvg(r: Rect, look: NodeLook, theme: Theme): string {
  const tones = theme.tones
  const stroke = look.tone === 'normal' ? theme.muted : tones[look.tone]
  const paint = {
    fill: look.tone === 'active' ? tint(tones.active, ACTIVE_FILL) : theme.background,
    stroke,
    'stroke-width': look.tone === 'active' ? 2.5 : 1.5,
    'stroke-dasharray': look.tone === 'muted' ? '5 3' : null,
  }
  const cx = r.x + r.w / 2
  let shape: string
  let top = r.y
  let inner = r.h
  switch (look.shape) {
    case 'round':
      shape = el('rect', { x: r.x, y: r.y, width: r.w, height: r.h, rx: r.h / 2, ...paint })
      break
    case 'diamond':
      shape = el('polygon', { points: [[cx, r.y], [r.x + r.w, r.y + r.h / 2], [cx, r.y + r.h], [r.x, r.y + r.h / 2]].map(p => p.map(num).join(',')).join(' '), ...paint })
      break
    case 'cylinder': {
      const rx = r.w / 2
      const ry = CYLINDER_RY
      const body = `M${num(r.x)},${num(r.y + ry)}v${num(r.h - 2 * ry)}a${num(rx)},${ry} 0 0 0 ${num(r.w)},0v${num(-(r.h - 2 * ry))}`
      shape = el('path', { d: `${body}a${num(rx)},${ry} 0 0 0 ${num(-r.w)},0z`, ...paint }) +
        el('ellipse', { cx, cy: r.y + ry, rx, ry, ...paint })
      top = r.y + 2 * ry
      inner = r.h - 2 * ry
      break
    }
    case 'cloud':
      shape = el('ellipse', { cx, cy: r.y + r.h / 2, rx: r.w / 2, ry: r.h / 2, ...paint })
      break
    default:
      shape = el('rect', { x: r.x, y: r.y, width: r.w, height: r.h, rx: 4, ...paint })
  }
  const fill = look.tone === 'muted' ? theme.muted : theme.text
  const textTop = top + (inner - look.lines.length * NODE_LINE) / 2
  return shape + textLines(cx, textTop, look.lines, { size: NODE_SIZE, fill, anchor: 'middle', lineHeight: NODE_LINE })
}

/**
 * [SP_VIS_02_08] Flow step 8: how far inside its rectangle the outline of a shape (as `nodeSvg` draws it) lies where a
 * line along the main axis meets it at `across`: on the left and right sides for `right`, on the top and bottom else.
 */
export function outlineDepth(shape: Shape, r: Rect, right: boolean, across: number): number {
  const half = (right ? r.h : r.w) / 2
  const off = Math.min(half, Math.abs(across - (right ? r.y : r.x) - half))
  const main = (right ? r.w : r.h) / 2
  /** A quarter of an ellipse: its depth `share` of the way from the middle to the end. */
  const arc = (depth: number, share: number): number => depth * (1 - Math.sqrt(Math.max(0, 1 - share * share)))
  switch (shape) {
    case 'diamond':
      return (main * off) / half
    case 'cloud':
      return arc(main, off / half)
    case 'cylinder':
      return right ? 0 : arc(CYLINDER_RY, off / half)
    case 'round': {
      // The corner radii of the rectangle: half its height, along x at most half its width.
      const rx = Math.min(r.h, r.w) / 2
      return right ? arc(rx, off / half) : arc(main, Math.max(0, off - (half - rx)) / rx)
    }
    default:
      return 0
  }
}

/** The corners of an orthogonal line: its points without repeats and without middle points on a straight run. */
export function cornersOf(points: readonly Point[]): Point[] {
  const same = (a: number, b: number): boolean => Math.abs(a - b) < 0.01
  const out: Point[] = []
  for (const p of points) {
    const last = out[out.length - 1]
    if (last && same(last.x, p.x) && same(last.y, p.y)) continue
    const before = out[out.length - 2]
    if (last && before && ((same(before.x, last.x) && same(last.x, p.x)) || (same(before.y, last.y) && same(last.y, p.y)))) out.pop()
    out.push(p)
  }
  return out
}

/**
 * [SP_VIS_02_08] Flow step 9: the points of an orthogonal line its own label must not cover: the bends and the base of
 * the arrowhead.
 */
export function ownMarks(points: readonly Point[]): Point[] {
  const ps = cornersOf(points)
  if (ps.length < 2) return []
  const tip = ps[ps.length - 1]!
  const before = ps[ps.length - 2]!
  return [...ps.slice(1, -1), toward(tip, before, Math.min(ARROW, dist(tip, before)))]
}

/** [SP_VIS_02_08] Flow step 8: a line through the points, its bends rounded. */
export function roundedPath(points: readonly Point[]): string {
  const ps = cornersOf(points)
  if (ps.length === 0) return ''
  let d = `M${num(ps[0]!.x)},${num(ps[0]!.y)}`
  for (let i = 1; i < ps.length - 1; i++) {
    const a = ps[i - 1]!
    const b = ps[i]!
    const c = ps[i + 1]!
    const r = Math.min(BEND, dist(a, b) / 2, dist(b, c) / 2)
    const p = toward(b, a, r)
    const q = toward(b, c, r)
    d += `L${num(p.x)},${num(p.y)}Q${num(b.x)},${num(b.y)} ${num(q.x)},${num(q.y)}`
  }
  const end = ps[ps.length - 1]!
  return `${d}L${num(end.x)},${num(end.y)}`
}

/** A line through the points without rounding (an indented tree's links, a message's arrow). */
export function straightPath(points: readonly Point[]): string {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${num(p.x)},${num(p.y)}`).join('')
}

/** A line of an edge: its colour, a dash when `dashed`. */
export function lineSvg(d: string, color: string, dashed: boolean, width = 1.5): string {
  return el('path', { d, fill: 'none', stroke: color, 'stroke-width': width, 'stroke-dasharray': dashed ? DASH : null })
}

/** An arrowhead with its tip at `tip`, coming from `from`: a filled triangle, or two strokes when `open`. */
export function arrowSvg(tip: Point, from: Point, color: string, open = false): string {
  const len = dist(from, tip) || 1
  const ux = (tip.x - from.x) / len
  const uy = (tip.y - from.y) / len
  const bx = tip.x - ux * ARROW
  const by = tip.y - uy * ARROW
  const half = ARROW / 2
  const l = { x: bx - uy * half, y: by + ux * half }
  const r = { x: bx + uy * half, y: by - ux * half }
  if (open) return lineSvg(`M${num(l.x)},${num(l.y)}L${num(tip.x)},${num(tip.y)}L${num(r.x)},${num(r.y)}`, color, false)
  return el('polygon', { points: [l, tip, r].map(p => `${num(p.x)},${num(p.y)}`).join(' '), fill: color })
}

/** [SP_VIS_02_08] Flow step 9: the rectangle of an edge label centred at a point: 12 on a plate padded 3. */
export function labelRect(text: string, at: Point): Rect {
  const w = textWidth(text, LABEL_SIZE) + 2 * LABEL_PAD
  return { x: at.x - w / 2, y: at.y - LABEL_H / 2, w, h: LABEL_H }
}

/** The width of a label with its plate. */
export function labelWidth(text: string): number {
  return textWidth(text, LABEL_SIZE) + 2 * LABEL_PAD
}

/** [SP_VIS_02_08] Flow step 9: a label, 12 muted on a white plate. */
export function labelSvg(text: string, r: Rect, theme: Theme): string {
  return el('rect', { x: r.x, y: r.y, width: r.w, height: r.h, rx: 3, fill: theme.background }) +
    textLines(r.x + r.w / 2, r.y + LABEL_PAD, [text], { size: LABEL_SIZE, fill: theme.muted, anchor: 'middle' })
}

export function dist(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

/** The point `d` from `a` toward `b`. */
export function toward(a: Point, b: Point, d: number): Point {
  const len = dist(a, b) || 1
  return { x: a.x + ((b.x - a.x) / len) * d, y: a.y + ((b.y - a.y) / len) * d }
}

/** True when the interiors of two rectangles overlap (touching edges do not). */
export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

/** True when a point lies in a rectangle's interior. */
export function inside(p: Point, r: Rect): boolean {
  return p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h
}

/** True when a segment enters a rectangle's interior (Liang–Barsky); a segment along an edge does not. */
export function crosses(p: Point, q: Point, r: Rect): boolean {
  let t0 = 0
  let t1 = 1
  const dx = q.x - p.x
  const dy = q.y - p.y
  const sides: [number, number][] = [[-dx, p.x - r.x], [dx, r.x + r.w - p.x], [-dy, p.y - r.y], [dy, r.y + r.h - p.y]]
  for (const [a, b] of sides) {
    if (a === 0) {
      if (b <= 0) return false
      continue
    }
    const t = b / a
    if (a < 0) t0 = Math.max(t0, t)
    else t1 = Math.min(t1, t)
    if (t0 >= t1) return false
  }
  return true
}

/** The smallest rectangle around rectangles and points; null for none. */
export function bounds(rects: readonly Rect[], points: readonly Point[] = []): Rect | null {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const r of rects) {
    x0 = Math.min(x0, r.x)
    y0 = Math.min(y0, r.y)
    x1 = Math.max(x1, r.x + r.w)
    y1 = Math.max(y1, r.y + r.h)
  }
  for (const p of points) {
    x0 = Math.min(x0, p.x)
    y0 = Math.min(y0, p.y)
    x1 = Math.max(x1, p.x)
    y1 = Math.max(y1, p.y)
  }
  return x0 === Infinity ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}
