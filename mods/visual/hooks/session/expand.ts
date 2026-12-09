// [PL_SESS_P6] [SP_SESS_01_12] [SP_SESS_02_12] A section of the layout becomes a picture: the expansion puts the
// session data in place of paths and templates, the own checks of C_VIS run over the expanded tree (a template's
// edges may name a node no row gave), the drawing is C_VIS's with the session components, and the budget counts
// what is left to draw. The value format of §02_12 is one formatter, shared by the paths and the drawers.

import { MAX_EXPANDED_VALUES } from '../constants'
import type { VisError } from '../errors'
import { alternative } from '../draw/alt'
import { draw, type Converted } from '../draw/draw'
import type { Theme } from '../draw/theme'
import { checkExpanded, isPathNode, isTemplateNode, type TreeNode, type Value } from '../notation/validate'
import { LAYOUT_VOCAB, type TypeSpec } from '../notation/vocab'
import { PAGE_WIDTH, SECTION_GAP } from './constants'
import { argFits, VIEW_DATA, type FieldType } from './catalog'
import { sectionBudget, type BudgetEntry } from './budget'
import type { Labels } from './labels'
import type { MapStructure } from './focus'
import type { MapViewKind, Time } from './types'
import type { ViewData } from './viewdata'

/**
 * [SP_SESS_01_11] [SP_SESS_02_12] The width of each section of a row: the grid width of the mode × weight / Σweight
 * of the row, minus the gaps (each section gives its share of them).
 */
export function sectionWidths(weights: readonly number[], width: number = PAGE_WIDTH): number[] {
  const total = weights.reduce((a, b) => a + b, 0)
  if (weights.length === 0 || total <= 0) return weights.map(() => width)
  const room = width - SECTION_GAP * (weights.length - 1)
  return weights.map(w => Math.max(1, Math.round((room * w) / total)))
}

/** [SP_SESS_02_12] The one formatter of values by the page's language. */
export type Formatter = {
  /** A value of a field of the catalog (`type` null: by the value's own kind). */
  value(v: unknown, type: FieldType | null): string
  duration(ms: number): string
  int(n: number): string
  time(at: Time): string
}

const pad = (n: number): string => String(n).padStart(2, '0')

/** [SP_SESS_02_12] A duration in words: «35 с», «41 хв», «1 год 5 хв». */
export function duration(ms: number, labels: Labels): string {
  const f = labels.format
  const seconds = Math.max(0, Math.round(ms / 1000))
  if (seconds < 60) return `${seconds} ${f.second}`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} ${f.minute}`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest === 0 ? `${hours} ${f.hour}` : `${hours} ${f.hour} ${rest} ${f.minute}`
}

/** A number with at most `digits` decimals, in the language's decimal mark; no trailing zeros. */
function decimal(n: number, digits: number, labels: Labels): string {
  const factor = 10 ** digits
  const text = String(Math.round(n * factor) / factor)
  return labels.format.decimal === '.' ? text : text.replace('.', labels.format.decimal)
}

/** [SP_SESS_02_12] An integer: ≥ 10000 as «12,3 тис.» / «12.3k», ≥ 1 000 000 as «1,2 млн» / «1.2M». */
function integer(n: number, labels: Labels): string {
  const f = labels.format
  const a = Math.abs(n)
  // 999 950 and more round to «1000k»: the million form takes them ([SP_SESS_02_12]).
  if (a >= 999_950) return `${decimal(n / 1_000_000, 1, labels)}${f.million}`
  if (a >= 10_000) return `${decimal(n / 1000, 1, labels)}${f.thousand}`
  return String(Math.round(n))
}

/** [SP_SESS_02_12] The formatter of a language. */
export function formatter(labels: Labels): Formatter {
  const f = labels.format
  const time = (at: Time): string => {
    const d = new Date(at)
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`
  }
  const value = (v: unknown, type: FieldType | null): string => {
    if (v === null || v === undefined) return '—'
    switch (type?.kind) {
      case 'duration':
        return typeof v === 'number' ? duration(v, labels) : '—'
      case 'time':
        return typeof v === 'number' ? time(v) : '—'
      case 'int':
        return typeof v === 'number' ? integer(v, labels) : '—'
      case 'number':
        return typeof v === 'number' ? decimal(v, 2, labels) : '—'
      case 'bool':
        return v === true ? f.yes : v === false ? f.no : '—'
    }
    if (typeof v === 'boolean') return v ? f.yes : f.no
    if (typeof v === 'number') return Number.isInteger(v) ? integer(v, labels) : decimal(v, 2, labels)
    return typeof v === 'string' ? v : ''
  }
  return { value, duration: ms => duration(ms, labels), int: n => integer(n, labels), time }
}

/** [SP_SESS_02_12] A focus mark as `Timeline(kind: focus)` draws it. */
export type FocusMarkView = { at: Time; label: string; kind: 'read' | 'change' | 'create' | 'named'; color: string }

/**
 * [SP_SESS_02_12] What a session component draws from: the data, the labels and the formatter of the page's
 * language, the section's name (its `expand` action), the moment of the snapshot, and the views the catalog does
 * not carry — the objects of the running stage's current attempt (`ObjectMap(scope: stage)`), the structure of the
 * maps and the chosen map view ([SP_SESS_02_24]), the focus marks (`Timeline(kind: focus)`) and the activity
 * intervals (`Timeline(kind: activity)`).
 */
export type SessionDraw = {
  data: ViewData
  labels: Labels
  format: Formatter
  section: string
  now: Time
  /** [SP_VIS_02_21] The theme the snapshot draws with: THEME with the project's series palette when it has one. */
  theme: Theme
  stageObjects: ReadonlySet<string>
  /** [SP_SESS_02_24] The structure of the maps (empty without a map) and the map view the person chose. */
  mapStructure: MapStructure
  mapView: MapViewKind
  marks: readonly FocusMarkView[]
  activity: readonly { kind: 'work' | 'person' | 'gap'; from: Time; to: Time | null }[]
}

/** Why an expansion failed: the section error's reason. */
class ExpandError extends Error {}

/** [SP_SESS_01_12] The element of the nearest template: its value, catalog type and JSON pointer. */
type Scope = { value: unknown; type: FieldType; pointer: string }

/** The list a type takes: itself or the first list of a union. */
function listType(type: TypeSpec | undefined): Extract<TypeSpec, { kind: 'list' }> | undefined {
  if (type?.kind === 'list') return type
  if (type?.kind === 'union') return type.options.find((o): o is Extract<TypeSpec, { kind: 'list' }> => o.kind === 'list')
  return undefined
}

/** The option of an argument type a field fills: the type itself, or the first option of a union that takes it. */
function target(type: TypeSpec | undefined, field: FieldType): TypeSpec | undefined {
  if (type?.kind !== 'union') return type
  return type.options.find(option => argFits(option, field))
}

/**
 * [SP_SESS_01_12] [SP_SESS_02_12] Expand: paths → values by the place's type (text formatted, a number, a flag, an
 * enum value as is, a list item by item, `data<T>` as the JSON pointer of the value in ViewData), `_template` → a list
 * of the row for each element of the list at its path. Bounded by MAX_EXPANDED_VALUES values; past it, or on a path
 * that names nothing, the section fails with a reason.
 */
export function expand(body: TreeNode, data: ViewData, format: Formatter): { tree: TreeNode } | { reason: string } {
  let left = MAX_EXPANDED_VALUES
  const charge = (): void => {
    if (--left < 0) throw new ExpandError(`the section expands to more than ${MAX_EXPANDED_VALUES} values`)
  }

  const read = (path: TreeNode, scope: Scope | null): Scope => {
    const abs = path.args.abs === true
    const segments = (path.args.segments as Value[]).map(String)
    const text = `$${abs ? '/' : ''}${segments.join('/')}`
    let at: Scope
    if (abs) at = { value: data, type: VIEW_DATA, pointer: '' }
    else if (scope) at = scope
    else throw new ExpandError(`the relative path ${text} is outside a template`)
    for (const segment of segments) {
      const t = at.type
      const v = at.value
      if (t.kind === 'record') {
        const field = t.fields[segment]
        if (!field) throw new ExpandError(`unknown path ${text}`)
        const next = typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>)[segment] : undefined
        at = { value: next ?? null, type: field.type, pointer: `${at.pointer}/${segment}` }
      } else if (t.kind === 'list') {
        const next = Array.isArray(v) ? v[Number(segment)] : undefined
        at = { value: next ?? null, type: t.item, pointer: `${at.pointer}/${segment}` }
      } else {
        throw new ExpandError(`unknown path ${text}`)
      }
    }
    return at
  }

  const convert = (at: Scope, type: TypeSpec | undefined): Value => {
    charge()
    const place = target(type, at.type)
    switch (place?.kind) {
      case 'data':
        return at.pointer
      case 'number':
        return typeof at.value === 'number' ? at.value : null
      case 'bool':
        return typeof at.value === 'boolean' ? at.value : null
      case 'enum':
        return typeof at.value === 'string' ? at.value : null
      case 'list': {
        if (!Array.isArray(at.value) || at.type.kind !== 'list') return []
        const item = at.type.item
        return at.value.map((v, k) => convert({ value: v ?? null, type: item, pointer: `${at.pointer}/${k}` }, place.item))
      }
      default:
        return format.value(at.value, at.type)
    }
  }

  const value = (v: Value, type: TypeSpec | undefined, scope: Scope | null): Value => {
    if (isPathNode(v)) return convert(read(v, scope), type)
    if (isTemplateNode(v)) {
      const list = read(v.args.path as TreeNode, scope)
      if (list.type.kind !== 'list') throw new ExpandError('a template path names no list')
      const item = list.type.item
      const rowType = listType(type)?.item
      const elements = Array.isArray(list.value) ? list.value : []
      return elements.map((element, k) => value(v.args.row as Value, rowType, { value: element ?? null, type: item, pointer: `${list.pointer}/${k}` }))
    }
    charge()
    if (Array.isArray(v)) {
      const item = listType(type)?.item
      return v.map(x => value(x, item, scope))
    }
    if (typeof v === 'object' && v !== null) return node(v, scope)
    return v
  }

  const node = (n: TreeNode, scope: Scope | null): TreeNode => {
    const spec = LAYOUT_VOCAB.byName.get(n.component)
    const args: Record<string, Value> = {}
    for (const [name, v] of Object.entries(n.args)) args[name] = value(v, spec?.args.find(a => a.name === name)?.type, scope)
    return { ...n, args }
  }

  try {
    return { tree: node(body, null) }
  } catch (e) {
    if (e instanceof ExpandError) return { reason: e.message }
    throw e
  }
}

/** [SP_SESS_02_12] A drawn section: its SVG and the budget counts, or the error that makes it a section of `kind: error`. */
export type SectionDrawing =
  | { kind: 'svg'; svg: string; width: number; height: number; alt: string; budget: BudgetEntry[]; problems: VisError[] }
  | { kind: 'error'; error: string }

/** The head of a section's error when its drawing threw. */
export const SECTION_FAILED = 'the section failed: '

/**
 * [SP_SESS_02_12] RenderSection: expand the body, run the own checks of C_VIS over the expanded tree, draw it at the
 * section's width with the session components, count the budget. A failed expansion, an error of the checks or a
 * drawer that throws makes the section an error with its reason; the rest of the page is drawn.
 */
export function renderSection(section: string, body: TreeNode, view: SessionDraw, width: number, converted: Converted = new Map()): SectionDrawing {
  // A failure of the expansion, of the checks or of the budget count is this section's error, never the page's.
  try {
    return drawSection(section, body, view, width, converted)
  } catch (e) {
    return { kind: 'error', error: `${SECTION_FAILED}${e instanceof Error ? e.message : String(e)}` }
  }
}

function drawSection(section: string, body: TreeNode, view: SessionDraw, width: number, converted: Converted): SectionDrawing {
  const expanded = expand(body, view.data, view.format)
  if ('reason' in expanded) return { kind: 'error', error: expanded.reason }
  const checked = checkExpanded(expanded.tree, LAYOUT_VOCAB)
  const error = checked.problems.find(p => p.severity === 'error')
  if (error) return { kind: 'error', error: error.message }
  const drawing = draw(checked.tree, view.theme, width, converted, { ...view, section })
  const failed = drawing.problems.find(p => p.code === 'draw-failed')
  if (failed) return { kind: 'error', error: failed.message }
  const own = { ...view, section }
  return {
    kind: 'svg', svg: drawing.svg, width: drawing.width, height: drawing.height,
    // [SP_SESS_01_10] The text alternative of the expanded tree, the session components saying what they draw.
    alt: alternative(checked.tree, own),
    budget: sectionBudget(checked.tree, own), problems: [...checked.problems, ...drawing.problems],
  }
}
