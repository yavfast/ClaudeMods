// [SP_VIS_02_08] Layout and data components: Card, Row, Column, Text, Table, Metric, Progress, Code.
// Numbers are SVG units at scale 1, as §02_08 gives them. The shared readings of a Table, a Progress
// and a Code (limits, clamping) live here, so the text alternative shows what is drawn.

import { CODE_MAX_LINES, CONTENT_MAX, MAX_TABLE_CELLS, TEXT_MAX, WORD_MAX } from '../constants'
import type { TreeNode, Value } from '../notation/validate'
import type { Block, DrawCtx, Drawer, NodeBox } from './draw'
import { clamp, columnWidths, exactly, type Need, type Needer, roomy, rowShares, sum } from './need'
import { classOf, listOf, optText, picturedChildren, textOf } from './nodes'
import { el, num, translate } from './svg'
import { ellipsize, lineHeight, roomWidth, textExtent, textLines, textWidth, wrap } from './text'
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
/** [SP_VIS_01_15] The least a Metric and a Progress ask for, and what a Progress wants. */
const METRIC_MIN = 120
const PROGRESS_MIN = 160
const PROGRESS_WANT = 320
/** Gap between a Progress's label and its numbers. */
const PROGRESS_GAP = 8
const CODE_PADDING = 12
const CODE_MIN = 120
const LANGUAGE_SIZE = 10

/** [SP_VIS_02_08] Smallest width of a Row's child before the Row turns into a Column, at a given width. */
function minWidth(node: TreeNode): number {
  switch (node.component) {
    case 'Metric':
      return METRIC_MIN
    case 'Progress':
      return PROGRESS_MIN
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
function paragraph(text: string, width: number, size: number, fill: string, ctx: DrawCtx, bold = false): Block {
  // [SP_VIS_02_08] At the content's width a line of text stays readable beside a wider neighbour.
  const lines = ctx.fit ? wrap(text, Math.min(width, TEXT_MAX), size, Infinity, false, { bold }) : wrap(text, width, size)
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

/** [SP_VIS_01_15] The need of a wrapping text: its longest word to its longest line, a line within TEXT_MAX. */
function textNeed(text: string, size: number, bold = false): Need {
  const { line, word } = textExtent(text, size, bold)
  return { min: Math.min(roomy(word), TEXT_MAX), want: Math.min(roomy(line), TEXT_MAX) }
}

/** [SP_VIS_01_15] The need of blocks one under another: the widest. */
function widest(needs: readonly Need[], floor = 1): Need {
  return { min: Math.max(floor, ...needs.map(n => n.min)), want: Math.max(floor, ...needs.map(n => n.want)) }
}

const cardNeed: Needer = (node, ctx) => {
  const own = [textNeed(textOf(node.args.title), TITLE_SIZE, true), textNeed(optText(node.args.note) ?? '', NOTE_SIZE)]
  const inner = widest([...own, ...picturedChildren(node).map(ctx.need)], CARD_INNER_MIN)
  return { min: inner.min + 2 * CARD_PADDING, want: inner.want + 2 * CARD_PADDING }
}

const columnNeed: Needer = (node, ctx) => widest(picturedChildren(node).map(ctx.need))

/** [SP_VIS_01_15] A Row needs its children side by side; past CONTENT_MAX even at their least, one under another. */
const rowNeed: Needer = (node, ctx) => {
  const needs = picturedChildren(node).map(ctx.need)
  const gaps = ROW_GAP * Math.max(0, needs.length - 1)
  const min = sum(needs.map(n => n.min)) + gaps
  return min > CONTENT_MAX ? widest(needs) : { min: Math.max(1, min), want: Math.max(1, sum(needs.map(n => n.want)) + gaps) }
}

/** [SP_VIS_02_08] Card: a frame with radius 8 and padding 16; the title 16 bold; children in a column with gap 12; the note 12 muted after them. */
const drawCard: Drawer = (node, width, ctx) => {
  const t = ctx.theme
  const inner = Math.max(CARD_INNER_MIN, width - 2 * CARD_PADDING)
  const parts: Block[] = []
  const title = textOf(node.args.title)
  if (title !== '') parts.push(paragraph(title, inner, TITLE_SIZE, t.text, ctx, true))
  parts.push(...children(node, inner, ctx))
  const note = optText(node.args.note)
  if (note !== null && note !== '') parts.push(paragraph(note, inner, NOTE_SIZE, t.muted, ctx))
  const body = stack(parts, STACK_GAP, inner)
  const w = Math.max(width, body.w + 2 * CARD_PADDING)
  const h = body.h + 2 * CARD_PADDING
  const frame = el('rect', { x: 0.5, y: 0.5, width: w - 1, height: h - 1, rx: CARD_RADIUS, fill: t.card, stroke: t.border })
  return { w, h, svg: frame + translate(CARD_PADDING, CARD_PADDING, body.svg), nodes: movedNodes(body, CARD_PADDING, CARD_PADDING) }
}

/** [SP_VIS_02_08] Column: children in a column with gap 12. */
const drawColumn: Drawer = (node, width, ctx) => stack(children(node, width, ctx), STACK_GAP, width)

/**
 * [SP_VIS_02_08] The widths of a Row's children, or null when the Row is drawn as a Column. At the content's width each
 * child gets what it needs; at a given width the shares are equal, and the smallest width of each must fit its share.
 */
function rowWidths(kids: readonly TreeNode[], width: number, ctx: DrawCtx): number[] | null {
  const room = width - ROW_GAP * (kids.length - 1)
  if (ctx.fit) {
    const needs = kids.map(ctx.need)
    return sum(needs.map(n => n.min)) > room ? null : rowShares(needs, room)
  }
  const share = room / kids.length
  return kids.some(kid => minWidth(kid) > share) ? null : kids.map(() => share)
}

/** [SP_VIS_02_08] Row: children side by side with gap 16, aligned to the top; the widths by `rowWidths`, else a Column. */
const drawRow: Drawer = (node, width, ctx) => {
  const kids = picturedChildren(node)
  if (kids.length === 0) return { w: width, h: 0, svg: '' }
  const widths = rowWidths(kids, width, ctx)
  if (!widths) return drawColumn(node, width, ctx)
  let x = 0
  let h = 0
  let svg = ''
  const nodes: NodeBox[] = []
  kids.forEach((kid, k) => {
    const b = ctx.child(kid, widths[k]!)
    if (!b) return
    svg += translate(x, 0, b.svg)
    nodes.push(...movedNodes(b, x, 0))
    x += Math.max(widths[k]!, b.w) + ROW_GAP
    h = Math.max(h, b.h)
  })
  return { w: Math.max(width, x - ROW_GAP), h, svg, nodes }
}

/** [SP_VIS_02_08] Text: wrapped at the width; `muted` in the muted colour, `strong` bold, `warn` in the `warn` tone. */
const drawText: Drawer = (node, width, ctx) => {
  const t = ctx.theme
  const tone = textOf(node.args.tone)
  const fill = tone === 'muted' ? t.muted : tone === 'warn' ? t.tones.warn : t.text
  return paragraph(textOf(node.args.text), width, t.font.size, fill, ctx, tone === 'strong')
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

/** The line in place of the rows past MAX_TABLE_CELLS. */
const moreRows = (more: number): string => `… ${more} more rows`

/**
 * [SP_VIS_01_15] The needs of a table's columns: a word stays whole within WORD_MAX, a cell on one line within TEXT_MAX.
 * The last column also makes room for the line about the rows left out.
 */
function columnNeeds(data: TableData, size: number): Need[] {
  const needs = data.columns.map((header, k): Need => {
    let { line, word } = textExtent(header, size, true)
    for (const row of data.rows) {
      const cell = textExtent(row[k]!.text, size)
      line = Math.max(line, cell.line)
      word = Math.max(word, cell.word)
    }
    const min = clamp(roomy(word) + 2 * CELL_PAD_X, COLUMN_MIN, WORD_MAX)
    return { min, want: clamp(roomy(line) + 2 * CELL_PAD_X, min, TEXT_MAX) }
  })
  const last = needs[needs.length - 1]
  if (data.more > 0 && last) {
    const lack = Math.max(0, roomy(textWidth(moreRows(data.more), size)) + 2 * CELL_PAD_X - sum(needs.map(n => n.min)))
    needs[needs.length - 1] = { min: last.min + lack, want: Math.max(last.want, last.min + lack) }
  }
  return needs
}

const tableNeed: Needer = (node, ctx) => {
  const needs = columnNeeds(tableOf(node), ctx.theme.font.size)
  return { min: Math.max(1, sum(needs.map(n => n.min))), want: Math.max(1, sum(needs.map(n => n.want))) }
}

/**
 * [SP_VIS_02_08] Table: the header bold on the header background; the columns by ColumnWidths, so a table is as wide as
 * its content (at a given width it fills it); cell text wraps between words; numbers aligned right. Past
 * MAX_TABLE_CELLS, a last row `… <N> more rows` and a warning `limit-exceeded`.
 */
const drawTable: Drawer = (node, room, ctx) => {
  const t = ctx.theme
  const size = t.font.size
  const lh = lineHeight(size)
  const data = tableOf(node)
  if (data.columns.length === 0) return { w: room, h: 0, svg: '' }
  if (data.more > 0) {
    ctx.report(node, 'limit-exceeded', 'warning', '/rows',
      `Table has ${data.cells} cells; the first ${data.rows.length} rows are drawn, ${data.more} more are left out`)
  }
  const widths = columnWidths(columnNeeds(data, size), room, !ctx.fit)
  const width = ctx.fit ? sum(widths) : room
  const xs: number[] = []
  widths.reduce((x, w) => (xs.push(x), x + w), 0)
  let svg = ''
  let y = 0
  const lines: number[] = []
  const drawRowCells = (cells: readonly Cell[], header: boolean): void => {
    const wrapped = cells.map((cell, k) => wrap(cell.text, Math.max(1, widths[k]! - 2 * CELL_PAD_X), size, Infinity, false, { bold: header }))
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
    svg += textLines(CELL_PAD_X, y + CELL_PAD_Y, [moreRows(data.more)], { size, fill: t.muted })
    y += lh + 2 * CELL_PAD_Y
  }
  for (const ly of lines.slice(0, -1)) svg += el('line', { x1: 0, y1: ly, x2: width, y2: ly, stroke: t.border })
  if (data.more > 0) svg += el('line', { x1: 0, y1: bodyEnd, x2: width, y2: bodyEnd, stroke: t.border })
  for (const x of xs.slice(1)) svg += el('line', { x1: x, y1: 0, x2: x, y2: bodyEnd, stroke: t.border })
  svg += el('rect', { x: 0.5, y: 0.5, width: width - 1, height: y - 1, fill: 'none', stroke: t.border })
  return { w: width, h: y, svg }
}

/** [SP_VIS_01_15] A Metric's content on its lines, each whole within TEXT_MAX. */
const metricNeed: Needer = node => {
  const unit = optText(node.args.unit)
  const delta = optText(node.args.delta)
  const value = roomWidth(textOf(node.args.value), VALUE_SIZE, true) + (unit ? roomWidth(` ${unit}`, UNIT_SIZE) : 0)
  const label = roomWidth(textOf(node.args.label), LABEL_SIZE)
  return exactly(clamp(roomy(Math.max(value, label, delta === null ? 0 : roomWidth(`▲ ${delta}`, LABEL_SIZE))), METRIC_MIN, TEXT_MAX))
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
    // At the content's width the need has room for the value as drawn, bold ([SP_VIS_01_08]): the unit stands past it.
    const valueW = ctx.fit ? roomWidth(value, VALUE_SIZE, true) : textWidth(value, VALUE_SIZE)
    svg += textLines(valueW + textWidth(' ', UNIT_SIZE), top, [unit], { size: UNIT_SIZE, fill: t.muted })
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

/** The numbers on the right of a Progress. */
const progressText = (p: ProgressData): string => `${p.value} / ${p.max} (${p.percent}%)`

/** [SP_VIS_01_15] A Progress keeps its label and its numbers on one line. */
const progressNeed: Needer = (node, ctx) => {
  const size = ctx.theme.font.size
  const p = progressOf(node)
  const min = clamp(roomy(roomWidth(p.label, size) + PROGRESS_GAP + roomWidth(progressText(p), size)), PROGRESS_MIN, TEXT_MAX)
  return { min, want: Math.max(PROGRESS_WANT, min) }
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
  const right = progressText(p)
  const rightW = textWidth(right, size)
  let svg = textLines(width, 0, [right], { size, fill: t.muted, anchor: 'end' })
  svg += textLines(0, 0, [ellipsize(p.label, Math.max(1, width - rightW - PROGRESS_GAP), size)], { size, fill: t.text })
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

/** The line in place of the lines past CODE_MAX_LINES. */
const moreLines = (more: number): string => `… ${more} more lines`

/** [SP_VIS_01_15] The need of a code block: its longest line shown, within CONTENT_MAX. */
export function codeNeed(source: string, theme: Theme): Need {
  const { lines, more } = codeLines(source)
  const size = theme.code.size
  let longest = more > 0 ? textWidth(moreLines(more), size, true) : 0
  for (const line of lines) longest = Math.max(longest, textWidth(line, size, true))
  return exactly(clamp(roomy(longest) + 2 * CODE_PADDING, CODE_MIN, CONTENT_MAX))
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
    svg += textLines(CODE_PADDING, y, [moreLines(more)], { size, fill: theme.muted, family })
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

/** [SP_VIS_01_15] Needs of the layout and data components. */
export const BLOCK_NEEDS: Readonly<Record<string, Needer>> = {
  Card: cardNeed,
  Row: rowNeed,
  Column: columnNeed,
  Text: (node, ctx) => textNeed(textOf(node.args.text), ctx.theme.font.size, textOf(node.args.tone) === 'strong'),
  Table: tableNeed,
  Metric: metricNeed,
  Progress: progressNeed,
  Code: (node, ctx) => codeNeed(textOf(node.args.source), ctx.theme),
}
