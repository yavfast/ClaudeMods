// [SP_VIS_02_08] Layout and data components: Card, Row, Column, Text, Table, Metric, Progress, Code.
// Numbers are SVG units at scale 1, as §02_08 gives them. The shared readings of a Table, a Progress
// and a Code (limits, clamping) live here, so the text alternative shows what is drawn.

import { CODE_MAX_LINES, MAX_TABLE_CELLS } from '../constants'
import type { TreeNode, Value } from '../notation/validate'
import type { Block, DrawCtx, Drawer, NodeBox } from './draw'
import { classOf, listOf, optText, picturedChildren, textOf } from './nodes'
import { el, num, translate } from './svg'
import { ellipsize, lineHeight, textLines, textWidth, wrap } from './text'
import type { Theme } from './theme'

const CARD_RADIUS = 8
const CARD_PADDING = 16
/** The narrowest content a Card keeps: deeper nesting widens the drawing instead of going below 0. */
const CARD_INNER_MIN = 60
/** A notice frame in place of a component (`draw failed`, `empty`): its height and text size. */
const NOTICE_HEIGHT = 40
const NOTICE_SIZE = 12
const TITLE_SIZE = 16
const NOTE_SIZE = 12
/** Gap between children of a Card or a Column. */
const STACK_GAP = 12
/** Gap between children of a Row. */
const ROW_GAP = 16
const CELL_PAD_X = 8
const CELL_PAD_Y = 6
const COLUMN_MIN = 60
const LABEL_SIZE = 12
const VALUE_SIZE = 28
const UNIT_SIZE = 14
const BAR_HEIGHT = 10
const CODE_PADDING = 12
const LANGUAGE_SIZE = 10

/** [SP_VIS_02_08] Smallest width of a Row's child before the Row turns into a Column. */
function minWidth(node: TreeNode): number {
  switch (node.component) {
    case 'Metric':
      return 120
    case 'Progress':
      return 160
    case 'Table':
      return COLUMN_MIN * listOf(node.args.columns).length
  }
  const cls = classOf(node)
  return cls === 'diagram' || cls === 'chart' ? 240 : 120
}

/** The node rectangles of a block moved by (x, y): a parent moves them with the child. */
function movedNodes(block: Block, x: number, y: number): NodeBox[] {
  return (block.nodes ?? []).map(n => ({ ...n, x: n.x + x, y: n.y + y }))
}

/** Blocks one under another with a gap; the width is the widest. */
function stack(blocks: readonly Block[], gap: number, width: number): Block {
  let y = 0
  let w = width
  let svg = ''
  const nodes: NodeBox[] = []
  blocks.forEach((b, k) => {
    if (k > 0) y += gap
    svg += translate(0, y, b.svg)
    nodes.push(...movedNodes(b, 0, y))
    y += b.h
    w = Math.max(w, b.w)
  })
  return { w, h: y, svg, nodes }
}

/** A text block wrapped at a width. */
function paragraph(text: string, width: number, size: number, fill: string, bold = false): Block {
  const lines = wrap(text, width, size)
  return { w: width, h: lines.length * lineHeight(size), svg: textLines(0, 0, lines, { size, fill, bold }) }
}

/**
 * [SP_VIS_02_07] [SP_VIS_02_05] A frame with one line of text in place of a component: dashed in the
 * error tone for `draw failed`, a plain frame with muted text for `empty`.
 */
export function noticeBlock(text: string, width: number, theme: Theme, failed = false): Block {
  const stroke = failed ? theme.tones.error : theme.border
  const frame = el('rect', {
    x: 0.5, y: 0.5, width: Math.max(1, width - 1), height: NOTICE_HEIGHT - 1, rx: 4, fill: theme.background, stroke,
    ...(failed ? { 'stroke-dasharray': '4 3' } : {}),
  })
  const line = ellipsize(text, Math.max(1, width - 2 * NOTICE_SIZE), NOTICE_SIZE)
  const label = textLines(NOTICE_SIZE, (NOTICE_HEIGHT - lineHeight(NOTICE_SIZE)) / 2, [line], { size: NOTICE_SIZE, fill: failed ? theme.tones.error : theme.muted })
  return { w: width, h: NOTICE_HEIGHT, svg: frame + label }
}

/** The pictured children of a layout node drawn at a width; removed children are left out. */
function children(node: TreeNode, width: number, ctx: DrawCtx): Block[] {
  const out: Block[] = []
  for (const child of picturedChildren(node)) {
    const b = ctx.child(child, width)
    if (b) out.push(b)
  }
  return out
}

/** [SP_VIS_02_08] Card: a frame with radius 8 and padding 16; the title 16 bold; children in a column with gap 12; the note 12 muted after them. */
const drawCard: Drawer = (node, width, ctx) => {
  const t = ctx.theme
  const inner = Math.max(CARD_INNER_MIN, width - 2 * CARD_PADDING)
  const parts: Block[] = []
  const title = textOf(node.args.title)
  if (title !== '') parts.push(paragraph(title, inner, TITLE_SIZE, t.text, true))
  parts.push(...children(node, inner, ctx))
  const note = optText(node.args.note)
  if (note !== null && note !== '') parts.push(paragraph(note, inner, NOTE_SIZE, t.muted))
  const body = stack(parts, STACK_GAP, inner)
  const w = Math.max(width, body.w + 2 * CARD_PADDING)
  const h = body.h + 2 * CARD_PADDING
  const frame = el('rect', { x: 0.5, y: 0.5, width: w - 1, height: h - 1, rx: CARD_RADIUS, fill: t.card, stroke: t.border })
  return { w, h, svg: frame + translate(CARD_PADDING, CARD_PADDING, body.svg), nodes: movedNodes(body, CARD_PADDING, CARD_PADDING) }
}

/** [SP_VIS_02_08] Column: children in a column with gap 12. */
const drawColumn: Drawer = (node, width, ctx) => stack(children(node, width, ctx), STACK_GAP, width)

/**
 * [SP_VIS_02_08] Row: children side by side in equal shares with gap 16, aligned to the top. When the
 * smallest width of a child is more than its share, the whole Row is drawn as a Column.
 */
const drawRow: Drawer = (node, width, ctx) => {
  const kids = picturedChildren(node)
  if (kids.length === 0) return { w: width, h: 0, svg: '' }
  const share = (width - ROW_GAP * (kids.length - 1)) / kids.length
  if (kids.some(kid => minWidth(kid) > share)) return drawColumn(node, width, ctx)
  let x = 0
  let h = 0
  let svg = ''
  const nodes: NodeBox[] = []
  for (const kid of kids) {
    const b = ctx.child(kid, share)
    if (!b) continue
    svg += translate(x, 0, b.svg)
    nodes.push(...movedNodes(b, x, 0))
    x += Math.max(share, b.w) + ROW_GAP
    h = Math.max(h, b.h)
  }
  return { w: Math.max(width, x - ROW_GAP), h, svg, nodes }
}

/** [SP_VIS_02_08] Text: wrapped at the width; `muted` in the muted colour, `strong` bold, `warn` in the `warn` tone. */
const drawText: Drawer = (node, width, ctx) => {
  const t = ctx.theme
  const tone = textOf(node.args.tone)
  const fill = tone === 'muted' ? t.muted : tone === 'warn' ? t.tones.warn : t.text
  return paragraph(textOf(node.args.text), width, t.font.size, fill, tone === 'strong')
}

/** A table cell: its text and whether it is a number (aligned right). */
export type Cell = { text: string; number: boolean }

/** [SP_VIS_02_08] A table as drawn: rows within MAX_TABLE_CELLS and how many rows are left out. */
export type TableData = { columns: string[]; rows: Cell[][]; more: number; cells: number }

/**
 * [SP_VIS_02_08] [SP_VIS_03_02] The rows of a Table as drawn: each row as long as the columns (a short
 * row gets empty cells, a long one loses the extra ones); an explicit `null` row draws nothing; past
 * MAX_TABLE_CELLS cells the rows that fit stay and `more` counts the others.
 */
export function tableOf(node: TreeNode): TableData {
  const columns = listOf(node.args.columns).map(textOf)
  const written = listOf(node.args.rows).filter((row): row is Value[] => Array.isArray(row))
  // Only the rows that fit are built: the limit bounds the work, not just what is shown.
  const keep = rowsWithin(columns.length, written.length)
  const rows = written.slice(0, keep).map(row => columns.map((_, k) => cellOf(row[k])))
  return { columns, rows, more: written.length - keep, cells: written.length * columns.length }
}

/** [SP_VIS_02_08] [SP_VIS_02_10] How many rows of `columns` cells fit within MAX_TABLE_CELLS: all when the table does. */
export function rowsWithin(columns: number, rows: number): number {
  return rows * columns > MAX_TABLE_CELLS ? Math.floor(MAX_TABLE_CELLS / columns) : rows
}

function cellOf(value: Value | undefined): Cell {
  return { text: textOf(value), number: typeof value === 'number' }
}

/**
 * [SP_VIS_02_08] Table: the header bold on the header background; a column as wide as its longest text,
 * within [60, W/2], then all columns scaled to the width; cell text wraps; numbers aligned right. Past
 * MAX_TABLE_CELLS, a last row `… <N> more rows` and a warning `limit-exceeded`.
 */
const drawTable: Drawer = (node, width, ctx) => {
  const t = ctx.theme
  const size = t.font.size
  const lh = lineHeight(size)
  const data = tableOf(node)
  const n = data.columns.length
  if (n === 0) return { w: width, h: 0, svg: '' }
  if (data.more > 0) {
    ctx.report(node, 'limit-exceeded', 'warning', '/rows',
      `Table has ${data.cells} cells; the first ${data.rows.length} rows are drawn, ${data.more} more are left out`)
  }
  const natural = data.columns.map((header, k) => {
    let longest = textWidth(header, size)
    for (const row of data.rows) longest = Math.max(longest, textWidth(row[k]!.text, size))
    return Math.min(Math.max(longest + 2 * CELL_PAD_X, COLUMN_MIN), width / 2)
  })
  const total = natural.reduce((a, b) => a + b, 0)
  const widths = natural.map(w => (w * width) / total)
  const xs: number[] = []
  widths.reduce((x, w) => (xs.push(x), x + w), 0)
  let svg = ''
  let y = 0
  const lines: number[] = []
  const drawRowCells = (cells: readonly Cell[], header: boolean): void => {
    const wrapped = cells.map((cell, k) => wrap(cell.text, Math.max(1, widths[k]! - 2 * CELL_PAD_X), size))
    const rowH = Math.max(...wrapped.map(l => l.length)) * lh + 2 * CELL_PAD_Y
    if (header) svg += el('rect', { x: 0, y, width, height: rowH, fill: t.header })
    wrapped.forEach((cellLines, k) => {
      const right = cells[k]!.number
      const x = right ? xs[k]! + widths[k]! - CELL_PAD_X : xs[k]! + CELL_PAD_X
      svg += textLines(x, y + CELL_PAD_Y, cellLines, { size, fill: t.text, bold: header, anchor: right ? 'end' : 'start' })
    })
    y += rowH
    lines.push(y)
  }
  drawRowCells(data.columns.map(text => ({ text, number: false })), true)
  for (const row of data.rows) drawRowCells(row, false)
  const bodyEnd = y
  if (data.more > 0) {
    svg += textLines(CELL_PAD_X, y + CELL_PAD_Y, [`… ${data.more} more rows`], { size, fill: t.muted })
    y += lh + 2 * CELL_PAD_Y
  }
  for (const ly of lines.slice(0, -1)) svg += el('line', { x1: 0, y1: ly, x2: width, y2: ly, stroke: t.border })
  if (data.more > 0) svg += el('line', { x1: 0, y1: bodyEnd, x2: width, y2: bodyEnd, stroke: t.border })
  for (const x of xs.slice(1)) svg += el('line', { x1: x, y1: 0, x2: x, y2: bodyEnd, stroke: t.border })
  svg += el('rect', { x: 0.5, y: 0.5, width: width - 1, height: y - 1, fill: 'none', stroke: t.border })
  return { w: width, h: y, svg }
}

/** [SP_VIS_02_08] The sign of a Metric's delta: `up` (`+` or a positive number), `down` (`-` or a negative number), or none. */
export function deltaSign(delta: Value | undefined): 'up' | 'down' | null {
  if (typeof delta === 'number') return delta > 0 ? 'up' : delta < 0 ? 'down' : null
  if (typeof delta !== 'string') return null
  return delta.startsWith('+') ? 'up' : delta.startsWith('-') ? 'down' : null
}

/**
 * [SP_VIS_02_08] Metric: the label 12 muted; the value 28 bold; `unit` 14 after the value; `delta` 12 —
 * `done` with `▲` when up, `error` with `▼` when down, muted otherwise.
 */
const drawMetric: Drawer = (node, width, ctx) => {
  const t = ctx.theme
  let svg = textLines(0, 0, [ellipsize(textOf(node.args.label), width, LABEL_SIZE)], { size: LABEL_SIZE, fill: t.muted })
  let y = lineHeight(LABEL_SIZE)
  const unit = optText(node.args.unit)
  const unitW = unit ? textWidth(` ${unit}`, UNIT_SIZE) : 0
  const value = ellipsize(textOf(node.args.value), Math.max(1, width - unitW), VALUE_SIZE)
  svg += textLines(0, y, [value], { size: VALUE_SIZE, fill: t.text, bold: true })
  if (unit) {
    // The unit sits on the value's baseline, right after it.
    const lhValue = lineHeight(VALUE_SIZE)
    const baseline = y + (lhValue + VALUE_SIZE * 0.7) / 2
    const top = baseline - (lineHeight(UNIT_SIZE) + UNIT_SIZE * 0.7) / 2
    svg += textLines(textWidth(value, VALUE_SIZE) + textWidth(' ', UNIT_SIZE), top, [unit], { size: UNIT_SIZE, fill: t.muted })
  }
  y += lineHeight(VALUE_SIZE)
  const delta = optText(node.args.delta)
  if (delta !== null) {
    const sign = deltaSign(node.args.delta)
    const fill = sign === 'up' ? t.tones.done : sign === 'down' ? t.tones.error : t.muted
    const text = sign === 'up' ? `▲ ${delta}` : sign === 'down' ? `▼ ${delta}` : delta
    svg += textLines(0, y, [ellipsize(text, width, LABEL_SIZE)], { size: LABEL_SIZE, fill })
    y += lineHeight(LABEL_SIZE)
  }
  return { w: width, h: y, svg }
}

/** [SP_VIS_02_08] A Progress as drawn: the value within [0, max]; a `max` ≤ 0 or not finite uses 100 (`badMax`). */
export type ProgressData = { label: string; value: number; max: number; percent: string; badMax: boolean }

export function progressOf(node: TreeNode): ProgressData {
  const given = typeof node.args.max === 'number' ? node.args.max : 100
  const badMax = !(given > 0 && Number.isFinite(given))
  const max = badMax ? 100 : given
  const raw = typeof node.args.value === 'number' ? node.args.value : 0
  const value = Math.min(Math.max(raw, 0), max)
  return { label: textOf(node.args.label), value, max, percent: num((value / max) * 100), badMax }
}

/**
 * [SP_VIS_02_08] Progress: the label on the left, `<value> / <max> (<p>%)` on the right; a bar 10 high
 * with radius 5 filled with the `active` tone. A `max` ≤ 0 or not finite is `type-mismatch` and 100 is used.
 */
const drawProgress: Drawer = (node, width, ctx) => {
  const t = ctx.theme
  const size = t.font.size
  const p = progressOf(node)
  if (p.badMax) ctx.report(node, 'type-mismatch', 'error', '/max', `Progress/max must be a finite number above 0, got ${textOf(node.args.max)}; 100 is used`)
  const right = `${p.value} / ${p.max} (${p.percent}%)`
  const rightW = textWidth(right, size)
  let svg = textLines(width, 0, [right], { size, fill: t.muted, anchor: 'end' })
  svg += textLines(0, 0, [ellipsize(p.label, Math.max(1, width - rightW - 8), size)], { size, fill: t.text })
  const y = lineHeight(size) + 6
  svg += el('rect', { x: 0, y, width, height: BAR_HEIGHT, rx: BAR_HEIGHT / 2, fill: t.header })
  const filled = (width * p.value) / p.max
  if (filled > 0) svg += el('rect', { x: 0, y, width: filled, height: BAR_HEIGHT, rx: BAR_HEIGHT / 2, fill: t.tones.active })
  return { w: width, h: y + BAR_HEIGHT, svg }
}

/** [SP_VIS_02_08] The lines of a code block as drawn: a tab is 4 spaces; past `max` (CODE_MAX_LINES), the first ones and how many more. */
export function codeLines(source: string, max = CODE_MAX_LINES): { lines: string[]; more: number } {
  const all = source.replaceAll('\r\n', '\n').replaceAll('\t', '    ').split('\n')
  if (all.length > 1 && all[all.length - 1] === '') all.pop()
  return { lines: all.slice(0, max), more: Math.max(0, all.length - max) }
}

/**
 * [SP_VIS_02_08] A code block: monospace on the card background; lines wider than the room cut with
 * `…`; past CODE_MAX_LINES lines, the first ones and `… <N> more lines`; the language as a small mark in
 * the corner; no highlighting. Shared with the fallback of `Diagram`.
 */
export function codeBlock(source: string, language: string | null, width: number, theme: Theme): Block {
  const { family, size } = theme.code
  const lh = lineHeight(size)
  const { lines, more } = codeLines(source)
  const inner = width - 2 * CODE_PADDING
  const top = CODE_PADDING + (language ? LANGUAGE_SIZE : 0)
  const shown = lines.map(line => ellipsize(line, inner, size, true))
  let svg = textLines(CODE_PADDING, top, shown, { size, fill: theme.text, family, preserve: true })
  let y = top + shown.length * lh
  if (more > 0) {
    svg += textLines(CODE_PADDING, y, [`… ${more} more lines`], { size, fill: theme.muted, family })
    y += lh
  }
  const h = y + CODE_PADDING
  const frame = el('rect', { x: 0.5, y: 0.5, width: width - 1, height: h - 1, rx: 4, fill: theme.card, stroke: theme.border })
  const mark = language ? textLines(width - 8, 2, [ellipsize(language, inner, LANGUAGE_SIZE)], { size: LANGUAGE_SIZE, fill: theme.muted, anchor: 'end' }) : ''
  return { w: width, h, svg: frame + mark + svg }
}

/** [SP_VIS_02_08] Code: a code block of `source` with its `language`. */
const drawCode: Drawer = (node, width, ctx) => codeBlock(textOf(node.args.source), optText(node.args.language), width, ctx.theme)

/** Drawers of the layout and data components. */
export const BLOCK_DRAWERS: Readonly<Record<string, Drawer>> = {
  Card: drawCard,
  Row: drawRow,
  Column: drawColumn,
  Text: drawText,
  Table: drawTable,
  Metric: drawMetric,
  Progress: drawProgress,
  Code: drawCode,
}
