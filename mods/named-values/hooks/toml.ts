// [SP_NVAL_01_03] [SP_NVAL_DEC_01] The TOML subset of a person's space files (`global.toml`,
// `projects/<key>.toml`): the parse with the first failing line, and the surgical write of one table
// [SP_NVAL_02_09] that leaves every other byte, CRLF and a missing final newline as they were (I4).
// Ported from the spike's prototype `q2-toml-subset.js` (.dev_flow/cache/live-test/named-values-forms/).
// Pure: no host API.

import { isIdent, isName, isSpaceName } from './refs'
import {
  COMMAND_ARGS_MAX,
  FILE_MAX,
  NOTE_MAX,
  TOML,
  VALUE_MAX,
  VALUES_MAX,
  WRITE_CHECK_FAILED,
} from './texts'

// ---- text measures: lengths are code points ([SP_NVAL_01]), file sizes UTF-8 bytes. The hook runtime
// runs a loop over characters about fifty times slower than a native regex or replace, so these count
// with single-class regexes (no adjacent quantifiers: PERF-01) over the native string methods.

const PAIR = /[\ud800-\udbff][\udc00-\udfff]/g
const TWO_BYTES = /[\u0080-\u07ff]/g
const THREE_BYTES = /[\u0800-\ud7ff\ue000-\uffff]/g
const SURROGATE = /[\ud800-\udfff]/g
const NEWLINE = /\n/g

// How many characters `re` (a global, one-class regex) matches in `s`.
const count = (s: string, re: RegExp): number => s.length - s.replace(re, '').length

export const codePoints = (s: string): number => s.length - count(s, PAIR) / 2

// The first `max` code points of `s`; `s` itself when it is no longer.
export function cutCodePoints(s: string, max: number): string {
  if (s.length <= max) return s
  let end = max
  let n = codePoints(s.slice(0, end))
  while (n < max && end < s.length) {
    end = Math.min(s.length, end + (max - n))
    n = codePoints(s.slice(0, end))
  }
  // never end on the first half of a pair: a split pair counts as one code point, so take its second half
  const last = s.charCodeAt(end - 1)
  const next = s.charCodeAt(end)
  if (last >= 0xd800 && last < 0xdc00 && next >= 0xdc00 && next < 0xe000) end++
  return s.slice(0, end)
}

export const utf8Bytes = (s: string): number => s.length + count(s, TWO_BYTES) + 2 * count(s, THREE_BYTES) + count(s, SURROGATE)

// [SP_NVAL_01_04] lines of a content: its newlines, plus one for an unfinished last line.
export function lineCount(s: string): number {
  if (s === '') return 0
  const n = count(s, NEWLINE)
  return s.endsWith('\n') ? n : n + 1
}

// ---- the syntax of the subset

export type TomlValue = string | boolean | number | string[]

interface KeySpan {
  start: number // 0-based line of `key =`
  end: number // last line of its value (a multi-line string spans lines)
  tail: string // what follows the value on its last line: blanks and a `# …` comment, kept as written
  indent: string
}

interface Table {
  name: string
  header: number // 0-based line of `[name]`
  last: number // last line of its last key, or the header
  keys: Map<string, KeySpan>
  fields: Map<string, TomlValue>
}

type Value = { value: TomlValue; endLine: number; tail: string } | { error: string }

// a TOML bare key: letters, digits, `_` and `-` (the subset's own grammar, not the name grammar)
const isBareKeyChar = (c: string): boolean => (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c === '_' || c === '-'
const ESCAPES: Readonly<Record<string, string>> = { b: '\b', t: '\t', n: '\n', f: '\f', r: '\r', '"': '"', '\\': '\\' }
const CONTROL = /[\x00-\x08\x0a-\x1f\x7f]/ // every control character but a tab
// what ends a run of plain characters in a basic "…" string: its quote, a backslash or a control character
const BASIC_STOP = /["\\\x00-\x08\x0a-\x1f\x7f]/g

// True when s[from..to) holds no control character but a tab: one scan of that span alone.
const clean = (s: string, from: number, to: number): boolean => !CONTROL.test(s.slice(from, to))

function splitLines(text: string): string[] {
  const out: string[] = []
  let at = 0
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', at)) {
    out.push(text.slice(at, i + 1))
    at = i + 1
  }
  if (at < text.length) out.push(text.slice(at))
  return out
}

const body = (line: string): string => (line.endsWith('\r\n') ? line.slice(0, -2) : line.endsWith('\n') ? line.slice(0, -1) : line)

function ws(s: string, p: number): number {
  while (s[p] === ' ' || s[p] === '\t') p++
  return p
}

function isHex(s: string): boolean {
  for (const c of s) if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F'))) return false
  return s.length > 0
}

// s[j] === '\\' → [char, next] | null
function escape(s: string, j: number): [string, number] | null {
  const c = s[j + 1]
  if (c === undefined) return null
  const simple = ESCAPES[c]
  if (simple !== undefined) return [simple, j + 2]
  const n = c === 'u' ? 4 : c === 'U' ? 8 : 0
  const h = s.slice(j + 2, j + 2 + n)
  if (n === 0 || h.length !== n || !isHex(h)) return null
  const cp = parseInt(h, 16)
  if (cp > 0x10ffff || (cp >= 0xd800 && cp < 0xe000)) return null
  return [String.fromCodePoint(cp), j + 2 + n]
}

// A one-line string starting at s[p] (a quote) → [value, next] | null
function oneLine(s: string, p: number): [string, number] | null {
  if (s[p] === "'") {
    const e = s.indexOf("'", p + 1)
    return e !== -1 && clean(s, p + 1, e) ? [s.slice(p + 1, e), e + 1] : null
  }
  let out = ''
  let from = p + 1
  for (;;) {
    BASIC_STOP.lastIndex = from
    const m = BASIC_STOP.exec(s)
    if (m === null) return null
    const j = m.index
    if (m[0] === '"') return [out + s.slice(from, j), j + 1]
    if (m[0] !== '\\') return null // a control character
    const e = escape(s, j)
    if (!e) return null
    out += s.slice(from, j) + e[0]
    from = e[1]
  }
}

function key(s: string, p: number): [string, number] | null {
  if (s[p] === '"' || s[p] === "'") return oneLine(s, p)
  let q = p
  while (q < s.length && isBareKeyChar(s[q]!)) q++
  return q > p ? [s.slice(p, q), q] : null
}

function parseValue(lines: readonly string[], li: number, p: number): Value {
  const s = body(lines[li]!)
  const rest = (q: number, endLine: number, value: TomlValue): Value => {
    const t = body(lines[endLine]!)
    const r = ws(t, q)
    if (r < t.length && t[r] !== '#') return { error: TOML.afterValue }
    return { value, endLine, tail: t.slice(q) }
  }
  const tri = s.startsWith("'''", p) ? "'''" : s.startsWith('"""', p) ? '"""' : null
  if (tri) {
    let l = li
    let q = p + 3
    let line = s
    let out = ''
    if (q >= line.length) {
      // the newline right after the opening quotes is not content
      l++
      if (l >= lines.length) return { error: TOML.unterminatedMulti }
      line = body(lines[l]!)
      q = 0
    }
    let close = line.indexOf(tri, q)
    for (;;) {
      if (close !== -1 && close < q) close = line.indexOf(tri, q)
      const slash = tri === '"""' ? line.indexOf('\\', q) : -1
      if (slash !== -1 && (close === -1 || slash < close)) {
        if (!clean(line, q, slash)) return { error: TOML.control }
        out += line.slice(q, slash)
        let k = slash + 1
        while (line[k] === ' ' || line[k] === '\t') k++
        if (k >= line.length) {
          // a line-ending backslash swallows the newline and the blanks after it
          let l2 = l + 1
          while (l2 < lines.length && body(lines[l2]!).trim() === '') l2++
          if (l2 >= lines.length) return { error: TOML.unterminatedMulti }
          l = l2
          line = body(lines[l]!)
          q = ws(line, 0)
          close = line.indexOf(tri, q)
          continue
        }
        const e = escape(line, slash)
        if (!e) return { error: TOML.badEscape }
        out += e[0]
        q = e[1]
        continue
      }
      if (close === -1) {
        if (!clean(line, q, line.length)) return { error: TOML.control }
        out += `${line.slice(q)}\n`
        l++
        if (l >= lines.length) return { error: TOML.unterminatedMulti }
        line = body(lines[l]!)
        q = 0
        close = line.indexOf(tri, q)
        continue
      }
      if (!clean(line, q, close)) return { error: TOML.control }
      out += line.slice(q, close)
      // up to two more quotes right before the closing ones belong to the content
      let n = 0
      while (n < 2 && line[close + 3 + n] === tri[0]) n++
      out += tri[0]!.repeat(n)
      return rest(close + 3 + n, l, out)
    }
  }
  if (s[p] === "'" || s[p] === '"') {
    const r = oneLine(s, p)
    if (!r) return { error: TOML.badString }
    return rest(r[1], li, r[0])
  }
  if (s.startsWith('true', p)) return rest(p + 4, li, true)
  if (s.startsWith('false', p)) return rest(p + 5, li, false)
  if (s[p] !== undefined && s[p]! >= '0' && s[p]! <= '9') {
    // a decimal integer without leading zeros; anything number-like beyond it is not in the subset
    let q = p
    while (s[q] !== undefined && s[q]! >= '0' && s[q]! <= '9') q++
    const digits = s.slice(p, q)
    const after = s[q]
    if ((digits.length > 1 && digits[0] === '0') || (after !== undefined && (isBareKeyChar(after) || after === '.' || after === ':'))) {
      return { error: TOML.unquoted }
    }
    return rest(q, li, Number(digits))
  }
  if (s[p] === '[') {
    const arr: string[] = []
    let q = ws(s, p + 1)
    for (;;) {
      if (s[q] === ']') return rest(q + 1, li, arr)
      const r = s[q] === "'" || s[q] === '"' ? oneLine(s, q) : null
      if (!r) return { error: TOML.arrayStrings }
      arr.push(r[0])
      q = ws(s, r[1])
      if (s[q] === ',') q = ws(s, q + 1)
      else if (s[q] !== ']') return { error: TOML.arraySep }
    }
  }
  return { error: TOML.unquoted }
}

// ---- the subset's schema: root keys and the tables of values

export type Origin = 'person' | 'agent' | 'capture'
export type PersonDef = { content: string } | { env: string } | { command: string[] }
export type SpaceKind = 'PROJECT' | 'GLOBAL'

// One table of a person's file in its logical form ([SP_NVAL_01_02]).
export interface PersonRecord {
  def: PersonDef
  note: string
  hidden: boolean
  readonly: boolean
  owner: string
  origin: Origin
  updated: string | null
}

export interface PersonEntry extends PersonRecord {
  name: string
  line: number // 1-based line of its table header
}

interface Doc {
  lines: string[]
  root: string | null
  tables: Map<string, Table>
}

export type ParsedFile =
  | { kind: 'ok'; root: string | null; entries: Map<string, PersonEntry> }
  | { kind: 'error'; line: number; reason: string }

type DocResult = { kind: 'ok'; doc: Doc } | { kind: 'error'; line: number; reason: string }

const TABLE_KEYS: ReadonlySet<string> = new Set(['value', 'env', 'command', 'note', 'hidden', 'readonly', 'owner', 'origin', 'updated'])
const ORIGINS: ReadonlySet<string> = new Set(['person', 'agent', 'capture'])

// [SP_NVAL_DEC_06] `<session_id>/<agent>`; a person's file may also say `person`
export function isAgentOwner(v: unknown): boolean {
  if (typeof v !== 'string') return false
  const slash = v.indexOf('/')
  return slash > 0 && slash < v.length - 1 && !v.includes('\n')
}
const isOwner = (v: unknown): boolean => v === 'person' || isAgentOwner(v)

// [SP_NVAL_01_02] a note: one line of at most NOTE_MAX characters
export const isNote = (v: unknown): boolean => typeof v === 'string' && !v.includes('\n') && !v.includes('\r') && codePoints(v) <= NOTE_MAX

// The check of one table key's value ([SP_NVAL_01_02], [SP_NVAL_03_01]); null when it holds.
function checkKey(k: string, v: TomlValue): string | null {
  switch (k) {
    case 'value':
      if (typeof v !== 'string') return TOML.badType(k, 'a string')
      if (v.includes('\0')) return TOML.valueNul
      return v.length > VALUE_MAX && codePoints(v) > VALUE_MAX ? TOML.valueTooBig : null
    case 'env':
      return typeof v === 'string' && isIdent(v) ? null : TOML.env
    case 'command':
      return Array.isArray(v) && v.length >= 1 && v.length <= COMMAND_ARGS_MAX ? null : TOML.command
    case 'note':
      return isNote(v) ? null : TOML.note
    case 'hidden':
    case 'readonly':
      return typeof v === 'boolean' ? null : TOML.badType(k, 'true or false')
    case 'owner':
      return isOwner(v) ? null : TOML.owner
    case 'origin':
      return typeof v === 'string' && ORIGINS.has(v) ? null : TOML.origin
    case 'updated':
      // [SP_NVAL_01_02] a time: a one-line string the clock reads (P6, round 15)
      return typeof v === 'string' && !v.includes('\n') && !Number.isNaN(Date.parse(v)) ? null : TOML.badType(k, 'a quoted time')
    default:
      return TOML.unknownKey(k)
  }
}

// The parse of a whole file: syntax and schema in one pass; the first error stops it.
function parseDoc(text: string, kind: SpaceKind): DocResult {
  const lines = splitLines(text)
  const tables = new Map<string, Table>()
  const meta = new Map<string, TomlValue>()
  let cur: Table | null = null
  const fail = (li: number, reason: string): DocResult => ({ kind: 'error', line: li + 1, reason })
  const closeTable = (t: Table | null): string | null => {
    if (!t) return null
    let defs = 0
    for (const k of ['value', 'env', 'command']) if (t.fields.has(k)) defs++
    return defs === 1 ? null : TOML.oneDef
  }
  const checkRoot = (li: number): DocResult | null => {
    if (meta.get('version') === undefined) return fail(li, TOML.noVersion)
    if (kind === 'PROJECT' && meta.get('root') === undefined) return fail(li, TOML.noRoot)
    return null
  }
  let i = 0
  while (i < lines.length) {
    const s = body(lines[i]!)
    const p = ws(s, 0)
    if (p >= s.length || s[p] === '#') {
      i++
      continue
    }
    if (s[p] === '[') {
      if (s[p + 1] === '[') return fail(i, TOML.arrayOfTables)
      const k = key(s, ws(s, p + 1))
      const q = k ? ws(s, k[1]) : -1
      if (!k || s[q] !== ']') return fail(i, TOML.badHeader)
      const after = ws(s, q + 1)
      if (after < s.length && s[after] !== '#') return fail(i, TOML.afterHeader)
      if (cur === null) {
        const r = checkRoot(i)
        if (r) return r
      } else {
        const bad = closeTable(cur)
        if (bad) return fail(cur.header, bad)
      }
      const name = k[0]
      if (!isName(name)) return fail(i, TOML.badName(name))
      if (isSpaceName(name)) return fail(i, TOML.reservedName(name))
      if (tables.has(name)) return fail(i, TOML.duplicateTable(name))
      if (tables.size >= VALUES_MAX) return fail(i, TOML.tooMany)
      cur = { name, header: i, last: i, keys: new Map(), fields: new Map() }
      tables.set(name, cur)
      i++
      continue
    }
    const k = key(s, p)
    const q = k ? ws(s, k[1]) : -1
    if (!k || s[q] !== '=') return fail(i, TOML.keyValue)
    const v = parseValue(lines, i, ws(s, q + 1))
    if ('error' in v) return fail(i, v.error)
    const name = k[0]
    if (cur === null) {
      if (meta.has(name)) return fail(i, TOML.duplicateKey(name))
      if (name === 'version') {
        if (v.value !== 1) return fail(i, TOML.badVersion)
      } else if (name === 'root') {
        if (kind === 'GLOBAL') return fail(i, TOML.rootInGlobal)
        if (typeof v.value !== 'string') return fail(i, TOML.badType('root', 'a string'))
      } else return fail(i, TOML.rootKey(name))
      meta.set(name, v.value)
    } else {
      if (!TABLE_KEYS.has(name)) return fail(i, TOML.unknownKey(name))
      if (cur.fields.has(name)) return fail(i, TOML.duplicateKey(name))
      const bad = checkKey(name, v.value)
      if (bad) return fail(i, bad)
      cur.fields.set(name, v.value)
      cur.keys.set(name, { start: i, end: v.endLine, tail: v.tail, indent: s.slice(0, p) })
      cur.last = v.endLine
    }
    i = v.endLine + 1
  }
  if (cur === null) {
    const r = checkRoot(Math.max(lines.length - 1, 0))
    if (r) return r
  } else {
    const bad = closeTable(cur)
    if (bad) return fail(cur.header, bad)
  }
  const root = meta.get('root')
  return { kind: 'ok', doc: { lines, root: typeof root === 'string' ? root : null, tables } }
}

function recordOf(t: Table): PersonRecord {
  const f = t.fields
  const str = (k: string, d: string): string => {
    const v = f.get(k)
    return typeof v === 'string' ? v : d
  }
  const value = f.get('value')
  const env = f.get('env')
  const command = f.get('command')
  const def: PersonDef =
    typeof value === 'string' ? { content: value } : typeof env === 'string' ? { env } : { command: Array.isArray(command) ? command : [] }
  const updated = f.get('updated')
  return {
    def,
    note: str('note', ''),
    hidden: f.get('hidden') === true,
    readonly: f.get('readonly') === true,
    owner: str('owner', 'person'),
    origin: str('origin', 'person') as Origin,
    updated: typeof updated === 'string' ? updated : null,
  }
}

// [SP_NVAL_01_03] A person's space file in its logical form, or the first line it fails on.
export function parseSpaceFile(text: string, kind: SpaceKind): ParsedFile {
  const r = parseDoc(text, kind)
  if (r.kind === 'error') return r
  const entries = new Map<string, PersonEntry>()
  for (const t of r.doc.tables.values()) entries.set(t.name, { ...recordOf(t), name: t.name, line: t.header + 1 })
  return { kind: 'ok', root: r.doc.root, entries }
}

// ---- the surgical write ([SP_NVAL_02_09] WriteEntry)

// A string as TOML: '…' when it can be; '''…''' for a multi-line one without '''; else an escaped "…".
const NOT_LITERAL = /['\x00-\x08\x0a-\x1f\x7f]/
const NOT_MULTI = /[\x00-\x08\x0b-\x1f\x7f]/ // a newline may stand in a multi-line literal string, a CR may not
const TO_ESCAPE = /["\\\x00-\x1f\x7f]/g
const ESCAPED: Readonly<Record<string, string>> = { '"': '\\"', '\\': '\\\\', '\n': '\\n', '\t': '\\t', '\r': '\\r' }

const literal = (v: string): string | null => (NOT_LITERAL.test(v) ? null : `'${v}'`)

const basic = (v: string): string =>
  `"${v.replace(TO_ESCAPE, c => ESCAPED[c] ?? `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)}"`

function multiLine(v: string, eol: string): string | null {
  if (!v.includes('\n') || v.includes("'''") || NOT_MULTI.test(v)) return null
  return `'''${eol}${eol === '\n' ? v : v.split('\n').join(eol)}'''`
}

function serialize(v: TomlValue, eol: string): string {
  if (typeof v === 'boolean' || typeof v === 'number') return String(v)
  if (Array.isArray(v)) return `[${v.map(x => literal(x) ?? basic(x)).join(', ')}]`
  return literal(v) ?? multiLine(v, eol) ?? basic(v)
}

const KEY_ORDER = ['value', 'env', 'command', 'note', 'hidden', 'readonly', 'owner', 'origin', 'updated'] as const
type FileKey = (typeof KEY_ORDER)[number]

// The keys a record needs in the file: its definition and every field off its default.
function wanted(rec: PersonRecord): Map<FileKey, TomlValue> {
  const m = new Map<FileKey, TomlValue>()
  if ('content' in rec.def) m.set('value', rec.def.content)
  else if ('env' in rec.def) m.set('env', rec.def.env)
  else m.set('command', rec.def.command)
  if (rec.note !== '') m.set('note', rec.note)
  if (rec.hidden) m.set('hidden', true)
  if (rec.readonly) m.set('readonly', true)
  if (rec.owner !== 'person') m.set('owner', rec.owner)
  if (rec.origin !== 'person') m.set('origin', rec.origin)
  if (rec.updated !== null) m.set('updated', rec.updated)
  return m
}

// The value a key stands for when the file leaves it out.
function defaultOf(k: string): TomlValue | undefined {
  switch (k) {
    case 'note':
      return ''
    case 'hidden':
    case 'readonly':
      return false
    case 'owner':
    case 'origin':
      return 'person'
    default:
      return undefined
  }
}

function same(a: TomlValue | undefined, b: TomlValue | undefined): boolean {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => x === b[i])
  return a === b
}

export function newSpaceFile(kind: SpaceKind, root: string): string {
  return kind === 'PROJECT' ? `version = 1\nroot = ${serialize(root, '\n')}\n` : 'version = 1\n'
}

// `root`: the file's root before the write (PROJECT), so the caller needs no parse of its own (P2, round 15)
export type WriteResult =
  | { kind: 'ok'; text: string; root: string | null }
  | { kind: 'unreadable'; line: number; reason: string }
  | { kind: 'too-big'; root: string | null }

// [SP_NVAL_02_09] WriteEntry's text: `rec` replaces (or adds) the table `name`, null deletes it. Lines
// outside the table stay byte for byte, CRLF and a missing final newline included; inside it, a key
// whose value holds stays untouched, a changed key keeps its indent and trailing comment, a key the
// record no longer needs goes, a new key goes after the table's last key. The new text must read back
// with this table as asked (the guard of I4) and fit FILE_MAX.
export function writeTable(text: string, kind: SpaceKind, name: string, rec: PersonRecord | null): WriteResult {
  const r = parseDoc(text, kind)
  if (r.kind === 'error') return { kind: 'unreadable', line: r.line, reason: r.reason }
  const doc = r.doc
  const t = doc.tables.get(name)
  if (rec === null && !t) return { kind: 'ok', text, root: doc.root }
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  const L = doc.lines.slice()
  // a file without a final newline: work as if it had one, and take it away at the end
  const unfinished = text !== '' && !text.endsWith('\n')
  if (unfinished) L[L.length - 1] += eol
  let keepFinal = false
  if (rec === null && t) {
    let end = t.last
    if (end + 1 < L.length && body(L[end + 1]!).trim() === '') end++
    keepFinal = end === L.length - 1 // the file's last line goes: the line now last keeps its newline (I4)
    L.splice(t.header, end - t.header + 1)
  } else if (rec !== null && !t) {
    // a new table at the end, after one blank line
    if (L.length > 0 && body(L[L.length - 1]!).trim() !== '') L.push(eol)
    L.push(`[${name}]${eol}`)
    for (const [k, v] of wanted(rec)) L.push(`${k} = ${serialize(v, eol)}${eol}`)
  } else if (rec !== null && t) {
    const want = wanted(rec)
    const edits: { start: number; end: number; lines: string }[] = []
    for (const [k, span] of t.keys) {
      const now = t.fields.get(k)
      const next = want.get(k as FileKey)
      if (next === undefined) {
        const definition = k === 'value' || k === 'env' || k === 'command'
        if (!definition && same(now, defaultOf(k))) continue // an explicit default the person wrote stays
        edits.push({ start: span.start, end: span.end, lines: '' })
      } else if (!same(now, next)) {
        edits.push({ start: span.start, end: span.end, lines: `${span.indent}${k} = ${serialize(next, eol)}${span.tail}${eol}` })
      }
    }
    let inserts = ''
    for (const k of KEY_ORDER) {
      const v = want.get(k)
      if (v !== undefined && !t.keys.has(k)) inserts += `${k} = ${serialize(v, eol)}${eol}`
    }
    if (inserts) edits.push({ start: t.last + 1, end: t.last, lines: inserts })
    edits.sort((a, b) => b.start - a.start)
    for (const e of edits) L.splice(e.start, Math.max(e.end - e.start + 1, 0), ...(e.lines ? [e.lines] : []))
  }
  let out = L.join('')
  if (unfinished && !keepFinal && out.endsWith(eol)) out = out.slice(0, -eol.length)
  const back = parseSpaceFile(out, kind)
  if (back.kind === 'error') return { kind: 'unreadable', line: back.line, reason: WRITE_CHECK_FAILED }
  const got = back.entries.get(name)
  if (rec === null ? got !== undefined : !got || !sameRecord(got, rec)) return { kind: 'unreadable', line: 0, reason: WRITE_CHECK_FAILED }
  if (utf8Bytes(out) > FILE_MAX) return { kind: 'too-big', root: doc.root }
  return { kind: 'ok', text: out, root: doc.root }
}

function sameRecord(a: PersonRecord, b: PersonRecord): boolean {
  const da = wanted(a)
  const db = wanted(b)
  if (da.size !== db.size) return false
  for (const [k, v] of da) if (!same(v, db.get(k))) return false
  return true
}
