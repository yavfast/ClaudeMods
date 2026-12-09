// [PL_SESS_P5] [PL_SESS_P7] [SP_SESS_02_07] [SP_SESS_01_11] [SP_SESS_02_11] The check of a layout: the program of
// the notation in the mode `layout`, its page structure (structural errors: the layout is broken) and each section
// checked by the vocabulary of the layout with the paths checked by the catalog (section errors: that section is
// unavailable). Also the default layout, the page's own options, the scripts a layout names and the layout in force
// as data (LayoutMemory); reading the files and the transitions of §04_03 are session/render.ts.

import { MAX_EXPANDED_VALUES } from '../constants'
import { clip, type VisError } from '../errors'
import { parse, pathText, TEMPLATE_CALL, type Expr, type Program, type Statement } from '../notation/parse'
import { isPathNode, orphansOf, TEMPLATE_NODE, validateEntry, type TreeNode, type Value } from '../notation/validate'
import { defaultsOf, LAYOUT_VOCAB } from '../notation/vocab'
import { CATALOG_PATHS } from './catalog'
import { LAYOUT_MAX_CHARS, MAX_SCRIPTS, MAX_SECTIONS, SECTION_HEIGHT_MAX, SECTION_HEIGHT_MIN } from './constants'
import type { Lang } from './labels'
import { STRIP_DEFAULT, STRIP_FIELDS, type StripField } from './strip'

/**
 * [SP_SESS_02_11] The default layout, word for word: active while the project has no valid `.session-view/layout.vis`.
 * [C_SESS_DEC_33] No map section: the page shows the project map on its own tab (SP_SESS_02_33); with nothing under
 * it, the agents' block has no height of its own (SP_SESS_DEC_40, the addition of 2026-12-09).
 */
export const DEFAULT_LAYOUT = [
  'root = Page([task, attention, Row([plan, side]), ask])',
  'task = Section("task", TaskHeader())',
  'attention = Section("attention", Offers())',
  'plan = Section("plan", StageList(), null, "both", 3)',
  'side = Section("side", Column([NowLine(), AgentTree(30, false)]), null, "working", 2)',
  'ask = Section("ask", RequestBox(), null, "working")',
].join('\n')

/** [SP_SESS_01_11] [SP_SESS_01_14] The form of a section name and of a script name: `[a-z][a-z0-9-]*`, at most 32. */
export const NAME_FORM = /^[a-z][a-z0-9-]{0,31}$/

/** [SP_SESS_01_11] The weight of a section in its row: from 1 to 4. */
const WEIGHT_MIN = 1
const WEIGHT_MAX = 4

/** [SP_SESS_01_11] Where a section is shown. */
export type SectionShow = 'both' | 'presentation' | 'working'

/** [SP_SESS_02_07] One section of a checked layout. */
export type LayoutSection = {
  name: string
  /** The statement whose text holds the section's call. */
  holder: string
  /** The validated section (`Section` node with its body); null when the validation removed it. */
  tree: TreeNode | null
  /** Its section errors and warnings, by the codes of the notation and of SP_SESS_03_04. */
  problems: VisError[]
  title: string | null
  show: SectionShow
  weight: number
  /** [SP_SESS_01_11] [SP_SESS_DEC_40] The fixed height of the section's body in grid units (its content scrolls; the page shows it at the drawings' scale, SP_SESS_DEC_41); null: as tall as its content. */
  height: number | null
}

/** [SP_SESS_DEC_40] One column of a row: the names of its sections, top to bottom (a section alone is a column of one). */
export type LayoutColumn = string[]

/** [SP_SESS_02_07] A checked layout. */
export type CheckedLayout = {
  /** Structural errors: any one makes the layout broken. */
  structural: VisError[]
  /** Warnings of the whole program (parse, orphans, the page's own arguments). */
  warnings: VisError[]
  /** The page's own arguments as validated (`rows` empty); null with a structural error at the root. */
  page: TreeNode | null
  /** [SP_SESS_DEC_40] The rows of the page: their columns side by side. */
  rows: LayoutColumn[][]
  sections: LayoutSection[]
}

/** True: the section has an error and is unavailable on a layout read at the module's load (§02_07). */
export function sectionBroken(section: LayoutSection): boolean {
  return section.problems.some(p => p.severity === 'error')
}

function layoutError(code: string, severity: 'error' | 'warning', statement: string | null, component: string | null, path: string | null, message: string, hint: string | null): VisError {
  return { source: 'validator', code, severity, statement, component, path, message: clip(message), hint: hint === null ? null : clip(hint) }
}

/** An expression with its references followed: the value and the statement whose text holds it. */
type Held = { expr: Expr; holder: string }

function deref(byName: ReadonlyMap<string, Statement>, expr: Expr, holder: string, walk?: Walk): Held {
  const seen = new Set<string>()
  while (expr.kind === 'ref' && !seen.has(expr.name)) {
    // [PERF-02] A reference followed on the walk of the top level is a read of its budget.
    if (walk) walk.budget.left -= 1
    seen.add(expr.name)
    const target = byName.get(expr.name)
    if (!target) break
    holder = expr.name
    expr = target.value
  }
  return { expr, holder }
}

type Call = Extract<Expr, { kind: 'call' }>

/** The call of `component` the expression is, or null. */
const callOf = (expr: Expr, component: string): Call | null => (expr.kind === 'call' && expr.component === component ? expr : null)

/**
 * [SP_SESS_02_07] Checks a layout source. Structure (item 3): `root` is `Page`; the top level of `rows` holds
 * `Section` and `Row` of `Section` or of `Column` of `Section` only (SP_SESS_DEC_40); names of the form NAME_FORM, unique; `Section` and `Page` nowhere
 * else; at most MAX_SECTIONS sections and MAX_SCRIPTS scripts. Each section is validated by LAYOUT_VOCAB with
 * the catalog's path check (items 1, 2, 4, 5).
 */
export function checkLayout(source: string): CheckedLayout {
  const out: CheckedLayout = { structural: [], warnings: [], page: null, rows: [], sections: [] }
  if (source.length > LAYOUT_MAX_CHARS) {
    out.structural.push(layoutError('LAYOUT_TOO_BIG', 'error', null, null, null,
      `the layout has ${source.length} characters; at most ${LAYOUT_MAX_CHARS}`, null))
    return out
  }
  const program = parse(source, 'layout')
  for (const p of program.problems) (p.severity === 'error' ? out.structural : out.warnings).push(p)
  if (out.structural.length > 0) return out
  const byName = new Map(program.statements.map(s => [s.name, s] as const))
  const root = byName.get('root')
  const page = root ? deref(byName, root.value, 'root') : null
  if (!page || !callOf(page.expr, 'Page')) {
    out.structural.push(layoutError('NOT_A_PAGE', 'error', root ? 'root' : null, null, null,
      root ? 'root is not a Page' : 'no root statement', 'root = Page([Section("name", body), …])'))
    return out
  }
  // [PERF-02] One read budget for the whole layout: the page's arguments and every section draw from it.
  const budget = { left: MAX_EXPANDED_VALUES }
  pageArgs(program, page, out, budget)
  const entries = topSections(byName, page, out, budget)
  if (entries.length > MAX_SECTIONS) {
    out.structural.push(layoutError('TOO_MANY', 'error', page.holder, 'Page', '/rows',
      `more than ${MAX_SECTIONS} sections; at most ${MAX_SECTIONS}`, null))
    // The layout is broken: its sections are not read.
    return out
  }
  // The walk spent the read budget (its TOO_MANY is written): the layout is broken, its sections are not read.
  if (budget.left < 0) return out
  let scripts = 0
  for (const entry of entries) {
    const section = checkSection(program, entry, out, budget)
    if (!section) continue
    out.sections.push(section)
    scripts += section.tree ? countScripts(section) : 0
  }
  if (scripts > MAX_SCRIPTS) {
    out.structural.push(layoutError('TOO_MANY', 'error', page.holder, 'Page', null, `${scripts} scripts; at most ${MAX_SCRIPTS}`, null))
  }
  const orphans = orphansOf(program, 'root')
  if (orphans.length > 0) {
    out.warnings.push(layoutError('orphan', 'warning', null, null, null, `not reachable from "root", not drawn: ${orphans.join(', ')}`, null))
  }
  return out
}

/**
 * [SP_SESS_01_11] The page's own arguments (`lang`, `accent`, `density`, `strip`), validated with `rows`
 * empty; their errors are structural (the agent's reading: they belong to no section).
 */
function pageArgs(program: Program, page: Held, out: CheckedLayout, budget: { left: number }): void {
  const call = page.expr as Call
  const own: Expr = { kind: 'call', component: 'Page', args: [{ kind: 'list', items: [] }, ...call.args.slice(1)] }
  const v = validateEntry(program, LAYOUT_VOCAB, page.holder, own, { mode: 'layout', paths: CATALOG_PATHS, budget })
  for (const p of v.problems) (p.severity === 'error' ? out.structural : out.warnings).push(p)
  out.page = v.tree
}

/** A section call at the top level and the statement that holds it. */
type Entry = { call: Call; holder: string }

/**
 * [PERF-02] The walk of the top level: every item of Page.rows, of a Row and of a Column and every reference followed
 * is a read of the layout's budget; the walk stops once the budget is spent or more than MAX_SECTIONS sections are
 * found, so a layout of many nested references costs no more than its budget (a Column in a Row made the walk cubic).
 */
type Walk = { budget: { left: number }; sections: number }

/** One read of the walk; false: stop. */
function read(walk: Walk): boolean {
  walk.budget.left -= 1
  return walk.budget.left >= 0 && walk.sections <= MAX_SECTIONS
}

/** [SP_SESS_02_07] Item 3: the sections of the top level by rows, or SECTION_PLACE; TOO_MANY for a spent budget. */
function topSections(byName: ReadonlyMap<string, Statement>, page: Held, out: CheckedLayout, budget: { left: number }): Entry[] {
  const walk: Walk = { budget, sections: 0 }
  const call = page.expr as Call
  const rows = call.args[0] ? deref(byName, call.args[0], page.holder, walk) : null
  if (!rows || rows.expr.kind !== 'list') {
    out.structural.push(layoutError('SECTION_PLACE', 'error', page.holder, 'Page', '/rows',
      `Page.rows is not a list of ${TOP_LEVEL}`, null))
    return []
  }
  const entries: Entry[] = []
  for (const [i, item] of rows.expr.items.entries()) {
    if (!read(walk)) break
    const held = deref(byName, item, rows.holder, walk)
    const group = rowGroup(byName, held, walk)
    if (group === null) {
      // A name that leads nowhere says so, not that its kind is wrong.
      const why = held.expr.kind === 'ref'
        ? (byName.has(held.expr.name) ? `"${held.expr.name}" closes a cycle` : `"${held.expr.name}" is not defined`)
        : `the top level of Page.rows holds only ${TOP_LEVEL}`
      out.structural.push(layoutError('SECTION_PLACE', 'error', rows.holder, 'Page', `/rows/${i}`, why, null))
      continue
    }
    for (const column of group) entries.push(...column)
    if (group.length > 0) out.rows.push(group.map(column => column.map(e => sectionName(e) ?? '')))
  }
  if (walk.budget.left < 0 && walk.sections <= MAX_SECTIONS) {
    out.structural.push(layoutError('TOO_MANY', 'error', page.holder, 'Page', '/rows',
      `the top level of Page.rows takes more than ${MAX_EXPANDED_VALUES} reads (items and references)`, null))
  }
  return entries
}

/** [SP_SESS_02_07] What the top level of Page.rows may hold, for SECTION_PLACE. */
const TOP_LEVEL = 'Section and Row of Section or of Column of Section'

/**
 * [SP_SESS_DEC_40] The columns of one top-level item: a Section alone is one column; a Row of Sections and Columns
 * of Sections gives a column per Section and one per non-empty Column; null for anything else.
 */
function rowGroup(byName: ReadonlyMap<string, Statement>, item: Held, walk: Walk): Entry[][] | null {
  const section = callOf(item.expr, 'Section')
  if (section) {
    walk.sections += 1
    return [[{ call: section, holder: item.holder }]]
  }
  const row = listOf(byName, item, 'Row', walk)
  if (!row) return null
  const group: Entry[][] = []
  for (const child of row.items) {
    if (!read(walk)) break
    const c = deref(byName, child, row.holder, walk)
    const call = callOf(c.expr, 'Section')
    if (call) {
      walk.sections += 1
      group.push([{ call, holder: c.holder }])
      continue
    }
    const column = listOf(byName, c, 'Column', walk)
    if (!column) return null
    const entries: Entry[] = []
    for (const inner of column.items) {
      if (!read(walk)) break
      const held = deref(byName, inner, column.holder, walk)
      const sectionCall = callOf(held.expr, 'Section')
      if (!sectionCall) return null
      walk.sections += 1
      entries.push({ call: sectionCall, holder: held.holder })
    }
    if (entries.length > 0) group.push(entries)
  }
  return group
}

/** The items of `component(children)` the expression is, with the statement that holds the list; null otherwise. */
function listOf(byName: ReadonlyMap<string, Statement>, item: Held, component: string, walk: Walk): { items: Expr[]; holder: string } | null {
  const call = callOf(item.expr, component)
  if (!call || call.args.length !== 1) return null
  const children = deref(byName, call.args[0]!, item.holder, walk)
  return children.expr.kind === 'list' ? { items: children.expr.items, holder: children.holder } : null
}

/** The literal name of a section, or null. */
function sectionName(entry: Entry): string | null {
  const name = entry.call.args[0]
  return name?.kind === 'str' ? name.value : null
}

/**
 * [SP_SESS_01_11] [SP_SESS_02_07] One section: its name (SECTION_NAME, structural), then the section validated
 * by the layout's vocabulary and the catalog; inside its body `Section` and `Page` are SECTION_PLACE
 * (structural), a script name not of NAME_FORM is SCRIPT_NAME, a script in the row of a template is
 * SCRIPT_IN_TEMPLATE (one script per element would pass MAX_SCRIPTS), a weight outside 1–4 and a height outside
 * SECTION_HEIGHT_MIN–SECTION_HEIGHT_MAX a warning (SP_SESS_DEC_40).
 */
function checkSection(program: Program, entry: Entry, out: CheckedLayout, budget: { left: number }): LayoutSection | null {
  const name = sectionName(entry)
  if (name === null || !NAME_FORM.test(name) || out.sections.some(s => s.name === name)) {
    const why = name === null ? 'the name of a Section is not a literal string'
      : !NAME_FORM.test(name) ? `the section name "${name}" is not [a-z][a-z0-9-]* of at most 32 characters`
      : `the section name "${name}" is used twice`
    out.structural.push(layoutError('SECTION_NAME', 'error', entry.holder, 'Section', '/name', why, null))
    return null
  }
  const v = validateEntry(program, LAYOUT_VOCAB, entry.holder, entry.call, { mode: 'layout', paths: CATALOG_PATHS, budget })
  const problems = v.problems
  // A section removed with no error of its own to say why (the validator's errors usually do).
  if (v.reason !== null && !problems.some(p => p.severity === 'error')) {
    problems.push(layoutError('removed', 'error', entry.holder, 'Section', null, `section "${name}": ${v.reason}`, null))
  }
  const tree = v.tree
  if (tree) {
    for (const { node, inTemplate } of nodesOf(tree.args.body ?? null)) {
      if (node.component === 'Section' || node.component === 'Page') {
        out.structural.push(layoutError('SECTION_PLACE', 'error', node.statement, node.component, null,
          `${node.component} inside the section "${name}": only the top level of Page.rows holds sections`, null))
      } else if (node.component === 'Script' && inTemplate) {
        problems.push(layoutError('SCRIPT_IN_TEMPLATE', 'error', node.statement, 'Script', null,
          `a Script in the row of ${TEMPLATE_CALL} would run once per element; a script stands outside templates`, null))
      } else if (node.component === 'Script' && !(typeof node.args.name === 'string' && NAME_FORM.test(node.args.name))) {
        problems.push(layoutError('SCRIPT_NAME', 'error', node.statement, 'Script', '/name',
          `the script name ${nameText(node.args.name)} is not [a-z][a-z0-9-]* of at most 32 characters`, null))
      }
    }
  }
  const args = tree?.args ?? {}
  const raw = typeof args.weight === 'number' ? args.weight : WEIGHT_MIN
  const weight = Math.min(WEIGHT_MAX, Math.max(WEIGHT_MIN, raw))
  if (weight !== raw) {
    problems.push(layoutError('limit-exceeded', 'warning', entry.holder, 'Section', '/weight',
      `the weight of a section is ${WEIGHT_MIN} to ${WEIGHT_MAX}; ${raw} is taken as ${weight}`, null))
  }
  let height: number | null = null
  if (typeof args.height === 'number') {
    height = Math.min(SECTION_HEIGHT_MAX, Math.max(SECTION_HEIGHT_MIN, Math.round(args.height)))
    if (height !== Math.round(args.height)) {
      problems.push(layoutError('limit-exceeded', 'warning', entry.holder, 'Section', '/height',
        `the height of a section is ${SECTION_HEIGHT_MIN} to ${SECTION_HEIGHT_MAX} grid units; ${args.height} is taken as ${height}`, null))
    }
  }
  const show = args.show === 'presentation' || args.show === 'working' ? args.show : 'both'
  return { name, holder: entry.holder, tree, problems, title: typeof args.title === 'string' ? args.title : null, show, weight, height }
}

/** The component nodes under a value, the rows of templates too (`inTemplate`: under the row of a template). */
function nodesOf(value: Value): { node: TreeNode; inTemplate: boolean }[] {
  const out: { node: TreeNode; inTemplate: boolean }[] = []
  const walk = (v: Value, inTemplate: boolean): void => {
    if (Array.isArray(v)) {
      for (const item of v) walk(item, inTemplate)
    } else if (v !== null && typeof v === 'object') {
      out.push({ node: v, inTemplate })
      const under = inTemplate || v.component === TEMPLATE_NODE
      for (const arg of Object.values(v.args)) walk(arg, under)
    }
  }
  walk(value, false)
  return out
}

/** A script name as written: a path as its text, a literal as JSON. */
function nameText(value: Value | undefined): string {
  if (isPathNode(value)) return pathText({ kind: 'path', abs: value.args.abs === true, segments: (value.args.segments ?? []) as string[] })
  return JSON.stringify(value ?? null)
}

/** [SP_SESS_02_07] The scripts of a section, for MAX_SCRIPTS (one in a template row is SCRIPT_IN_TEMPLATE). */
function countScripts(section: LayoutSection): number {
  return nodesOf(section.tree?.args.body ?? null).filter(n => n.node.component === 'Script' && !n.inTemplate).length
}

/** [SP_SESS_01_11] The page's own options of a layout (`Page.lang`, `accent`, `density`, `strip`). */
export type PageOptions = { lang: Lang; accent: string; density: string; strip: readonly StripField[] }

const STRIP_FIELD_SET: ReadonlySet<string> = new Set(STRIP_FIELDS)

/** [SP_SESS_01_11] The page's options as validated, with the defaults of the vocabulary for what is absent. */
export function pageOptions(checked: CheckedLayout): PageOptions {
  const args = checked.page?.args ?? {}
  const strip = Array.isArray(args.strip) ? args.strip.filter((v): v is StripField => typeof v === 'string' && STRIP_FIELD_SET.has(v)) : null
  return {
    lang: args.lang === 'uk' ? 'uk' : 'en',
    accent: typeof args.accent === 'string' ? args.accent : 'blue',
    density: typeof args.density === 'string' ? args.density : 'comfortable',
    strip: strip ?? STRIP_DEFAULT,
  }
}

/** [SP_SESS_01_14] The height of a Script without one: the vocabulary's default. */
const SCRIPT_HEIGHT = defaultsOf(LAYOUT_VOCAB.byName.get('Script')!).height as number

/** [SP_SESS_02_13] A script a section names: the section, the script's name and its height. */
export type ScriptRef = { section: string; name: string; height: number }

/** [SP_SESS_02_13] The scripts of a checked layout's sections (outside templates, names of NAME_FORM), in order. */
export function scriptsOf(checked: CheckedLayout): ScriptRef[] {
  const out: ScriptRef[] = []
  for (const section of checked.sections) {
    for (const { node, inTemplate } of nodesOf(section.tree?.args.body ?? null)) {
      if (node.component !== 'Script' || inTemplate) continue
      const name = node.args.name
      if (typeof name !== 'string' || !NAME_FORM.test(name)) continue
      const height = typeof node.args.height === 'number' ? Math.round(node.args.height) : SCRIPT_HEIGHT
      out.push({ section: section.name, name, height })
    }
  }
  return out
}

/** [SP_SESS_02_12] The page parts of a section's body in body order (Offers, RequestBox, Script), and whether anything else is drawn there. */
export function pagePartsOf(section: LayoutSection, parts: ReadonlySet<string>): { parts: TreeNode[]; other: string[] } {
  const found: TreeNode[] = []
  const other: string[] = []
  const body = section.tree?.args.body ?? null
  for (const { node } of nodesOf(body)) {
    if (parts.has(node.component)) found.push(node)
    else if (!LAYOUT_CONTAINERS.has(node.component)) other.push(node.component)
  }
  return { parts: found, other }
}

/** Components that only hold others: a section of page parts may wrap them in these without a warning. */
const LAYOUT_CONTAINERS: ReadonlySet<string> = new Set(['Column', 'Row', 'Card'])

/**
 * [SP_SESS_04_03] The layout in force: the default one or a project's version `rev` (the counter lives in the
 * module's memory), its text and the texts of its scripts by name (what «unchanged» compares), the check, the
 * page's options, and the sections a load found broken (unavailable, §02_07).
 */
export type ActiveLayout = {
  source: 'default' | 'project'
  rev: number
  text: string
  scripts: ReadonlyMap<string, string>
  checked: CheckedLayout
  page: PageOptions
  /** [SP_SESS_02_07] Sections unavailable on a layout read at the module's load: section → its first error. */
  unavailable: ReadonlyMap<string, Unavailable>
}

/** [SP_SESS_02_07] Why a section of a loaded layout is unavailable: the code and message of its first error. */
export type Unavailable = { code: string; message: string }

/** [SP_SESS_02_11] The default layout in force. */
export function defaultLayout(): ActiveLayout {
  const checked = checkLayout(DEFAULT_LAYOUT)
  return { source: 'default', rev: 0, text: DEFAULT_LAYOUT, scripts: new Map(), checked, page: pageOptions(checked), unavailable: new Map() }
}

/**
 * [SP_SESS_04_03] [SP_SESS_02_07] The layout's memory in the module (not per session: the layout is the project's):
 * the layout in force (null before the first load), the counter of project versions, why the project's file or its
 * new version does not apply (`layout.error` of the snapshot), the stamp of the files last seen and when they were
 * last compared (the working version, at most every LAYOUT_POLL_MS), and the sections over their budget at the last
 * drawing with their warning.
 */
export class LayoutMemory {
  active: ActiveLayout | null = null
  rev = 0
  error: string | null = null
  stamp: string | null = null
  /** The scripts of the layout last read (in force or refused): their times are part of the stamp. */
  watch: string[] = []
  polledAt = Number.NEGATIVE_INFINITY
  readonly budgetOver = new Map<string, string>()
  /** The sections whose budget the last drawing counted (a section not drawn keeps its mark in `budgetWarned`). */
  budgetDrawn: ReadonlySet<string> = new Set()
}
