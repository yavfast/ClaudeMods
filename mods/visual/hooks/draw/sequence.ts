// [SP_VIS_02_08] Sequence: participants in columns with dashed lifelines, messages top down. The layout
// (`layoutSequence`, pure; the tests check §05_02 on it) and its drawing (`drawSequence`).

import { SEQ_COLUMN_MAX } from '../constants'
import type { TreeNode } from '../notation/validate'
import { noticeBlock } from './blocks'
import type { DrawCtx, Drawer } from './draw'
import { clamp, type Needer, NOTICE_NEED, once, roomy } from './need'
import { listOf, nodesOf, textOf } from './nodes'
import { arrowSvg, lineSvg, straightPath, type Point, type Rect } from './shapes'
import { el, translate } from './svg'
import { roomWidth, textExtent, textLines, textWidth, wrap } from './text'
import { NOTE_FILL, type Theme } from './theme'

/** [SP_VIS_02_08] A column is `max(140, (W − 32) / n)`; 16 on each side. */
const COLUMN_MIN = 140
const SIDE = 16
/** A header: 16 narrower than its column, its name wrapped in at most 2 lines of 20, bold 14. */
const HEADER_INSET = 16
const HEADER_SIZE = 14
const HEADER_LINE = 20
const HEADER_LINES = 2
const HEADER_MIN_H = 36
/** [SP_VIS_02_08] A message row is `max(32, lines × 18 + 14)`; text 13 on lines of 18. */
const ROW_MIN = 32
const TEXT_SIZE = 13
const TEXT_LINE = 18
const TEXT_MIN = 60
/** [SP_VIS_02_08] A message to oneself: a loop of 30 to the right, the text after it. */
const SELF_LOOP = 30
const SELF_GAP = 22
/** [SP_VIS_02_08] A note over one lifeline is 140 wide. */
const NOTE_ONE = 140
const GAP = 12

/** A message laid out: its row, the text lines and their box, the arrow's or the note's geometry. */
export type PlacedMessage = {
  kind: 'call' | 'reply' | 'note'
  row: Rect
  lines: string[]
  /** Where the text is drawn: its box. */
  text: Rect
  /** call, reply: the arrow from `from` to `to` (a message to oneself: the loop's points); note: empty. */
  points: Point[]
  /** note: its rectangle. */
  note: Rect | null
}

/** [SP_VIS_02_08] The layout of a Sequence, from the origin. */
export type SequenceLayout = { w: number; h: number; headers: { name: string; rect: Rect; lines: string[] }[]; lifelines: number[]; messages: PlacedMessage[] }

/**
 * [SP_VIS_02_08] The layout of a Sequence at a width; wider than the width when the columns need it, or a message to
 * oneself past the last column: `room` counts its text by `roomWidth` (the content's width, [SP_VIS_01_08]).
 */
export function layoutSequence(seq: TreeNode, width: number, room = false): SequenceLayout {
  const names = listOf(seq.args.participants).map(textOf)
  const n = Math.max(1, names.length)
  const column = Math.max(COLUMN_MIN, (width - 2 * SIDE) / n)
  const index = new Map(names.map((name, i) => [name, i]))
  const lifelines = names.map((_, i) => SIDE + column * (i + 0.5))
  const hw = column - HEADER_INSET
  const headerLines = names.map(name => wrap(name, hw - 16, HEADER_SIZE, HEADER_LINES))
  const headerH = Math.max(HEADER_MIN_H, ...headerLines.map(lines => lines.length * HEADER_LINE + 16))
  const headers = names.map((name, i) => ({ name, lines: headerLines[i]!, rect: { x: lifelines[i]! - hw / 2, y: 0, w: hw, h: headerH } }))
  let y = headerH + GAP
  let right = SIDE + column * n + SIDE
  const messages: PlacedMessage[] = []
  for (const m of nodesOf(seq.args.messages)) {
    const a = index.get(textOf(m.args.from))
    const b = index.get(textOf(m.args.to))
    if (a === undefined || b === undefined) continue
    const xa = lifelines[a]!
    const xb = lifelines[b]!
    const text = textOf(m.args.text)
    const kind = m.args.kind === 'note' ? 'note' : m.args.kind === 'reply' ? 'reply' : 'call'
    if (kind === 'note') {
      const x0 = a === b ? xa - NOTE_ONE / 2 : Math.min(xa, xb) - column / 2 + HEADER_INSET / 2
      const x1 = a === b ? xa + NOTE_ONE / 2 : Math.max(xa, xb) + column / 2 - HEADER_INSET / 2
      const lines = wrap(text, x1 - x0 - 16, TEXT_SIZE)
      const h = Math.max(ROW_MIN, lines.length * TEXT_LINE + 14)
      const note = { x: x0, y: y + 2, w: x1 - x0, h: h - 4 }
      messages.push({ kind, row: { x: 0, y, w: right, h }, lines, text: textBox(lines, (x0 + x1) / 2, y + 7, 'middle'), points: [], note })
      y += h
      continue
    }
    if (a === b) {
      // A message to oneself: a loop to the right, the text after it.
      const lines = wrap(text, Math.max(TEXT_MIN, column - SELF_LOOP - SELF_GAP), TEXT_SIZE)
      const h = Math.max(ROW_MIN, lines.length * TEXT_LINE + 14)
      const box = textBox(lines, xa + SELF_LOOP + 6, y + 2, 'start')
      right = Math.max(right, box.x + (room ? Math.max(...lines.map(line => roomWidth(line, TEXT_SIZE))) : box.w) + SIDE)
      const points = [{ x: xa, y: y + 6 }, { x: xa + SELF_LOOP, y: y + 6 }, { x: xa + SELF_LOOP, y: y + h - 6 }, { x: xa, y: y + h - 6 }]
      messages.push({ kind, row: { x: 0, y, w: right, h }, lines, text: box, points, note: null })
      y += h
      continue
    }
    const lines = wrap(text, Math.max(TEXT_MIN, Math.abs(xb - xa) - 16), TEXT_SIZE)
    const h = Math.max(ROW_MIN, lines.length * TEXT_LINE + 14)
    const arrowY = y + h - 8
    messages.push({
      kind, row: { x: 0, y, w: right, h }, lines, text: textBox(lines, (xa + xb) / 2, y + 2, 'middle'),
      points: [{ x: xa, y: arrowY }, { x: xb, y: arrowY }], note: null,
    })
    y += h
  }
  return { w: right, h: y + GAP + 4, headers, lifelines, messages }
}

/**
 * [SP_VIS_01_15] The width at which a Sequence's names and messages stand on one line, a column at most SEQ_COLUMN_MAX: a
 * message shares its text among the columns it spans, one to oneself has a column less the loop, a note over several
 * columns has all of them.
 */
export function sequenceWidth(seq: TreeNode): number {
  const names = listOf(seq.args.participants).map(textOf)
  const index = new Map(names.map((name, i) => [name, i]))
  let column = COLUMN_MIN
  for (const name of names) column = Math.max(column, textExtent(name, HEADER_SIZE).line + 2 * HEADER_INSET)
  for (const m of nodesOf(seq.args.messages)) {
    const a = index.get(textOf(m.args.from))
    const b = index.get(textOf(m.args.to))
    if (a === undefined || b === undefined) continue
    const text = textExtent(textOf(m.args.text), TEXT_SIZE).line
    const span = Math.abs(a - b)
    if (m.args.kind === 'note') {
      if (span > 0) column = Math.max(column, (text + 2 * HEADER_INSET) / (span + 1))
    } else column = Math.max(column, span === 0 ? text + SELF_LOOP + SELF_GAP : (text + HEADER_INSET) / span)
  }
  return 2 * SIDE + names.length * clamp(roomy(column), COLUMN_MIN, SEQ_COLUMN_MAX)
}

/** A Sequence at the width its texts ask for, and that width. */
const wantedSequence = (node: TreeNode, ctx: DrawCtx): { width: number; layout: SequenceLayout } => once(ctx, node, () => {
  const width = sequenceWidth(node)
  return { width, layout: layoutSequence(node, width, true) }
})

/** [SP_VIS_01_15] From the narrowest columns to one line per message; a message to oneself may stand past the columns. */
export const sequenceNeed: Needer = (node, ctx) => {
  const n = listOf(node.args.participants).length
  if (n === 0) return NOTICE_NEED
  const min = 2 * SIDE + COLUMN_MIN * n
  return { min, want: Math.max(min, roomy(wantedSequence(node, ctx).layout.w)) }
}

/** The box of text lines whose anchor (`start`: left edge, `middle`: centre) is x, from a top. */
function textBox(lines: readonly string[], x: number, top: number, anchor: 'start' | 'middle'): Rect {
  const w = Math.max(0, ...lines.map(line => textWidth(line, TEXT_SIZE)))
  return { x: anchor === 'middle' ? x - w / 2 : x, y: top, w, h: lines.length * TEXT_LINE }
}

/**
 * [SP_VIS_02_08] Sequence drawn: headers, lifelines dashed to the bottom; `call` a solid line with a
 * filled arrow, `reply` dashed with an open one; a note on its fill over its columns.
 */
export const drawSequence: Drawer = (node, width, ctx) => {
  const t = ctx.theme
  if (listOf(node.args.participants).length === 0) return noticeBlock('empty', width, t)
  // [SP_VIS_02_08] At the content's width the columns spread no wider than their texts ask.
  const wanted = ctx.fit ? wantedSequence(node, ctx) : null
  const layout = wanted && wanted.width <= width ? wanted.layout : layoutSequence(node, width, ctx.fit)
  const dx = ctx.fit && layout.w < width ? (width - layout.w) / 2 : 0
  let svg = ''
  const bottom = layout.h - 4
  layout.lifelines.forEach((x, i) => {
    const top = layout.headers[i]!.rect.h
    svg += el('line', { x1: x, y1: top, x2: x, y2: bottom, stroke: t.border, 'stroke-width': 1.5, 'stroke-dasharray': '4 3' })
  })
  for (const h of layout.headers) svg += headerSvg(h, t)
  for (const m of layout.messages) svg += messageSvg(m, t)
  return { w: Math.max(width, layout.w), h: layout.h, svg: translate(dx, 0, svg) }
}

function headerSvg(h: SequenceLayout['headers'][number], t: Theme): string {
  const r = h.rect
  const top = r.y + (r.h - h.lines.length * HEADER_LINE) / 2
  return el('rect', { x: r.x, y: r.y, width: r.w, height: r.h, rx: 6, fill: t.card, stroke: t.muted, 'stroke-width': 1.5 }) +
    textLines(r.x + r.w / 2, top, h.lines, { size: HEADER_SIZE, fill: t.text, bold: true, anchor: 'middle', lineHeight: HEADER_LINE })
}

function messageSvg(m: PlacedMessage, t: Theme): string {
  const style = { size: TEXT_SIZE, fill: t.text, lineHeight: TEXT_LINE }
  if (m.note) {
    const r = m.note
    return el('rect', { x: r.x, y: r.y, width: r.w, height: r.h, rx: 4, fill: NOTE_FILL, stroke: t.border }) +
      textLines(m.text.x + m.text.w / 2, m.text.y, m.lines, { ...style, anchor: 'middle' })
  }
  const ps = m.points
  const reply = m.kind === 'reply'
  const d = straightPath(ps)
  const tip = ps[ps.length - 1]!
  const line = lineSvg(d, t.text, reply, 1.2) + arrowSvg(tip, ps[ps.length - 2]!, t.text, reply)
  const anchor = ps.length === 2 ? 'middle' : 'start'
  const x = anchor === 'middle' ? m.text.x + m.text.w / 2 : m.text.x
  return line + textLines(x, m.text.y, m.lines, { ...style, anchor })
}
