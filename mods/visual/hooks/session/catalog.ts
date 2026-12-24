// [PL_SESS_P5] [SP_SESS_01_13] [SP_SESS_02_07] The catalog of the session data (ViewData) as data: source →
// field → type. It is the one source of the layout's path check (here), the help (phase 7) and the data the
// page draws (phase 6). The path checker reads types only, never data: a layout is checked before any snapshot.

import { pathText, type PathExpr } from '../notation/parse'
import { describeType, type PathChecker, type PathError, type PathScope } from '../notation/validate'
import type { TypeSpec } from '../notation/vocab'
import { LINK_KINDS, OBJECT_KINDS } from './map'
import { LEVELS, MODES, REQUEST_KINDS, REQUEST_STATES, STAGE_STATUSES } from './types'

/** [SP_SESS_01_13] The type of a field of the session data. */
export type FieldType =
  | { kind: 'string' | 'int' | 'number' | 'bool' | 'duration' | 'time' }
  | { kind: 'enum'; values: readonly string[] }
  | { kind: 'list'; item: FieldType }
  /** A record: `name` is its catalog name (`StageView`), null for an element shape written in place. */
  | { kind: 'record'; name: string | null; fields: Readonly<Record<string, Field>> }

/** [SP_SESS_01_13] A field: its type and whether its value may be null (`?` in the catalog). */
export type Field = { type: FieldType; nullable: boolean }

const STRING: FieldType = { kind: 'string' }
const INT: FieldType = { kind: 'int' }
const BOOL: FieldType = { kind: 'bool' }
const DURATION: FieldType = { kind: 'duration' }
const TIME: FieldType = { kind: 'time' }
const enumOf = (...values: string[]): FieldType => ({ kind: 'enum', values })
const listOf = (item: FieldType): FieldType => ({ kind: 'list', item })

/** A field type that may be null. */
type Optional = { optional: FieldType }
const opt = (type: FieldType): Optional => ({ optional: type })

function record(name: string | null, fields: Record<string, FieldType | Optional>): FieldType {
  const out: Record<string, Field> = {}
  for (const [key, value] of Object.entries(fields)) {
    out[key] = 'optional' in value ? { type: value.optional, nullable: true } : { type: value, nullable: false }
  }
  return { kind: 'record', name, fields: out }
}

/** [SP_SESS_01_13] The tone the mod derives for stages, agents and objects (the same values as `Node.tone`). */
const TONE = enumOf('normal', 'active', 'done', 'muted', 'error')

const ATTEMPT_VIEW = record('AttemptView', {
  n: INT, status: enumOf('running', 'done', 'skipped', 'failed'), reason: opt(STRING), startedAt: TIME, endedAt: opt(TIME), time: DURATION, with: opt(INT), tokens: INT, tools: INT,
})

const NOTE_VIEW = record('NoteView', {
  id: STRING, stage: opt(STRING), stageTitle: opt(STRING), text: STRING, original: STRING, by: enumOf('keeper', 'narrator', 'agent'),
  at: TIME, age: DURATION, agent: opt(STRING), agentName: opt(STRING),
})

/** [SP_SESS_02_30] An action note as the page shows it. */
const ACTION_VIEW = record('ActionView', {
  text: STRING, agent: STRING, agentName: STRING, from: enumOf('call', 'mod'), running: BOOL, at: TIME,
})

/** [SP_SESS_02_29] A subagent's own plan. */
const AGENT_PLAN_VIEW = record('AgentPlanView', {
  title: STRING, n: INT, k: INT, running: BOOL, place: STRING, current: opt(STRING),
  stages: listOf(record(null, {
    id: STRING, n: INT, title: STRING, goal: opt(STRING), status: enumOf(...STAGE_STATUSES),
    tone: TONE, sign: STRING, attempt: INT, reason: opt(STRING),
  })),
})

const STAGE_VIEW = record('StageView', {
  id: STRING, n: INT, rev: INT, title: STRING, goal: opt(STRING), status: enumOf(...STAGE_STATUSES),
  tone: TONE, sign: STRING, attempt: INT, attempts: INT, reason: opt(STRING), open: BOOL,
  from: enumOf('keeper', 'narrator'), earlierPlan: BOOL,
  time: DURATION, with: opt(INT), tokens: INT, tokensMain: INT, tokensSub: INT, tools: INT, attemptList: listOf(ATTEMPT_VIEW),
  items: listOf(record(null, {
    text: STRING, status: enumOf('open', 'closed'), by: enumOf('keeper', 'tasklist', 'agent'), agent: opt(STRING),
    time: opt(DURATION), tokens: opt(INT), plan: opt(STRING),
  })),
  notes: listOf(NOTE_VIEW),
  trail: listOf(ACTION_VIEW),
})

const AGENT_VIEW = record('AgentView', {
  id: STRING, parent: opt(STRING), depth: INT, type: STRING, description: STRING,
  status: enumOf('running', 'waiting', 'done', 'failed', 'stopped'), tone: TONE, color: STRING, time: DURATION, tokens: INT,
  tools: INT, stage: opt(STRING), agentName: STRING, action: opt(STRING), plan: opt(AGENT_PLAN_VIEW), open: BOOL, notes: listOf(NOTE_VIEW),
})

const OBJECT_VIEW = record('ObjectView', {
  id: STRING, rev: INT, name: STRING, kind: enumOf(...OBJECT_KINDS), about: opt(STRING),
  state: enumOf('hot', 'changed', 'read', 'named', 'idle'), tone: TONE, reads: INT, changes: INT, agents: listOf(STRING), agentIds: listOf(STRING), stages: listOf(STRING),
  more: INT, binding: listOf(STRING), unmatched: BOOL,
})

const OFFER_VIEW = record('OfferView', {
  id: STRING, kind: enumOf('offer', 'dialog'),
  questions: listOf(record(null, {
    question: STRING, header: opt(STRING),
    options: listOf(record(null, { label: STRING, about: opt(STRING), object: opt(STRING) })), multi: BOOL,
  })),
  rev: INT, open: BOOL, answerable: BOOL, freeText: BOOL,
})

const REQUEST_VIEW = record('RequestView', {
  id: STRING, cid: STRING, kind: enumOf(...REQUEST_KINDS),
  state: enumOf(...REQUEST_STATES), reason: opt(STRING), label: STRING, at: TIME,
})

const LIMIT_VIEW = record('LimitView', {
  kind: enumOf('five_hour', 'seven_day'), label: STRING, percent: opt(INT), until: opt(STRING), text: STRING,
  reset: BOOL, tone: enumOf('normal', 'warn'), at: TIME, stale: BOOL,
})

/** [SP_SESS_01_13] ViewData: the root of every absolute path. */
export const VIEW_DATA: FieldType = record('ViewData', {
  task: record('task', {
    title: STRING, goal: opt(STRING), progress: opt(INT), elapsed: DURATION, summary: STRING,
    source: enumOf('keeper', 'events', 'planmode', 'none'), state: enumOf('working', 'waiting', 'turn', 'done', 'idle'),
    // [SP_SESS_02_27] What the session waits for, only while `state = waiting`.
    waitingFor: opt(enumOf('answer', 'permission', 'input', 'dialog', 'goal', 'sandbox', 'worker')),
  }),
  stages: listOf(STAGE_VIEW),
  current: opt(STAGE_VIEW),
  notes: listOf(NOTE_VIEW),
  agents: listOf(AGENT_VIEW),
  metrics: record('metrics', {
    time: DURATION, work: DURATION, person: DURATION, tokens: INT, tokensIn: INT, tokensOut: INT, cacheRead: INT,
    cacheWrite: INT, context: opt(INT), contextWindow: opt(INT), contextPercent: opt(INT), tools: INT, agents: INT, running: INT,
    perMinute: listOf(record(null, { at: TIME, tokens: INT, tools: INT })),
    toolKinds: listOf(record(null, { name: STRING, count: INT })),
  }),
  // [SP_SESS_02_35] The plan's limits, the 5-hour window before the weekly one.
  limits: listOf(LIMIT_VIEW),
  activity: record('activity', { line: STRING, summary: STRING, waiting: BOOL, chat: opt(STRING), kind: enumOf('work', 'person', 'gap') }),
  map: record('map', {
    objects: listOf(OBJECT_VIEW),
    links: listOf(record(null, { from: STRING, to: STRING, kind: enumOf(...LINK_KINDS), lit: BOOL })),
    outside: listOf(record(null, { path: STRING, reads: INT, changes: INT })),
    fromEvents: BOOL,
  }),
  offers: listOf(OFFER_VIEW),
  requests: listOf(REQUEST_VIEW),
  view: record('view', {
    mode: enumOf(...MODES), level: enumOf(...LEVELS), lang: enumOf('en', 'uk'),
  }),
})

/** [SP_SESS_01_14] The text of a field type as `data<…>` of the vocabulary names it: `list<StageView>`, `int`. */
export function typeText(type: FieldType): string {
  switch (type.kind) {
    case 'enum':
      return `enum(${type.values.join('|')})`
    case 'list':
      return `list<${typeText(type.item)}>`
    case 'record':
      return type.name ?? `{${Object.keys(type.fields).join(', ')}}`
    default:
      return type.kind
  }
}

/** The fields of a record as the hint of UNKNOWN_PATH lists them. */
function fieldsHint(type: Extract<FieldType, { kind: 'record' }>): string {
  return `fields of ${type.name ?? 'the element'}: ${Object.keys(type.fields).join(', ')}`
}

/** [SP_SESS_02_07] The element of a template: its type and the template's path, for messages. */
type Scope = { type: FieldType; where: string }

/** A path resolved to its field, or why it names none. */
type Resolved = { type: FieldType; nullable: boolean } | PathError

const unknown = (path: PathExpr, message: string, hint: string | null): PathError => ({
  code: 'UNKNOWN_PATH', message: `unknown path ${pathText(path)}: ${message}`, hint,
})

/**
 * [SP_SESS_01_12] [SP_SESS_02_07] The field a path names: an absolute path from ViewData, a relative one from
 * the element of the nearest template (outside one: REL_PATH_OUTSIDE). A record takes a field name, a list an
 * index; a null on the way makes the end nullable.
 */
export function resolvePath(path: PathExpr, scope: PathScope | null): Resolved {
  let type: FieldType
  let level: string
  if (path.abs) {
    type = VIEW_DATA
    level = 'ViewData'
  } else {
    const s = scope as Scope | null
    if (s === null) {
      return {
        code: 'REL_PATH_OUTSIDE', message: `the relative path ${pathText(path)} is outside a template`,
        hint: 'a relative path reads the element of a _template row; outside one, write the path from the root: $/…',
      }
    }
    type = s.type
    level = `an element of ${s.where}`
  }
  let nullable = false
  for (const segment of path.segments) {
    if (type.kind === 'record') {
      const field = type.fields[segment]
      if (!field) return unknown(path, `"${segment}" is not a field of ${type.name ?? level}`, fieldsHint(type))
      type = field.type
      nullable ||= field.nullable
      level = segment
    } else if (type.kind === 'list') {
      if (!/^[0-9]+$/.test(segment)) {
        return unknown(path, `${level} is a list`, `a list takes an index (…/${level}/0/…) or _template(<path of the list>, <row>)`)
      }
      type = type.item
      nullable = true
      level = `${level}/${segment}`
    } else {
      return unknown(path, `${level} is ${typeText(type)}, it has no fields`, null)
    }
  }
  return { type, nullable }
}

/**
 * [SP_SESS_02_07] Item 4: a field of `type` in an argument of type `arg`. The expansion (`expand.ts`) picks the option
 * of a union a path fills by the same rule.
 */
export function argFits(arg: TypeSpec, type: FieldType): boolean {
  switch (arg.kind) {
    case 'string':
      return type.kind !== 'list' && type.kind !== 'record'
    case 'number':
      return type.kind === 'int' || type.kind === 'number' || type.kind === 'duration'
    case 'bool':
      return type.kind === 'bool'
    case 'enum':
      return type.kind === 'enum' && type.values.every(v => arg.values.includes(v))
    case 'list':
      return arg.slots !== true && type.kind === 'list' && argFits(arg.item, type.item)
    case 'union':
      return arg.options.some(option => argFits(option, type))
    case 'data':
      return typeText(type) === arg.type
    default:
      return false
  }
}

/** [SP_SESS_02_07] A position a path never fills: a component, a block, a positional list. */
function forComponent(arg: TypeSpec): boolean {
  if (arg.kind === 'block' || arg.kind === 'comp') return true
  if (arg.kind === 'list') return arg.slots === true || forComponent(arg.item)
  if (arg.kind === 'union') return arg.options.every(forComponent)
  return false
}

/** [SP_SESS_02_07] The path checker of the layout over the catalog. */
export const CATALOG_PATHS: PathChecker = {
  value(path, scope, arg) {
    if (forComponent(arg)) {
      return {
        code: 'PATH_FOR_COMPONENT', message: `${pathText(path)} cannot fill a place of ${describeType(arg)}`,
        hint: 'a path gives a value; for a list of components use _template(<path of a list>, <row>)',
      }
    }
    const resolved = resolvePath(path, scope)
    if ('code' in resolved) return resolved
    if (argFits(arg, resolved.type)) return null
    return {
      code: 'PATH_TYPE', message: `${pathText(path)} is ${typeText(resolved.type)}; the argument takes ${describeType(arg)}`, hint: null,
    }
  },
  list(path, scope) {
    const resolved = resolvePath(path, scope)
    if ('code' in resolved) return resolved
    if (resolved.type.kind !== 'list') {
      return {
        code: 'TEMPLATE_NOT_LIST', message: `_template(${pathText(path)}, …): ${pathText(path)} is ${typeText(resolved.type)}, not a list`,
        hint: null,
      }
    }
    const element: Scope = { type: resolved.type.item, where: pathText(path) }
    return { scope: element }
  },
}
