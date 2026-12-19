// [PL_NEXT_P4] [SP_NEXT_02_05] [SP_NEXT_01_03] SettledValue: the outcome of a call from the result of its step — a
// Receipt for `tools.<name>`, a ShellOutput or a ShellError for `$`, the file's content for a FileValue method.
//
// It gets a result without an error, or an error of a step whose verdict was `allow`: StepReceipt has already
// stopped the plan on an error under any other verdict (SP_NEXT_DEC_18). Nothing here throws a script error: an
// outcome is a value or a rejection the interpreter settles the call with.

import type { StepCall } from './calls'
import { EXIT_ONE_COMMANDS, EXIT_ONE_GIT, FILE_PART, MAX_ITEMS, shellFailed, STRING_TOO_LONG, TOO_MANY_ITEMS } from './texts'
import { checkItems, type Cx, ErrorValue, type ErrorKind, type NativeImpl, type Outcome, overStringLimit, ScriptObject, type Value } from './values'

/** The result of a step as the mod reads it: the `tool.call` hook's result, or the item of a result row
 *  (SP_NEXT_02_04). */
export interface StepResult {
  readonly text?: unknown
  readonly isError?: unknown
  readonly result?: unknown
}

/** A value that cannot enter the plan: a string over MAX_STRING_CHARS, an array over MAX_ITEMS. */
class TooBig {
  constructor(
    readonly kind: ErrorKind,
    readonly message: string,
  ) {}
}

const reject = (kind: ErrorKind, message: string, extra: ReadonlyMap<string, Value> | null = null): Outcome => ({
  ok: false,
  error: new ErrorValue(kind, kind, message, extra),
})

/** Line ends as `\n`. */
const lf = (s: string): string => (s.includes('\r\n') ? s.split('\r\n').join('\n') : s)

function str(s: string): string {
  if (overStringLimit(s)) throw new TooBig('RangeError', STRING_TOO_LONG)
  return s
}

/** A JSON value of the host as a value of the plan: objects as plain objects, keys in their order; a shared or cyclic
 *  object of the host gives one value, so the walk ends. An explicit stack: the host's nesting is not the plan's. */
export function fromHost(x: unknown): Value {
  const prim = (v: unknown): Value => (typeof v === 'string' ? str(v) : (v as Value))
  if (x === null || typeof x !== 'object') return prim(x)
  const made = new Map<object, Value>()
  let root: Value = undefined
  const stack: { src: unknown; set: (v: Value) => void }[] = [{ src: x, set: v => (root = v) }]
  while (stack.length > 0) {
    const { src, set } = stack.pop() as { src: unknown; set: (v: Value) => void }
    if (src === null || typeof src !== 'object') {
      set(prim(src))
      continue
    }
    const seen = made.get(src)
    if (seen !== undefined) {
      set(seen)
      continue
    }
    if (Array.isArray(src)) {
      if (src.length > MAX_ITEMS) throw new TooBig('RangeError', TOO_MANY_ITEMS)
      const a: Value[] = new Array<Value>(src.length)
      made.set(src, a)
      set(a)
      for (let i = src.length - 1; i >= 0; i--) stack.push({ src: src[i], set: v => (a[i] = v) })
    } else {
      const o = new ScriptObject()
      made.set(src, o)
      set(o)
      const keys = Object.keys(src)
      for (const k of keys) o.props.set(k, undefined)
      for (let i = keys.length - 1; i >= 0; i--) {
        const k = keys[i] as string
        stack.push({ src: (src as Record<string, unknown>)[k], set: v => o.props.set(k, v) })
      }
    }
  }
  return root
}

/** JSON text parsed into a value of the plan, or the rejection JSON.parse gives. */
export function jsonOutcome(text: string): Outcome {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch (e) {
    return reject('SyntaxError', e instanceof Error ? e.message : String(e))
  }
  return { ok: true, value: fromHost(parsed) }
}

/** The text of a result: `text`, else `result` when it is a string, else the JSON of `result` (SP_NEXT_01_03). */
function textOf(r: StepResult): string {
  if (typeof r.text === 'string') return r.text
  if (typeof r.result === 'string') return r.result
  try {
    return JSON.stringify(r.result === undefined ? null : r.result) ?? ''
  } catch {
    return String(r.result)
  }
}

/** The text of an error result: `text`, else `result` without its `Error: ` prefix. */
function errorText(r: StepResult): string {
  if (typeof r.text === 'string') return r.text
  if (typeof r.result === 'string') return r.result.startsWith('Error: ') ? r.result.slice(7) : r.result
  return ''
}

// ---------------------------------------------------------------------------------------------------------------
// Receipt
// ---------------------------------------------------------------------------------------------------------------

function receipt(r: StepResult): Value {
  return new ScriptObject(
    new Map<string, Value>([
      ['text', str(lf(textOf(r)))],
      ['isError', r.isError === true],
      ['result', r.result === undefined ? null : fromHost(r.result)],
    ]),
  )
}

// ---------------------------------------------------------------------------------------------------------------
// ShellOutput and ShellError
// ---------------------------------------------------------------------------------------------------------------

/** `stdout` without its final line breaks. */
export const withoutFinalNewlines = (s: string): string => {
  let n = s.length
  while (n > 0 && s.charCodeAt(n - 1) === 10) n--
  return s.slice(0, n)
}

/** The lines of `withoutFinalNewlines(s)`; none for an empty text. */
export function linesOf(s: string): string[] {
  const t = withoutFinalNewlines(s)
  return t === '' ? [] : t.split('\n')
}

/** The lines of an outcome: an array of the plan, so MAX_ITEMS holds (SP_NEXT_02_05). */
function outcomeLines(s: string): string[] {
  const lines = linesOf(s)
  if (lines.length > MAX_ITEMS) throw new TooBig('RangeError', TOO_MANY_ITEMS)
  return lines
}

const stdoutOf = (self: Value): string => {
  const s = self instanceof ScriptObject ? self.props.get('stdout') : undefined
  return typeof s === 'string' ? s : String(s)
}

/** The methods of a ShellOutput: they read its `stdout`, as JavaScript's methods read `this`. */
const SHELL_OUTPUT_METHODS: ReadonlyMap<string, NativeImpl> = new Map<string, NativeImpl>([
  ['text', (_a, _cx, self) => withoutFinalNewlines(stdoutOf(self))],
  ['lines', (_a, cx, self) => checkItems(linesOf(stdoutOf(self)), cx)],
  [
    'json',
    (_a, cx: Cx, self) => {
      const o = jsonOutcome(stdoutOf(self))
      if (o.ok) return o.value
      const e = o.error as ErrorValue
      throw cx.fail(e.kind, e.message)
    },
  ],
])

export function shellOutput(stdout: string, exitCode: number | null): ScriptObject {
  return new ScriptObject(
    new Map<string, Value>([
      ['stdout', stdout],
      ['exitCode', exitCode],
    ]),
    SHELL_OUTPUT_METHODS,
  )
}

/** ExitStatus: the first line of a Bash error result, `Exit code <n>`, and the text after it (SP_NEXT_02_05). An
 *  index scan (PERF-01). */
export function exitStatus(text: string): { readonly code: number; readonly rest: string } | null {
  const head = 'Exit code '
  if (!text.startsWith(head)) return null
  let i = head.length
  if (text[i] === '-') i++
  const digits = i
  while (i < text.length && text.charCodeAt(i) >= 48 && text.charCodeAt(i) <= 57) i++
  if (i === digits || (i < text.length && text[i] !== '\n')) return null
  return { code: Number(text.slice(head.length, i)), rest: i < text.length ? text.slice(i + 1) : '' }
}

/** The first two words of the last simple command of a shell line: control operators (`;`, `&`, `|`, a line break,
 *  brackets of a subshell) outside quotes split it, a redirection (`2>&1`), a command substitution `$(…)` and a
 *  process substitution `<(…)`, `>(…)` stay in their word, a command that starts with the `}` closing a group is no
 *  command of its own, leading assignments, `!` and `{` are skipped, a `#` at a word's start begins a comment. An
 *  index scan (PERF-01); words lose their quotes. */
export function lastCommand(command: string): string[] {
  let words: string[] = []
  let current: string[] = []
  let word = ''
  let inWord = false
  let quote: string | null = null
  const endWord = (): void => {
    if (inWord) current.push(word)
    word = ''
    inWord = false
  }
  const endCommand = (): void => {
    endWord()
    if (current.length > 0 && current[0] !== '}') words = current
    current = []
  }
  for (let i = 0; i < command.length; i++) {
    const c = command[i] as string
    if (quote !== null) {
      if (c === quote) quote = null
      else if (c === '\\' && quote === '"' && i + 1 < command.length) word += command[++i]
      else word += c
      continue
    }
    if (c === "'" || c === '"') {
      quote = c
      inWord = true
    } else if (c === '\\' && i + 1 < command.length) {
      const d = command[++i] as string
      if (d !== '\n') {
        word += d
        inWord = true
      }
    } else if (c === '(' && (word.endsWith('$') || word.endsWith('<') || word.endsWith('>'))) {
      // a command substitution `$(…)` or a process substitution `<(…)`, `>(…)` is a part of its word
      let depth = 0
      for (; i < command.length; i++) {
        const d = command[i] as string
        word += d
        if (d === '(') depth++
        else if (d === ')' && --depth === 0) break
      }
    } else if (c === '&' && (word.endsWith('>') || word.endsWith('<') || command[i + 1] === '>')) {
      // a redirection: `2>&1`, `<&3`, `&>file`
      word += c
      inWord = true
    } else if (c === ';' || c === '&' || c === '|' || c === '\n' || c === '(' || c === ')') endCommand()
    else if (c === ' ' || c === '\t') endWord()
    else if (c === '#' && !inWord) {
      while (i + 1 < command.length && command[i + 1] !== '\n') i++
    } else {
      word += c
      inWord = true
    }
  }
  endCommand()
  let k = 0
  while (k < words.length && (words[k] === '!' || words[k] === '{' || isAssignment(words[k] as string))) k++
  return words.slice(k, k + 2)
}

/** `NAME=value` (an assignment before a command). */
function isAssignment(w: string): boolean {
  const eq = w.indexOf('=')
  if (eq <= 0) return false
  for (let i = 0; i < eq; i++) {
    const c = w.charCodeAt(i)
    const ok = c === 95 || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (i > 0 && c >= 48 && c <= 57)
    if (!ok) return false
  }
  return true
}

/** Exit 1 of this command is its outcome: its last simple command starts with grep, egrep, fgrep, rg, find, diff,
 *  test, `[`, `git diff` or `git grep`. */
export function exitOneIsOutcome(command: string): boolean {
  const [first, second] = lastCommand(command)
  if (first === undefined) return false
  if (EXIT_ONE_COMMANDS.has(first)) return true
  return first === 'git' && second !== undefined && EXIT_ONE_GIT.has(second)
}

function shellOutcome(c: StepCall, r: StepResult): Outcome {
  const opts = c.shell ?? { nothrow: false, as: 'output' }
  let stdout: string
  let exitCode: number | null
  if (r.isError === true) {
    const text = lf(errorText(r))
    const st = exitStatus(text)
    exitCode = st === null ? null : st.code
    stdout = str(st === null ? text : st.rest)
    const command = typeof c.input.command === 'string' ? c.input.command : ''
    if (!opts.nothrow && !(exitCode === 1 && exitOneIsOutcome(command)))
      return reject(
        'ShellError',
        shellFailed(exitCode),
        new Map<string, Value>([
          ['stdout', stdout],
          ['exitCode', exitCode],
        ]),
      )
  } else {
    const res = r.result
    const o = res !== null && typeof res === 'object' && !Array.isArray(res) ? (res as Record<string, unknown>) : null
    if (o !== null && typeof o.stdout === 'string') {
      stdout = lf(o.stdout)
      const err = typeof o.stderr === 'string' ? lf(o.stderr) : ''
      if (err !== '') stdout += (stdout === '' || stdout.endsWith('\n') ? '' : '\n') + err
      const rci = o.returnCodeInterpretation
      exitCode = typeof rci === 'string' && rci !== '' ? 1 : 0
    } else {
      stdout = lf(typeof r.text === 'string' ? r.text : typeof res === 'string' ? res : '')
      exitCode = 0
    }
    stdout = str(stdout)
  }
  switch (opts.as) {
    case 'text':
      return { ok: true, value: withoutFinalNewlines(stdout) }
    case 'lines':
      return { ok: true, value: outcomeLines(stdout) }
    case 'json':
      return jsonOutcome(stdout)
    default:
      return { ok: true, value: shellOutput(stdout, exitCode) }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The content of a file
// ---------------------------------------------------------------------------------------------------------------

/** Read's text without its line-number prefixes (`<n>\t` at a line's start). */
export function withoutNumbers(text: string): string {
  return text
    .split('\n')
    .map(line => {
      let i = 0
      while (i < line.length && line[i] === ' ') i++
      const digits = i
      while (i < line.length && line.charCodeAt(i) >= 48 && line.charCodeAt(i) <= 57) i++
      if (i === digits) return line
      if (line[i] === '\t') return line.slice(i + 1)
      if (line[i] === '→') return line.slice(i + 1)
      return line
    })
    .join('\n')
}

interface ReadFile {
  readonly content: string
  readonly startLine: unknown
  readonly numLines: unknown
  readonly totalLines: unknown
}

function readFileOf(result: unknown): ReadFile | null {
  if (result === null || typeof result !== 'object') return null
  const f = (result as { file?: unknown }).file
  if (f === null || typeof f !== 'object') return null
  const content = (f as { content?: unknown }).content
  if (typeof content !== 'string') return null
  const g = f as Record<string, unknown>
  return { content, startLine: g.startLine, numLines: g.numLines, totalLines: g.totalLines }
}

function fileOutcome(c: StepCall, r: StepResult): Outcome {
  if (r.isError === true) return reject('Error', str(lf(errorText(r))))
  const f = readFileOf(r.result)
  let content: string
  if (f !== null) {
    const whole = f.startLine === 1 && f.numLines === f.totalLines
    if (!whole) return reject('RangeError', FILE_PART)
    content = lf(f.content)
  } else content = withoutNumbers(lf(textOf(r)))
  content = str(content)
  switch (c.file) {
    case 'lines':
      return { ok: true, value: outcomeLines(content) }
    case 'json':
      return jsonOutcome(content)
    default:
      return { ok: true, value: content }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// SettledValue (SP_NEXT_02_05)
// ---------------------------------------------------------------------------------------------------------------

/** The outcome of a call from its step's result, by the wrapper that made the call. */
export function settledValue(c: StepCall, r: StepResult): Outcome {
  try {
    if (c.kind === 'shell') return shellOutcome(c, r)
    if (c.kind === 'file') return fileOutcome(c, r)
    return { ok: true, value: receipt(r) }
  } catch (e) {
    if (e instanceof TooBig) return reject(e.kind, e.message)
    throw e
  }
}
