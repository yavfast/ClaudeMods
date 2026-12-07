// [SP_VIS_01_06] VocabularyModel: ComponentSpec, ArgSpec, TypeSpec; [SP_VIS_01_07] Vocabulary v1.
// The vocabulary is the one source of TOOL_TEXT (§02_06), validation (§02_05), error hints and drawing.

import { MAX_CHART_POINTS, MAX_FLOW_EDGES, MAX_FLOW_NODES, VOCAB_VERSION } from '../constants'

/** [SP_VIS_01_06] Type of an argument. */
export type TypeSpec =
  | { kind: 'string' }
  | { kind: 'number' }
  | { kind: 'bool' }
  /** Any component of a class other than `part`. */
  | { kind: 'block' }
  | { kind: 'enum'; values: readonly string[] }
  /**
   * `list<T>`; `slots<T>` sets `slots`: a positional list, whose position pairs with the same position of
   * another list, so an item the validation does not accept leaves null in its place (§02_05).
   */
  | { kind: 'list'; item: TypeSpec; slots?: true }
  /** Components named in the list. */
  | { kind: 'comp'; names: readonly string[] }
  /** Checked in turn; the first match wins. */
  | { kind: 'union'; options: readonly TypeSpec[] }
  /**
   * [SP_SESS_01_14] A value of the session data by its catalog type, as `data<list<StageView>>`: only a
   * path of the layout fills it, no literal does.
   */
  | { kind: 'data'; type: string }

/** A literal default value of an argument. */
export type Literal = string | number | boolean

/** [SP_VIS_01_06] One positional argument. */
export type ArgSpec = {
  name: string
  type: TypeSpec
  required: boolean
  /** Only for optional arguments and for required ones added later (§03_04). */
  default: Literal | null
}

/** [SP_VIS_01_06] [SP_SESS_02_16] `session`: a component of the session view, only in the layout. */
export type ComponentClass = 'layout' | 'data' | 'diagram' | 'chart' | 'ready' | 'control' | 'part' | 'session'

/** [SP_VIS_01_06] What a budget rule counts: nodes or edges of a Flow, participants of a Sequence, rows of a Gantt. */
export type BudgetCount = 'nodes' | 'edges' | 'participants' | 'rows'

/**
 * [SP_VIS_01_06] One rule of a complexity budget (C_VIS_DEC_12): advice, never a limit. `maxGrouped`
 * (only `nodes`) applies when the Flow keeps a group with a member (§02_05).
 */
export type BudgetRule = {
  counts: BudgetCount
  max: number
  maxGrouped: number | null
}

/** [SP_VIS_01_06] The component each count belongs to. */
const BUDGET_OWNER: Readonly<Record<BudgetCount, string>> = { nodes: 'Flow', edges: 'Flow', participants: 'Sequence', rows: 'Gantt' }

/** [SP_VIS_01_06] The element limit of §01_11 a budget stays under, where the list has one. */
const BUDGET_CEILING: Readonly<Partial<Record<BudgetCount, number>>> = { nodes: MAX_FLOW_NODES, edges: MAX_FLOW_EDGES, rows: MAX_CHART_POINTS }

/** [SP_VIS_01_06] One component of the vocabulary. */
export type ComponentSpec = {
  name: string
  class: ComponentClass
  /** Positional order; changes only by §03_04. */
  args: readonly ArgSpec[]
  /** For the agent in TOOL_TEXT: ≤ 90 characters of English, one line. */
  description: string
  /** Complexity budget, only for the classes `diagram` and `chart` (of the charts, `Gantt`); empty when the component has none. */
  budget: readonly BudgetRule[]
}

/** A vocabulary: its components in table order and by name. */
export type Vocabulary = {
  version: string
  components: readonly ComponentSpec[]
  byName: ReadonlyMap<string, ComponentSpec>
}

/** One row of a vocabulary table: name, class, signature with types, description, budget (none when absent). */
export type VocabRow = readonly [name: string, cls: ComponentClass, signature: string, description: string, budget?: readonly BudgetRule[]]

/** Call forms OpenUI reserves (`Query`, `Mutation`, `Action`): no component takes them, the parser reads them as outside the subset. */
export const RESERVED_CALLS: readonly string[] = ['Query', 'Mutation', 'Action']

const MAX_DESCRIPTION = 90
const ARG_NAME = /^[a-z][a-zA-Z]*$/
const COMPONENT_NAME = /^[A-Z][a-zA-Z0-9_]*$/

/**
 * [SP_VIS_01_07] Vocabulary v1. Signature: `?` optional, `= x` default, `slots<T>` a positional list; the
 * description column is TOOL_TEXT word for word. Budget v1: the starting numbers of diagram-design's
 * layout-budget.md (C_VIS_DEC_12), confirmed or changed by the live run of PL_VIS_P13; a change of the
 * numbers keeps VOCAB_VERSION. `Gantt` and the charts' `views` (C_VIS_DEC_15, C_VIS_DEC_16, PL_VIS_P15) are
 * additions of §03_04: VOCAB_VERSION stays; `Gantt` rows ≤ 12 is the agent's starting number.
 */
export const V1_ROWS: readonly VocabRow[] = [
  ['Card', 'layout', 'title: string, children: list<block>, note?: string', 'framed block with a title; usual root'],
  ['Row', 'layout', 'children: list<block>', 'children side by side'],
  ['Column', 'layout', 'children: list<block>', 'children stacked'],
  ['Text', 'data', 'text: string, tone?: enum(normal|muted|strong|warn) = normal', 'a paragraph'],
  ['Table', 'data', 'columns: slots<string>, rows: list<slots<string | number>>', 'table; rows are lists of cells'],
  ['Metric', 'data', 'label: string, value: string | number, delta?: string | number, unit?: string', 'one big number'],
  ['Progress', 'data', 'label: string, value: number, max?: number = 100', 'progress bar'],
  ['Code', 'data', 'source: string, language?: string', 'code block'],
  ['Flow', 'diagram', 'nodes: list<string | comp<Node>>, edges: list<comp<Edge> | slots<string>>, direction?: enum(right|down) = right, groups?: list<comp<Group>>', 'graph: steps, architecture, dependencies; the mod lays it out',
    [{ counts: 'nodes', max: 9, maxGrouped: 8 }, { counts: 'edges', max: 12, maxGrouped: null }]],
  ['Node', 'part', 'id: string, label?: string, shape?: enum(box|round|diamond|cylinder|cloud) = box, tone?: enum(normal|active|done|muted|error) = normal', 'a Flow node; a plain string node is Node(id)'],
  ['Edge', 'part', 'from: string, to: string, label?: string, style?: enum(solid|dashed) = solid', 'a Flow edge; shorthand ["a","b"] or ["a","b","label"]'],
  ['Group', 'part', 'label: string, members: list<string>', 'a frame around Flow nodes'],
  ['Sequence', 'diagram', 'participants: list<string>, messages: list<comp<Msg> | slots<string>>', 'message exchange over time',
    [{ counts: 'participants', max: 5, maxGrouped: null }]],
  ['Msg', 'part', 'from: string, to: string, text: string, kind?: enum(call|reply|note) = call', 'a Sequence message; shorthand ["a","b","text"]'],
  ['Tree', 'diagram', 'root: comp<Item>', 'hierarchy'],
  ['Item', 'part', 'label: string, children?: list<comp<Item>>, tone?: enum(normal|active|done|muted|error) = normal', 'a Tree item'],
  ['BarChart', 'chart', 'labels: slots<string>, series: list<comp<Series>>, unit?: string, views?: list<enum(line|pie|table)>', 'bars per label'],
  ['LineChart', 'chart', 'labels: slots<string>, series: list<comp<Series>>, unit?: string, views?: list<enum(bar|pie|table)>', 'lines over labels'],
  ['PieChart', 'chart', 'labels: slots<string>, values: slots<number>, views?: list<enum(bar|line|table)>', 'shares of a whole'],
  ['Gantt', 'chart', 'rows: list<slots<string | number>>, unit?: string, views?: list<enum(bar|table)>', 'work over time: rows [name, start, end] as numbers in unit or "YYYY-MM-DD HH:MM", "HH:MM"',
    [{ counts: 'rows', max: 12, maxGrouped: null }]],
  ['Series', 'part', 'name: string, values: slots<number>', 'one data series of a chart'],
  ['Svg', 'ready', 'source: string, alt: string', 'raw SVG, only for a free drawing no other component gives'],
  ['Diagram', 'ready', 'format: enum(mermaid|dot|d2|plantuml), source: string', 'a ready format drawn by an installed program'],
  ['Form', 'control', 'title: string, fields: list<comp<Field|Select>>, submit?: string = "Send"', 'form; its values come back to you as a new request'],
  ['Field', 'part', 'name: string, label: string, placeholder?: string', 'text input of a Form'],
  ['Select', 'part', 'name: string, label: string, options: list<string>, value?: string', 'pick one of options in a Form'],
  ['Choices', 'control', 'name: string, options: list<string>', 'buttons; a press sends the chosen option to you at once'],
]

/** [SP_VIS_01_07] The vocabulary the mod uses, version VOCAB_VERSION. */
export const VOCAB_V1: Vocabulary = makeVocabulary(VOCAB_VERSION, V1_ROWS)

/** [SP_SESS_02_07] Components the layout leaves out: the page talks to the agent only through its own requests. */
export const FORM_COMPONENTS: ReadonlySet<string> = new Set(['Form', 'Field', 'Select', 'Choices'])

/**
 * [SP_SESS_01_11] [SP_SESS_01_14] Components only of the layout: `Page`, `Section` and the class
 * `session`. `Page.strip` has no literal default here: absent, it is [stage, progress, agents, focus]
 * (§01_11), applied by the page. `StageBand.stages` and `StageList.stages` absent are `$/stages`.
 */
export const LAYOUT_ROWS: readonly VocabRow[] = [
  ['Page', 'layout', 'rows: list<comp<Row|Section>>, lang?: enum(en|uk) = en, accent?: enum(blue|green|violet|orange|teal|gray) = blue, density?: enum(comfortable|compact) = comfortable, strip?: list<enum(stage|progress|agents|focus|time)>', 'the session page; only as root'],
  ['Section', 'layout', 'name: string, body: block, title?: string, show?: enum(both|presentation|working) = both, weight?: number = 1, height?: number', 'a named section in Page rows, a top-level Row or its Column; height: fixed, in px, scrolls'],
  ['TaskHeader', 'session', 'progress?: bool = true, time?: bool = true', 'task title and state, goal, a chapter bar of stages, the cost under it'],
  ['StageBand', 'session', 'stages?: data<list<StageView>>', 'stages in order: the current one in focus, attempts'],
  ['StageList', 'session', 'stages?: data<list<StageView>>, notes?: number = 3, items?: number = 8', 'the plan as a list: a row per stage with its description and cost; a stage unfolds'],
  ['NowLine', 'session', '', 'each working agent with its current action'],
  ['AgentTree', 'session', 'collapse?: number = 6, action?: bool = true', 'agents with state, time, tokens, current action and own plan'],
  ['NoteFeed', 'session', 'limit?: number = 8, scope?: enum(current|all) = current', 'notes, newest first'],
  ['ObjectMap', 'session', 'direction?: enum(right|down) = right, scope?: enum(session|stage) = session, view?: enum(auto|tree|tiles|graph) = auto', 'project map: the objects the work touches, as a tree, tiles or a graph'],
  ['Timeline', 'session', 'kind?: enum(activity|stages|focus) = activity', 'time scale: activity, stage attempts or focus'],
  ['Metrics', 'session', 'kind?: enum(basic|tokens|tools) = basic', 'tiles: time, tokens, tool calls, agents'],
  ['Offers', 'session', '', 'open offers and dialogs the person answers on the page'],
  ['RequestBox', 'session', '', 'a free message to the agent and the state of requests'],
  ['Script', 'session', 'name: string, height?: number = 240', 'a section script .session-view/scripts/<name>.js'],
]

/**
 * [SP_SESS_02_12] [SP_SESS_DEC_08] Components of the layout the page draws itself (its controls and section scripts):
 * the mod's drawing gives them nothing.
 */
export const PAGE_PARTS: ReadonlySet<string> = new Set(['Offers', 'RequestBox', 'Script'])

/** [SP_SESS_02_07] The vocabulary of the layout: C_VIS without the forms, with `Page`, `Section` and the class `session`. */
export const LAYOUT_VOCAB: Vocabulary = makeVocabulary(VOCAB_VERSION, [...V1_ROWS.filter(row => !FORM_COMPONENTS.has(row[0])), ...LAYOUT_ROWS])

/** [SP_SESS_02_16] Names only the layout knows: in `show` they are `layout-only` while the part is on. */
export const LAYOUT_ONLY: ReadonlySet<string> = new Set(LAYOUT_ROWS.map(row => row[0]))

/**
 * A vocabulary from its table, checked against the invariants of §01_06; a violation throws, since a
 * vocabulary is code, not input.
 */
export function makeVocabulary(version: string, rows: readonly VocabRow[]): Vocabulary {
  const components = rows.map(([name, cls, signature, description, budget]): ComponentSpec => ({
    name,
    class: cls,
    args: parseSignature(signature),
    description,
    budget: budget ?? [],
  }))
  const byName = new Map<string, ComponentSpec>()
  for (const spec of components) {
    if (!COMPONENT_NAME.test(spec.name) || RESERVED_CALLS.includes(spec.name)) throw new Error(`vocabulary: bad component name ${spec.name}`)
    if (byName.has(spec.name)) throw new Error(`vocabulary: ${spec.name} twice`)
    if (spec.description.length > MAX_DESCRIPTION || spec.description.includes('\n')) throw new Error(`vocabulary: description of ${spec.name}`)
    for (const arg of spec.args) {
      if (!ARG_NAME.test(arg.name)) throw new Error(`vocabulary: bad argument name ${spec.name}.${arg.name}`)
      if (!slotsOfScalars(arg.type)) throw new Error(`vocabulary: ${spec.name}.${arg.name} has slots of other than string or number`)
    }
    checkBudget(spec)
    byName.set(spec.name, spec)
  }
  for (const spec of components) {
    for (const arg of spec.args) {
      for (const name of componentNames(arg.type)) {
        if (!byName.has(name)) throw new Error(`vocabulary: ${spec.name}.${arg.name} names unknown ${name}`)
      }
    }
  }
  return { version, components, byName }
}

/** Arguments of a signature `name: type, opt?: type = default, …`. */
export function parseSignature(signature: string): ArgSpec[] {
  return splitTop(signature, ',').map(part => {
    const colon = part.indexOf(':')
    if (colon < 0) throw new Error(`vocabulary: argument without a type: ${part}`)
    const head = part.slice(0, colon).trim()
    const required = !head.endsWith('?')
    const name = required ? head : head.slice(0, -1)
    const [typeText, defaultText] = splitDefault(part.slice(colon + 1))
    return { name, type: parseType(typeText), required, default: defaultText === null ? null : literalOf(defaultText) }
  })
}

/** [SP_VIS_01_06] TypeSpec of a type string. */
export function parseType(text: string): TypeSpec {
  const options = splitTop(text, '|')
  if (options.length > 1) return { kind: 'union', options: options.map(parseType) }
  const t = text.trim()
  if (t === 'string' || t === 'number' || t === 'bool' || t === 'block') return { kind: t }
  const enumMatch = /^enum\((.*)\)$/.exec(t)
  if (enumMatch) return { kind: 'enum', values: enumMatch[1]!.split('|').map(v => v.trim()) }
  const listMatch = /^list<(.*)>$/.exec(t)
  if (listMatch) return { kind: 'list', item: parseType(listMatch[1]!) }
  const slotsMatch = /^slots<(.*)>$/.exec(t)
  if (slotsMatch) return { kind: 'list', item: parseType(slotsMatch[1]!), slots: true }
  const compMatch = /^comp<(.*)>$/.exec(t)
  if (compMatch) return { kind: 'comp', names: compMatch[1]!.split('|').map(v => v.trim()) }
  const dataMatch = /^data<(.*)>$/.exec(t)
  if (dataMatch) return { kind: 'data', type: dataMatch[1]!.trim() }
  throw new Error(`vocabulary: unknown type ${t}`)
}

/** [SP_VIS_02_20] A chart that takes `views`, the list of its alternative representations (C_VIS_DEC_16). */
export function takesViews(spec: ComponentSpec): boolean {
  return spec.args.some(arg => arg.name === 'views')
}

/** [SP_VIS_02_06] Signature as TOOL_TEXT and error hints show it: `Name(arg, opt?, en?: a|b)`; a `list<enum(…)>` shows its values the same way. */
export function signatureOf(spec: ComponentSpec): string {
  const args = spec.args.map(arg => {
    const name = arg.required ? arg.name : `${arg.name}?`
    const values = arg.type.kind === 'enum' ? arg.type.values : arg.type.kind === 'list' && arg.type.item.kind === 'enum' ? arg.type.item.values : null
    return values ? `${name}: ${values.join('|')}` : name
  })
  return `${spec.name}(${args.join(', ')})`
}

/**
 * Defaults of the arguments that have one, required ones included (§03_04: a later version may give a
 * required argument a default): the args of a part made by a shorthand or implicitly, under its own.
 */
export function defaultsOf(spec: ComponentSpec): Record<string, Literal> {
  const out: Record<string, Literal> = {}
  for (const arg of spec.args) if (arg.default !== null) out[arg.name] = arg.default
  return out
}

/**
 * [SP_VIS_01_06] The invariants of a budget: only the classes `diagram` and `chart`; each count once and of its own
 * component; `max` an integer ≥ 1 under the element limit of §01_11 where the list has one;
 * `maxGrouped` only for `nodes`, an integer from 1 to `max`.
 */
function checkBudget(spec: ComponentSpec): void {
  if (spec.budget.length === 0) return
  if (spec.class !== 'diagram' && spec.class !== 'chart') throw new Error(`vocabulary: budget of ${spec.name}, which is not a diagram or a chart`)
  const seen = new Set<BudgetCount>()
  for (const rule of spec.budget) {
    const at = `vocabulary: budget ${spec.name}.${rule.counts}`
    if (BUDGET_OWNER[rule.counts] !== spec.name) throw new Error(`${at} counts another component`)
    if (seen.has(rule.counts)) throw new Error(`${at} twice`)
    seen.add(rule.counts)
    const ceiling = BUDGET_CEILING[rule.counts]
    if (!Number.isInteger(rule.max) || rule.max < 1 || (ceiling !== undefined && rule.max >= ceiling)) throw new Error(`${at} max ${rule.max}`)
    if (rule.maxGrouped === null) continue
    if (rule.counts !== 'nodes' || !Number.isInteger(rule.maxGrouped) || rule.maxGrouped < 1 || rule.maxGrouped > rule.max) {
      throw new Error(`${at} maxGrouped ${rule.maxGrouped}`)
    }
  }
}

/**
 * [SP_VIS_01_06] True when every `slots<T>` inside the type has `T` of `string`, `number` or their union:
 * only text and numbers have an empty value.
 */
function slotsOfScalars(type: TypeSpec): boolean {
  switch (type.kind) {
    case 'list':
      return type.slots ? isScalar(type.item) : slotsOfScalars(type.item)
    case 'union':
      return type.options.every(slotsOfScalars)
    default:
      return true
  }
}

function isScalar(type: TypeSpec): boolean {
  return type.kind === 'string' || type.kind === 'number' || (type.kind === 'union' && type.options.every(isScalar))
}

/** Component names a type refers to by `comp<…>`. */
function componentNames(type: TypeSpec): string[] {
  switch (type.kind) {
    case 'comp':
      return [...type.names]
    case 'list':
      return componentNames(type.item)
    case 'union':
      return type.options.flatMap(componentNames)
    default:
      return []
  }
}

/** Splits at `sep` outside `<…>`, `(…)` and quotes. */
function splitTop(text: string, sep: string): string[] {
  const parts: string[] = []
  let depth = 0
  let quoted = false
  let start = 0
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '"') quoted = !quoted
    else if (quoted) continue
    else if (c === '<' || c === '(') depth++
    else if (c === '>' || c === ')') depth--
    else if (c === sep && depth === 0) {
      parts.push(text.slice(start, i))
      start = i + 1
    }
  }
  parts.push(text.slice(start))
  return parts.map(p => p.trim()).filter(p => p.length > 0)
}

/** `type = default` into the type and the default text (null when absent). */
function splitDefault(text: string): [string, string | null] {
  const parts = splitTop(text, '=')
  return parts.length > 1 ? [parts[0]!, parts.slice(1).join('=').trim()] : [text, null]
}

function literalOf(text: string): Literal {
  if (text.startsWith('"') && text.endsWith('"')) return text.slice(1, -1)
  if (text === 'true' || text === 'false') return text === 'true'
  const n = Number(text)
  return Number.isNaN(n) ? text : n
}
