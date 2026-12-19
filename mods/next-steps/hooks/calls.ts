// [PL_NEXT_P4] [SP_NEXT_01_05] [SP_NEXT_01_03] [SP_NEXT_03_02] [SP_NEXT_02_04] The calls a script makes: the names
// `tools`, `$` and `file` the interpreter gets (InterpPorts.globals), the checks of their arguments, the shell words
// of a `$` template, the StepCall each call queues, and the description field the mod writes for DESC_TOOLS.
//
// A call is queued when its expression is evaluated (SP_NEXT_DEC_05): the built-in function builds a StepCall and
// hands it to the interpreter's `makeCall`, whose port (`enqueueStep`, PlanRun's queue) gives it its number and the
// description field, so the preflight and the step see the same input.

import type { Enqueued } from './interp'
import {
  BASH_MAX_TIMEOUT_MS,
  DESC_TOOLS,
  descDefault,
  descOwn,
  FILE_PATH,
  MAX_CALLS,
  MAX_NESTING,
  MAX_STRING_CHARS,
  SHELL_ARG,
  shellLate,
  STRING_TOO_LONG,
  TIMEOUT_RANGE,
  toolsInput,
} from './texts'
import { CallValue, checkStr, codePoints, type Cx, type HostObject, NativeFn, overStringLimit, ScriptObject, type Value } from './values'

/** A JSON value of a call's input, as the host gets it. */
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue }
export type JsonObject = { [key: string]: JsonValue }

export type CallKind = 'tool' | 'shell' | 'file'
export type ShellAs = 'output' | 'text' | 'lines' | 'json'
export type FileMethod = 'text' | 'lines' | 'json'
export type Verdict = 'allow' | 'ask' | 'deny'

/** The options of a `$` promise (SP_NEXT_01_05 `shell`). */
export interface ShellOptions {
  nothrow: boolean
  as: ShellAs
}

/** One call of the script (SP_NEXT_01_05). The interpreter's port gives `no` and the description field when it
 *  queues it, the step gives `id`, the mod's check `verdict`. */
export class StepCall {
  no = 0
  id: string | null = null
  verdict: Verdict | null = null
  /** The interpreter's value of the call, set right after it is queued. */
  value: CallValue | null = null
  constructor(
    readonly tool: string,
    readonly input: JsonObject,
    readonly kind: CallKind,
    readonly shell: ShellOptions | null,
    readonly file: FileMethod | null,
  ) {}
  /** The script awaited the call (the CallValue's flag, SP_NEXT_02_06). */
  get awaited(): boolean {
    return this.value?.awaited ?? false
  }
}

/** Where the paths of `file(path)` start (the session's project root, SP_NEXT_01_03). */
export interface CallEnv {
  readonly root: string
}

// ---------------------------------------------------------------------------------------------------------------
// The queue (SP_NEXT_02_06 «Черга»)
// ---------------------------------------------------------------------------------------------------------------

/** Writes the description field of a DESC_TOOLS call: DESC_OWN with the script's description, else DESC_DEFAULT
 *  (SP_NEXT_02_04, SP_NEXT_DEC_16). The input of other tools stays as the script computed it. */
export function describe(c: StepCall): void {
  if (!DESC_TOOLS.has(c.tool)) return
  const d = c.input.description
  c.input.description = typeof d === 'string' && d !== '' ? descOwn(c.no, d) : descDefault(c.no)
}

/** PlanRun's `enqueue` (SP_NEXT_02_06): `given` steps went out and `queue` holds the calls not given yet; the call gets
 *  the next number and its description field and goes to the end of the queue, or, when the plan already has
 *  MAX_CALLS calls, the port refuses it with the number it would have had (`limit-calls`). */
export function enqueueStep(queue: StepCall[], given: number, request: unknown): Enqueued {
  const no = given + queue.length + 1
  if (given + queue.length >= MAX_CALLS) return { ok: false, no }
  if (!(request instanceof StepCall)) throw new Error('next-steps: a call request that is no StepCall')
  request.no = no
  describe(request)
  queue.push(request)
  return { ok: true, handle: request, no }
}

/** Hands a StepCall to the interpreter and links the two. */
function queue(c: StepCall, cx: Cx, methods: ReadonlyMap<string, NativeFn> | null): CallValue {
  const v = cx.makeCall(c, methods)
  c.value = v
  return v
}

// ---------------------------------------------------------------------------------------------------------------
// tools.<name>(input) (SP_NEXT_03_02)
// ---------------------------------------------------------------------------------------------------------------

/** Not a JSON value of an input: the walk stops (TypeError of the tool). */
class NotJson {}
const NOT_JSON = new NotJson()

/** The input of `tools.<name>`: a plain object whose values are strings, finite numbers, booleans, null, arrays and
 *  objects of such values, no deeper than MAX_NESTING and with no cycle; a property whose value is `undefined` is left
 *  out, as JSON leaves it. Its JSON text is a string of the plan (MAX_STRING_CHARS): every node the walk visits adds
 *  the code points it surely puts into that text, and the walk stops once they pass the limit, so a structure with
 *  shared parts, whose text grows exponentially, costs no more than the limit (PERF-02). The host gets plain
 *  objects: the JSON text parsed again, so a key such as `__proto__` stays an own property (STRUCT-09). */
export function jsonInput(v: Value, name: string, cx: Cx): JsonObject {
  if (!(v instanceof ScriptObject)) throw cx.fail('TypeError', toolsInput(name))
  let size = 0
  const add = (n: number): void => {
    size += n
    if (size > MAX_STRING_CHARS) throw cx.fail('RangeError', STRING_TOO_LONG)
  }
  const path = new Set<object>()
  const walk = (x: Value, depth: number): JsonValue => {
    if (x === null) {
      add(4)
      return null
    }
    if (typeof x === 'string') {
      add(codePoints(x) + 2)
      return x
    }
    if (typeof x === 'boolean') {
      add(x ? 4 : 5)
      return x
    }
    if (typeof x === 'number') {
      if (!Number.isFinite(x)) throw NOT_JSON
      add(String(x).length)
      return x
    }
    if (depth >= MAX_NESTING || path.has(x as object)) throw NOT_JSON
    if (Array.isArray(x)) {
      add(2)
      path.add(x)
      const out: JsonValue[] = []
      for (let i = 0; i < x.length; i++) {
        if (!(i in x)) throw NOT_JSON
        const e = x[i] as Value
        if (e === undefined) throw NOT_JSON
        if (i > 0) add(1)
        out.push(walk(e, depth + 1))
      }
      path.delete(x)
      return out
    }
    if (x instanceof ScriptObject) {
      add(2)
      path.add(x)
      const out: JsonObject = Object.create(null) as JsonObject
      let first = true
      for (const [k, e] of x.props) {
        if (e === undefined) continue
        add(codePoints(k) + (first ? 3 : 4))
        first = false
        out[k] = walk(e, depth + 1)
      }
      path.delete(x)
      return out
    }
    throw NOT_JSON
  }
  let built: JsonValue
  try {
    built = walk(v, 0)
  } catch (e) {
    if (e === NOT_JSON) throw cx.fail('TypeError', toolsInput(name))
    throw e
  }
  const text = JSON.stringify(built)
  if (overStringLimit(text)) throw cx.fail('RangeError', STRING_TOO_LONG)
  return JSON.parse(text) as JsonObject
}

/** `tools`: every name is a tool function; a name the session has not is refused before its call (NO_TOOL,
 *  SP_NEXT_02_06), not here. */
class ToolsHost implements HostObject {
  readonly host = 'tools'
  get(name: string): Value {
    return new NativeFn(`tools.${name}`, (args, cx) => queue(new StepCall(name, jsonInput(args[0], name, cx), 'tool', null, null), cx, null))
  }
  toString(): string {
    return '[object tools]'
  }
}

// ---------------------------------------------------------------------------------------------------------------
// $`…` and $(command, timeoutMs) (SP_NEXT_01_03)
// ---------------------------------------------------------------------------------------------------------------

/** One shell word: the string in single quotes, a quote inside as `'\''`. */
export const quoteWord = (s: string): string => "'" + s.split("'").join("'\\''") + "'"

/** The shell text of an interpolated value: a string (any value as String gives it) in single quotes, an array a word
 *  per item, an object `{ raw: s }` the string `s` unquoted. */
export function shellWords(v: Value): string {
  if (Array.isArray(v)) return v.map(e => shellWord(e as Value)).join(' ')
  return shellWord(v)
}

function shellWord(v: Value): string {
  if (v instanceof ScriptObject) {
    const raw = v.props.get('raw')
    if (typeof raw === 'string') return raw
  }
  return quoteWord(String(v))
}

/** A piece of a `$` template as the shell gets it: its raw text, where only `` \` `` and `\${` lose their backslash
 *  (as Code Mode's `$` does: `\d` stays `\d` for `grep -E`); a backslash takes the character after it as a pair, so
 *  `\\` stays `\\`. An index scan (PERF-01). */
export function rawPiece(raw: string): string {
  if (!raw.includes('\\')) return raw
  let out = ''
  let i = 0
  while (i < raw.length) {
    const c = raw[i] as string
    if (c !== '\\' || i + 1 >= raw.length) {
      out += c
      i++
      continue
    }
    const d = raw[i + 1] as string
    if (d === '`') {
      out += '`'
      i += 2
    } else if (d === '$' && raw[i + 2] === '{') {
      out += '${'
      i += 3
    } else {
      out += c + d
      i += 2
    }
  }
  return out
}

/** The command of a tagged `$` template: the raw pieces with the words of the values between them. */
export function templateCommand(strings: Value[], values: readonly Value[]): string | null {
  const raw = (strings as unknown as { raw?: unknown }).raw
  if (!Array.isArray(raw)) return null
  let cmd = ''
  for (let i = 0; i < raw.length; i++) {
    cmd += rawPiece(String(raw[i]))
    if (i + 1 < raw.length) cmd += shellWords(values[i] as Value)
  }
  return cmd
}

/** A timeout in ms: a whole number from 1 to BASH_MAX_TIMEOUT_MS (SP_NEXT_03_02). */
export function checkTimeout(v: Value, cx: Cx): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > BASH_MAX_TIMEOUT_MS) throw cx.fail('RangeError', TIMEOUT_RANGE)
  return v
}

/** The methods of a `$` promise before its step: each sets an option of its StepCall and gives the same value;
 *  after the step its options are fixed (TypeError). `text`, `lines` and `json` make the outcome that method's value
 *  (SettledValue, SP_NEXT_02_05). */
function shellMethods(c: StepCall): ReadonlyMap<string, NativeFn> {
  const opts = c.shell as ShellOptions
  const method = (name: string, set: (args: Value[], cx: Cx) => void): [string, NativeFn] => [
    name,
    new NativeFn(name, (args, cx) => {
      if (c.id !== null) throw cx.fail('TypeError', shellLate(name))
      set(args, cx)
      return c.value as CallValue
    }),
  ]
  return new Map([
    method('nothrow', () => {
      opts.nothrow = true
    }),
    method('timeout', (args, cx) => {
      c.input.timeout = checkTimeout(args[0], cx)
    }),
    method('quiet', () => {}),
    method('text', () => {
      opts.as = 'text'
    }),
    method('lines', () => {
      opts.as = 'lines'
    }),
    method('json', () => {
      opts.as = 'json'
    }),
  ])
}

const shellFn = new NativeFn('$', (args, cx) => {
  const a0 = args[0]
  let command: string | null = null
  let timeout: number | null = null
  if (typeof a0 === 'string') {
    command = a0
    if (args[1] !== undefined) timeout = checkTimeout(args[1], cx)
  } else if (Array.isArray(a0)) command = templateCommand(a0, args.slice(1))
  if (command === null) throw cx.fail('TypeError', SHELL_ARG)
  const input: JsonObject = { command: checkStr(command, cx) }
  if (timeout !== null) input.timeout = timeout
  const c = new StepCall('Bash', input, 'shell', { nothrow: false, as: 'output' }, null)
  return queue(c, cx, shellMethods(c))
})

// ---------------------------------------------------------------------------------------------------------------
// file(path) (SP_NEXT_01_03)
// ---------------------------------------------------------------------------------------------------------------

/** The absolute path of `file(path)`: a relative one from the session's project root. */
export function filePath(path: string, env: CallEnv): string {
  if (path.startsWith('/')) return path
  const rel = path.startsWith('./') ? path.slice(2) : path
  return env.root.endsWith('/') ? env.root + rel : `${env.root}/${rel}`
}

/** A FileValue: `file(path)` calls nothing, each of its methods makes one Read call. */
export class FileValue implements HostObject {
  readonly host = 'FileValue'
  private readonly methods: ReadonlyMap<string, NativeFn>
  constructor(readonly path: string) {
    const method = (m: FileMethod): [string, NativeFn] => [
      m,
      new NativeFn(m, (_args, cx) => queue(new StepCall('Read', { file_path: path }, 'file', null, m), cx, null)),
    ]
    this.methods = new Map([method('text'), method('lines'), method('json')])
  }
  get(name: string): Value | undefined {
    return this.methods.get(name)
  }
  toString(): string {
    return '[object FileValue]'
  }
}

/** The names the mod adds to the plan's globals: `tools`, `$` and `file`. */
export function callGlobals(env: CallEnv): ReadonlyMap<string, Value> {
  const fileFn = new NativeFn('file', (args, cx) => {
    const p = args[0]
    if (typeof p !== 'string' || p === '') throw cx.fail('TypeError', FILE_PATH)
    return new FileValue(filePath(p, env))
  })
  return new Map<string, Value>([
    ['tools', new ToolsHost()],
    ['$', shellFn],
    ['file', fileFn],
  ])
}
