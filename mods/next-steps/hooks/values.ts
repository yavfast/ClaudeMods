// [PL_NEXT_P3] [SP_NEXT_01_02] [SP_NEXT_01_03] [SP_NEXT_02_07] The values of the plan language, the pending values
// of calls and async calls with their dependents, and the representation of a value (RETURNED, log lines, preview).
//
// Arrays are host arrays of values (a regex match carries `index`, `input` and `groups` as own properties, as in
// JavaScript); a plain object keeps its properties in a Map (STRUCT-09); every other value is a class instance. The
// classes give `toString` as JavaScript does, so the host's own operators (`+`, `==`, `<`, `join`, `String`) treat
// them as JavaScript treats its objects.

import { MAX_ITEMS, MAX_NESTING, MAX_RETURN_CHARS, MAX_STRING_CHARS, STRING_TOO_LONG, TOO_MANY_ITEMS } from './texts'
import type { FunctionNode } from './parser'

export type Value =
  | undefined
  | null
  | boolean
  | number
  | string
  | Value[]
  | ScriptObject
  | Closure
  | NativeFn
  | RegExpValue
  | MapValue
  | SetValue
  | ErrorValue
  | CallValue
  | TaskValue
  | HostObject

/** A plain object of the script: its own properties in insertion order, integer keys first when read (JavaScript).
 *  `methods` are the host methods an object of the mod has beside its properties (a ShellOutput's `text`, `lines`,
 *  `json`, SP_NEXT_01_03), as JavaScript keeps methods on a prototype: called with the object, never copied, never
 *  shown, and an own property of the same name hides one. */
export class ScriptObject {
  readonly props: Map<string, Value>
  constructor(
    props?: Map<string, Value>,
    readonly methods: ReadonlyMap<string, NativeImpl> | null = null,
  ) {
    this.props = props ?? new Map()
  }
  toString(): string {
    return '[object Object]'
  }
}

/** A function of the script: its node and the scope it closes over (the interpreter's own type). */
export class Closure {
  constructor(
    readonly node: FunctionNode,
    readonly scope: unknown,
    readonly name: string,
  ) {}
  toString(): string {
    return `${this.node.async ? 'async ' : ''}function ${this.name}() { [plan code] }`
  }
}

/** The constructors `new` and `instanceof` know (SP_NEXT_01_02). */
export type CtorKind = 'Error' | 'TypeError' | 'RangeError' | 'SyntaxError' | 'ReferenceError' | 'Map' | 'Set' | 'RegExp' | 'Array' | 'Object'

/** The kinds of error a script sees: the five constructors and ShellError (SP_NEXT_01_03). */
export type ErrorKind = 'Error' | 'TypeError' | 'RangeError' | 'SyntaxError' | 'ReferenceError' | 'ShellError'

/** What a built-in function gets: its arguments, the interpreter, the value it was called on and the line of the
 *  call expression. It returns a value or throws a script error (`cx.fail`). */
export type NativeImpl = (args: Value[], cx: Cx, self: Value, site: number) => Value

/** A built-in function; `members` are its own names (`Number.isInteger`), `ctor` the constructor it is. */
export class NativeFn {
  constructor(
    readonly name: string,
    readonly fn: NativeImpl,
    readonly members: ReadonlyMap<string, Value> | null = null,
    readonly ctor: CtorKind | null = null,
  ) {}
  toString(): string {
    return `function ${this.name}() { [native code] }`
  }
}

export class RegExpValue {
  constructor(readonly re: RegExp) {}
  toString(): string {
    return String(this.re)
  }
}

export class MapValue {
  readonly map = new Map<Value, Value>()
  toString(): string {
    return '[object Map]'
  }
}

export class SetValue {
  readonly set = new Set<Value>()
  toString(): string {
    return '[object Set]'
  }
}

/** An error of the script: `kind` is what it was made as (`instanceof`), `name` and `message` may be reassigned;
 *  `extra` holds ShellError's `stdout` and `exitCode`. */
export class ErrorValue {
  constructor(
    readonly kind: ErrorKind,
    public name: string,
    public message: string,
    readonly extra: ReadonlyMap<string, Value> | null = null,
  ) {}
  toString(): string {
    return this.message === '' ? this.name : `${this.name}: ${this.message}`
  }
}

/** A namespace or object of the host (`JSON`, `Math`, `tools`, a FileValue): its names are read-only. */
export interface HostObject {
  readonly host: string
  /** The value of a name, or undefined when the name is not in the plan language. */
  get(name: string): Value | undefined
}

/** A host object with a fixed set of names. */
export class StaticHost implements HostObject {
  constructor(
    readonly host: string,
    private readonly members: ReadonlyMap<string, Value>,
  ) {}
  get(name: string): Value | undefined {
    return this.members.get(name)
  }
  toString(): string {
    return `[object ${this.host}]`
  }
}

export const isHost = (v: unknown): v is HostObject =>
  typeof v === 'object' && v !== null && typeof (v as { host?: unknown }).host === 'string' && typeof (v as { get?: unknown }).get === 'function'

// ---------------------------------------------------------------------------------------------------------------
// Pending values (SP_NEXT_01_03, SP_NEXT_02_06)
// ---------------------------------------------------------------------------------------------------------------

export type Outcome = { readonly ok: true; readonly value: Value } | { readonly ok: false; readonly error: Value }

/** Who waits on a pending value: a task, a Promise.all value, an adopting TaskValue (SP_NEXT_02_06). */
export interface Dependent {
  notify(outcome: Outcome): void
}

/** A value whose outcome comes later: a call (CallValue) or an async call or Promise.all (TaskValue). */
export abstract class Pending {
  outcome: Outcome | null = null
  /** In the order they became dependents. */
  readonly dependents: Dependent[] = []
  /** The script awaited it, listed it in Promise.all, or an async function or the top level returned it
   *  (adoption, SP_NEXT_02_06). */
  awaited = false
  toString(): string {
    return '[object Promise]'
  }
}

/** The value of `tools.<name>(…)`, `$\`…\`` or a FileValue method: the call queued for its step. `methods` are the
 *  names it answers before `await` (the `$` promise's `nothrow`, `text`… — phase 4). */
export class CallValue extends Pending {
  constructor(
    readonly handle: unknown,
    readonly no: number,
    readonly methods: ReadonlyMap<string, NativeFn> | null,
  ) {
    super()
  }
}

/** The value of an async call or Promise.all; `line` is the line of the expression that made it (UNAWAITED_TASK). */
export class TaskValue extends Pending {
  constructor(readonly line: number) {
    super()
  }
}

interface Walk {
  readonly dependents: readonly Dependent[]
  next: number
  readonly outcome: Outcome
}

/** The walk running now: a value a dependent settles goes on top of it, so its dependents come before the next
 *  dependent of the value below (depth first) with no recursion on the host's stack. */
let walking: Walk[] | null = null

/** Gives a pending value its outcome and walks its dependents in order, at once, depth first (SP_NEXT_02_06); a
 *  second outcome is ignored. A dependent's `notify` does nothing after it settles another value. */
export function settleValue(p: Pending, outcome: Outcome): void {
  if (p.outcome !== null) return
  p.outcome = outcome
  const walk: Walk = { dependents: p.dependents, next: 0, outcome }
  if (walking !== null) {
    walking.push(walk)
    return
  }
  const stack: Walk[] = [walk]
  walking = stack
  try {
    while (stack.length > 0) {
      const top = stack[stack.length - 1] as Walk
      if (top.next >= top.dependents.length) stack.pop()
      else (top.dependents[top.next++] as Dependent).notify(top.outcome)
    }
  } finally {
    walking = null
  }
}

/** A value without an outcome yet. */
export const isUnsettled = (v: Value): v is CallValue | TaskValue => v instanceof Pending && v.outcome === null

// ---------------------------------------------------------------------------------------------------------------
// What the interpreter gives a built-in function
// ---------------------------------------------------------------------------------------------------------------

/** The interpreter as a built-in function sees it (one per task). */
export interface Cx {
  /** A script error to throw: `throw cx.fail('TypeError', '…')`. Its line is the current statement's. */
  fail(kind: ErrorKind, message: string): unknown
  /** Calls a function value: a script function runs now (an async one gives a TaskValue), a built-in runs too. */
  call(fn: Value, args: Value[], site: number): Value
  /** Promise.all over a list (SP_NEXT_01_03). */
  all(list: Value[], site: number): TaskValue
  /** Queues a call for its step and gives its value; a call over the cap stops the plan (limit-calls). */
  makeCall(request: unknown, methods: ReadonlyMap<string, NativeFn> | null): CallValue
  /** Adds a log line (SP_NEXT_02_07). */
  log(line: string): void
}

// ---------------------------------------------------------------------------------------------------------------
// Keys, sizes, kinds
// ---------------------------------------------------------------------------------------------------------------

/** An array index: a canonical decimal integer below 2^32 − 1. */
export function isIndexKey(s: string): boolean {
  const n = s.length
  if (n === 0 || n > 10) return false
  const c0 = s.charCodeAt(0)
  if (c0 === 48) return n === 1
  for (let i = 0; i < n; i++) {
    const c = s.charCodeAt(i)
    if (c < 48 || c > 57) return false
  }
  return Number(s) < 4294967295
}

/** The own keys of a plain object in JavaScript's order: integer keys ascending, then the rest as inserted. */
export function ownKeys(o: ScriptObject): string[] {
  const ints: string[] = []
  const rest: string[] = []
  for (const k of o.props.keys()) (isIndexKey(k) ? ints : rest).push(k)
  if (ints.length === 0) return rest
  ints.sort((a, b) => Number(a) - Number(b))
  return ints.concat(rest)
}

const HIGH_SURROGATE = /[\uD800-\uDBFF]/

/** A string over MAX_STRING_CHARS code points; counted only when its length could pass the limit. Without a high
 *  surrogate (the host's own search finds one) code points are the UTF-16 units; with one, an index count. */
export function overStringLimit(s: string): boolean {
  if (s.length <= MAX_STRING_CHARS) return false
  if (s.length > 2 * MAX_STRING_CHARS || !HIGH_SURROGATE.test(s)) return true
  let n = 0
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if (c >= 0xd800 && c <= 0xdbff) {
      const d = s.charCodeAt(i + 1)
      if (d >= 0xdc00 && d <= 0xdfff) i++
    }
    if (++n > MAX_STRING_CHARS) return true
  }
  return false
}

/** A string the script makes, checked against MAX_STRING_CHARS (SP_NEXT_03_02). */
export function checkStr(s: string, cx: Cx): string {
  if (overStringLimit(s)) throw cx.fail('RangeError', STRING_TOO_LONG)
  return s
}

/** An array the script makes, checked against MAX_ITEMS (SP_NEXT_03_02). */
export function checkItems<T extends Value[]>(a: T, cx: Cx): T {
  if (a.length > MAX_ITEMS) throw cx.fail('RangeError', TOO_MANY_ITEMS)
  return a
}

export const isCallable = (v: Value): v is Closure | NativeFn => v instanceof Closure || v instanceof NativeFn

/** JavaScript's `typeof` over the plan's values. */
export function typeOf(v: Value): string {
  if (v === undefined) return 'undefined'
  if (v === null) return 'object'
  const t = typeof v
  if (t !== 'object') return t
  return v instanceof Closure || v instanceof NativeFn ? 'function' : 'object'
}

// ---------------------------------------------------------------------------------------------------------------
// The representation of a value (SP_NEXT_02_07): RETURNED with indent 2, a log line and preview in one line
// ---------------------------------------------------------------------------------------------------------------

/** The string form of a value the representation shows as a string: a function, an error, a call, an async value,
 *  a regular expression, a host object, a number that JSON cannot hold; null for the others. */
function specialForm(v: Value): string | null {
  if (typeof v === 'number') return Number.isFinite(v) ? null : String(v)
  if (v instanceof Closure || v instanceof NativeFn) return '[function]'
  if (v instanceof ErrorValue) return `${v.name}: ${v.message}`
  if (v instanceof CallValue) return `[call ${v.no}]`
  if (v instanceof TaskValue) return '[async value]'
  if (v instanceof RegExpValue) return String(v.re)
  if (isHost(v)) return `[${v.host}]`
  return null
}

class Full {}
const FULL = new Full()

/** The representation of a value: a string as is, `undefined` as `undefined`, a special value as its string form,
 *  anything else as JSON (Map — an array of pairs, Set — an array of its items), `indent` 2 or one line. A structure
 *  that holds itself shows `"[circular]"`, a level deeper than MAX_NESTING `"[…]"`. With `limit`, the text stops once
 *  it is longer than `limit` UTF-16 units (the caller cuts it). */
export function represent(v: Value, indent: 0 | 2, limit = Infinity): string {
  if (typeof v === 'string') return v.length > limit ? v.slice(0, Math.max(0, limit) + 1) : v
  if (v === undefined) return 'undefined'
  const special = specialForm(v)
  if (special !== null) return special
  const parts: string[] = []
  let size = 0
  const out = (s: string): void => {
    parts.push(s)
    size += s.length
    if (size > limit) throw FULL
  }
  const path = new Set<object>()
  const nl = (depth: number): string => (indent === 0 ? '' : '\n' + ' '.repeat(indent * depth))
  const colon = indent === 0 ? ':' : ': '
  const write = (x: Value, depth: number): void => {
    if (x === null || x === undefined) return out('null')
    if (typeof x === 'boolean') return out(x ? 'true' : 'false')
    if (typeof x === 'string') return out(JSON.stringify(x))
    const s = specialForm(x)
    if (s !== null) return out(JSON.stringify(s))
    if (typeof x === 'number') return out(JSON.stringify(x))
    if (path.has(x)) return out(JSON.stringify('[circular]'))
    if (depth >= MAX_NESTING) return out(JSON.stringify('[…]'))
    path.add(x)
    if (Array.isArray(x) || x instanceof MapValue || x instanceof SetValue) {
      const items: Value[] = Array.isArray(x) ? x : x instanceof SetValue ? [...x.set] : [...x.map].map(([k, val]) => [k, val])
      if (items.length === 0) out('[]')
      else {
        out('[')
        for (let i = 0; i < items.length; i++) {
          if (i > 0) out(',')
          out(nl(depth + 1))
          write(items[i], depth + 1)
        }
        out(nl(depth) + ']')
      }
    } else if (x instanceof ScriptObject) {
      const keys = ownKeys(x).filter(k => x.props.get(k) !== undefined)
      if (keys.length === 0) out('{}')
      else {
        out('{')
        keys.forEach((k, i) => {
          if (i > 0) out(',')
          out(nl(depth + 1) + JSON.stringify(k) + colon)
          write(x.props.get(k), depth + 1)
        })
        out(nl(depth) + '}')
      }
    } else out('{}')
    path.delete(x)
  }
  try {
    write(v, 0)
  } catch (e) {
    if (e !== FULL) throw e
  }
  return parts.join('')
}

/** The code points a log line or the returned value is built to: past MAX_RETURN_CHARS nothing more can be shown, and
 *  the bound keeps the work of the build bounded (SP_NEXT_02_07, PERF-02). */
export const BUILD_BOUND = MAX_RETURN_CHARS + 1

/** The first `n` code points of `s` (a pair of surrogates is one). */
export function headOf(s: string, n: number): string {
  if (s.length <= n) return s
  let i = 0
  let count = 0
  while (i < s.length && count < n) {
    const c = s.charCodeAt(i)
    i += c >= 0xd800 && c <= 0xdbff && i + 1 < s.length ? 2 : 1
    count++
  }
  return s.slice(0, i)
}

/** The code points of `s`. */
export function codePoints(s: string): number {
  let n = s.length
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if (c >= 0xd800 && c <= 0xdbff) {
      const d = s.charCodeAt(i + 1)
      if (d >= 0xdc00 && d <= 0xdfff) {
        n--
        i++
      }
    }
  }
  return n
}

/** A log line: the arguments joined by a space, each a string as is, `undefined` as `undefined`, any other value in
 *  one line (SP_NEXT_02_07), built to BUILD_BOUND code points: a longer line keeps its first BUILD_BOUND. */
export function logLine(args: readonly Value[]): string {
  const units = 2 * BUILD_BOUND + 2
  let line = ''
  for (let i = 0; i < args.length; i++) {
    if (i > 0) line += ' '
    line += represent(args[i] as Value, 0, units - line.length)
    if (line.length > units) break
  }
  return headOf(line, BUILD_BOUND)
}

/** The first `n` code points of the one-line representation, with `…` when it was cut (SP_NEXT_01_02 `preview`). */
export function preview(v: Value, n: number): string {
  const text = represent(v, 0, n * 2 + 2)
  const head = headOf(text, n)
  return head.length < text.length ? head + '…' : text
}
