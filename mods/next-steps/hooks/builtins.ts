// [PL_NEXT_P3] [SP_NEXT_01_02] [SP_NEXT_03_02] The global names and the methods of the plan language, and the access to
// a value's names: a name outside SP_NEXT_01_02 is `TypeError: <name> is not in the plan language` (a variable —
// `ReferenceError`, in the interpreter). A method runs on the host's own function where JavaScript has one: its
// arguments are the plan's values (a regular expression is unwrapped), its callbacks call back into the interpreter.
// `matchAll`, `keys`, `values` and `entries` give arrays.

import {
  MAX_ITEMS,
  MAX_STRING_CHARS,
  notInLanguage,
  PREVIEW_CHARS,
  PREVIEW_COUNT,
  PROMISE_ALL_ARRAY,
  REGEX_FLAGS,
  STRING_TOO_LONG,
  TOO_MANY_ITEMS,
} from './texts'
import {
  CallValue,
  checkItems,
  checkStr,
  Closure,
  type CtorKind,
  type Cx,
  ErrorValue,
  type ErrorKind,
  isCallable,
  isHost,
  isIndexKey,
  logLine,
  MapValue,
  NativeFn,
  type NativeImpl,
  ownKeys,
  preview,
  RegExpValue,
  ScriptObject,
  SetValue,
  StaticHost,
  typeOf,
  type Value,
} from './values'

// ---------------------------------------------------------------------------------------------------------------
// Keys and checks
// ---------------------------------------------------------------------------------------------------------------

/** A property key: a number for an array index, else a string (JavaScript's ToPropertyKey). */
export function propKey(v: Value): string | number {
  if (typeof v === 'number' && v >>> 0 === v && v !== 4294967295) return v
  const s = typeof v === 'string' ? v : String(v)
  return isIndexKey(s) ? Number(s) : s
}

/** A string that reads as a number but is no index (`-1`, `1.5`): an array or a string gives undefined for it. */
const numericName = (k: string): boolean => k !== '' && String(Number(k)) === k

/** A string of `units` UTF-16 units is surely over MAX_STRING_CHARS code points: checked before it is built. */
const surelyTooLong = (units: number): boolean => units > 2 * MAX_STRING_CHARS

const out = (name: string, cx: Cx): unknown => cx.fail('TypeError', notInLanguage(name))

/** The callback a method takes: a function of the script or a built-in one. */
function callback(v: Value, cx: Cx, method: string): Value {
  if (!isCallable(v)) throw cx.fail('TypeError', `${represent1(v)} passed to ${method} is not a function`)
  return v
}

const represent1 = (v: Value): string => (typeof v === 'string' ? JSON.stringify(v) : v === undefined ? 'undefined' : typeOf(v))

const unwrap = (v: Value): unknown => (v instanceof RegExpValue ? v.re : v)

/** A regex match as the plan sees it: the host's array with `index`, `input` and `groups` (a plain object). */
function matchValue(m: RegExpMatchArray | RegExpExecArray | null): Value {
  if (m === null) return null
  const a = Array.from(m, x => x as Value)
  const own = a as unknown as { index?: number; input?: string; groups?: Value }
  if (m.index !== undefined) own.index = m.index
  if (m.input !== undefined) own.input = m.input
  own.groups = m.groups === undefined ? undefined : groupsValue(m.groups)
  return a
}

function groupsValue(g: Record<string, string | undefined>): ScriptObject {
  const o = new ScriptObject()
  for (const k of Object.keys(g)) o.props.set(k, g[k])
  return o
}

// ---------------------------------------------------------------------------------------------------------------
// Methods of the language's values (SP_NEXT_01_02)
// ---------------------------------------------------------------------------------------------------------------

type Table = ReadonlyMap<string, NativeImpl>

/** A host method of String.prototype called on the string with the plan's arguments; a string result is checked. */
function hostString(name: keyof string): NativeImpl {
  const f = String.prototype[name] as unknown as (...a: unknown[]) => unknown
  return (args, cx, self) => {
    const r = f.apply(self as string, args.map(unwrap)) as Value
    return typeof r === 'string' ? checkStr(r, cx) : r
  }
}

function replacer(fn: Value, cx: Cx, site: number): (...m: unknown[]) => string {
  return (...m: unknown[]) => {
    const last = m[m.length - 1]
    const args: Value[] = m.map(x => x as Value)
    if (last !== null && typeof last === 'object') args[args.length - 1] = groupsValue(last as Record<string, string | undefined>)
    return String(cx.call(fn, args, site))
  }
}

function replaceMethod(all: boolean): NativeImpl {
  return (args, cx, self, site) => {
    const s = self as string
    const pattern = unwrap(args[0]) as string | RegExp
    const rep = args[1]
    const r = isCallable(rep)
      ? all
        ? s.replaceAll(pattern, replacer(rep, cx, site))
        : s.replace(pattern, replacer(rep, cx, site))
      : all
        ? s.replaceAll(pattern, String(rep))
        : s.replace(pattern, String(rep))
    return checkStr(r, cx)
  }
}

const STRING: Table = new Map<string, NativeImpl>([
  ['at', hostString('at')],
  ['charAt', hostString('charAt')],
  ['concat', hostString('concat')],
  ['includes', hostString('includes')],
  ['startsWith', hostString('startsWith')],
  ['endsWith', hostString('endsWith')],
  ['indexOf', hostString('indexOf')],
  ['lastIndexOf', hostString('lastIndexOf')],
  ['slice', hostString('slice')],
  ['substring', hostString('substring')],
  [
    'split',
    (args, cx, self) => {
      const sep = args[0] === undefined ? undefined : (unwrap(args[0]) as string | RegExp)
      const limit = args[1] === undefined ? MAX_ITEMS + 1 : Math.min(Number(args[1]) >>> 0, MAX_ITEMS + 1)
      return checkItems((self as string).split(sep as string, limit), cx)
    },
  ],
  ['trim', hostString('trim')],
  ['trimStart', hostString('trimStart')],
  ['trimEnd', hostString('trimEnd')],
  [
    'padStart',
    (args, cx, self) => {
      if (surelyTooLong(Number(args[0]))) throw cx.fail('RangeError', STRING_TOO_LONG)
      return checkStr((self as string).padStart(Number(args[0]), args[1] === undefined ? undefined : String(args[1])), cx)
    },
  ],
  [
    'padEnd',
    (args, cx, self) => {
      if (surelyTooLong(Number(args[0]))) throw cx.fail('RangeError', STRING_TOO_LONG)
      return checkStr((self as string).padEnd(Number(args[0]), args[1] === undefined ? undefined : String(args[1])), cx)
    },
  ],
  [
    'repeat',
    (args, cx, self) => {
      const s = self as string
      const n = Number(args[0])
      if (surelyTooLong(n * s.length)) throw cx.fail('RangeError', STRING_TOO_LONG)
      return checkStr(s.repeat(n), cx)
    },
  ],
  ['replace', replaceMethod(false)],
  ['replaceAll', replaceMethod(true)],
  [
    'match',
    (args, cx, self) => {
      const re = args[0] instanceof RegExpValue ? args[0].re : new RegExp(args[0] === undefined ? '(?:)' : String(args[0]))
      if (re.global) {
        const m = (self as string).match(re)
        return m === null ? null : checkItems(Array.from(m, x => x as Value), cx)
      }
      return matchValue((self as string).match(re))
    },
  ],
  [
    'matchAll',
    (args, cx, self) => {
      const re = args[0] instanceof RegExpValue ? args[0].re : new RegExp(String(args[0]), 'g')
      const all: Value[] = []
      for (const m of (self as string).matchAll(re)) {
        all.push(matchValue(m))
        if (all.length > MAX_ITEMS) throw cx.fail('RangeError', TOO_MANY_ITEMS)
      }
      return all
    },
  ],
  ['search', hostString('search')],
  ['toLowerCase', hostString('toLowerCase')],
  ['toUpperCase', hostString('toUpperCase')],
  ['localeCompare', hostString('localeCompare')],
])

/** A host method of Array.prototype with the plan's arguments. */
function hostArray(name: keyof unknown[]): NativeImpl {
  const f = Array.prototype[name] as unknown as (...a: unknown[]) => unknown
  return (args, _cx, self) => f.apply(self as Value[], args) as Value
}

/** A host method of Array.prototype whose first argument is a callback `(value, index, array)`. */
function arrayCallback(name: keyof unknown[]): NativeImpl {
  const f = Array.prototype[name] as unknown as (...a: unknown[]) => unknown
  return (args, cx, self, site) => {
    const fn = callback(args[0], cx, name as string)
    return f.call(self, (v: Value, i: number, a: Value[]) => cx.call(fn, [v, i, a], site)) as Value
  }
}

function joinArray(a: readonly Value[], sep: string, cx: Cx): string {
  const parts: string[] = []
  let size = 0
  for (let i = 0; i < a.length; i++) {
    const x = a[i]
    const s = x === null || x === undefined ? '' : String(x)
    size += s.length + (i > 0 ? sep.length : 0)
    if (surelyTooLong(size)) throw cx.fail('RangeError', STRING_TOO_LONG)
    parts.push(s)
  }
  return checkStr(parts.join(sep), cx)
}

const ARRAY: Table = new Map<string, NativeImpl>([
  ['at', hostArray('at')],
  [
    'push',
    (args, cx, self) => {
      const a = self as Value[]
      if (a.length + args.length > MAX_ITEMS) throw cx.fail('RangeError', TOO_MANY_ITEMS)
      for (const x of args) a.push(x)
      return a.length
    },
  ],
  ['pop', hostArray('pop')],
  ['shift', hostArray('shift')],
  [
    'unshift',
    (args, cx, self) => {
      const a = self as Value[]
      if (a.length + args.length > MAX_ITEMS) throw cx.fail('RangeError', TOO_MANY_ITEMS)
      return a.unshift(...args)
    },
  ],
  [
    'splice',
    (args, cx, self) => {
      const a = self as Value[]
      if (a.length + Math.max(0, args.length - 2) > MAX_ITEMS) throw cx.fail('RangeError', TOO_MANY_ITEMS)
      return (Array.prototype.splice as (...x: unknown[]) => Value[]).apply(a, args)
    },
  ],
  ['slice', hostArray('slice')],
  [
    'concat',
    (args, cx, self) => {
      let n = (self as Value[]).length
      for (const x of args) n += Array.isArray(x) ? x.length : 1
      if (n > MAX_ITEMS) throw cx.fail('RangeError', TOO_MANY_ITEMS)
      return (self as Value[]).concat(...(args as Value[][]))
    },
  ],
  ['join', (args, cx, self) => joinArray(self as Value[], args[0] === undefined ? ',' : String(args[0]), cx)],
  ['reverse', hostArray('reverse')],
  [
    'sort',
    (args, cx, self, site) => {
      const a = self as Value[]
      if (args[0] === undefined) return a.sort()
      const fn = callback(args[0], cx, 'sort')
      return a.sort((x, y) => Number(cx.call(fn, [x, y], site)))
    },
  ],
  ['indexOf', hostArray('indexOf')],
  ['lastIndexOf', hostArray('lastIndexOf')],
  ['includes', hostArray('includes')],
  ['find', arrayCallback('find')],
  ['findIndex', arrayCallback('findIndex')],
  ['findLast', arrayCallback('findLast')],
  ['findLastIndex', arrayCallback('findLastIndex')],
  ['filter', arrayCallback('filter')],
  ['map', arrayCallback('map')],
  ['flatMap', (args, cx, self, site) => checkItems(arrayCallback('flatMap')(args, cx, self, site) as Value[], cx)],
  [
    'flat',
    (args, cx, self) => {
      const flat = Array.prototype.flat as (this: unknown[], depth: number) => unknown[]
      return checkItems(flat.call(self as Value[], args[0] === undefined ? 1 : Number(args[0])) as Value[], cx)
    },
  ],
  ['forEach', arrayCallback('forEach')],
  ['some', arrayCallback('some')],
  ['every', arrayCallback('every')],
  [
    'reduce',
    (args, cx, self, site) => {
      const fn = callback(args[0], cx, 'reduce')
      const step = (acc: Value, v: Value, i: number, a: Value[]): Value => cx.call(fn, [acc, v, i, a], site)
      const a = self as Value[]
      return args.length > 1 ? a.reduce(step, args[1]) : a.reduce(step)
    },
  ],
  ['keys', (_args, _cx, self) => Array.from((self as Value[]).keys())],
  ['entries', (_args, _cx, self) => Array.from((self as Value[]).entries(), ([i, v]) => [i, v])],
])

function sizeCheck(size: number, cx: Cx): void {
  if (size >= MAX_ITEMS) throw cx.fail('RangeError', TOO_MANY_ITEMS)
}

const MAP: Table = new Map<string, NativeImpl>([
  ['get', (args, _cx, self) => (self as MapValue).map.get(args[0])],
  [
    'set',
    (args, cx, self) => {
      const m = (self as MapValue).map
      if (!m.has(args[0])) sizeCheck(m.size, cx)
      m.set(args[0], args[1])
      return self
    },
  ],
  ['has', (args, _cx, self) => (self as MapValue).map.has(args[0])],
  ['delete', (args, _cx, self) => (self as MapValue).map.delete(args[0])],
  [
    'clear',
    (_args, _cx, self) => {
      ;(self as MapValue).map.clear()
      return undefined
    },
  ],
  ['keys', (_args, _cx, self) => [...(self as MapValue).map.keys()]],
  ['values', (_args, _cx, self) => [...(self as MapValue).map.values()]],
  ['entries', (_args, _cx, self) => [...(self as MapValue).map].map(([k, v]) => [k, v])],
  [
    'forEach',
    (args, cx, self, site) => {
      const fn = callback(args[0], cx, 'forEach')
      for (const [k, v] of (self as MapValue).map) cx.call(fn, [v, k, self], site)
      return undefined
    },
  ],
])

const SET: Table = new Map<string, NativeImpl>([
  [
    'add',
    (args, cx, self) => {
      const s = (self as SetValue).set
      if (!s.has(args[0])) sizeCheck(s.size, cx)
      s.add(args[0])
      return self
    },
  ],
  ['has', (args, _cx, self) => (self as SetValue).set.has(args[0])],
  ['delete', (args, _cx, self) => (self as SetValue).set.delete(args[0])],
  [
    'clear',
    (_args, _cx, self) => {
      ;(self as SetValue).set.clear()
      return undefined
    },
  ],
  ['keys', (_args, _cx, self) => [...(self as SetValue).set]],
  ['values', (_args, _cx, self) => [...(self as SetValue).set]],
  ['entries', (_args, _cx, self) => [...(self as SetValue).set].map(v => [v, v])],
  [
    'forEach',
    (args, cx, self, site) => {
      const fn = callback(args[0], cx, 'forEach')
      for (const v of (self as SetValue).set) cx.call(fn, [v, v, self], site)
      return undefined
    },
  ],
])

const REGEXP: Table = new Map<string, NativeImpl>([
  ['test', (args, _cx, self) => (self as RegExpValue).re.test(String(args[0]))],
  ['exec', (args, _cx, self) => matchValue((self as RegExpValue).re.exec(String(args[0])))],
])

/** Names a plain object of JavaScript inherits; the plan's object has none of them. */
const OBJECT_INHERITED: ReadonlySet<string> = new Set([
  'toString',
  'toLocaleString',
  'valueOf',
  'hasOwnProperty',
  'isPrototypeOf',
  'propertyIsEnumerable',
  'constructor',
])

// ---------------------------------------------------------------------------------------------------------------
// Access to names
// ---------------------------------------------------------------------------------------------------------------

const bound = (name: string, impl: NativeImpl, self: Value): NativeFn => new NativeFn(name, (args, cx, _s, site) => impl(args, cx, self, site))

function nullish(o: null | undefined, key: string | number, cx: Cx, verb: 'read' | 'set'): unknown {
  return cx.fail('TypeError', `Cannot ${verb === 'read' ? 'read' : 'set'} properties of ${String(o)} (${verb === 'read' ? 'reading' : 'setting'} '${String(key)}')`)
}

function tableOf(o: Value): Table | null {
  if (typeof o === 'string') return STRING
  if (Array.isArray(o)) return ARRAY
  if (o instanceof MapValue) return MAP
  if (o instanceof SetValue) return SET
  if (o instanceof RegExpValue) return REGEXP
  if (o instanceof ScriptObject) return o.methods
  return null
}

/** The value of a name that is no method: a property of a plain object, an array's or a string's index or length, a
 *  Map's size…; `missing` when the value has no such name in the language. */
const MISSING = Symbol('missing')
function propertyOf(o: Value, key: string | number): Value | typeof MISSING {
  if (typeof o === 'string') {
    if (typeof key === 'number') return key < o.length ? o[key] : undefined
    if (key === 'length') return o.length
    return numericName(key) ? undefined : MISSING
  }
  if (o === null || typeof o !== 'object') return MISSING
  if (o instanceof ScriptObject) {
    const k = String(key)
    return o.methods !== null && !o.props.has(k) && o.methods.has(k) ? MISSING : o.props.get(k)
  }
  if (Array.isArray(o)) {
    if (typeof key === 'number') return o[key]
    if (key === 'length') return o.length
    if (Object.hasOwn(o, key)) return (o as unknown as Record<string, Value>)[key]
    return numericName(key) ? undefined : MISSING
  }
  if (o instanceof MapValue) return key === 'size' ? o.map.size : MISSING
  if (o instanceof SetValue) return key === 'size' ? o.set.size : MISSING
  if (o instanceof RegExpValue) {
    if (key === 'source') return o.re.source
    if (key === 'flags') return o.re.flags
    if (key === 'lastIndex') return o.re.lastIndex
    return MISSING
  }
  if (o instanceof ErrorValue) {
    if (key === 'name') return o.name
    if (key === 'message') return o.message
    const x = o.extra?.get(String(key))
    return x === undefined && !(o.extra?.has(String(key)) ?? false) ? MISSING : x
  }
  if (o instanceof NativeFn) {
    const m = o.members?.get(String(key))
    return m === undefined ? MISSING : m
  }
  if (o instanceof CallValue) {
    const m = o.methods?.get(String(key))
    return m === undefined ? MISSING : m
  }
  if (isHost(o)) {
    const m = o.get(String(key))
    return m === undefined ? MISSING : m
  }
  return MISSING
}

const nameOf = (o: Value, key: string | number): string => (isHost(o) ? `${o.host}.${String(key)}` : o instanceof NativeFn ? `${o.name}.${String(key)}` : String(key))

/** `o[key]` / `o.key` (SP_NEXT_03_02: a name outside the language is a TypeError). */
export function getMember(o: Value, key: string | number, cx: Cx): Value {
  if (o === null || o === undefined) throw nullish(o, key, cx, 'read')
  const p = propertyOf(o, key)
  if (p !== MISSING) return p
  const m = typeof key === 'string' ? tableOf(o)?.get(key) : undefined
  if (m !== undefined) return bound(key as string, m, o)
  throw out(nameOf(o, key), cx)
}

/** The method `o.key` a call takes: a host method of the value's table (called with the value), or the value of
 *  the name (a function held in a property, a member of a built-in). */
export function getMethod(o: Value, key: string | number, cx: Cx): NativeImpl | Value {
  if (o === null || o === undefined) throw nullish(o, key, cx, 'read')
  if (typeof key === 'string' && !(o instanceof ScriptObject && o.props.has(key))) {
    const m = tableOf(o)?.get(key)
    if (m !== undefined) return m
  }
  const p = propertyOf(o, key)
  if (p === MISSING) throw out(nameOf(o, key), cx)
  if (p === undefined && o instanceof ScriptObject && typeof key === 'string' && OBJECT_INHERITED.has(key) && !o.props.has(key))
    throw out(key, cx)
  return p
}

/** `o[key] = v` (SP_NEXT_03_02). */
export function setMember(o: Value, key: string | number, v: Value, cx: Cx): void {
  if (o === null || o === undefined) throw nullish(o, key, cx, 'set')
  if (typeof o !== 'object') throw cx.fail('TypeError', `Cannot create property '${String(key)}' on ${typeof o} '${String(o)}'`)
  if (o instanceof ScriptObject) {
    o.props.set(String(key), v)
    return
  }
  if (Array.isArray(o)) {
    if (typeof key === 'number') {
      if (key >= MAX_ITEMS) throw cx.fail('RangeError', TOO_MANY_ITEMS)
      o[key] = v
      return
    }
    if (key === 'length') {
      const n = Number(v)
      if (!Number.isInteger(n) || n < 0) throw cx.fail('RangeError', 'Invalid array length')
      if (n > MAX_ITEMS) throw cx.fail('RangeError', TOO_MANY_ITEMS)
      o.length = n
      return
    }
    throw out(String(key), cx)
  }
  if (o instanceof RegExpValue && key === 'lastIndex') {
    o.re.lastIndex = Number(v)
    return
  }
  if (o instanceof ErrorValue && (key === 'name' || key === 'message')) {
    o[key] = checkStr(String(v), cx)
    return
  }
  throw out(nameOf(o, key), cx)
}

/** `delete o[key]`: a plain object's property or an array's item. */
export function deleteMember(o: Value, key: string | number, cx: Cx): boolean {
  if (o === null || o === undefined) throw cx.fail('TypeError', `Cannot convert ${String(o)} to object`)
  if (o instanceof ScriptObject) {
    o.props.delete(String(key))
    return true
  }
  if (Array.isArray(o) && typeof key === 'number') {
    delete o[key]
    return true
  }
  throw out(`delete ${nameOf(o, key)}`, cx)
}

/** `key in o`. */
export function hasProperty(o: Value, key: string | number, cx: Cx): boolean {
  if (o === null || typeof o !== 'object') throw cx.fail('TypeError', `Cannot use 'in' operator to search for '${String(key)}' in ${String(o)}`)
  if (o instanceof ScriptObject) return o.props.has(String(key))
  if (Array.isArray(o) && typeof key === 'number') return key < o.length && Object.hasOwn(o, key)
  if (typeof key === 'string' && tableOf(o)?.has(key) === true) return true
  return propertyOf(o, key) !== MISSING
}

/** `v instanceof C` for the constructors SP_NEXT_01_02 lists. */
export function instanceOf(v: Value, c: Value, cx: Cx): boolean {
  if (!(c instanceof NativeFn) || c.ctor === null) throw out('instanceof with this right side', cx)
  switch (c.ctor) {
    case 'Error':
      return v instanceof ErrorValue
    case 'TypeError':
    case 'RangeError':
    case 'SyntaxError':
    case 'ReferenceError':
      return v instanceof ErrorValue && v.kind === c.ctor
    case 'Map':
      return v instanceof MapValue
    case 'Set':
      return v instanceof SetValue
    case 'RegExp':
      return v instanceof RegExpValue
    case 'Array':
      return Array.isArray(v)
    case 'Object':
      return v !== null && typeof v === 'object'
  }
}

/** The items of a value `...`, `for…of` and an array pattern walk: an array, a string's code points, a Set's items,
 *  a Map's pairs. */
export function iterate(v: Value, cx: Cx): Value[] {
  if (Array.isArray(v)) return v
  if (typeof v === 'string') return checkItems(Array.from(v), cx)
  if (v instanceof SetValue) return [...v.set]
  if (v instanceof MapValue) return [...v.map].map(([k, x]) => [k, x])
  throw cx.fail('TypeError', `${v === null ? 'null' : typeOf(v)} is not iterable`)
}

/** The own enumerable keys of a value (object spread, `for…in`, `Object.keys`). */
export function forInKeys(v: Value): string[] {
  if (v instanceof ScriptObject) return ownKeys(v)
  if (Array.isArray(v)) {
    const keys: string[] = []
    for (let i = 0; i < v.length; i++) if (Object.hasOwn(v, i)) keys.push(String(i))
    return keys
  }
  if (typeof v === 'string') return Array.from({ length: v.length }, (_, i) => String(i))
  return []
}

const ownValue = (v: Value, k: string): Value =>
  v instanceof ScriptObject ? v.props.get(k) : Array.isArray(v) ? v[Number(k)] : typeof v === 'string' ? v[Number(k)] : undefined

/** `{ ...v }` into `target`. */
export function copyProps(v: Value, target: ScriptObject, _cx: Cx): void {
  for (const k of forInKeys(v)) target.props.set(k, ownValue(v, k))
}

/** The rest of an object pattern: the own keys of `v` the pattern did not name. */
export function restProps(v: Value, used: readonly string[], _cx: Cx): ScriptObject {
  const skip = new Set(used)
  const o = new ScriptObject()
  for (const k of forInKeys(v)) if (!skip.has(k)) o.props.set(k, ownValue(v, k))
  return o
}

// ---------------------------------------------------------------------------------------------------------------
// Constructors
// ---------------------------------------------------------------------------------------------------------------

function makeRegExp(args: Value[], cx: Cx): RegExpValue {
  const p = args[0]
  const pattern = p instanceof RegExpValue ? p.re.source : p === undefined ? '(?:)' : String(p)
  const flags = args[1] === undefined ? (p instanceof RegExpValue ? p.re.flags : '') : String(args[1])
  for (const f of flags) if (!REGEX_FLAGS.has(f)) throw out(`the regular expression flag ${f}`, cx)
  return new RegExpValue(new RegExp(pattern, flags))
}

const errorOf = (kind: ErrorKind, args: Value[], cx: Cx): ErrorValue => new ErrorValue(kind, kind, args[0] === undefined ? '' : checkStr(String(args[0]), cx))

/** An entry of `new Map(…)` and `Object.fromEntries`: its items 0 and 1. */
function entryOf(x: Value, cx: Cx): [Value, Value] {
  if (x === null || typeof x !== 'object') throw cx.fail('TypeError', `Iterator value ${represent1(x)} is not an entry object`)
  return [getMember(x, 0, cx), getMember(x, 1, cx)]
}

/** `new C(…)` for the names `new` takes (SP_NEXT_01_02). */
export function construct(c: Value, args: Value[], cx: Cx, name: string): Value {
  if (!(c instanceof NativeFn) || c.ctor === null || c.ctor === 'Array' || c.ctor === 'Object')
    throw cx.fail('TypeError', `${name} is not a constructor`)
  switch (c.ctor) {
    case 'Map': {
      const m = new MapValue()
      if (args[0] !== null && args[0] !== undefined)
        for (const x of iterate(args[0], cx)) {
          const [k, v] = entryOf(x, cx)
          if (!m.map.has(k)) sizeCheck(m.map.size, cx)
          m.map.set(k, v)
        }
      return m
    }
    case 'Set': {
      const s = new SetValue()
      if (args[0] !== null && args[0] !== undefined)
        for (const x of iterate(args[0], cx)) {
          if (!s.set.has(x)) sizeCheck(s.set.size, cx)
          s.set.add(x)
        }
      return s
    }
    case 'RegExp':
      return makeRegExp(args, cx)
    default:
      return errorOf(c.ctor, args, cx)
  }
}

// ---------------------------------------------------------------------------------------------------------------
// JSON (JavaScript's semantics over the plan's values)
// ---------------------------------------------------------------------------------------------------------------

function fromJson(x: unknown, cx: Cx): Value {
  if (x === null || typeof x !== 'object') return x as Value
  if (Array.isArray(x)) return checkItems(x.map(e => fromJson(e, cx)), cx)
  const o = new ScriptObject()
  for (const k of Object.keys(x)) o.props.set(k, fromJson((x as Record<string, unknown>)[k], cx))
  return o
}

function revive(holder: ScriptObject | Value[], key: string, fn: Value, cx: Cx, site: number): Value {
  const v = Array.isArray(holder) ? holder[Number(key)] : holder.props.get(key)
  if (Array.isArray(v) || v instanceof ScriptObject) {
    for (const k of forInKeys(v)) {
      const nv = revive(v, k, fn, cx, site)
      if (Array.isArray(v)) {
        if (nv === undefined) delete v[Number(k)]
        else v[Number(k)] = nv
      } else if (nv === undefined) v.props.delete(k)
      else v.props.set(k, nv)
    }
  }
  return cx.call(fn, [key, v], site)
}

function jsonParse(args: Value[], cx: Cx, site: number): Value {
  const v = fromJson(JSON.parse(String(args[0])), cx)
  if (!isCallable(args[1] as Value)) return v
  const root = new ScriptObject(new Map([['', v]]))
  return revive(root, '', args[1] as Value, cx, site)
}

function jsonStringify(args: Value[], cx: Cx, site: number): Value {
  const [value, rep, space] = args
  const fn = isCallable(rep as Value) ? (rep as Value) : null
  let list: Set<string> | null = null
  if (Array.isArray(rep)) {
    list = new Set()
    for (const x of rep) if (typeof x === 'string' || typeof x === 'number') list.add(String(x))
  }
  const gap =
    typeof space === 'number' ? ' '.repeat(Math.max(0, Math.min(10, Math.floor(space)))) : typeof space === 'string' ? space.slice(0, 10) : ''
  const stack = new Set<object>()
  const write = (key: string, v: Value, indent: string): string | undefined => {
    if (fn !== null) v = cx.call(fn, [key, v], site)
    if (v === null) return 'null'
    if (v === undefined || v instanceof Closure || v instanceof NativeFn) return undefined
    if (typeof v === 'boolean') return v ? 'true' : 'false'
    if (typeof v === 'number') return Number.isFinite(v) ? JSON.stringify(v) : 'null'
    if (typeof v === 'string') return JSON.stringify(v)
    if (stack.has(v)) throw cx.fail('TypeError', 'Converting circular structure to JSON')
    const inner = indent + gap
    const sep = gap === '' ? ',' : ',\n' + inner
    const open = gap === '' ? '' : '\n' + inner
    const close = gap === '' ? '' : '\n' + indent
    stack.add(v)
    let r: string
    if (Array.isArray(v)) {
      const items = v.map((x, i) => write(String(i), x, inner) ?? 'null')
      for (let i = 0; i < v.length; i++) if (!Object.hasOwn(v, i)) items[i] = write(String(i), undefined, inner) ?? 'null'
      r = items.length === 0 ? '[]' : `[${open}${items.join(sep)}${close}]`
    } else if (v instanceof ScriptObject) {
      const parts: string[] = []
      for (const k of list === null ? ownKeys(v) : [...list].filter(k => v.props.has(k))) {
        const s = write(k, v.props.get(k), inner)
        if (s !== undefined) parts.push(JSON.stringify(k) + (gap === '' ? ':' : ': ') + s)
      }
      r = parts.length === 0 ? '{}' : `{${open}${parts.join(sep)}${close}}`
    } else r = '{}'
    stack.delete(v)
    return r
  }
  const r = write('', value, '')
  return r === undefined ? undefined : checkStr(r, cx)
}

// ---------------------------------------------------------------------------------------------------------------
// Global names (SP_NEXT_01_02)
// ---------------------------------------------------------------------------------------------------------------

const fn = (name: string, impl: NativeImpl, members: ReadonlyMap<string, Value> | null = null, ctor: CtorKind | null = null): NativeFn =>
  new NativeFn(name, impl, members, ctor)

const host = (name: string, members: [string, Value][]): StaticHost => new StaticHost(name, new Map(members))

const mathFn = (name: Exclude<keyof Math, symbol>): [string, Value] => {
  const f = Math[name] as unknown as (...a: unknown[]) => number
  return [name, fn(`Math.${name}`, args => f(...args))]
}

function arrayFrom(args: Value[], cx: Cx, site: number): Value {
  const src = args[0]
  let items: Value[]
  if (src === null || src === undefined) throw cx.fail('TypeError', `${String(src)} is not iterable`)
  if (src instanceof ScriptObject) {
    const n = Number(src.props.get('length') ?? 0)
    const len = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
    if (len > MAX_ITEMS) throw cx.fail('RangeError', TOO_MANY_ITEMS)
    items = Array.from({ length: len }, (_, i) => src.props.get(String(i)))
  } else items = iterate(src, cx).slice()
  if (args[1] === undefined) return items
  const map = callback(args[1], cx, 'Array.from')
  return items.map((v, i) => cx.call(map, [v, i], site))
}

function objectAssign(args: Value[], cx: Cx): Value {
  const target = args[0]
  if (!(target instanceof ScriptObject)) throw out('Object.assign to a value that is not a plain object', cx)
  for (const s of args.slice(1)) copyProps(s, target, cx)
  return target
}

function toObjectKeys(v: Value, cx: Cx): string[] {
  if (v === null || v === undefined) throw cx.fail('TypeError', 'Cannot convert undefined or null to object')
  return forInKeys(v)
}

function fromEntries(args: Value[], cx: Cx): Value {
  const o = new ScriptObject()
  for (const x of iterate(args[0], cx)) {
    const [k, v] = entryOf(x, cx)
    o.props.set(checkStr(String(propKey(k)), cx), v)
  }
  return o
}

function previewFn(args: Value[], cx: Cx): Value {
  const n = args[1]
  if (n !== undefined && (typeof n !== 'number' || !Number.isInteger(n) || n < 0)) throw cx.fail('RangeError', PREVIEW_COUNT)
  return preview(args[0], n === undefined ? PREVIEW_CHARS : n)
}

const notCallable = (name: string): NativeImpl => (_args, cx) => {
  throw out(`${name}()`, cx)
}

const ctorError = (kind: ErrorKind): NativeFn => fn(kind, (args, cx) => errorOf(kind, args, cx), null, kind as CtorKind)

const logFn = fn('log', (args, cx) => {
  cx.log(logLine(args))
  return undefined
})

/** The global names of the language; the host adds `tools`, `$` and `file` (phase 4). */
export const GLOBALS: ReadonlyMap<string, Value> = new Map<string, Value>([
  ['undefined', undefined],
  [
    'JSON',
    host('JSON', [
      ['parse', fn('JSON.parse', (args, cx, _s, site) => jsonParse(args, cx, site))],
      ['stringify', fn('JSON.stringify', (args, cx, _s, site) => jsonStringify(args, cx, site))],
    ]),
  ],
  [
    'Math',
    host('Math', [
      mathFn('abs'),
      mathFn('ceil'),
      mathFn('floor'),
      mathFn('round'),
      mathFn('trunc'),
      mathFn('sign'),
      mathFn('min'),
      mathFn('max'),
      mathFn('pow'),
      mathFn('sqrt'),
      mathFn('log'),
      mathFn('exp'),
      mathFn('random'),
    ]),
  ],
  [
    'Object',
    fn(
      'Object',
      notCallable('Object'),
      new Map<string, Value>([
        ['keys', fn('Object.keys', (args, cx) => toObjectKeys(args[0], cx))],
        ['values', fn('Object.values', (args, cx) => toObjectKeys(args[0], cx).map(k => ownValue(args[0], k)))],
        ['entries', fn('Object.entries', (args, cx) => toObjectKeys(args[0], cx).map(k => [k, ownValue(args[0], k)]))],
        ['fromEntries', fn('Object.fromEntries', (args, cx) => fromEntries(args, cx))],
        ['assign', fn('Object.assign', (args, cx) => objectAssign(args, cx))],
      ]),
      'Object',
    ),
  ],
  [
    'Array',
    fn(
      'Array',
      notCallable('Array'),
      new Map<string, Value>([
        ['isArray', fn('Array.isArray', args => Array.isArray(args[0]))],
        ['from', fn('Array.from', (args, cx, _s, site) => arrayFrom(args, cx, site))],
      ]),
      'Array',
    ),
  ],
  [
    'Number',
    fn(
      'Number',
      args => (args.length === 0 ? 0 : Number(args[0])),
      new Map<string, Value>([
        ['isInteger', fn('Number.isInteger', args => Number.isInteger(args[0]))],
        ['isFinite', fn('Number.isFinite', args => Number.isFinite(args[0]))],
      ]),
    ),
  ],
  ['String', fn('String', (args, cx) => (args.length === 0 ? '' : checkStr(String(args[0]), cx)))],
  ['Boolean', fn('Boolean', args => Boolean(args[0]))],
  ['parseInt', fn('parseInt', args => parseInt(String(args[0]), args[1] === undefined ? undefined : Number(args[1])))],
  ['parseFloat', fn('parseFloat', args => parseFloat(String(args[0])))],
  ['isNaN', fn('isNaN', args => isNaN(args[0] as number))],
  ['isFinite', fn('isFinite', args => isFinite(args[0] as number))],
  [
    'Promise',
    host('Promise', [
      [
        'all',
        fn('Promise.all', (args, cx, _s, site) => {
          if (!Array.isArray(args[0])) throw cx.fail('TypeError', PROMISE_ALL_ARRAY)
          return cx.all(args[0], site)
        }),
      ],
    ]),
  ],
  ['Error', ctorError('Error')],
  ['TypeError', ctorError('TypeError')],
  ['RangeError', ctorError('RangeError')],
  ['SyntaxError', ctorError('SyntaxError')],
  ['ReferenceError', ctorError('ReferenceError')],
  [
    'Map',
    fn(
      'Map',
      (_args, cx) => {
        throw cx.fail('TypeError', "Constructor Map requires 'new'")
      },
      null,
      'Map',
    ),
  ],
  [
    'Set',
    fn(
      'Set',
      (_args, cx) => {
        throw cx.fail('TypeError', "Constructor Set requires 'new'")
      },
      null,
      'Set',
    ),
  ],
  ['RegExp', fn('RegExp', (args, cx) => makeRegExp(args, cx), null, 'RegExp')],
  ['log', logFn],
  ['console', host('console', [['log', logFn]])],
  ['preview', fn('preview', (args, cx) => previewFn(args, cx))],
])

/** For the tests: every method table by its value kind. */
export const METHOD_TABLES: ReadonlyMap<string, Table> = new Map([
  ['string', STRING],
  ['array', ARRAY],
  ['Map', MAP],
  ['Set', SET],
  ['RegExp', REGEXP],
])

