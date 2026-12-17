// [SP_NVAL_01_12] [SP_NVAL_01_13] [SP_NVAL_02_16] [SP_NVAL_02_18] [SP_NVAL_02_19] Command templates ([C_NVAL_DEC_22]):
// the parameters of a template and their rules, the one home of the checks the tool, the person's file and
// space.json share. Pure: imports only the base layer, `texts.ts` and `measure.ts` ([PL_NVAL_DEC_10]).

import { codePoints, cutCodePoints } from './measure'
import {
  CALL,
  CALL_AT_MAX,
  CONSTANT_SHOW_MAX,
  LOG_BODY_LINES_MAX,
  LOG_VALUE_MAX,
  MARK,
  NAME_MAX,
  PARAM_TEXT_MAX,
  PARAMS_MAX,
  PREVIEW_MAX,
  shadowedTail,
  shownJson,
  type Space,
  TEMPLATE_HIDDEN,
  TEMPLATE_LOG_BIND,
  TEMPLATE_RULE,
  templateHead,
  templateLogBody,
  templateLogHead,
  templateLogHidden,
  templateLogMore,
  templateLogValue,
  templateParam,
  templateRuns,
  isNameStart,
} from './texts'

// ---- [SP_NVAL_01_12] the parameters of a template

export interface Param {
  name: string
  description: string
  default: string | null // null: the call must give the parameter
}

// [SP_NVAL_DEC_18] lowercase, so a parameter never takes the place of PATH, IFS, HOME or ENV in the body
const PARAM_NAME = /^[a-z][a-z0-9_]*$/

const isLine = (s: string): boolean => !s.includes('\n') && !s.includes('\r')
const oneLine = (s: string): string => s.replace(/[\r\n]+/g, ' ')

// [SP_NVAL_01_04] [SP_NVAL_02_08] A list of parameters in its JSON form (a record of space.json, the tool's input),
// or null when it is none: an array of objects, each with a string `name`, a string `description` and a string,
// null or no `default`. Other keys of an element are left out. The rules are templateRule's.
export function paramsOf(v: unknown): Param[] | null {
  if (!Array.isArray(v)) return null
  const out: Param[] = []
  for (const x of v as readonly unknown[]) {
    if (typeof x !== 'object' || x === null || Array.isArray(x)) return null
    const o = x as Record<string, unknown>
    const d = o.default
    if (typeof o.name !== 'string' || typeof o.description !== 'string') return null
    if (d !== undefined && d !== null && typeof d !== 'string') return null
    out.push({ name: o.name, description: o.description, default: typeof d === 'string' ? d : null })
  }
  return out
}

// [SP_NVAL_01_12] The rules of a template: the first one the parameters, the note or the definition break, or null.
// An empty list is a plain value, with nothing to check. `body`: the value is a content, not a source; `capture`: its
// origin is a capture, whose content stays opaque ([SP_NVAL_03_02] I7), so it is no template.
export function templateRule(params: readonly Param[], note: string, body: boolean, capture: boolean): string | null {
  if (params.length === 0) return null
  if (params.length > PARAMS_MAX) return TEMPLATE_RULE.tooMany
  const seen = new Set<string>()
  for (const p of params) {
    if (p.name.length > NAME_MAX || !PARAM_NAME.test(p.name)) return TEMPLATE_RULE.name(p.name)
    if (seen.has(p.name)) return TEMPLATE_RULE.twice(p.name)
    seen.add(p.name)
    if (p.description === '' || !isLine(p.description) || codePoints(p.description) > PARAM_TEXT_MAX) return TEMPLATE_RULE.description(p.name)
    // a default is one argument of `sh`: no NUL, which would end it
    if (p.default !== null && (!isLine(p.default) || p.default.includes('\0') || codePoints(p.default) > PARAM_TEXT_MAX)) {
      return TEMPLATE_RULE.default(p.name)
    }
  }
  if (note === '') return TEMPLATE_RULE.note
  if (capture) return TEMPLATE_RULE.capture
  return body ? null : TEMPLATE_RULE.source
}

// Two lists of parameters alike, element by element.
export function sameParams(a: readonly Param[], b: readonly Param[]): boolean {
  return a.length === b.length && a.every((p, i) => p.name === b[i]!.name && p.description === b[i]!.description && p.default === b[i]!.default)
}

// ---- [SP_NVAL_01_12] [SP_NVAL_01_13] the call: its parameters and their values

export interface RefPiece {
  kind: 'ref'
  space: Space | null
  name: string
  sh: boolean
  fallback: string | null
  raw: string
}

// `text`: literal after the shell's quotes and escapes are taken off; `shell`: an expansion as written, left to the
// outer shell; `ref`: a reference whose content goes as data
export type Piece = { kind: 'text'; text: string } | { kind: 'shell'; text: string } | RefPiece

export interface Arg {
  name: string // as written; CheckCall refuses a name the template does not have
  pieces: Piece[] // in order; none: an empty value
  raw: string // `name=value` as written
}

export type CallParse = { kind: 'args'; args: Arg[]; end: number } | { kind: 'bad'; reason: string; end: number } | null

// The reference grammar of [SP_NVAL_01_05] at text[i] (the mark, then a name's first character): the piece, or the
// literal text it stays when the reader kept an error of it, and the index after it. refs.ts gives it, so a value's
// reference is read by the one grammar ([SP_NVAL_02_16]).
export type RefReader = (text: string, i: number) => { piece: RefPiece | null; text: string; end: number }

// Index scans with sticky regexes of one class each (PERF-01); the mark is MARK (U+203B).
const WS_RUN = /[ \t\n\r]*/y
const SEP_RUN = /[ \t\n\r,]*/y
const PNAME_AT = /[A-Za-z_][A-Za-z0-9_]*/y
const BARE_RUN = /[^ \t\n\r,)'"\\$`\u203b]+/y // what an unquoted value takes as it is
const DQ_RUN = /[^"\\$`\u203b]+/y // what a double-quoted part takes as it is
const SHELL_NAME_AT = /[A-Za-z_][A-Za-z0-9_]*/y // a shell variable's name (POSIX), not a reference's
const DIGITS_AT = /[0-9]+/y

const runEnd = (re: RegExp, text: string, i: number): number => {
  re.lastIndex = i
  return re.exec(text) === null ? i : re.lastIndex
}

// `name ws =` at i: the name and the index after `=`, or null
function headAt(text: string, i: number): { name: string; next: number } | null {
  const e = runEnd(PNAME_AT, text, i)
  if (e === i) return null
  const q = runEnd(WS_RUN, text, e)
  return text[q] === '=' ? { name: text.slice(i, e), next: q + 1 } : null
}

interface ValueState {
  pieces: Piece[]
  readRef: RefReader
}

const addText = (v: ValueState, s: string): void => {
  if (s === '') return
  const last = v.pieces[v.pieces.length - 1]
  if (last !== undefined && last.kind === 'text') last.text += s
  else v.pieces.push({ kind: 'text', text: s })
}

// The mark at text[i]: a doubled mark is one literal mark; a reference of [SP_NVAL_01_05] is a piece; any other
// mark, a capture's arrow after it too, is literal text.
function markAt(v: ValueState, text: string, i: number): number {
  const n = text[i + 1]
  if (n === MARK) {
    addText(v, MARK)
    return i + 2
  }
  if (!isNameStart(n)) {
    addText(v, MARK)
    return i + 1
  }
  const r = v.readRef(text, i)
  if (r.piece !== null) v.pieces.push(r.piece)
  else addText(v, r.text)
  return r.end
}

// [SP_NVAL_DEC_22] A shell piece is a parameter alone, which every shell ends where the mod does, so the word the mod
// writes around it is the word the shell reads: `$name`, `${name}`, `$1`, `${10}`, `$*`, `$#`, `$?`, `$$`, `$!`, `$-`,
// `$0`. Any other expansion — `$(…)`, `$((…))`, `${…}` with more than a name, `$@` (several words) — and a backquote
// refuse the call (the agent sets a variable before it); a `$` the shell keeps as text stays text.
// `$…` or `` `…` `` at text[i]: the index after the piece, or the reason it is refused.
function shellAt(v: ValueState, text: string, i: number, param: string): number | string {
  if (text[i] === '`') return CALL.shellVar(param)
  const n = text[i + 1]
  let e: number
  if (n === '{') {
    const s = i + 2
    e = runEnd(SHELL_NAME_AT, text, s)
    if (e === s) e = runEnd(DIGITS_AT, text, s)
    if (e === text.length) return CALL.unclosed('}', param)
    if (e === s || text[e] !== '}') return CALL.shellVar(param)
    e++
  } else if (n === '(' || n === '@') return CALL.shellVar(param)
  else if (n !== undefined && runEnd(SHELL_NAME_AT, text, i + 1) > i + 1) e = runEnd(SHELL_NAME_AT, text, i + 1)
  else if (n !== undefined && '0123456789*#?$!-'.includes(n)) e = i + 2
  else {
    addText(v, '$')
    return i + 1
  }
  v.pieces.push({ kind: 'shell', text: text.slice(i, e) })
  return e
}

// A double-quoted part from text[i] (after its quote): the index after the closing quote, or the reason.
function doubleAt(v: ValueState, text: string, i: number, param: string): number | string {
  while (i < text.length) {
    const run = runEnd(DQ_RUN, text, i)
    if (run > i) {
      addText(v, text.slice(i, run))
      i = run
      continue
    }
    const c = text[i]
    if (c === '"') return i + 1
    if (c === '\\') {
      const x = text[i + 1]
      if (x === undefined) break
      if (x === '\n') i += 2
      else if (x === '$' || x === '`' || x === '"' || x === '\\') {
        addText(v, x)
        i += 2
      } else {
        addText(v, '\\') // another backslash stays, as in the shell
        i++
      }
    } else if (c === '$' || c === '`') {
      const e = shellAt(v, text, i, param)
      if (typeof e === 'string') return e
      i = e
    } else i = markAt(v, text, i)
  }
  return CALL.unclosed('"', param)
}

// One value from text[i] up to a blank, a comma or `)` outside quotes ([SP_NVAL_01_13]).
function valueAt(text: string, i: number, param: string, readRef: RefReader): { pieces: Piece[]; end: number } | { reason: string } {
  const v: ValueState = { pieces: [], readRef }
  while (i < text.length) {
    const run = runEnd(BARE_RUN, text, i)
    if (run > i) {
      addText(v, text.slice(i, run))
      i = run
      continue
    }
    const c = text[i]!
    if (c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === ',' || c === ')') break
    if (c === "'") {
      const e = text.indexOf("'", i + 1)
      if (e < 0) return { reason: CALL.unclosed("'", param) }
      // references stand in single quotes too: the mod reads the text before any shell does
      const inner = text.slice(i + 1, e)
      let k = 0
      for (let m = inner.indexOf(MARK); m >= 0; m = inner.indexOf(MARK, k)) {
        addText(v, inner.slice(k, m))
        k = markAt(v, inner, m)
      }
      addText(v, inner.slice(k))
      i = e + 1
    } else if (c === '"') {
      const e = doubleAt(v, text, i + 1, param)
      if (typeof e === 'string') return { reason: e }
      i = e
    } else if (c === '\\') {
      if (i + 1 >= text.length) return { reason: CALL.loneBackslash }
      const cp = text.codePointAt(i + 1)!
      if (cp !== 0x0a) addText(v, String.fromCodePoint(cp)) // a backslash and a newline give nothing
      i += cp > 0xffff ? 3 : 2
    } else if (c === '$' || c === '`') {
      const e = shellAt(v, text, i, param)
      if (typeof e === 'string') return { reason: e }
      i = e
    } else i = markAt(v, text, i)
  }
  return { pieces: v.pieces, end: i }
}

// [SP_NVAL_02_16] ParseCall: the parameter list after `(` at `from`; null when the `(` opens none and stays text.
export function parseCall(text: string, from: number, readRef: RefReader): CallParse {
  const first = runEnd(WS_RUN, text, from)
  if (text[first] !== ')' && headAt(text, first) === null) return null
  const args: Arg[] = []
  let i = from
  for (;;) {
    i = runEnd(SEP_RUN, text, i)
    if (i >= text.length) return { kind: 'bad', reason: CALL.noParen, end: text.length }
    if (text[i] === ')') return { kind: 'args', args, end: i + 1 }
    const h = headAt(text, i)
    if (h === null) return { kind: 'bad', reason: CALL.expected(cutCodePoints(text.slice(i, i + 2 * CALL_AT_MAX), CALL_AT_MAX)), end: i }
    const v = valueAt(text, h.next, h.name, readRef)
    if ('reason' in v) return { kind: 'bad', reason: v.reason, end: text.length }
    args.push({ name: h.name, pieces: v.pieces, raw: text.slice(i, v.end) })
    i = v.end
  }
}

// ---- [SP_NVAL_02_17] CheckCall and the prelude

// The names of a call against the template's parameters: null when they fit, else the reason of NV_BAD_CALL.
export function checkCall(params: readonly Param[], args: readonly Arg[]): string | null {
  const known = new Set(params.map(p => p.name))
  const given = new Set<string>()
  const unknown = new Set<string>()
  const twice = new Set<string>()
  for (const a of args) {
    if (!known.has(a.name)) unknown.add(a.name)
    else if (given.has(a.name)) twice.add(a.name)
    else given.add(a.name)
  }
  const missing = params.filter(p => p.default === null && !given.has(p.name)).map(p => p.name)
  const parts: string[] = []
  if (unknown.size > 0) parts.push(CALL.unknown([...unknown]))
  if (missing.length > 0) parts.push(CALL.missing(missing))
  if (twice.size > 0) parts.push(CALL.twice([...twice]))
  return parts.length === 0 ? null : parts.join('; ')
}

// [SP_NVAL_DEC_17] The positional parameters into the template's variables, then out of "$@": braces from the
// tenth on are the shell's rule, so every one has them.
export const prelude = (params: readonly Param[]): string => `${params.map((p, i) => `${p.name}=\${${i + 1}}`).join(' ')}; shift ${params.length}`

// ---- [SP_NVAL_02_18] TemplateHelp and TemplateRow

// A JSON string of at most `max` characters; a longer text is cut, with `…` inside the quotes.
const quoted = (s: string, max: number): string => {
  const cut = cutCodePoints(s, max)
  return JSON.stringify(cut === s ? s : `${cut}…`)
}

export const signature = (params: readonly Param[]): string =>
  params.map(p => (p.default === null ? p.name : `${p.name}=${quoted(p.default, PREVIEW_MAX)}`)).join(', ')

export const templateHelp = (ref: string, params: readonly Param[], note: string): string[] => [
  templateHead(ref, signature(params), note),
  ...params.map(p => templateParam(p.name, p.description)),
]

// What a row of a template needs: a Constant of [SP_NVAL_02_14] with its parameters; content null: hidden.
export interface TemplateEntry {
  ref: string
  note: string
  params: readonly Param[]
  content: string | null
  shadowedBy: string | null
}

// [SP_NVAL_01_08] A content as CONSTANT_ROW and TemplateRow show it: a JSON string of at most CONSTANT_SHOW_MAX
// characters, then CARD_MORE counting the rest.
export function shownContent(content: string): string {
  const cut = cutCodePoints(content, CONSTANT_SHOW_MAX)
  return shownJson(JSON.stringify(cut), codePoints(content) - codePoints(cut))
}

// TemplateRow(c, withNote): the help, then the body; `withNote` (the start list's form, as ConstantRow's) adds the
// shadowing to the first line. The note always stands there: it is the help.
export function templateRow(c: TemplateEntry, withNote: boolean): string[] {
  const [head, ...rest] = templateHelp(c.ref, c.params, c.note)
  return [withNote ? head + shadowedTail(c.shadowedBy) : head!, ...rest, templateRuns(c.content === null ? TEMPLATE_HIDDEN : shownContent(c.content))]
}

// ---- [SP_NVAL_02_19] TemplateLog

// [SP_NVAL_01_12] BoundCall: a call Expand put in place, for the person's log line
export interface BoundCall {
  raw: string // the call as the agent wrote it, from the mark to `)`
  ref: string // the template's RefText
  hidden: boolean
  values: { param: string; shown: string; kind: 'given' | 'default'; shell: string[] }[] // in the template's order
  body: string // after its nested references were put in
}

// The lines of one call, each a `$.ui.log` of its own. `mask` (MaskText) goes over each whole value and the whole body
// before they are cut or split, so hidden content over several lines never falls apart, and then over every line.
// A call and a shell text may span lines: each run of line breaks is one space, as the host shows no line break in an
// entry (plugin-hooks 190).
export function templateLogLines(c: BoundCall, mask: (s: string) => string): string[] {
  const out = [templateLogHead(oneLine(c.raw))]
  for (const v of c.values) out.push(templateLogValue(v.param, quoted(mask(v.shown), LOG_VALUE_MAX), v.kind === 'default', v.shell.map(oneLine)))
  out.push(TEMPLATE_LOG_BIND)
  if (c.hidden) out.push(templateLogHidden(c.ref))
  else {
    const lines = mask(c.body).split('\n').map(l => l.replace(/\r/g, ' '))
    if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop()
    for (const l of lines.slice(0, LOG_BODY_LINES_MAX)) out.push(templateLogBody(l))
    if (lines.length > LOG_BODY_LINES_MAX) out.push(templateLogMore(lines.length - LOG_BODY_LINES_MAX))
  }
  return out.map(mask)
}
