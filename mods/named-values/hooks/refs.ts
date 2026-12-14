// [SP_NVAL_01_05] [SP_NVAL_02_01] [SP_NVAL_02_03] The references core: the grammar of ※ references,
// ParseItems, Expand over a resolve port, ShellQuote and RefText. Pure: Resolve (sources, NoteUsed) stays
// behind the port. Text the model or a person writes is decided by an index scan (PERF-01).

import {
  ARROW,
  BUILTIN_SET,
  CAPTURE_MODIFIERS,
  DEPTH_MAX,
  EXPAND_CHARS_MAX,
  EXPAND_REFS_MAX,
  EXPANSION_OVER_LIMIT,
  FALLBACK_CLOSE,
  FALLBACK_OPEN,
  MARK,
  MOD_OVERWRITE,
  MOD_SEP,
  MOD_SH,
  MOD_SHOW,
  MODIFIERS,
  SKILL_PREFIX,
  NAME_MAX,
  SPACE_SEP,
  SPACE_SET,
  UNEXPANDED_FIELDS,
  type CaptureModifier,
  type Modifier,
  type NvCode,
  type Space,
} from './texts'

// ---- [SP_NVAL_01_10] Item and Error

export interface TextItem {
  kind: 'text'
  text: string
}

export interface RefItem {
  kind: 'ref'
  space: Space | null // null: shadowing (SESSION, then PROJECT, then GLOBAL)
  name: string
  sh: boolean
  fallback: string | null
  raw: string
}

export interface CaptureItem {
  kind: 'capture'
  name: string
  show: boolean
  overwrite: boolean
  raw: string
}

export type Item = TextItem | RefItem | CaptureItem

export interface NvError {
  code: NvCode
  raw: string // the characters of the reference or mark it concerns; never value content
  ref: string | null // RefText of the found value it concerns (cycle, depth, source, file, nested reference)
  reason: string | null // the reason of a source, a file or the work limit; never content or command output
}

export interface Parsed {
  items: Item[]
  errors: NvError[]
}

// ---- [SP_NVAL_01_07] RefText and [SP_NVAL_02_03] ShellQuote

export const refText = (space: Space, name: string): string => `${MARK}${space}${SPACE_SEP}${name}`

export const shellQuote = (s: string): string => `'${s.split("'").join("'\\''")}'`

// ---- [SP_NVAL_01_05] grammar helpers

// The name grammar for a whole string (a file's table, a session record, an env variable): one home for
// toml.ts and space.ts (STRUCT-01); one class with a quantifier, no adjacent quantifiers (PERF-01).
const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/
export const isIdent = (s: string): boolean => IDENT.test(s)
export const isName = (s: string): boolean => s.length <= NAME_MAX && IDENT.test(s)
// [SP_NVAL_01_06] [C_NVAL_DEC_21] a name of the built-in constants of the skill folders: the prefix is reserved whole
export const isSkillName = (s: string): boolean => s.startsWith(SKILL_PREFIX)
export const isReserved = (s: string): boolean => SPACE_SET.has(s) || BUILTIN_SET.has(s) || isSkillName(s)
// [SP_NVAL_01_06] [SP_NVAL_03_01] A file (the person's TOML, a session's space.json) refuses only a space name: a
// value named as a built-in, which may have become built-in after it was written, stays and RUNTIME shadows it.
export const isSpaceName = (s: string): boolean => SPACE_SET.has(s)

const isFirst = (c: string): boolean => (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || c === '_'
const isNameChar = (c: string): boolean => isFirst(c) || (c >= '0' && c <= '9')

// End of the identifier starting at `from` (the first index past its last name character).
const scanName = (text: string, from: number): number => {
  let e = from
  while (e < text.length && isNameChar(text.charAt(e))) e++
  return e
}

// `@word` modifiers from `from`: a word counts when it is one of `words` and no name character follows it
// (scanName takes the whole word, so `@shop` is the word `shop`, not `sh`); anything else ends the run.
const scanModifiers = <W extends string>(text: string, from: number, words: readonly W[], seen: Set<W>): number => {
  let e = from
  while (text.charAt(e) === MOD_SEP) {
    const end = scanName(text, e + 1)
    const word = text.slice(e + 1, end) as W
    if (!words.includes(word)) break // words: one or two fixed entries, not input
    seen.add(word)
    e = end
  }
  return e
}

const error = (code: NvCode, raw: string, ref: string | null = null, reason: string | null = null): NvError => ({
  code,
  raw,
  ref,
  reason,
})

// ---- [SP_NVAL_02_01] ParseItems

export function parseItems(text: string, inValue: boolean): Parsed {
  const items: Item[] = []
  const errors: NvError[] = []
  let literal = '' // adjacent literal pieces are merged
  const flush = (): void => {
    if (literal !== '') items.push({ kind: 'text', text: literal })
    literal = ''
  }
  let i = 0
  for (;;) {
    const j = text.indexOf(MARK, i)
    if (j < 0) {
      literal += text.slice(i)
      break
    }
    literal += text.slice(i, j)
    const next = text.charAt(j + 1)
    if (next === MARK) {
      // escape: one literal ※
      literal += MARK
      i = j + 2
    } else if (next === ARROW && !inValue && isFirst(text.charAt(j + 2))) {
      i = parseCapture(text, j, items, errors, flush, piece => (literal += piece))
    } else if (isFirst(next)) {
      i = parseRef(text, j, items, errors, flush, piece => (literal += piece))
    } else {
      // ※ before anything else (space, digit, non-Latin letter, end, or → with no name) is literal text
      literal += MARK
      i = j + 1
    }
  }
  flush()
  return { items, errors }
}

// A failed reference or mark stays in the items as literal text; its error refuses the call.
function parseCapture(
  text: string,
  j: number,
  items: Item[],
  errors: NvError[],
  flush: () => void,
  literal: (piece: string) => void,
): number {
  const start = j + 2
  let e = scanName(text, start)
  const ident = text.slice(start, e)
  if (SPACE_SET.has(ident)) {
    if (text.startsWith(SPACE_SEP, e)) {
      // a capture goes into SESSION only: ※→PROJECT::x
      e = scanName(text, e + SPACE_SEP.length)
      errors.push(error('NV_BAD_NAME', text.slice(j, e)))
    } else {
      errors.push(error('NV_RESERVED', text.slice(j, e)))
    }
    literal(text.slice(j, e))
    return e
  }
  if (BUILTIN_SET.has(ident) || isSkillName(ident)) {
    // ※session_id leads to RUNTIME, so a value of that name could never be reached; a SKILL_PREFIX name is
    // reserved whole ([SP_NVAL_01_05], [C_NVAL_DEC_21])
    errors.push(error('NV_RESERVED', text.slice(j, e)))
    literal(text.slice(j, e))
    return e
  }
  if (ident.length > NAME_MAX) {
    errors.push(error('NV_BAD_NAME', text.slice(j, e)))
    literal(text.slice(j, e))
    return e
  }
  const seen = new Set<CaptureModifier>()
  e = scanModifiers(text, e, CAPTURE_MODIFIERS, seen)
  flush()
  items.push({ kind: 'capture', name: ident, show: seen.has(MOD_SHOW), overwrite: seen.has(MOD_OVERWRITE), raw: text.slice(j, e) })
  return e
}

function parseRef(
  text: string,
  j: number,
  items: Item[],
  errors: NvError[],
  flush: () => void,
  literal: (piece: string) => void,
): number {
  let e = scanName(text, j + 1)
  const ident = text.slice(j + 1, e)
  let space: Space | null = null
  let name = ident
  if (SPACE_SET.has(ident)) {
    if (!text.startsWith(SPACE_SEP, e)) {
      errors.push(error('NV_RESERVED', text.slice(j, e)))
      literal(text.slice(j, e))
      return e
    }
    const nameAt = e + SPACE_SEP.length
    if (!isFirst(text.charAt(nameAt))) {
      // a space with no name after ::
      errors.push(error('NV_BAD_NAME', text.slice(j, nameAt)))
      literal(text.slice(j, nameAt))
      return nameAt
    }
    e = scanName(text, nameAt)
    space = ident as Space
    name = text.slice(nameAt, e)
  }
  if (name.length > NAME_MAX) {
    errors.push(error('NV_BAD_NAME', text.slice(j, e)))
    literal(text.slice(j, e))
    return e
  }
  const seen = new Set<Modifier>()
  e = scanModifiers(text, e, MODIFIERS, seen)
  let fallback: string | null = null
  if (text.charAt(e) === FALLBACK_OPEN) {
    // up to the first »; with none to the end of the string, « is literal text after the reference
    const close = text.indexOf(FALLBACK_CLOSE, e + 1)
    if (close >= 0) {
      fallback = text.slice(e + 1, close)
      e = scanModifiers(text, close + 1, MODIFIERS, seen) // ※n«x»@sh ≡ ※n@sh«x» ([SP_NVAL_DEC_04])
    }
  }
  flush()
  items.push({ kind: 'ref', space, name, sh: seen.has(MOD_SH), fallback, raw: text.slice(j, e) })
  return e
}

// ---- [SP_NVAL_02_03] Expand

// What Resolve ([SP_NVAL_02_02]) answers for one (space, name) of one operation.
export type Resolved =
  | { kind: 'found'; ref: string; content: string; capture: boolean } // capture: origin = capture (opaque)
  | { kind: 'missing'; reason?: string } // NV_UNKNOWN_NAME: the fallback applies; reason names a built-in the session has not
  | { kind: 'error'; code: NvCode; ref: string | null; reason: string | null } // no fallback saves these

export interface ResolvePort {
  resolve(name: string, space: Space | null): Promise<Resolved>
}

export interface Capture {
  name: string
  show: boolean
  overwrite: boolean
}

export type Expanded =
  | { kind: 'ok'; input: Record<string, unknown>; changed: boolean; capture: Capture | null }
  | { kind: 'refused'; errors: NvError[] }

class OverLimit {}

// The state of one Expand: one call's input ([SP_NVAL_DEC_10]: the work limit counts every inserted
// reference and every parsed or appended character; parses and resolutions are kept per call).
interface Run {
  port: ResolvePort
  refs: number
  chars: number
  parsed: Map<string, Parsed> // RefText → the parse of that value's content
  resolved: Map<string, Promise<Resolved>> // (space, name) → Resolve
  errors: NvError[]
  sites: Set<string> // (code, raw, ref) of the errors so far: one error per site
  capture: Capture | null
  current: string // raw of the input reference being expanded, '' between references, for NV_TOO_BIG
}

const charge = (run: Run, refs: number, chars: number): void => {
  run.refs += refs
  run.chars += chars
  if (run.refs > EXPAND_REFS_MAX || run.chars > EXPAND_CHARS_MAX) throw new OverLimit()
}

// A reference inside a value Expand passes many times gives one error, not one per visit (PERF-02).
const addError = (run: Run, e: NvError): void => {
  const site = `${e.code}\u0000${e.raw}\u0000${e.ref ?? ''}`
  if (run.sites.has(site)) return
  run.sites.add(site)
  run.errors.push(e)
}

export async function expand(
  tool: string,
  input: Record<string, unknown>,
  port: ResolvePort,
  ownTool: string,
): Promise<Expanded> {
  if (tool === ownTool) return { kind: 'ok', input, changed: false, capture: null }
  const skip = new Set(Object.hasOwn(UNEXPANDED_FIELDS, tool) ? UNEXPANDED_FIELDS[tool] : [])
  const run: Run = { port, refs: 0, chars: 0, parsed: new Map(), resolved: new Map(), errors: [], sites: new Set(), capture: null, current: '' }
  let out: Record<string, unknown> = input
  try {
    for (const key of Object.keys(input)) {
      if (skip.has(key)) continue
      const value = input[key]
      const next = await walk(run, value)
      if (next !== value) {
        if (out === input) out = { ...input }
        out[key] = next
      }
    }
  } catch (e) {
    if (!(e instanceof OverLimit)) throw e
    addError(run, error('NV_TOO_BIG', run.current, null, EXPANSION_OVER_LIMIT))
  }
  if (run.errors.length > 0) return { kind: 'refused', errors: run.errors }
  return { kind: 'ok', input: out, changed: out !== input, capture: run.capture }
}

// Every string value at any depth of objects and arrays; keys and other values stay. The same object
// comes back when nothing in it changed.
async function walk(run: Run, value: unknown): Promise<unknown> {
  if (typeof value === 'string') return expandField(run, value)
  if (Array.isArray(value)) {
    let copy: unknown[] | null = null
    for (let k = 0; k < value.length; k++) {
      const next = await walk(run, value[k])
      if (next !== value[k]) {
        if (copy === null) copy = value.slice()
        copy[k] = next
      }
    }
    return copy ?? value
  }
  if (value !== null && typeof value === 'object') {
    const obj = value as Record<string, unknown>
    let copy: Record<string, unknown> | null = null
    for (const key of Object.keys(obj)) {
      const next = await walk(run, obj[key])
      if (next !== obj[key]) {
        if (copy === null) copy = { ...obj }
        copy[key] = next
      }
    }
    return copy ?? value
  }
  return value
}

// A field without ※ is neither parsed nor counted: a large input with no references stays clear of the limit.
async function expandField(run: Run, field: string): Promise<string> {
  if (!field.includes(MARK)) return field
  run.current = ''
  charge(run, 0, field.length)
  const { items, errors } = parseItems(field, false)
  for (const e of errors) addError(run, e)
  let out = ''
  for (const item of items) {
    if (item.kind === 'text') {
      charge(run, 0, item.text.length)
      out += item.text
    } else if (item.kind === 'capture') {
      // the mark's characters are cut; one capture per call, over all fields ([SP_NVAL_DEC_05])
      if (run.capture !== null) addError(run, error('NV_CAPTURE_TWICE', item.raw))
      else run.capture = { name: item.name, show: item.show, overwrite: item.overwrite }
    } else {
      run.current = item.raw
      const s = await insert(run, item, 0, [], null)
      charge(run, 0, s.length)
      run.current = ''
      out += s
    }
  }
  return out // a field whose items failed is not used: the call is refused
}

// `container`: RefText of the value whose content holds `ref` (null for the input itself).
// `stack`: the values being expanded above `ref`; at most DEPTH_MAX + 1 entries.
async function insert(run: Run, ref: RefItem, depth: number, stack: readonly string[], container: string | null): Promise<string> {
  charge(run, 1, 0) // every reference counts, the one a fallback answers too
  if (depth > DEPTH_MAX) {
    addError(run, error('NV_DEPTH', ref.raw, container))
    return ''
  }
  const key = `${ref.space ?? ''}${SPACE_SEP}${ref.name}`
  let pending = run.resolved.get(key)
  if (pending === undefined) {
    pending = run.port.resolve(ref.name, ref.space)
    run.resolved.set(key, pending)
  }
  const r = await pending
  let content: string
  if (r.kind === 'missing') {
    if (ref.fallback === null) {
      addError(run, error('NV_UNKNOWN_NAME', ref.raw, container, r.reason ?? null))
      return ''
    }
    content = ref.fallback // literal: no references are looked for in it
  } else if (r.kind === 'error') {
    addError(run, error(r.code, ref.raw, r.ref ?? container, r.reason))
    return ''
  } else if (r.capture) {
    content = r.content // a captured value is opaque in any space ([SP_NVAL_03_02] I7)
  } else {
    if (stack.includes(r.ref)) {
      addError(run, error('NV_CYCLE', ref.raw, r.ref))
      return ''
    }
    content = await expandValue(run, r.ref, r.content, depth + 1, [...stack, r.ref])
  }
  return ref.sh ? shellQuote(content) : content
}

async function expandValue(run: Run, at: string, content: string, depth: number, stack: readonly string[]): Promise<string> {
  let parsed = run.parsed.get(at)
  if (parsed === undefined) {
    charge(run, 0, content.length)
    parsed = parseItems(content, true) // ※→ in a value's content is literal text
    run.parsed.set(at, parsed)
    for (const e of parsed.errors) addError(run, { ...e, ref: e.ref ?? at }) // once per value
  }
  let out = ''
  for (const item of parsed.items) {
    if (item.kind === 'text') {
      charge(run, 0, item.text.length)
      out += item.text
    } else if (item.kind === 'ref') {
      const s = await insert(run, item, depth, stack, at)
      charge(run, 0, s.length)
      out += s
    }
  }
  return out
}
