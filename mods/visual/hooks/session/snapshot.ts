// [PL_SESS_P7] [SP_SESS_01_10] [SP_SESS_02_12] [SP_SESS_02_08] The session snapshot as data: the sections of the
// layout in force drawn for the page's mode (svg, a control the page draws, a script, an error), the budget of each
// section, the body of `page/session.json` and its key without the moment, the budget and unavailability warnings
// of the keeper's answers, the newest hot object of the strip and the text plan of `layout`. Pure: reading the
// files, the timer and the write are session/render.ts.

import { MAX_REPORTED } from '../constants'
import type { VisError } from '../errors'
import type { TreeNode } from '../notation/validate'
import { PAGE_PARTS } from '../notation/vocab'
import type { BudgetEntry } from './budget'
import { mapKind } from '../draw/session'
import {
  GRID_MAX, GRID_MIN, GRID_STEP, MAP_INFO_REM, MAP_STACK_REM, NARROW_FIT, NARROW_SHARES, PAGE_WIDTH, PHONE_REM, PRESENTATION_WIDTH,
  REM_UNITS, SECTION_GAP, STAGE_BAND_MAX, STAGE_LIST_MAX,
} from './constants'
import { renderSection, SECTION_FAILED, sectionWidths, type SessionDraw } from './expand'
import type { Labels } from './labels'
import { type ActiveLayout, type LayoutSection, pagePartsOf, scriptsOf, sectionBroken } from './layout'
import type { Mode, PageSize, SessionState, Time } from './types'
import type { ViewData } from './viewdata'

/** [SP_SESS_01_10] A page control a section holds, drawn by the page itself (SP_SESS_DEC_08). */
export type SnapControl = 'offers' | 'requests'

/** [SP_SESS_01_10] One section of the snapshot. */
export type SnapSection = {
  name: string
  title: string | null
  /** The share of the row's width: in a column of several sections, the largest weight of its shown sections. */
  weight: number
  /** [SP_SESS_DEC_40] The row's column the section stands in, from 0; the sections of one column follow each other, top to bottom. */
  column: number
  /** [SP_SESS_DEC_40] `Section.height`: the body's fixed height in grid units (shown at the page's scale, SP_SESS_DEC_41), its content scrolls; null: as tall as its content. */
  height: number | null
  kind: 'svg' | 'control' | 'script' | 'error'
  svg: string | null
  /** [SP_SESS_DEC_24] The same section drawn at the steps of the narrow ladder that fit it, widest first, for a narrow window. */
  narrows: { width: number; svg: string }[]
  alt: string
  /** The controls the page draws in this section, in body order (the default `ask` holds one). */
  controls: SnapControl[]
  script: { name: string; text: string; height: number } | null
  error: string | null
  warnings: string[]
}

/**
 * [SP_SESS_01_10] [SP_SESS_02_33] The project map of the page's own tab: drawn by the mod outside the layout, at the
 * width of the main panel; the info panel beside it is the page's.
 */
export type MapTab = {
  /** `ObjectMap()` with its default arguments drawn at `width`; null when it failed. */
  svg: string | null
  /** The main panel's width in grid units: the grid less the info panel and one gap; the grid with the panels stacked. */
  width: number
  /** [SP_SESS_DEC_24] The map drawn at the steps of the narrow ladder that fit it, widest first. */
  narrows: { width: number; svg: string }[]
  alt: string
  /** The info panel's width in rem (MAP_INFO_REM). */
  info: number
  /** A tab narrower than this, in rem (MAP_STACK_REM), stands the info panel under the map. */
  stack: number
  /** `the map failed: <reason>` when the drawing failed. */
  error: string | null
}

/** [SP_SESS_01_10] SessionSnapshot without its `seq`. */
export type SessionSnapshot = {
  at: Time
  mode: Mode
  level: SessionState['view']['level']
  lang: ActiveLayout['page']['lang']
  /** The width of the page grid of the mode, in the units the sections are drawn in. */
  width: number
  /** [SP_SESS_DEC_41] The grid units of the mode the page shows in 1 rem: its scale for the base widths and the heights. */
  remUnits: number
  /** [SP_SESS_DEC_24] NARROW_FIT: the smallest scale the page shows a drawing at while the section has a narrower one. */
  narrowFit: number
  accent: string
  density: string
  labels: Record<string, string>
  layout: { source: 'default' | 'project'; rev: number; error: string | null }
  rows: { sections: SnapSection[] }[]
  /** [SP_SESS_02_33] The map of the page's «Project map» tab. */
  mapTab: MapTab
  data: ViewData
  requests: ViewData['requests']
  strip: string
}

/** The page parts as controls. */
const CONTROL: Readonly<Record<string, SnapControl>> = { Offers: 'offers', RequestBox: 'requests' }

/** [SP_SESS_02_12] What one drawing of the page gave: its rows and each drawn section's budget entries. */
export type DrawnPage = { rows: SessionSnapshot['rows']; budget: Map<string, BudgetEntry[]> }

/**
 * [SP_SESS_02_12] [SP_SESS_DEC_41] The width of the page grid in `mode`. From the page's size: the working width on which
 * REM_UNITS units stand in 1 rem of the page, by GRID_STEP within GRID_MIN–GRID_MAX; without one, PAGE_WIDTH.
 * Presentation draws narrower sections the page stretches: PRESENTATION_WIDTH / PAGE_WIDTH of the working width.
 */
export function gridWidth(mode: Mode, size?: PageSize): number {
  const working = size === undefined
    ? PAGE_WIDTH
    : Math.min(GRID_MAX, Math.max(GRID_MIN, GRID_STEP * Math.round(size.width * REM_UNITS / size.rem / GRID_STEP)))
  return mode === 'presentation' ? Math.round(working * PRESENTATION_WIDTH / PAGE_WIDTH) : working
}

/** [SP_SESS_01_10] [SP_SESS_DEC_41] The grid units of `mode` the page shows in 1 rem: presentation's type is larger. */
export function remUnits(mode: Mode): number {
  return mode === 'presentation' ? REM_UNITS * PRESENTATION_WIDTH / PAGE_WIDTH : REM_UNITS
}

/**
 * [SP_SESS_DEC_24] The widths a section `width` wide is drawn at once more on a grid `grid` wide: steps of the ladder (the grid by
 * NARROW_SHARES, widest first). A middle step only fills a box better, so it is taken when it is no wider than
 * NARROW_FIT of the width before it (the page shows a drawing down to that scale). The narrowest step sets the least
 * scale of the section in a narrow window, so it is taken whenever it is narrower than the width before it.
 */
export function narrowWidths(width: number, grid: number): number[] {
  const taken: number[] = []
  let before = width
  NARROW_SHARES.forEach((share, i) => {
    const step = Math.round(grid * share)
    const narrowest = i === NARROW_SHARES.length - 1
    if (narrowest ? step >= before : step > before * NARROW_FIT) return
    taken.push(step)
    before = step
  })
  return taken
}

/**
 * [SP_SESS_DEC_24] [SP_SESS_02_41] Every width a section is drawn at once more: the ladder, then the phone's width when
 * it is narrower than the ladder's last step.
 */
export function ladderWidths(width: number, grid: number, mode: Mode): number[] {
  const steps = narrowWidths(width, grid)
  const phone = Math.round(PHONE_REM * remUnits(mode))
  return phone < (steps[steps.length - 1] ?? width) ? [...steps, phone] : steps
}

/** True when a section of `show` is visible in `mode`. */
export function visibleIn(section: LayoutSection, mode: Mode): boolean {
  return section.show === 'both' || section.show === mode
}

/** A section's error text as the page shows it: `unavailable: <reason>` for a broken section of a loaded layout. */
function unavailableText(section: LayoutSection): string {
  const error = section.problems.find(p => p.severity === 'error')
  return `unavailable: ${error ? `${error.code} — ${error.message}` : 'the section has an error'}`
}

/**
 * [SP_SESS_02_12] Draws the sections of the layout in force visible in `mode`, row by row at the widths of their
 * columns: a page part (Offers, RequestBox) makes the section a control, a Script a script (its text from the layout's
 * scripts), other components beside a page part are not drawn (a section warning); a broken section of a loaded
 * layout is an error «unavailable»; the rest is RenderSection. Presentation leaves out sections in error.
 * [SP_SESS_DEC_40] A column's weight is the largest of its shown sections; a column with none shown takes no width.
 * [SP_SESS_DEC_41] `grid` is the width of the page grid of `mode` (gridWidth of the page's size).
 */
export function drawPage(layout: ActiveLayout, view: SessionDraw, mode: Mode, grid: number = gridWidth(mode)): DrawnPage {
  const byName = new Map(layout.checked.sections.map(s => [s.name, s] as const))
  const scripts = new Map(scriptsOf(layout.checked).map(r => [r.section, r] as const))
  const budget = new Map<string, BudgetEntry[]>()
  const rows: SessionSnapshot['rows'] = []
  for (const columns of layout.checked.rows) {
    let shown = columns
      .map(names => names.map(n => byName.get(n)).filter((s): s is LayoutSection => s !== undefined && visibleIn(s, mode)))
      .filter(column => column.length > 0)
    const drawRow = (): SnapSection[] => {
      const weights = shown.map(column => Math.max(...column.map(s => s.weight)))
      const widths = sectionWidths(weights, grid)
      return shown.flatMap((column, i) => column.map(section => ({
        ...drawOne(layout, section, view, widths[i]!, ladderWidths(widths[i]!, grid, mode), scripts.get(section.name), budget),
        weight: weights[i]!, column: i,
      })))
    }
    let sections = drawRow()
    // Presentation leaves out sections in error; the rest are drawn again at the widths of the row without them.
    if (mode === 'presentation' && sections.some(s => s.kind === 'error')) {
      const failed = new Set(sections.filter(s => s.kind === 'error').map(s => s.name))
      shown = shown.map(column => column.filter(s => !failed.has(s.name))).filter(column => column.length > 0)
      for (const column of shown) for (const section of column) budget.delete(section.name)
      sections = drawRow().filter(s => s.kind !== 'error')
    }
    if (sections.length > 0) rows.push({ sections })
  }
  return { rows, budget }
}

function drawOne(layout: ActiveLayout, section: LayoutSection, view: SessionDraw, width: number, narrow: readonly number[], script: ReturnType<typeof scriptsOf>[number] | undefined, budget: Map<string, BudgetEntry[]>): SnapSection {
  const base: SnapSection = {
    name: section.name, title: section.title, weight: section.weight, column: 0, height: section.height,
    kind: 'error', svg: null, narrows: [], alt: '', controls: [], script: null, error: null,
    warnings: section.problems.filter(p => p.severity === 'warning').map(p => p.message),
  }
  const off = layout.unavailable.get(section.name)
  if (off) return { ...base, error: `unavailable: ${off.code} — ${off.message}` }
  if (sectionBroken(section) || !section.tree) return { ...base, error: unavailableText(section) }
  const body = section.tree.args.body as TreeNode
  const { parts, other } = pagePartsOf(section, PAGE_PARTS)
  if (parts.length > 0) {
    const warnings = other.length > 0 ? [...base.warnings, `not drawn beside the page's own parts: ${[...new Set(other)].join(', ')}`] : base.warnings
    if (script && parts.some(p => p.component === 'Script')) {
      const text = layout.scripts.get(script.name)
      if (text === undefined) return { ...base, error: `unavailable: SCRIPT_MISSING — ${script.name}.js` }
      return { ...base, kind: 'script', alt: `script ${script.name}`, script: { name: script.name, text, height: script.height }, warnings }
    }
    const controls = parts.map(p => CONTROL[p.component]).filter((c): c is SnapControl => c !== undefined)
    return { ...base, kind: 'control', alt: controls.join(', '), controls, warnings }
  }
  const drawing = renderSection(section.name, body, view, width)
  if (drawing.kind === 'error') return { ...base, error: drawing.error }
  budget.set(section.name, drawing.budget)
  // [SP_SESS_DEC_24] The section drawn once more at each narrow width: in a narrow window the page shows one of them
  // instead of shrinking the wide drawing. The budget and the alternative are the wide drawing's; a step whose drawing
  // failed is left out.
  const narrows = narrowDrawings(section.name, body, view, narrow)
  return {
    ...base, kind: 'svg', svg: drawing.svg, narrows, alt: drawing.alt,
    warnings: [...base.warnings, ...drawing.problems.filter(p => p.severity === 'warning' && p.code !== 'over-budget').map(p => p.message)],
  }
}

/** [SP_SESS_02_33] The map tab's own body: `ObjectMap` with its default arguments (scope session, view auto). */
const MAP_TAB_NODE: TreeNode = { component: 'ObjectMap', args: {}, statement: 'map', path: 'map' }

/** [SP_SESS_02_33] The head of the map tab's error. */
const MAP_FAILED = 'the map failed: '

/**
 * [SP_SESS_02_33] [SP_SESS_DEC_42] The map of the page's own tab, drawn outside the layout and independent of it: the
 * main panel takes the grid less the info panel (MAP_INFO_REM at the mode's scale) and one gap, the narrow ladder is
 * the sections' one. A page size narrower than MAP_STACK_REM stacks the panels: the map takes the whole grid. It counts
 * no budget (the person chose the tab); a failed drawing is the tab's error, never the page's.
 */
export function drawMapTab(view: SessionDraw, mode: Mode, grid: number, size?: PageSize): MapTab {
  const stacked = size !== undefined && size.width / size.rem < MAP_STACK_REM
  const width = stacked ? grid : grid - Math.round(MAP_INFO_REM * remUnits(mode)) - SECTION_GAP
  const base: MapTab = { svg: null, width, narrows: [], alt: '', info: MAP_INFO_REM, stack: MAP_STACK_REM, error: null }
  const drawing = renderSection(MAP_TAB_NODE.statement, MAP_TAB_NODE, view, width)
  if (drawing.kind === 'error') {
    const reason = drawing.error.startsWith(SECTION_FAILED) ? drawing.error.slice(SECTION_FAILED.length) : drawing.error
    return { ...base, error: `${MAP_FAILED}${reason}` }
  }
  const narrows = narrowDrawings(MAP_TAB_NODE.statement, MAP_TAB_NODE, view, ladderWidths(width, grid, mode))
  return { ...base, svg: drawing.svg, narrows, alt: drawing.alt }
}

/** [SP_SESS_DEC_24] A body drawn once more at each narrow width of the ladder; a step whose drawing failed is left out. */
function narrowDrawings(name: string, body: TreeNode, view: SessionDraw, steps: readonly number[]): { width: number; svg: string }[] {
  const narrows: { width: number; svg: string }[] = []
  for (const step of steps) {
    const again = renderSection(name, body, view, step)
    if (again.kind === 'svg') narrows.push({ width: step, svg: again.svg })
  }
  return narrows
}

/**
 * [SP_SESS_02_12] The counts of a section over its budget, as the warning names them (the words of `over-budget` in
 * `show`, SP_VIS_02_05), or null within it.
 */
export function overText(entries: readonly BudgetEntry[]): string | null {
  const over = entries.filter(e => e.over)
  if (over.length === 0) return null
  return over.map(e => `${e.limits.join(' and ')} read well; this ${e.component} has ${e.counts.join(' and ')}`).join('; ')
}

/** [SP_SESS_02_12] The sections over their budget in a drawing: section → its warning (budgetWarning). */
export function budgetOver(budget: ReadonlyMap<string, readonly BudgetEntry[]>): Map<string, string> {
  const out = new Map<string, string>()
  for (const [section, entries] of budget) {
    const counts = overText(entries)
    if (counts !== null) out.set(section, budgetWarning(section, counts, entries))
  }
  return out
}

/** [SP_SESS_02_12] The warning of a section over its budget; a map gets the hint of a section for the current stage. */
export function budgetWarning(section: string, counts: string, entries: readonly BudgetEntry[]): string {
  const map = entries.some(e => e.over && e.component === 'ObjectMap')
  return `${section}: over-budget — ${counts}; split it into an overview and a detail section${map ? '; add an ObjectMap(null, "stage", "graph") section for the current stage, or leave the map\'s view auto' : ''}`
}

/**
 * [SP_SESS_02_07] [SP_SESS_02_12] The warnings a keeper's answer carries and the view's marks after them: each section
 * unavailable on load not yet in `sectionWarned`, and each section over its budget not yet in `budgetWarned` (one
 * warning per crossing); a section drawn at the last drawing and back within its budget leaves `budgetWarned` (one not
 * drawn then — another mode's, or none drawn since the load — stays). Changes `view` in place; returns the warning texts.
 */
export function pendingWarnings(view: SessionState['view'], layout: ActiveLayout | null, over: ReadonlyMap<string, string>, drawn: ReadonlySet<string>): string[] {
  // `over`: section → its warning, as budgetOver gives it; `drawn`: the sections whose budget the last drawing counted.
  const out: string[] = []
  if (layout) {
    for (const [section, { code }] of layout.unavailable) {
      if (view.sectionWarned.includes(section)) continue
      out.push(`${section}: unavailable — ${code}`)
      view.sectionWarned.push(section)
    }
  }
  view.budgetWarned = view.budgetWarned.filter(section => !drawn.has(section) || over.has(section))
  for (const [section, warning] of over) {
    if (view.budgetWarned.includes(section)) continue
    out.push(warning)
    view.budgetWarned.push(section)
  }
  return out
}

/**
 * [SP_SESS_01_16] The newest hot object for the strip: the latest focus mark of the measurement whose object the
 * view data shows as `hot`; without one, the first hot object (a folder «from events»); null when none is hot.
 */
export function newestHot(s: SessionState, data: ViewData): string | null {
  const hot = new Map(data.map.objects.filter(o => o.state === 'hot').map(o => [o.id, o.name] as const))
  if (hot.size === 0) return null
  const recent = s.measure.recent
  for (let i = recent.length - 1; i >= 0; i--) {
    const id = recent[i]!.objectId
    if (id !== null && hot.has(id)) return hot.get(id)!
  }
  return hot.values().next().value ?? null
}

/** [SP_SESS_01_10] The labels of the page chrome and controls in the page's language. */
export function snapshotLabels(labels: Labels): Record<string, string> {
  return { ...labels.chrome, ...labels.controls, ...labels.page }
}

/** [SP_SESS_01_10] The key of a snapshot body: everything but its moment, so a snapshot that only moved in time is not written. */
export function snapshotKey(body: SessionSnapshot): string {
  return JSON.stringify({ ...body, at: 0 })
}

/** The counts of the text plan for a component, from the data. */
function countsOf(component: string, args: TreeNode['args'], view: SessionDraw): string | null {
  const data = view.data
  switch (component) {
    case 'StageBand': return `${data.stages.length} stages, collapsed: ${data.stages.length > STAGE_BAND_MAX ? 'yes' : 'no'}`
    case 'StageList': return `${data.stages.length} stages, collapsed: ${data.stages.length > STAGE_LIST_MAX ? 'yes' : 'no'}`
    case 'AgentTree': return `${data.agents.length} agents`
    case 'ObjectMap': {
      const ids = args.scope === 'stage' ? view.stageObjects : new Set(data.map.objects.map(o => o.id))
      const links = data.map.links.filter(l => ids.has(l.from) && ids.has(l.to)).length
      return `${args.scope === 'stage' ? ids.size : data.map.objects.length} objects, ${links} links, view ${mapKind({ args }, view)}`
    }
    case 'NoteFeed': return `${data.notes.length} notes`
    default: return null
  }
}

/** A body in the text plan: its component with the counts of its data; a Row or a Column with its children in brackets. */
function planOf(node: TreeNode, view: SessionDraw): string {
  const children = node.component === 'Row' || node.component === 'Column' ? node.args.children : null
  if (Array.isArray(children)) {
    const inner = children.filter((c): c is TreeNode => typeof c === 'object' && c !== null && !Array.isArray(c) && 'component' in c)
    return `${node.component}(${inner.map(c => planOf(c, view)).join(', ')})`
  }
  const counts = countsOf(node.component, node.args, view)
  return `${node.component}${counts === null ? '' : ` — ${counts}`}`
}

/**
 * [SP_SESS_02_08] The text plan of a layout: its head (source, rev, language, mode), a line per row of the grid with
 * its sections ` · ` (name, visibility with the height when it has one, the body's component and the counts of its
 * data), the sections of one column ` / ` in `[` `]` (SP_SESS_DEC_40), and the strip's fields.
 */
export function textPlan(layout: ActiveLayout, view: SessionDraw, mode: Mode): string {
  const head = layout.source === 'project'
    ? `layout: project .session-view/layout.vis rev ${layout.rev} · lang ${layout.page.lang} · mode ${mode}`
    : `layout: default · lang ${layout.page.lang} · mode ${mode}`
  const byName = new Map(layout.checked.sections.map(s => [s.name, s] as const))
  const part = (name: string): string => {
    const section = byName.get(name)
    const body = section?.tree?.args.body as TreeNode | undefined
    const height = section?.height != null ? ` · height ${section.height}` : ''
    return `${name} [${section?.show ?? 'both'}${height}] ${body && typeof body === 'object' && !Array.isArray(body) ? planOf(body, view) : '?'}`
  }
  const lines = layout.checked.rows.map((columns, i) => {
    const parts = columns.map(names => (names.length === 1 ? part(names[0]!) : `[${names.map(part).join(' / ')}]`))
    return `${i + 1} | ${parts.join(' · ')}`
  })
  return [head, ...lines, `strip: ${layout.page.strip.join(' · ')}`].join('\n')
}

/** [SP_SESS_02_08] The error lines of a refused layout: `<section>/<path>: <code> — <message>` and `hint: <hint>`, at most MAX_REPORTED errors. */
export function errorLines(errors: readonly { section: string | null; problem: VisError }[]): string[] {
  const lines: string[] = []
  for (const { section, problem } of errors.slice(0, MAX_REPORTED)) {
    const where = `${section ?? problem.statement ?? 'layout'}${problem.path ?? ''}`
    lines.push(`${where}: ${problem.code} — ${problem.message}`)
    if (problem.hint !== null) lines.push(`hint: ${problem.hint}`)
  }
  if (errors.length > MAX_REPORTED) lines.push(`… ${errors.length - MAX_REPORTED} more`)
  return lines
}
