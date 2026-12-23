// [SP_VIS_02_08] Charts: the shared scale, axes and legend, BarChart, LineChart, PieChart, Gantt. The shared
// readings of the data (series against labels, slices) live here, so the text alternative shows what is
// drawn; the drawers report their problems, the alternative stays silent.

import { CHART_WIDTH, CONTENT_MAX, MAX_PIE_SLICES } from '../constants'
import { durationText, ganttData, type GanttData } from '../notation/time'
import type { TreeNode } from '../notation/validate'
import { noticeBlock } from './blocks'
import type { Block, DrawCtx, Drawer } from './draw'
import { clamp, type Need, type Needer, NOTICE_NEED, roomy } from './need'
import { isInfinite, listOf, nodesOf, numberOf, optText, relativePath, textOf } from './nodes'
import { el, esc, num } from './svg'
import { ellipsize, lineHeight, roomWidth, textLines, textWidth } from './text'
import { paletteColor, type Theme } from './theme'

const AXIS_LEFT = 56
const AXIS_RIGHT = 24
const PLOT_HEIGHT = 240
const SMALL = 12
const LEGEND_ROW = 18
const LEGEND_SWATCH = 10
/** A slanted label is cut to this width, so a long one does not make the chart tall. */
const SLANT_MAX = 160
const SLANT = 30
const BAR_SHARE = 0.8
const MARKER_RADIUS = 3
const PIE_RADIUS = 90
/** From the edge of a pie to the end of the room beside it, less the label. */
const PIE_LABEL = 24
/** Steps of 10^k tried past the first one: two always suffice in the double range, the bound stops an overflow. */
const SCALE_TRIES = 3
/** [SP_VIS_01_15] The least width of a chart, of a group of an axis and of a bar in it; the least a pie asks for; a Gantt's bars. */
const CHART_MIN = 240
const BAND_MIN = 24
const BAR_MIN = 15
const PIE_WANT = 320
const GANTT_AREA = 480

/** A problem a drawer reports for its node; `path` inside the component. */
export type Issue = { code: string; severity: 'error' | 'warning'; path: string; message: string }

/** One series as drawn: at most as many values as labels; `null`, or no value at a label, is a gap. */
export type SeriesData = { name: string; values: (number | null)[] }

/** A BarChart or LineChart as drawn. */
export type ChartData = { labels: string[]; series: SeriesData[]; unit: string | null; issues: Issue[] }

/**
 * [SP_VIS_02_08] The series of a BarChart or LineChart against its labels: a series longer than the
 * labels is cut, a shorter one ends in gaps, each with a warning `series-length`. The gaps are not
 * built: the work is bounded by the values MAX_CHART_POINTS left, not labels × series. A value that is
 * not finite (`1e999`) is a gap with a warning `type-mismatch`.
 */
export function chartOf(node: TreeNode): ChartData {
  const labels = listOf(node.args.labels).map(textOf)
  const issues: Issue[] = []
  const series = nodesOf(node.args.series).map(s => {
    const name = textOf(s.args.name)
    const raw = listOf(s.args.values)
    const path = relativePath(s, node)
    if (raw.length !== labels.length) {
      issues.push({
        code: 'series-length', severity: 'warning', path,
        message: `series "${name}" has ${raw.length} values for ${labels.length} labels; ${raw.length > labels.length ? 'the extra ones are dropped' : 'the missing ones are gaps'}`,
      })
    }
    const values = raw.slice(0, labels.length).map((v, k) => {
      if (isInfinite(v)) {
        issues.push({ code: 'type-mismatch', severity: 'warning', path: `${path}/values/${k}`, message: `series "${name}" value ${k} is not a finite number; drawn as a gap` })
      }
      return numberOf(v)
    })
    return { name, values }
  })
  return { labels, series, unit: optText(node.args.unit), issues }
}

/** The room of the widest of some small texts ([SP_VIS_01_08]). */
function widestSmall(texts: readonly string[]): number {
  return texts.reduce((w, text) => Math.max(w, roomWidth(text, SMALL)), 0)
}

/**
 * The column of a Gantt's names: the longest whole, with room for the rounding, and the gap before the bars. By the plain
 * model, at a given width too; the gap takes up broad letters.
 */
function nameRoom(names: readonly string[]): number {
  return roomy(names.reduce((w, name) => Math.max(w, textWidth(name, SMALL)), 0)) + GANTT_NAME_GAP
}

/** A value axis: from `lo` to `hi` by `step`, with its ticks (`lo + i × step`). */
export type Scale = { lo: number; hi: number; step: number; ticks: number[] }

/**
 * [SP_VIS_02_08] The scale from min(0, minimum) to a round maximum: the smallest step of 1, 2 or 5 × 10^k
 * that gives at most 6 divisions (3 for a scale from 0 to a maximum above 12 and up to 15 × 10^k, where no
 * such step gives 4–6). No data is 0 to 1. A range whose round ends fall past the double range (values near ±1.8e308)
 * has no round step: its ends and their middle are the scale. Always returns: the inputs are finite
 * (`chartOf`), the tries bounded.
 */
export function niceScale(min: number, max: number, withZero: boolean = true): Scale {
  const lo0 = withZero ? Math.min(0, min) : min
  let hi0 = withZero ? Math.max(0, max) : max
  if (hi0 === lo0) hi0 = lo0 + 1
  const range = hi0 - lo0
  if (Number.isFinite(range)) {
    const first = Math.floor(Math.log10(range)) - 1
    for (let k = first; k <= first + SCALE_TRIES; k++) {
      for (const m of [1, 2, 5]) {
        const step = m * 10 ** k
        const lo = Math.floor(lo0 / step + 1e-9) * step
        const hi = Math.ceil(hi0 / step - 1e-9) * step
        // A step under the double range (0) or ends past it: the next step.
        if (step === 0 || !Number.isFinite(lo) || !Number.isFinite(hi)) continue
        const n = Math.round((hi - lo) / step)
        if (n <= 6) {
          const ticks = Array.from({ length: n + 1 }, (_, i) => Number((lo + i * step).toPrecision(12)))
          return { lo: ticks[0]!, hi: ticks[n]!, step, ticks }
        }
      }
    }
  }
  // Halves: neither the middle nor the step leaves the double range.
  return { lo: lo0, hi: hi0, step: hi0 / 2 - lo0 / 2, ticks: [lo0, lo0 / 2 + hi0 / 2, hi0] }
}

/** A tick value with as many decimals as its step needs; past 20 decimals, its shortest form (`1e-150`). */
function tickText(value: number, step: number): string {
  const decimals = Math.max(0, -Math.floor(Math.log10(step) + 1e-9))
  // The ticks carry 12 significant digits (`niceScale`); toFixed takes at most 100 decimals.
  if (decimals > 20) return String(value)
  const text = value.toFixed(decimals)
  return /^-0(\.0+)?$/.test(text) ? text.slice(1) : text
}

/** The legend: a swatch and a name per series, wrapping into rows. */
function legend(names: readonly string[], width: number, theme: Theme): Block {
  let x = 0
  let row = 0
  let svg = ''
  names.forEach((name, j) => {
    const label = ellipsize(name, width - LEGEND_SWATCH - 6, SMALL)
    const itemW = LEGEND_SWATCH + 6 + textWidth(label, SMALL) + 16
    if (x > 0 && x + itemW > width) {
      x = 0
      row++
    }
    const top = row * LEGEND_ROW
    svg += el('rect', { x, y: top + (LEGEND_ROW - LEGEND_SWATCH) / 2, width: LEGEND_SWATCH, height: LEGEND_SWATCH, rx: 2, fill: paletteColor(theme, j) })
    svg += textLines(x + LEGEND_SWATCH + 6, top + (LEGEND_ROW - lineHeight(SMALL)) / 2, [label], { size: SMALL, fill: theme.text })
    x += itemW
  })
  return { w: width, h: (row + 1) * LEGEND_ROW, svg }
}

/** [SP_VIS_02_08] The values a chart draws: those of every series that are not gaps. None → the `empty` frame. */
export function drawnValues(data: ChartData): number[] {
  return data.series.flatMap(s => s.values).filter((v): v is number => v !== null)
}

/**
 * [SP_VIS_02_08] The value axis of a chart: its scale, the tick texts, and where the plot starts — 56 from the left,
 * more when a tick label needs it (6 between the label and the plot). The drawing and the need take the same.
 */
function valueAxis(values: readonly number[]): { sc: Scale; tickTexts: string[]; x0: number } {
  const sc = niceScale(Math.min(...values), Math.max(...values))
  const tickTexts = sc.ticks.map(tick => tickText(tick, sc.step))
  return { sc, tickTexts, x0: Math.max(AXIS_LEFT, Math.ceil(Math.max(...tickTexts.map(text => textWidth(text, SMALL)))) + 6) }
}

/**
 * [SP_VIS_02_08] The frame shared by BarChart and LineChart: the legend on top when there is more than
 * one series, the unit as the axis name, the plot 240 high and the rest of W wide after the axes (56 on
 * the left, wider for a wide tick label; 24 on the right) — at least 1, the block then wider than W —,
 * the grid and tick labels, the labels under their groups — slanted −30° when one is wider than its
 * group. `marks` draws the data in the plot.
 */
function axes(
  node: TreeNode,
  width: number,
  ctx: DrawCtx,
  marks: (data: ChartData, x0: number, band: number, yOf: (v: number) => number) => string,
): Block {
  const t = ctx.theme
  const data = chartOf(node)
  for (const issue of data.issues) ctx.report(node, issue.code, issue.severity, issue.path, issue.message)
  const values = drawnValues(data)
  if (values.length === 0) {
    // [SP_VIS_02_05] Nothing to draw: the `empty` frame. An empty list is the validator's report; values
    // written yet none drawn (gaps, or all past the labels) are the drawing's.
    const written = nodesOf(node.args.series).reduce((n, s) => n + listOf(s.args.values).length, 0)
    if (data.labels.length > 0 && written > 0) ctx.report(node, 'empty', 'warning', '/series', `${node.component} has no value to draw`)
    return noticeBlock('empty', width, t)
  }
  let svg = ''
  let y = 0
  if (data.series.length > 1) {
    const l = legend(data.series.map(s => s.name), width, t)
    svg += l.svg
    y += l.h + 8
  }
  if (data.unit) {
    svg += textLines(0, y, [ellipsize(data.unit, width, SMALL)], { size: SMALL, fill: t.muted })
    y += lineHeight(SMALL) + 4
  }
  // Room for the top tick label, centred on the plot's top edge.
  y += lineHeight(SMALL) / 2
  const { sc, tickTexts, x0 } = valueAxis(values)
  const top = y
  const plotW = Math.max(1, width - x0 - AXIS_RIGHT)
  // Halves keep the difference finite for values near the double range.
  const yOf = (v: number): number => top + PLOT_HEIGHT - ((v / 2 - sc.lo / 2) / (sc.hi / 2 - sc.lo / 2)) * PLOT_HEIGHT
  sc.ticks.forEach((tick, i) => {
    const ty = yOf(tick)
    svg += el('line', { x1: x0, y1: ty, x2: x0 + plotW, y2: ty, stroke: tick === 0 ? t.muted : t.border })
    svg += textLines(x0 - 6, ty - lineHeight(SMALL) / 2, [tickTexts[i]!], { size: SMALL, fill: t.muted, anchor: 'end' })
  })
  const n = Math.max(1, data.labels.length)
  const band = plotW / n
  svg += marks(data, x0, band, yOf)
  const bottom = top + PLOT_HEIGHT
  const slant = data.labels.some(label => textWidth(label, SMALL) > band)
  let labelsH = lineHeight(SMALL) + 6
  data.labels.forEach((label, i) => {
    const cx = x0 + (i + 0.5) * band
    if (!slant) {
      svg += textLines(cx, bottom + 6, [label], { size: SMALL, fill: t.text, anchor: 'middle' })
      return
    }
    const text = ellipsize(label, SLANT_MAX, SMALL)
    const ly = bottom + 6 + SMALL * 0.7
    svg += el('text', { x: cx, y: ly, 'font-size': SMALL, fill: t.text, 'text-anchor': 'end', transform: `rotate(-${SLANT} ${num(cx)} ${num(ly)})` }, esc(text))
    labelsH = Math.max(labelsH, 6 + SMALL + textWidth(text, SMALL) * Math.sin((SLANT * Math.PI) / 180) + 4)
  })
  // A wide axis leaves the plot at least 1: the block grows past W and keeps the plot inside it (§02_07).
  return { w: Math.max(width, x0 + plotW + AXIS_RIGHT), h: bottom + labelsH, svg }
}

/** [SP_VIS_02_08] BarChart: bars grouped by label, each 0.8 × the group width / the number of series; negative ones under zero. */
const drawBarChart: Drawer = (node, width, ctx) =>
  axes(node, width, ctx, (data, x0, band, yOf) => {
    const barW = (BAR_SHARE * band) / Math.max(1, data.series.length)
    const zero = yOf(0)
    let svg = ''
    data.series.forEach((s, j) => {
      s.values.forEach((v, i) => {
        if (v === null) return
        const vy = yOf(v)
        svg += el('rect', { x: x0 + i * band + ((1 - BAR_SHARE) / 2) * band + j * barW, y: Math.min(vy, zero), width: barW, height: Math.abs(zero - vy), fill: paletteColor(ctx.theme, j) })
      })
    })
    return svg
  })

/** [SP_VIS_02_08] LineChart: lines with markers of radius 3; a gap breaks the line. */
const drawLineChart: Drawer = (node, width, ctx) =>
  axes(node, width, ctx, (data, x0, band, yOf) => {
    let svg = ''
    data.series.forEach((s, j) => {
      const color = paletteColor(ctx.theme, j)
      let d = ''
      let open = false
      let markers = ''
      s.values.forEach((v, i) => {
        if (v === null) {
          open = false
          return
        }
        const x = x0 + (i + 0.5) * band
        const y = yOf(v)
        d += `${open ? 'L' : 'M'}${num(x)} ${num(y)} `
        open = true
        markers += el('circle', { cx: x, cy: y, r: MARKER_RADIUS, fill: color })
      })
      if (d !== '') svg += el('path', { d: d.trimEnd(), fill: 'none', stroke: color, 'stroke-width': 2 })
      svg += markers
    })
    return svg
  })

/** One slice of a PieChart as drawn: `share` of the whole in (0, 1], `percent` to 0.1. */
export type Slice = { label: string; value: number; share: number; percent: string }

/** A PieChart as drawn. */
export type PieData = { slices: Slice[]; issues: Issue[] }

/**
 * [SP_VIS_02_08] The slices of a PieChart in description order: values against labels as for series
 * (`series-length`); a value ≤ 0 or not finite is left out with a warning `type-mismatch`; past
 * MAX_PIE_SLICES the smallest merge into `other` at the end (`limit-exceeded`); no slice out of a
 * written list is `empty` (an empty list is the validator's). Shares are taken against the largest
 * value, so they stay in the double range; the value of `other`, a plain sum, may not (`Infinity`).
 */
export function pieOf(node: TreeNode): PieData {
  const labels = listOf(node.args.labels).map(textOf)
  const raw = listOf(node.args.values)
  const issues: Issue[] = []
  if (raw.length !== labels.length) {
    issues.push({
      code: 'series-length', severity: 'warning', path: '/values',
      message: `PieChart has ${raw.length} values for ${labels.length} labels; ${raw.length > labels.length ? 'the extra ones are dropped' : 'the missing ones are left out'}`,
    })
  }
  const kept: { label: string; value: number }[] = []
  labels.forEach((label, k) => {
    if (isInfinite(raw[k])) {
      issues.push({ code: 'type-mismatch', severity: 'warning', path: `/values/${k}`, message: `PieChart value of "${label}" is not a finite number; left out` })
      return
    }
    const value = numberOf(raw[k])
    if (value === null) return
    if (value <= 0) {
      issues.push({ code: 'type-mismatch', severity: 'warning', path: `/values/${k}`, message: `PieChart value ${value} of "${label}" is not above 0; left out` })
      return
    }
    kept.push({ label, value })
  })
  if (kept.length === 0) {
    if (raw.length > 0) {
      const someValue = raw.slice(0, labels.length).some(v => numberOf(v) !== null)
      issues.push({ code: 'empty', severity: 'warning', path: '/values', message: someValue ? 'PieChart has no value above 0 to draw' : 'PieChart has no slice to draw' })
    }
    return { slices: [], issues }
  }
  // Each value against the largest one, in (0, 1]: the sums below stay in the double range.
  const top = kept.reduce((m, s) => Math.max(m, s.value), 0)
  let parts = kept.map(s => ({ ...s, part: s.value / top }))
  if (parts.length > MAX_PIE_SLICES) {
    const order = parts.map((s, k) => ({ s, k })).sort((a, b) => b.s.value - a.s.value || a.k - b.k)
    const big = new Set(order.slice(0, MAX_PIE_SLICES - 1).map(o => o.k))
    const rest = parts.filter((_, k) => !big.has(k))
    issues.push({
      code: 'limit-exceeded', severity: 'warning', path: '/values',
      message: `PieChart has ${parts.length} slices; the ${rest.length} smallest are merged into "other"`,
    })
    const other = { label: 'other', value: rest.reduce((a, s) => a + s.value, 0), part: rest.reduce((a, s) => a + s.part, 0) }
    parts = [...parts.filter((_, k) => big.has(k)), other]
  }
  const sum = parts.reduce((a, s) => a + s.part, 0)
  const slices = parts.map(({ label, value, part }) => ({ label, value, share: part / sum, percent: num((part / sum) * 100) }))
  return { slices, issues }
}

/** [SP_VIS_02_08] PieChart: slices clockwise from 12 o'clock in description order; labels outside with their percent to 0.1. */
const drawPieChart: Drawer = (node, width, ctx) => {
  const t = ctx.theme
  const pie = pieOf(node)
  for (const issue of pie.issues) ctx.report(node, issue.code, issue.severity, issue.path, issue.message)
  const cx = width / 2
  const cy = PLOT_HEIGHT / 2
  const r = PIE_RADIUS
  if (pie.slices.length === 0) return noticeBlock('empty', width, t)
  const room = Math.max(1, width / 2 - r - PIE_LABEL)
  let svg = ''
  let start = -Math.PI / 2
  pie.slices.forEach((slice, j) => {
    const angle = slice.share * 2 * Math.PI
    const end = start + angle
    const color = paletteColor(t, j)
    if (pie.slices.length === 1) svg += el('circle', { cx, cy, r, fill: color, stroke: t.background })
    else {
      const [x1, y1] = [cx + r * Math.cos(start), cy + r * Math.sin(start)]
      const [x2, y2] = [cx + r * Math.cos(end), cy + r * Math.sin(end)]
      const d = `M${num(cx)} ${num(cy)} L${num(x1)} ${num(y1)} A${num(r)} ${num(r)} 0 ${angle > Math.PI ? 1 : 0} 1 ${num(x2)} ${num(y2)} Z`
      svg += el('path', { d, fill: color, stroke: t.background })
    }
    const mid = start + angle / 2
    const lx = cx + (r + 12) * Math.cos(mid)
    const ly = cy + (r + 12) * Math.sin(mid)
    // The percent stays whole; only the name gives way to a narrow room.
    const percent = ` ${slice.percent}%`
    const label = ellipsize(slice.label, Math.max(0, room - textWidth(percent, SMALL)), SMALL) + percent
    svg += textLines(lx, ly - lineHeight(SMALL) / 2, [label], { size: SMALL, fill: t.text, anchor: Math.cos(mid) >= 0 ? 'start' : 'end' })
    start = end
  })
  return { w: width, h: PLOT_HEIGHT, svg }
}

const GANTT_ROW = 28
const GANTT_BAR = 16
const GANTT_GAP = 6
/** Between the names and the bars. */
const GANTT_NAME_GAP = 12
/** [SP_VIS_02_08] Steps of a time axis in seconds: minutes, hours, days. Past the last, a multiple of it. */
const TIME_STEPS: readonly number[] = [60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200, 86400, 172800, 604800, 1209600]
const DAY = 86400

/**
 * [SP_VIS_02_08] The axis of a Gantt: for numbers the shared rule from the least start to the greatest end (0 not
 * forced; where 12 significant digits cannot tell the ends apart — large offsets of a small span — the ends and their
 * middle); for time the smallest step of TIME_STEPS (past 14 days, the least multiple of it) giving at most 6
 * divisions, from the least start rounded down to the step (counted from 00:00) to the greatest end rounded up.
 */
export function ganttScale(data: GanttData): Scale | null {
  const bars = data.rows.flatMap(row => (row?.bar ? [row.bar] : []))
  if (bars.length === 0) return null
  const min = Math.min(...bars.map(b => b.start.at))
  const max = Math.max(...bars.map(b => b.end.at))
  if (data.kind === 'number') {
    const sc = niceScale(min, max, false)
    if (sc.ticks.every((tick, i) => i === 0 || tick > sc.ticks[i - 1]!)) return sc
    const hi = max > min ? max : min + 1
    return { lo: min, hi, step: hi / 2 - min / 2, ticks: [min, min / 2 + hi / 2, hi] }
  }
  const divisions = (s: number): number => Math.ceil(max / s - 1e-9) - Math.floor(min / s + 1e-9)
  const last = TIME_STEPS[TIME_STEPS.length - 1]!
  let step = TIME_STEPS.find(s => divisions(s) <= 6)
  if (step === undefined) {
    let k = Math.max(1, Math.ceil((max - min) / (6 * last)))
    while (divisions(k * last) > 6) k++
    step = k * last
  }
  const lo = Math.floor(min / step + 1e-9) * step
  const hi = Math.max(lo + step, Math.ceil(max / step - 1e-9) * step)
  const n = Math.round((hi - lo) / step)
  return { lo, hi, step, ticks: Array.from({ length: n + 1 }, (_, i) => lo + i * step) }
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n)
}

/**
 * [SP_VIS_02_08] A tick of a time axis. Under a day's step: `HH:MM`, a datetime's midnight `MM-DD` (the day changes
 * there), a clock's end of the day `24:00`. A day or more: `MM-DD`, or `YYYY-MM-DD` when the axis spans two years.
 */
export function timeTick(at: number, sc: Scale, kind: 'clock' | 'datetime'): string {
  if (kind === 'clock') return at >= DAY ? '24:00' : `${pad2(Math.floor(at / 3600))}:${pad2(Math.floor((at % 3600) / 60))}`
  const d = new Date(at * 1000)
  const day = `${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`
  if (sc.step < DAY) return at % DAY === 0 ? day : `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`
  return new Date(sc.lo * 1000).getUTCFullYear() === new Date(sc.hi * 1000).getUTCFullYear() ? day : dateText(at)
}

/** The date `YYYY-MM-DD` of a datetime in seconds. */
function dateText(at: number): string {
  const d = new Date(at * 1000)
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`
}

/**
 * [SP_VIS_02_08] Gantt (C_VIS_DEC_15): rows top down in description order, 28 high; the names on the left (the longest
 * + 12, at most W/3, a longer one cut with `…`), the bars on the right to the edge − 24, under a time axis whose tick
 * lines cross every row. A bar is 16 high in the first colour of the palette; a zero duration is a mark 2 wide. The
 * duration labels the bar on its right, else on its left, else inside it, else nowhere. A row without a bar shows its name muted. No
 * bar out of written rows — the `empty` frame (an empty list is the validator's).
 */
const drawGantt: Drawer = (node, width, ctx) => {
  const t = ctx.theme
  const data = ganttData(listOf(node.args.rows))
  const sc = ganttScale(data)
  if (!sc || data.kind === null) {
    if (listOf(node.args.rows).length > 0) ctx.report(node, 'empty', 'warning', '/rows', 'Gantt has no row with a bar to draw')
    return noticeBlock('empty', width, t)
  }
  const kind = data.kind
  const unit = optText(node.args.unit)
  const names = data.rows.map(row => row?.name ?? '')
  const labelW = Math.min(width / 3, nameRoom(names))
  const x0 = labelW
  const areaW = Math.max(1, width - x0 - AXIS_RIGHT)
  let svg = ''
  let y = 0
  if (kind === 'number' && unit) {
    svg += textLines(x0, y, [ellipsize(unit, areaW, SMALL)], { size: SMALL, fill: t.muted })
    y += lineHeight(SMALL) + 4
  }
  const ticks = sc.ticks.map(tick => (kind === 'number' ? tickText(tick, sc.step) : timeTick(tick, sc, kind)))
  if (kind === 'datetime' && sc.step < DAY) {
    svg += textLines(x0, y, [dateText(sc.lo)], { size: SMALL, fill: t.muted })
    y += lineHeight(SMALL) + 2
  }
  // Halves keep the difference finite for numbers near the double range.
  const xOf = (v: number): number => x0 + ((v / 2 - sc.lo / 2) / (sc.hi / 2 - sc.lo / 2)) * areaW
  sc.ticks.forEach((tick, i) => {
    svg += textLines(xOf(tick), y, [ticks[i]!], { size: SMALL, fill: t.muted, anchor: 'middle' })
  })
  y += lineHeight(SMALL) + 4
  const top = y
  const bottom = top + data.rows.length * GANTT_ROW
  for (const tick of sc.ticks) svg += el('line', { x1: xOf(tick), y1: top - 2, x2: xOf(tick), y2: bottom, stroke: t.border })
  const color = paletteColor(t, 0)
  data.rows.forEach((row, i) => {
    if (row === null) return
    const ry = top + i * GANTT_ROW
    const name = ellipsize(row.name, labelW - GANTT_NAME_GAP, SMALL)
    svg += textLines(0, ry + (GANTT_ROW - lineHeight(SMALL)) / 2, [name], { size: SMALL, fill: row.bar ? t.text : t.muted })
    if (!row.bar) return
    const bx = xOf(row.bar.start.at)
    const bw = Math.max(2, xOf(row.bar.end.at) - bx)
    const by = ry + (GANTT_ROW - GANTT_BAR) / 2
    svg += el('rect', { x: bx, y: by, width: bw, height: GANTT_BAR, rx: bw > 6 ? 3 : 0, fill: color })
    const label = durationText(row.bar, kind === 'number' ? unit : null)
    const lw = textWidth(label, SMALL)
    const ly = ry + (GANTT_ROW - lineHeight(SMALL)) / 2
    if (bx + bw + GANTT_GAP + lw <= x0 + areaW) svg += textLines(bx + bw + GANTT_GAP, ly, [label], { size: SMALL, fill: t.muted })
    // A row holds one bar: left of it is free down to the names (live run of phase 15: the last rows lost their labels).
    else if (bx - GANTT_GAP - lw >= x0) svg += textLines(bx - GANTT_GAP, ly, [label], { size: SMALL, fill: t.muted, anchor: 'end' })
    else if (lw + 2 * GANTT_GAP <= bw) svg += textLines(bx + bw - GANTT_GAP, ly, [label], { size: SMALL, fill: t.background, anchor: 'end' })
  })
  return { w: Math.max(width, x0 + areaW + AXIS_RIGHT), h: bottom + 4, svg }
}

/** Drawers of the charts. */
export const CHART_DRAWERS: Readonly<Record<string, Drawer>> = {
  BarChart: drawBarChart,
  LineChart: drawLineChart,
  PieChart: drawPieChart,
  Gantt: drawGantt,
}

/** The need of a chart that asks for `x`, at least `least`. */
function chartNeed(x: number, least: number): Need {
  return { min: CHART_MIN, want: clamp(roomy(x), least, CONTENT_MAX) }
}

/** [SP_VIS_01_15] A chart with axes: each label straight under its group, a bar of at least BAR_MIN. */
const axesNeed = (bars: boolean): Needer => node => {
  const data = chartOf(node)
  const values = drawnValues(data)
  if (values.length === 0) return NOTICE_NEED
  const band = Math.max(widestSmall(data.labels) + 8, BAND_MIN, bars ? BAR_MIN * data.series.length : 0)
  return chartNeed(valueAxis(values).x0 + AXIS_RIGHT + data.labels.length * band, CHART_WIDTH)
}

/** [SP_VIS_01_15] A pie with its widest label whole on either side. */
const pieNeed: Needer = node => {
  const { slices } = pieOf(node)
  if (slices.length === 0) return NOTICE_NEED
  return chartNeed(2 * (PIE_RADIUS + PIE_LABEL + widestSmall(slices.map(s => `${s.label} ${s.percent}%`))), PIE_WANT)
}

/** [SP_VIS_01_15] A Gantt with its names whole (at most a third of the width) and room for the bars. */
const ganttNeed: Needer = node => {
  const data = ganttData(listOf(node.args.rows))
  if (!ganttScale(data)) return NOTICE_NEED
  const names = nameRoom(data.rows.map(row => row?.name ?? ''))
  return chartNeed(Math.max(names + GANTT_AREA + AXIS_RIGHT, 3 * names), CHART_WIDTH)
}

/** [SP_VIS_01_15] Needs of the charts. */
export const CHART_NEEDS: Readonly<Record<string, Needer>> = {
  BarChart: axesNeed(true),
  LineChart: axesNeed(false),
  PieChart: pieNeed,
  Gantt: ganttNeed,
}
