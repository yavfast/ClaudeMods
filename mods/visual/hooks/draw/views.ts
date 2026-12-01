// [SP_VIS_02_20] Alternative representations of a chart (C_VIS_DEC_16, SP_VIS_DEC_16): the kinds the agent lists in
// `views`, whether the data fits each (as the drawing reads it: `chartOf`, `pieOf`, `ganttData`), the kinds a
// visualization offers, and the tree with the person's choice in place. Pure; the record, the text alternative and
// the data view keep the agent's tree.

import { viewKindOf, type ViewKind } from '../constants'
import { durationText, durationValues, ganttData } from '../notation/time'
import type { TreeNode, Value } from '../notation/validate'
import { takesViews, VOCAB_V1 } from '../notation/vocab'
import { chartOf } from './charts'
import type { DrawCtx } from './draw'
import { isInfinite, isNode, listOf, nodesOf, numberOf, optText, textOf } from './nodes'
import { num } from './svg'

/** [SP_VIS_02_20] The component each representation is. */
const COMPONENT_OF: Readonly<Record<ViewKind, string>> = { bar: 'BarChart', line: 'LineChart', pie: 'PieChart', table: 'Table' }

/** [SP_VIS_02_20] The charts that carry `views`: from the vocabulary, the one source (rule STRUCT-01). */
const CHARTS: ReadonlySet<string> = new Set(VOCAB_V1.components.filter(takesViews).map(spec => spec.name))

/** The kinds a chart lists, each once, in the order of their first mention, with that position in `views`. */
function listed(chart: TreeNode): { kind: ViewKind; at: number }[] {
  const out: { kind: ViewKind; at: number }[] = []
  const seen = new Set<ViewKind>()
  listOf(chart.args.views).forEach((v, at) => {
    const kind = viewKindOf(v)
    if (kind && !seen.has(kind)) {
      seen.add(kind)
      out.push({ kind, at })
    }
  })
  return out
}

/** The labels of a chart and its series as drawn (a PieChart is one series of its values). */
function seriesData(chart: TreeNode): { labels: string[]; series: (number | null)[][] } {
  if (chart.component === 'PieChart') {
    const labels = listOf(chart.args.labels).map(textOf)
    const raw = listOf(chart.args.values)
    return { labels, series: [labels.map((_, k) => (isInfinite(raw[k]) ? null : numberOf(raw[k])))] }
  }
  const data = chartOf(chart)
  return { labels: data.labels, series: data.series.map(s => s.values) }
}

/**
 * [SP_VIS_02_20] Whether the data of a chart fits a kind: null, or the reason of `view-unfit` — the first check of
 * the column «fits» of the table that does not hold.
 */
export function fitOf(chart: TreeNode, kind: ViewKind): string | null {
  const nothing = 'there is nothing to draw'
  if (chart.component === 'Gantt') {
    const data = ganttData(listOf(chart.args.rows))
    if (kind === 'bar') return data.rows.some(row => row?.bar) ? null : nothing
    if (kind === 'table') return data.rows.some(row => row !== null) ? null : nothing
    return nothing
  }
  const { labels, series } = seriesData(chart)
  const values = series.flat().filter((v): v is number => v !== null)
  switch (kind) {
    case 'bar':
      return values.length > 0 ? null : nothing
    case 'line':
      if (values.length === 0) return nothing
      return labels.length >= 2 ? null : 'it needs 2 labels or more'
    case 'pie':
      if (series.length !== 1) return 'it needs one series'
      return values.every(v => v >= 0) && values.some(v => v > 0) ? null : 'it needs values of 0 or more, one of them above 0'
    case 'table':
      return labels.length > 0 ? null : nothing
  }
}

/** [SP_VIS_02_20] The representations a chart offers: the kinds of its `views` that fit, in their order, each once. */
export function offeredOf(chart: TreeNode): ViewKind[] {
  return listed(chart).filter(({ kind }) => fitOf(chart, kind) === null).map(({ kind }) => kind)
}

/**
 * [SP_VIS_02_20] The representations of a visualization: those of every chart of the tree, depth first in the
 * order of the description, each kind once in the order of its first mention. Empty — no switcher.
 */
export function offeredViews(tree: TreeNode): ViewKind[] {
  const out: ViewKind[] = []
  const visit = (value: Value | undefined): void => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item)
      return
    }
    if (!isNode(value)) return
    if (CHARTS.has(value.component)) {
      for (const kind of offeredOf(value)) if (!out.includes(kind)) out.push(kind)
      return
    }
    for (const arg of Object.values(value.args)) visit(arg)
  }
  visit(tree)
  return out
}

/**
 * [SP_VIS_02_20] The tree with a representation in place: each chart that offers `rep` becomes that kind with its
 * data converted; the rest of the tree is as it was. `null`, or a kind the visualization does not offer — the tree.
 */
export function withRep(tree: TreeNode, rep: ViewKind | null): TreeNode {
  if (rep === null || !offeredViews(tree).includes(rep)) return tree
  const visit = (value: Value): Value => {
    if (Array.isArray(value)) return value.map(visit)
    if (!isNode(value)) return value
    if (CHARTS.has(value.component)) return offeredOf(value).includes(rep) ? convert(value, rep) : value
    const args: Record<string, Value> = {}
    for (const [name, arg] of Object.entries(value.args)) args[name] = visit(arg)
    return { ...value, args }
  }
  return visit(tree) as TreeNode
}

/** A node of the converted tree: the chart's statement and path, so its problems and keys stay the chart's. */
function nodeLike(chart: TreeNode, component: string, args: Record<string, Value>): TreeNode {
  return { component, args, statement: chart.statement, path: chart.path }
}

function seriesNode(chart: TreeNode, name: string, values: (number | null)[]): TreeNode {
  return { component: 'Series', args: { name, values }, statement: chart.statement, path: `${chart.path === '/' ? '' : chart.path}/series/0` }
}

/** [SP_VIS_02_20] One chart converted to a kind, by the table of conversions. */
function convert(chart: TreeNode, kind: ViewKind): TreeNode {
  if (chart.component === 'Gantt') {
    if (kind === 'table') {
      const table = ganttTable(chart)
      return nodeLike(chart, 'Table', { columns: table.columns, rows: table.rows })
    }
    const data = ganttData(listOf(chart.args.rows))
    const d = durationValues(data, optText(chart.args.unit))
    const labels = data.rows.map(row => row?.name ?? '')
    const args: Record<string, Value> = { labels, series: [seriesNode(chart, 'duration', d.values)] }
    if (d.unit !== null) args.unit = d.unit
    return nodeLike(chart, COMPONENT_OF[kind], args)
  }
  const unit = optText(chart.args.unit)
  if (chart.component === 'PieChart') {
    const { labels, series } = seriesData(chart)
    const values = series[0]!
    if (kind === 'table') {
      const sum = values.reduce<number>((a, v) => (v !== null && v > 0 ? a + v : a), 0)
      const rows = labels.map((label, k) => {
        const v = values[k] ?? null
        return [label, v, v !== null && v > 0 && sum > 0 ? `${num((v / sum) * 100)}%` : null]
      })
      return nodeLike(chart, 'Table', { columns: ['', 'value', 'percent'], rows })
    }
    return nodeLike(chart, COMPONENT_OF[kind], { labels, series: [seriesNode(chart, '', values)] })
  }
  // BarChart, LineChart.
  if (kind === 'table') {
    const data = chartOf(chart)
    const suffix = unit ? ` (${unit})` : ''
    const columns = ['', ...data.series.map(s => `${s.name === '' ? 'value' : s.name}${suffix}`)]
    const rows = data.labels.map((label, k) => [label, ...data.series.map(s => s.values[k] ?? null)])
    return nodeLike(chart, 'Table', { columns, rows })
  }
  if (kind === 'pie') {
    const only = nodesOf(chart.args.series)[0]
    return nodeLike(chart, 'PieChart', { labels: chart.args.labels ?? [], values: only ? only.args.values ?? [] : [] })
  }
  const args: Record<string, Value> = { labels: chart.args.labels ?? [], series: chart.args.series ?? [] }
  if (unit !== null) args.unit = unit
  return nodeLike(chart, COMPONENT_OF[kind], args)
}

/**
 * [SP_VIS_02_10] [SP_VIS_02_20] The table of a Gantt — its text alternative and its representation `table`:
 * ` | start | end | duration`, the name, the start and end as written, the duration as the drawing labels it
 * (empty for a row without a bar); an explicit `null` row stays `null`.
 */
export function ganttTable(chart: TreeNode): { columns: string[]; rows: (string[] | null)[] } {
  const data = ganttData(listOf(chart.args.rows))
  const unit = optText(chart.args.unit)
  return {
    columns: ['', 'start', 'end', 'duration'],
    rows: data.rows.map(row => (row === null ? null : [row.name, row.startText, row.endText, row.bar ? durationText(row.bar, unit) : ''])),
  }
}

/**
 * [SP_VIS_02_20] `view-unfit` of a chart: one warning per listed kind that does not fit, at its first position in
 * `views`. The section of the session layout takes no `views` and reports none (`ctx.view`).
 */
export function reportUnfit(node: TreeNode, ctx: DrawCtx): void {
  if (ctx.view !== undefined || !CHARTS.has(node.component)) return
  for (const { kind, at } of listed(node)) {
    const reason = fitOf(node, kind)
    if (reason !== null) ctx.report(node, 'view-unfit', 'warning', `/views/${at}`, `${kind} does not fit this ${node.component}: ${reason}`)
  }
}
