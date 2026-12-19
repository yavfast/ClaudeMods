// [PL_NEXT_P3] [SP_NEXT_02_06] [SP_NEXT_01_03] [SP_NEXT_03_02] [PL_NEXT_DEC_03] The interpreter of the plan language.
//
// The top level of the script and each async call are tasks: a host generator walks the path from a statement to an
// `await` (the parse marks it, `awaits`), and a synchronous walk evaluates every subtree without one. An `await`
// yields the awaited value to the scheduler, which puts the task on the ready queue at once, or makes it a dependent
// of a pending value (a call or a TaskValue). Every evaluated node counts one operation; past SLICE_OPS operations
// or SLICE_MS ms of a slice the run stops with a host exception the script's `catch` never sees and for which no
// `finally` of the script runs. The calls the script makes go to a port (PlanRun's queue, phase 5): the interpreter
// only knows which of them have an outcome.

import type {
  ArrayPattern,
  Block,
  CallExpr,
  DoWhileStmt,
  Expr,
  ForEachStmt,
  ForStmt,
  FunctionNode,
  MemberExpr,
  ObjectPattern,
  PatternItem,
  Program,
  Spread,
  Stmt,
  Target,
  TemplateLiteral,
  TryStmt,
  WhileStmt,
} from './parser'
import {
  construct,
  copyProps,
  deleteMember,
  forInKeys,
  getMember,
  getMethod,
  GLOBALS,
  hasProperty,
  instanceOf,
  iterate,
  propKey,
  restProps,
  setMember,
} from './builtins'
import { MAX_DEPTH, NEST_DEEPER, notInLanguage, SLICE_MS, SLICE_OPS, WAIT_CYCLE } from './texts'
import {
  CallValue,
  checkItems,
  checkStr,
  Closure,
  type Cx,
  type Dependent,
  ErrorValue,
  type ErrorKind,
  NativeFn,
  type NativeImpl,
  type Outcome,
  Pending,
  ScriptObject,
  RegExpValue,
  settleValue,
  TaskValue,
  typeOf,
  type Value,
} from './values'

// ---------------------------------------------------------------------------------------------------------------
// The interface for PlanRun (phase 5)
// ---------------------------------------------------------------------------------------------------------------

/** What the port answers when the script makes a call: the call is queued with its number, or the cap is reached
 *  and `no` is the number the call would have had (limit-calls, SP_NEXT_02_06). */
export type Enqueued = { readonly ok: true; readonly handle: unknown; readonly no: number } | { readonly ok: false; readonly no: number }

export interface InterpPorts {
  /** The clock of the slice, in ms. */
  readonly now: () => number
  /** Queues a call the script made (calls.ts builds the request, phase 4). */
  readonly enqueue: (request: unknown) => Enqueued
  /** A log line of `log` or `console.log`. */
  readonly log: (line: string) => void
  /** The names the host adds to the global ones: `tools`, `$`, `file` (phase 4). */
  readonly globals?: ReadonlyMap<string, Value>
}

export type AdvanceResult =
  /** No task is ready and the script, or its end, waits for a queued call. */
  | { readonly kind: 'waiting' }
  /** The script ended; `value` is what it returned (`undefined` for an adopted value still pending). */
  | { readonly kind: 'ended'; readonly value: Value }
  /** The top-level task threw, or the value it adopts got an error; `dropped` are the handles of the calls that
   *  never got an outcome, in the order they were made. */
  | { readonly kind: 'threw'; readonly value: Value; readonly line: number; readonly dropped: readonly unknown[] }
  | { readonly kind: 'limit-slice' }
  /** A call was made while the queue was full; `no` is its number. */
  | { readonly kind: 'limit-calls'; readonly no: number }

export interface Unawaited {
  readonly calls: readonly { readonly handle: unknown; readonly no: number; readonly error: Value }[]
  readonly tasks: readonly { readonly line: number; readonly error: Value }[]
}

/** The suspended run of a script: tasks, the ready queue, the pending values and the slice counters. It lives in the
 *  module's memory only (SP_NEXT_DEC_15). */
export interface InterpreterState {
  readonly __interpreter: true
}

// ---------------------------------------------------------------------------------------------------------------
// Internal types
// ---------------------------------------------------------------------------------------------------------------

/** A value the script threw (or a runtime error), with the line of the statement that threw it. */
class Thrown {
  constructor(
    readonly value: Value,
    readonly line: number,
  ) {}
}

/** The slice limit: not a script error, so no `catch` of the script sees it and no `finally` of the script runs. */
class SliceLimit {}
const SLICE = new SliceLimit()

/** A call made while the queue was full (limit-calls). */
class CallCap {
  constructor(readonly no: number) {}
}

/** An explicit check of the interpreter's own invariants: never a script error (any other host error raised while
 *  the script's code runs is one, SP_NEXT_02_06). */
class InternalError extends Error {}

class Binding {
  constructor(
    public value: Value,
    public init: boolean,
    readonly konst: boolean,
  ) {}
}

class Scope {
  readonly vars = new Map<string, Binding>()
  constructor(readonly parent: Scope | null) {}
}

const BREAK = { completion: 'break' } as const
const CONTINUE = { completion: 'continue' } as const
class Ret {
  constructor(
    readonly value: Value,
    readonly line: number,
  ) {}
}
type Completion = undefined | typeof BREAK | typeof CONTINUE | Ret

/** The value an optional link gives inside its chain when its object is nullish; the chain turns it into undefined. */
const SHORT: Value = new ScriptObject()

/** A generator of a task: it yields the awaited value and gets the outcome back. */
type G<T> = Generator<Value, T, Outcome>

class Task {
  /** Bumped when the task wakes: a dependent of an older wait is stale. */
  seq = 0
  resume: Outcome | undefined = undefined
  waitingOn: Pending | null = null
  ended = false
  constructor(
    readonly gen: G<Ret>,
    readonly value: Pending,
    readonly cx: TaskCx,
    readonly top: boolean,
  ) {}
}

/** How often a slice reads the clock between nodes (it also reads it after each built-in call). */
const CHECK_EVERY = 256

class State implements InterpreterState {
  readonly __interpreter = true as const
  readonly ready: Task[] = []
  head = 0
  readonly calls = new Map<unknown, CallValue>()
  readonly callOrder: CallValue[] = []
  unsettled = 0
  readonly tasks: TaskValue[] = []
  readonly globals = new Scope(null)
  readonly topValue = new TaskValue(0)
  top: Task | null = null
  topLine = 0
  threw: { value: Value; line: number } | null = null
  done: AdvanceResult | null = null
  ops = 0
  nextCheck = 0
  sliceStart = 0
  depth = 0
  constructor(readonly ports: InterpPorts) {}
}

/** The interpreter as a task's code and the built-ins see it. */
class TaskCx implements Cx {
  line = 0
  constructor(readonly st: State) {}
  fail(kind: ErrorKind, message: string): Thrown {
    return new Thrown(new ErrorValue(kind, kind, message), this.line)
  }
  call(fn: Value, args: Value[], site: number): Value {
    return callValue(fn, args, this, site, 'the argument')
  }
  all(list: Value[], site: number): TaskValue {
    return promiseAll(this.st, list, site)
  }
  makeCall(request: unknown, methods: ReadonlyMap<string, NativeFn> | null): CallValue {
    const st = this.st
    const r = st.ports.enqueue(request)
    if (!r.ok) throw new CallCap(r.no)
    const c = new CallValue(r.handle, r.no, methods)
    st.calls.set(r.handle, c)
    st.callOrder.push(c)
    st.unsettled++
    return c
  }
  log(line: string): void {
    this.st.ports.log(line)
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Dependents (SP_NEXT_02_06 «Задачі й залежні»)
// ---------------------------------------------------------------------------------------------------------------

class Wake implements Dependent {
  constructor(
    private readonly st: State,
    private readonly task: Task,
    private readonly seq: number,
  ) {}
  notify(outcome: Outcome): void {
    const t = this.task
    if (t.seq !== this.seq) return
    t.seq++
    t.waitingOn = null
    t.resume = outcome
    this.st.ready.push(t)
  }
}

class Adopt implements Dependent {
  constructor(private readonly target: Pending) {}
  notify(outcome: Outcome): void {
    settleValue(this.target, outcome)
  }
}

class AllState {
  constructor(
    readonly value: TaskValue,
    readonly results: Value[],
    public remaining: number,
  ) {}
}

class AllItem implements Dependent {
  constructor(
    private readonly all: AllState,
    private readonly index: number,
  ) {}
  notify(outcome: Outcome): void {
    const a = this.all
    if (a.value.outcome !== null) return
    if (!outcome.ok) return settleValue(a.value, outcome)
    a.results[this.index] = outcome.value
    if (--a.remaining === 0) settleValue(a.value, { ok: true, value: a.results })
  }
}

/** The script's own result: an error of the value the top level adopts is an error of the script. */
class TopWatch implements Dependent {
  constructor(private readonly st: State) {}
  notify(outcome: Outcome): void {
    if (!outcome.ok && this.st.threw === null) this.st.threw = { value: outcome.error, line: this.st.topLine }
  }
}

function promiseAll(st: State, list: Value[], site: number): TaskValue {
  const tv = new TaskValue(site)
  st.tasks.push(tv)
  const results: Value[] = new Array<Value>(list.length)
  let first: Outcome | null = null
  let remaining = 0
  for (let i = 0; i < list.length; i++) {
    const x = list[i]
    if (x instanceof Pending) {
      x.awaited = true
      if (x.outcome === null) remaining++
      else if (!x.outcome.ok) first ??= x.outcome
      else results[i] = x.outcome.value
    } else results[i] = x
  }
  if (first !== null) {
    settleValue(tv, first)
    return tv
  }
  if (remaining === 0) {
    settleValue(tv, { ok: true, value: results })
    return tv
  }
  const all = new AllState(tv, results, remaining)
  for (let i = 0; i < list.length; i++) {
    const x = list[i]
    if (x instanceof Pending && x.outcome === null) x.dependents.push(new AllItem(all, i))
  }
  return tv
}

// ---------------------------------------------------------------------------------------------------------------
// The scheduler
// ---------------------------------------------------------------------------------------------------------------

/** Gives the interpreter state of a parsed script; nothing runs until `advance`. */
export function start(program: Program, ports: InterpPorts): InterpreterState {
  const st = new State(ports)
  for (const [k, v] of GLOBALS) st.globals.vars.set(k, new Binding(v, true, true))
  for (const [k, v] of ports.globals ?? []) st.globals.vars.set(k, new Binding(v, true, true))
  st.topValue.dependents.push(new TopWatch(st))
  const cx = new TaskCx(st)
  const top = new Task(programG(program, new Scope(st.globals), cx), st.topValue, cx, true)
  st.top = top
  st.ready.push(top)
  return st
}

const stateOf = (s: InterpreterState): State => s as State

/** Runs the script from where it stopped until no task is ready and a queued call waits for its step, or the end
 *  (SP_NEXT_02_06 Advance, the interpreter's part of the loop). Tasks that wait on each other while no call is
 *  queued are settled here: the top-level task's await throws WAIT_CYCLE, or the script ends. */
export function advance(state: InterpreterState): AdvanceResult {
  const st = stateOf(state)
  if (st.done !== null) return st.done
  st.ops = 0
  st.sliceStart = st.ports.now()
  st.nextCheck = Math.min(CHECK_EVERY, SLICE_OPS + 1)
  try {
    for (;;) {
      while (st.threw === null && st.head < st.ready.length) {
        const t = st.ready[st.head++] as Task
        if (st.head > 1024 && st.head * 2 > st.ready.length) {
          st.ready.splice(0, st.head)
          st.head = 0
        }
        stepTask(st, t)
      }
      if (st.head === st.ready.length) {
        st.ready.length = 0
        st.head = 0
      }
      if (st.threw !== null) {
        const dropped = st.callOrder.filter(c => c.outcome === null).map(c => c.handle)
        return finish(st, { kind: 'threw', value: st.threw.value, line: st.threw.line, dropped })
      }
      if (st.unsettled > 0) return { kind: 'waiting' }
      const top = st.top as Task
      if (top.ended) {
        const o = st.topValue.outcome
        return finish(st, { kind: 'ended', value: o !== null && o.ok ? o.value : undefined })
      }
      if (top.waitingOn === null) throw new InternalError('next-steps interpreter: the top-level task is neither ready nor waiting')
      top.seq++
      top.waitingOn = null
      top.resume = { ok: false, error: new ErrorValue('Error', 'Error', WAIT_CYCLE) }
      st.ready.push(top)
    }
  } catch (e) {
    if (e === SLICE) return finish(st, { kind: 'limit-slice' })
    if (e instanceof CallCap) return finish(st, { kind: 'limit-calls', no: e.no })
    throw e
  }
}

function finish(st: State, r: AdvanceResult): AdvanceResult {
  st.done = r
  return r
}

/** Gives a queued call its outcome (its step's receipt, phase 4) and walks its dependents; tasks they wake run at the
 *  next `advance`. */
export function settle(state: InterpreterState, handle: unknown, outcome: Outcome): void {
  const st = stateOf(state)
  const c = st.calls.get(handle)
  if (c === undefined || c.outcome !== null) return
  st.unsettled--
  settleValue(c, outcome)
}

/** The errors of the values the script did not await (UNAWAITED, UNAWAITED_TASK), in the order they were made. */
export function unawaited(state: InterpreterState): Unawaited {
  const st = stateOf(state)
  const calls: { handle: unknown; no: number; error: Value }[] = []
  for (const c of st.callOrder) if (c.outcome !== null && !c.outcome.ok && !c.awaited) calls.push({ handle: c.handle, no: c.no, error: c.outcome.error })
  const tasks: { line: number; error: Value }[] = []
  for (const t of st.tasks) if (t.outcome !== null && !t.outcome.ok && !t.awaited) tasks.push({ line: t.line, error: t.outcome.error })
  return { calls, tasks }
}

function stepTask(st: State, task: Task): void {
  const resume = task.resume
  task.resume = undefined
  let r: IteratorResult<Value, Ret>
  try {
    r = task.gen.next(resume as Outcome)
  } catch (e) {
    const t = asThrown(e, task.cx)
    if (t === null) throw e
    task.ended = true
    if (task.top) {
      if (st.threw === null) st.threw = { value: t.value, line: t.line }
    } else settleValue(task.value, { ok: false, error: t.value })
    return
  }
  if (r.done === true) {
    task.ended = true
    const v = r.value.value
    if (task.top) st.topLine = r.value.line
    if (v instanceof Pending) {
      v.awaited = true
      if (v.outcome !== null) settleValue(task.value, v.outcome)
      else v.dependents.push(new Adopt(task.value))
    } else settleValue(task.value, { ok: true, value: v })
    return
  }
  const v = r.value
  if (v instanceof Pending && v.outcome === null) {
    task.waitingOn = v
    v.dependents.push(new Wake(st, task, task.seq))
  } else {
    task.resume = v instanceof Pending ? (v.outcome as Outcome) : { ok: true, value: v }
    st.ready.push(task)
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The slice
// ---------------------------------------------------------------------------------------------------------------

function checkSlice(st: State): void {
  if (st.ops > SLICE_OPS) throw SLICE
  if (st.ports.now() - st.sliceStart > SLICE_MS) throw SLICE
  st.nextCheck = Math.min(st.ops + CHECK_EVERY, SLICE_OPS + 1)
}

function fail(cx: TaskCx, kind: ErrorKind, message: string): Thrown {
  return cx.fail(kind, message)
}

/** A host error from a built-in becomes the script error of the same kind; the interpreter's own signals pass. */
function fromHost(e: unknown, cx: TaskCx): unknown {
  if (e instanceof Thrown || e === SLICE || e instanceof CallCap || e instanceof InternalError) return e
  if (e instanceof Error) {
    const kind: ErrorKind =
      e.name === 'TypeError' || e.name === 'RangeError' || e.name === 'SyntaxError' || e.name === 'ReferenceError' ? e.name : 'Error'
    return fail(cx, kind, e.message)
  }
  return e
}

/** What a script's `catch` (or its task's end) gets for an exception: a script error, or a host error of the script's
 *  code (a conversion the host runs, a stack it ran out of) as the script error of its kind; null for a stop of the
 *  plan (slice, cap) and the interpreter's own failures, which pass by. */
function asThrown(e: unknown, cx: TaskCx): Thrown | null {
  if (e instanceof Thrown) return e
  if (e === SLICE || e instanceof CallCap || e instanceof InternalError || !(e instanceof Error)) return null
  return fromHost(e, cx) as Thrown
}

function native(fn: NativeImpl, args: Value[], cx: TaskCx, self: Value, site: number): Value {
  let r: Value
  try {
    r = fn(args, cx, self, site)
  } catch (e) {
    throw fromHost(e, cx)
  }
  const st = cx.st
  if (st.ports.now() - st.sliceStart > SLICE_MS) throw SLICE
  return r
}

/** `new C(…)`: a host error of the constructor (a bad pattern of RegExp) is the script error of its kind. */
function make(c: Value, args: Value[], cx: TaskCx, name: string): Value {
  try {
    return construct(c, args, cx, name)
  } catch (e) {
    throw fromHost(e, cx)
  }
}

/** A property key the script computes (a string is checked against MAX_STRING_CHARS). */
function key(v: Value, cx: TaskCx): string | number {
  const k = propKey(v)
  return typeof k === 'string' ? checkStr(k, cx) : k
}

// ---------------------------------------------------------------------------------------------------------------
// Scopes
// ---------------------------------------------------------------------------------------------------------------

function lookup(sc: Scope, name: string, cx: TaskCx): Value {
  for (let s: Scope | null = sc; s !== null; s = s.parent) {
    const b = s.vars.get(name)
    if (b !== undefined) {
      if (!b.init) throw fail(cx, 'ReferenceError', `Cannot access '${name}' before initialization`)
      return b.value
    }
  }
  throw fail(cx, 'ReferenceError', notInLanguage(name))
}

function assignVar(sc: Scope, name: string, v: Value, cx: TaskCx): void {
  for (let s: Scope | null = sc; s !== null; s = s.parent) {
    const b = s.vars.get(name)
    if (b !== undefined) {
      if (!b.init) throw fail(cx, 'ReferenceError', `Cannot access '${name}' before initialization`)
      if (b.konst) throw fail(cx, 'TypeError', 'Assignment to constant variable.')
      b.value = v
      return
    }
  }
  throw fail(cx, 'ReferenceError', notInLanguage(name))
}

/** Initializes a declared name in `sc`: the binding hoisted there, or a new one (a loop head, a parameter). */
function initVar(sc: Scope, name: string, v: Value, konst: boolean): void {
  const b = sc.vars.get(name)
  if (b === undefined) sc.vars.set(name, new Binding(v, true, konst))
  else {
    b.value = v
    b.init = true
  }
}

/** The names a declaration's target binds. */
function boundNames(t: Target, out: string[]): string[] {
  switch (t.type) {
    case 'Identifier':
      out.push(t.name)
      break
    case 'ObjectPattern':
      for (const p of t.properties) boundNames(p.item.target, out)
      if (t.rest !== null) boundNames(t.rest, out)
      break
    case 'ArrayPattern':
      for (const e of t.elements) if (e !== null) boundNames(e.target, out)
      if (t.rest !== null) boundNames(t.rest, out)
      break
    case 'Member':
      break
  }
  return out
}

interface Hoist {
  readonly funcs: readonly { readonly name: string; readonly fn: FunctionNode }[]
  readonly lexical: readonly { readonly name: string; readonly konst: boolean }[]
}
const NO_HOIST: Hoist = { funcs: [], lexical: [] }
const hoists = new WeakMap<readonly Stmt[], Hoist>()

function hoistOf(body: readonly Stmt[]): Hoist {
  let h = hoists.get(body)
  if (h === undefined) {
    const funcs: { name: string; fn: FunctionNode }[] = []
    const lexical: { name: string; konst: boolean }[] = []
    for (const s of body) {
      if (s.type === 'FunctionDecl') funcs.push({ name: s.name, fn: s.fn })
      else if (s.type === 'Var') for (const d of s.decls) for (const name of boundNames(d.target, [])) lexical.push({ name, konst: s.kind === 'const' })
    }
    h = funcs.length === 0 && lexical.length === 0 ? NO_HOIST : { funcs, lexical }
    hoists.set(body, h)
  }
  return h
}

/** The scope of a statement list with its hoisted names: `let`/`const` uninitialized, functions made at entry. */
function enter(body: readonly Stmt[], sc: Scope): Scope {
  const h = hoistOf(body)
  if (h === NO_HOIST) return sc
  const s = new Scope(sc)
  for (const l of h.lexical) s.vars.set(l.name, new Binding(undefined, false, l.konst))
  for (const f of h.funcs) s.vars.set(f.name, new Binding(new Closure(f.fn, s, f.name), true, false))
  return s
}

function makeClosure(n: FunctionNode, sc: Scope): Closure {
  if (n.name === null || n.arrow) return new Closure(n, sc, n.name ?? '')
  const own = new Scope(sc)
  const c = new Closure(n, own, n.name)
  own.vars.set(n.name, new Binding(c, true, false))
  return c
}

// ---------------------------------------------------------------------------------------------------------------
// Calls of functions
// ---------------------------------------------------------------------------------------------------------------

function callValue(f: Value, args: Value[], cx: TaskCx, site: number, text: string): Value {
  if (f instanceof Closure) return invoke(f, args, cx, site)
  if (f instanceof NativeFn) return native(f.fn, args, cx, undefined, site)
  throw fail(cx, 'TypeError', `${text} is not a function`)
}

function invoke(fn: Closure, args: Value[], cx: TaskCx, site: number): Value {
  const st = cx.st
  if (st.depth >= MAX_DEPTH) throw fail(cx, 'RangeError', NEST_DEEPER)
  if (fn.node.async) return startAsync(fn, args, cx, site)
  st.depth++
  const line = cx.line
  try {
    const sc = new Scope(fn.scope as Scope)
    bindParams(fn.node, args, sc, cx)
    const body = fn.node.body
    if (body.type === 'Block') {
      const c = exList(body.body, sc, cx)
      return c instanceof Ret ? c.value : undefined
    }
    return ev(body, sc, cx)
  } catch (e) {
    // a host error of the body becomes the script error here, while cx.line is still the body's statement
    throw fromHost(e, cx)
  } finally {
    st.depth--
    cx.line = line
  }
}

/** An async call: a new task runs to its first await (or its end) now and gives its TaskValue (SP_NEXT_01_03). */
function startAsync(fn: Closure, args: Value[], cx: TaskCx, site: number): TaskValue {
  const st = cx.st
  const tv = new TaskValue(site)
  st.tasks.push(tv)
  const tcx = new TaskCx(st)
  tcx.line = fn.node.line
  const task = new Task(asyncBodyG(fn.node, args, new Scope(fn.scope as Scope), tcx), tv, tcx, false)
  st.depth++
  try {
    stepTask(st, task)
  } finally {
    st.depth--
  }
  return tv
}

function* asyncBodyG(n: FunctionNode, args: Value[], sc: Scope, cx: TaskCx): G<Ret> {
  bindParams(n, args, sc, cx)
  const body = n.body
  if (body.type === 'Block') {
    const c = yield* exListG(body.body, sc, cx)
    return c instanceof Ret ? c : new Ret(undefined, 0)
  }
  const v = body.awaits ? yield* evG(body, sc, cx) : ev(body, sc, cx)
  return new Ret(v, body.line)
}

function bindParams(n: FunctionNode, args: Value[], sc: Scope, cx: TaskCx): void {
  for (let i = 0; i < n.params.length; i++) bindItem(n.params[i] as PatternItem, args[i], { scope: sc, konst: false }, sc, cx)
  if (n.rest !== null) bind(n.rest, args.slice(n.params.length), { scope: sc, konst: false }, sc, cx)
}

// ---------------------------------------------------------------------------------------------------------------
// Binding of targets: declarations (`decl` set) and assignments
// ---------------------------------------------------------------------------------------------------------------

interface Decl {
  readonly scope: Scope
  readonly konst: boolean
}

function bindItem(item: PatternItem, v: Value, decl: Decl | null, sc: Scope, cx: TaskCx): void {
  if (v === undefined && item.init !== null) v = ev(item.init, sc, cx)
  bind(item.target, v, decl, sc, cx)
}

function destructureCheck(v: Value, cx: TaskCx): void {
  if (v === null || v === undefined) throw fail(cx, 'TypeError', `Cannot destructure ${String(v)}`)
}

function bind(t: Target, v: Value, decl: Decl | null, sc: Scope, cx: TaskCx): void {
  switch (t.type) {
    case 'Identifier':
      if (decl !== null) initVar(decl.scope, t.name, v, decl.konst)
      else assignVar(sc, t.name, v, cx)
      return
    case 'Member': {
      const o = ev(t.object, sc, cx)
      setMember(o, memberKey(t, sc, cx), v, cx)
      return
    }
    case 'ObjectPattern': {
      destructureCheck(v, cx)
      const used: string[] = []
      for (const p of t.properties) {
        const k = p.computed ? key(ev(p.key, sc, cx), cx) : p.key
        used.push(String(k))
        bindItem(p.item, getMember(v, k, cx), decl, sc, cx)
      }
      if (t.rest !== null) bind(t.rest, restProps(v, used, cx), decl, sc, cx)
      return
    }
    case 'ArrayPattern': {
      const items = iterate(v, cx)
      bindArray(t, items, decl, sc, cx)
      return
    }
  }
}

function bindArray(t: ArrayPattern, items: readonly Value[], decl: Decl | null, sc: Scope, cx: TaskCx): void {
  for (let i = 0; i < t.elements.length; i++) {
    const e = t.elements[i]
    if (e !== null && e !== undefined) bindItem(e, items[i], decl, sc, cx)
  }
  if (t.rest !== null) bind(t.rest, items.slice(t.elements.length), decl, sc, cx)
}

function* bindItemG(item: PatternItem, v: Value, decl: Decl | null, sc: Scope, cx: TaskCx): G<void> {
  if (v === undefined && item.init !== null) v = item.init.awaits ? yield* evG(item.init, sc, cx) : ev(item.init, sc, cx)
  if (item.target.awaits) yield* bindG(item.target, v, decl, sc, cx)
  else bind(item.target, v, decl, sc, cx)
}

function* bindG(t: Target, v: Value, decl: Decl | null, sc: Scope, cx: TaskCx): G<void> {
  switch (t.type) {
    case 'Identifier':
      return bind(t, v, decl, sc, cx)
    case 'Member': {
      const o = t.object.awaits ? yield* evG(t.object, sc, cx) : ev(t.object, sc, cx)
      setMember(o, yield* memberKeyG(t, sc, cx), v, cx)
      return
    }
    case 'ObjectPattern': {
      destructureCheck(v, cx)
      const used: string[] = []
      for (const p of t.properties) {
        const k = p.computed ? key(p.key.awaits ? yield* evG(p.key, sc, cx) : ev(p.key, sc, cx), cx) : p.key
        used.push(String(k))
        const val = getMember(v, k, cx)
        if (p.item.awaits) yield* bindItemG(p.item, val, decl, sc, cx)
        else bindItem(p.item, val, decl, sc, cx)
      }
      if (t.rest !== null) {
        if (t.rest.awaits) yield* bindG(t.rest, restProps(v, used, cx), decl, sc, cx)
        else bind(t.rest, restProps(v, used, cx), decl, sc, cx)
      }
      return
    }
    case 'ArrayPattern': {
      const items = iterate(v, cx)
      for (let i = 0; i < t.elements.length; i++) {
        const e = t.elements[i]
        if (e === null || e === undefined) continue
        if (e.awaits) yield* bindItemG(e, items[i], decl, sc, cx)
        else bindItem(e, items[i], decl, sc, cx)
      }
      if (t.rest !== null) {
        const rest = items.slice(t.elements.length)
        if (t.rest.awaits) yield* bindG(t.rest, rest, decl, sc, cx)
        else bind(t.rest, rest, decl, sc, cx)
      }
      return
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Expressions: the synchronous walk
// ---------------------------------------------------------------------------------------------------------------

const memberKey = (t: MemberExpr, sc: Scope, cx: TaskCx): string | number =>
  t.computed ? key(ev(t.property as Expr, sc, cx), cx) : (t.property as string)

function* memberKeyG(t: MemberExpr, sc: Scope, cx: TaskCx): G<string | number> {
  if (!t.computed) return t.property as string
  const p = t.property as Expr
  return key(p.awaits ? yield* evG(p, sc, cx) : ev(p, sc, cx), cx)
}

/** The text a "… is not a function" error names. */
function calleeText(e: Expr): string {
  if (e.type === 'Identifier') return e.name
  if (e.type === 'Member' && !e.computed) return `${calleeText(e.object)}.${e.property as string}`
  if (e.type === 'Member') return `${calleeText(e.object)}[…]`
  return 'the expression'
}

function binary(op: string, l: Value, r: Value, cx: TaskCx): Value {
  // The host's own operators: a value of the plan converts as the JavaScript object it stands for (toString).
  const a = l as number
  const b = r as number
  switch (op) {
    case '+': {
      const s = a + b
      return typeof s === 'string' ? checkStr(s, cx) : s
    }
    case '-':
      return a - b
    case '*':
      return a * b
    case '/':
      return a / b
    case '%':
      return a % b
    case '**':
      return a ** b
    case '===':
      return l === r
    case '!==':
      return l !== r
    case '==':
      return a == b
    case '!=':
      return a != b
    case '<':
      return a < b
    case '<=':
      return a <= b
    case '>':
      return a > b
    case '>=':
      return a >= b
    case 'in':
      return hasProperty(r, key(l, cx), cx)
    case 'instanceof':
      return instanceOf(l, r, cx)
  }
  throw new InternalError(`next-steps interpreter: operator ${op}`)
}

function templateString(n: TemplateLiteral, values: readonly Value[], cx: TaskCx): string {
  let s = n.quasis[0] ?? ''
  for (let i = 0; i < values.length; i++) s = checkStr(s + String(values[i]) + (n.quasis[i + 1] ?? ''), cx)
  return s
}

/** The strings of a tagged template, as JavaScript gives them: the cooked pieces (undefined for an escape only a
 *  tagged template allows) with the raw ones in `raw`. */
function templateStrings(n: TemplateLiteral): Value[] {
  const strings: Value[] = n.quasis.map(q => (q === null ? undefined : q))
  ;(strings as unknown as { raw: Value[] }).raw = [...n.raws]
  return strings
}

function pushItems(out: Value[], v: Value, cx: TaskCx): void {
  if (Array.isArray(v)) for (let i = 0; i < v.length; i++) out.push(v[i])
  else for (const x of iterate(v, cx)) out.push(x)
  checkItems(out, cx)
}

function evArgs(args: readonly (Expr | Spread)[], sc: Scope, cx: TaskCx): Value[] {
  const out: Value[] = []
  for (const a of args) {
    if (a.type === 'Spread') pushItems(out, ev(a.argument, sc, cx), cx)
    else out.push(ev(a, sc, cx))
  }
  return out
}

function update(op: '++' | '--', prefix: boolean, old: Value): [Value, Value] {
  const o = +(old as number)
  const n = op === '++' ? o + 1 : o - 1
  return [n, prefix ? n : o]
}

function compound(op: string, old: Value, cx: TaskCx, value: () => Value): { assign: boolean; value: Value } {
  if (op === '&&=') return old ? { assign: true, value: value() } : { assign: false, value: old }
  if (op === '||=') return old ? { assign: false, value: old } : { assign: true, value: value() }
  if (op === '??=') return old !== null && old !== undefined ? { assign: false, value: old } : { assign: true, value: value() }
  return { assign: true, value: binary(op.slice(0, -1), old, value(), cx) }
}

function ev(n: Expr, sc: Scope, cx: TaskCx): Value {
  const st = cx.st
  if (++st.ops >= st.nextCheck) checkSlice(st)
  switch (n.type) {
    case 'Literal':
      return n.value
    case 'Identifier':
      return lookup(sc, n.name, cx)
    case 'Template':
      return templateString(
        n,
        n.exprs.map(e => ev(e, sc, cx)),
        cx,
      )
    case 'TaggedTemplate': {
      const tag = lookup(sc, n.tag.name, cx)
      const args = [templateStrings(n.quasi), ...n.quasi.exprs.map(e => ev(e, sc, cx))]
      return callValue(tag, args, cx, n.line, n.tag.name)
    }
    case 'Regex':
      return new RegExpValue(new RegExp(n.pattern, n.flags))
    case 'Array': {
      const out: Value[] = []
      for (const e of n.elements) {
        if (e === null) out.length++
        else if (e.type === 'Spread') pushItems(out, ev(e.argument, sc, cx), cx)
        else out.push(ev(e, sc, cx))
      }
      return checkItems(out, cx)
    }
    case 'Object': {
      const o = new ScriptObject()
      for (const p of n.properties) {
        if (p.type === 'Spread') copyProps(ev(p.argument, sc, cx), o, cx)
        else {
          const k = p.computed ? String(key(ev(p.key, sc, cx), cx)) : p.key
          o.props.set(k, ev(p.value, sc, cx))
        }
      }
      return o
    }
    case 'Function':
      return makeClosure(n, sc)
    case 'Unary':
      return unary(n.op, n.argument, sc, cx)
    case 'Update': {
      const t = n.argument
      if (t.type === 'Identifier') {
        const [nv, r] = update(n.op, n.prefix, lookup(sc, t.name, cx))
        assignVar(sc, t.name, nv, cx)
        return r
      }
      const o = ev(t.object, sc, cx)
      const k = memberKey(t, sc, cx)
      const [nv, r] = update(n.op, n.prefix, getMember(o, k, cx))
      setMember(o, k, nv, cx)
      return r
    }
    case 'Binary':
      return binary(n.op, ev(n.left, sc, cx), ev(n.right, sc, cx), cx)
    case 'Logical': {
      const l = ev(n.left, sc, cx)
      if (n.op === '&&' ? !l : n.op === '||' ? l : l !== null && l !== undefined) return l
      return ev(n.right, sc, cx)
    }
    case 'Conditional':
      return ev(n.test, sc, cx) ? ev(n.consequent, sc, cx) : ev(n.alternate, sc, cx)
    case 'Assign': {
      const t = n.target
      if (n.op === '=') {
        if (t.type === 'Identifier') {
          const v = ev(n.value, sc, cx)
          assignVar(sc, t.name, v, cx)
          return v
        }
        if (t.type === 'Member') {
          const o = ev(t.object, sc, cx)
          const k = memberKey(t, sc, cx)
          const v = ev(n.value, sc, cx)
          setMember(o, k, v, cx)
          return v
        }
        const v = ev(n.value, sc, cx)
        bind(t, v, null, sc, cx)
        return v
      }
      if (t.type === 'Identifier') {
        const r = compound(n.op, lookup(sc, t.name, cx), cx, () => ev(n.value, sc, cx))
        if (r.assign) assignVar(sc, t.name, r.value, cx)
        return r.value
      }
      const m = t as MemberExpr
      const o = ev(m.object, sc, cx)
      const k = memberKey(m, sc, cx)
      const r = compound(n.op, getMember(o, k, cx), cx, () => ev(n.value, sc, cx))
      if (r.assign) setMember(o, k, r.value, cx)
      return r.value
    }
    case 'Member': {
      const o = ev(n.object, sc, cx)
      if (o === SHORT) return SHORT
      if (n.optional && (o === null || o === undefined)) return SHORT
      return getMember(o, memberKey(n, sc, cx), cx)
    }
    case 'Call':
      return evCall(n, sc, cx)
    case 'Chain': {
      const v = ev(n.expression, sc, cx)
      return v === SHORT ? undefined : v
    }
    case 'New':
      return make(lookup(sc, n.callee, cx), evArgs(n.args, sc, cx), cx, n.callee)
    case 'Await':
      throw new InternalError('next-steps interpreter: await outside the generator walk')
  }
}

function unary(op: '+' | '-' | '!' | 'typeof' | 'delete', arg: Expr, sc: Scope, cx: TaskCx): Value {
  switch (op) {
    case '+':
      return +(ev(arg, sc, cx) as number)
    case '-':
      return -(ev(arg, sc, cx) as number)
    case '!':
      return !ev(arg, sc, cx)
    case 'typeof':
      if (arg.type === 'Identifier' && !resolvable(sc, arg.name)) return 'undefined'
      return typeOf(ev(arg, sc, cx))
    case 'delete': {
      const m = (arg.type === 'Chain' ? arg.expression : arg) as MemberExpr
      const o = ev(m.object, sc, cx)
      if (o === SHORT || (m.optional && (o === null || o === undefined))) return true
      return deleteMember(o, memberKey(m, sc, cx), cx)
    }
  }
}

function resolvable(sc: Scope, name: string): boolean {
  for (let s: Scope | null = sc; s !== null; s = s.parent) if (s.vars.has(name)) return true
  return false
}

function evCall(n: CallExpr, sc: Scope, cx: TaskCx): Value {
  const c = n.callee
  if (c.type === 'Member') {
    const o = ev(c.object, sc, cx)
    if (o === SHORT) return SHORT
    if (c.optional && (o === null || o === undefined)) return SHORT
    const k = memberKey(c, sc, cx)
    if (n.optional) {
      const f = getMember(o, k, cx)
      if (f === null || f === undefined) return SHORT
      return callMember(o, f, evArgs(n.args, sc, cx), cx, n, c)
    }
    const m = getMethod(o, k, cx)
    return callMember(o, m, evArgs(n.args, sc, cx), cx, n, c)
  }
  const f = ev(c, sc, cx)
  if (f === SHORT) return SHORT
  if (n.optional && (f === null || f === undefined)) return SHORT
  return callValue(f, evArgs(n.args, sc, cx), cx, n.line, calleeText(c))
}

/** A method call: a method of a value of the language (a host function given the value it was called on) or a
 *  function held in a property. */
function callMember(o: Value, m: NativeImpl | Value, args: Value[], cx: TaskCx, n: CallExpr, c: MemberExpr): Value {
  if (typeof m === 'function') return native(m, args, cx, o, n.line)
  return callValue(m, args, cx, n.line, calleeText(c))
}

// ---------------------------------------------------------------------------------------------------------------
// Statements: the synchronous walk
// ---------------------------------------------------------------------------------------------------------------

/** A statement list in its own scope (hoisted names); the first abrupt completion ends it. */
function exList(body: readonly Stmt[], sc: Scope, cx: TaskCx): Completion {
  const s = enter(body, sc)
  for (const stmt of body) {
    const c = ex(stmt, s, cx)
    if (c !== undefined) return c
  }
  return undefined
}

function ex(s: Stmt, sc: Scope, cx: TaskCx): Completion {
  const st = cx.st
  if (++st.ops >= st.nextCheck) checkSlice(st)
  cx.line = s.line
  switch (s.type) {
    case 'Var':
      for (const d of s.decls) bind(d.target, d.init === null ? undefined : ev(d.init, sc, cx), { scope: sc, konst: s.kind === 'const' }, sc, cx)
      return undefined
    case 'FunctionDecl':
    case 'Empty':
      return undefined
    case 'Expr':
      ev(s.expr, sc, cx)
      return undefined
    case 'Block':
      return exList(s.body, sc, cx)
    case 'If':
      if (ev(s.test, sc, cx)) return ex(s.consequent, sc, cx)
      return s.alternate === null ? undefined : ex(s.alternate, sc, cx)
    case 'For':
      return exFor(s, sc, cx)
    case 'ForOf':
    case 'ForIn':
      return exForEach(s, sc, cx)
    case 'While':
      return exWhile(s, sc, cx)
    case 'DoWhile':
      return exDoWhile(s, sc, cx)
    case 'Break':
      return BREAK
    case 'Continue':
      return CONTINUE
    case 'Return':
      return new Ret(s.argument === null ? undefined : ev(s.argument, sc, cx), s.line)
    case 'Throw':
      throw new Thrown(ev(s.argument, sc, cx), s.line)
    case 'Try':
      return exTry(s, sc, cx)
  }
}

/** The scope of a `for (let …)` loop for its next iteration: a copy of its names (JavaScript's per-iteration scope). */
function nextIteration(loop: Scope, outer: Scope, names: readonly string[]): Scope {
  const s = new Scope(outer)
  for (const name of names) {
    const b = loop.vars.get(name) as Binding
    s.vars.set(name, new Binding(b.value, b.init, b.konst))
  }
  return s
}

/** The names of a `for (let …)` head that each iteration copies; null for no copy. */
function loopHead(s: ForStmt, sc: Scope): { scope: Scope; names: readonly string[] | null } {
  if (s.init === null || s.init.type !== 'Var') return { scope: sc, names: null }
  const names: string[] = []
  for (const d of s.init.decls) boundNames(d.target, names)
  const scope = new Scope(sc)
  for (const name of names) scope.vars.set(name, new Binding(undefined, false, s.init.kind === 'const'))
  return { scope, names: s.init.kind === 'let' ? names : null }
}

function exFor(s: ForStmt, sc: Scope, cx: TaskCx): Completion {
  const head = loopHead(s, sc)
  let loop = head.scope
  if (s.init !== null) {
    if (s.init.type === 'Var') ex(s.init, loop, cx)
    else ev(s.init, loop, cx)
  }
  if (head.names !== null) loop = nextIteration(loop, sc, head.names)
  for (;;) {
    cx.line = s.line
    if (s.test !== null && !ev(s.test, loop, cx)) return undefined
    const c = ex(s.body, loop, cx)
    if (c === BREAK) return undefined
    if (c instanceof Ret) return c
    if (head.names !== null) loop = nextIteration(loop, sc, head.names)
    cx.line = s.line
    if (s.update !== null) ev(s.update, loop, cx)
  }
}

/** The values a `for…of` walks: an array live by index (as JavaScript), anything else as `iterate` lists it. */
function forOfSource(v: Value, cx: TaskCx): { readonly items: readonly Value[]; readonly live: boolean } {
  return Array.isArray(v) ? { items: v, live: true } : { items: iterate(v, cx), live: false }
}

function iterationScope(s: ForEachStmt, v: Value, sc: Scope, cx: TaskCx): Scope {
  if (s.kind === null) {
    bind(s.target, v, null, sc, cx)
    return sc
  }
  const it = new Scope(sc)
  bind(s.target, v, { scope: it, konst: s.kind === 'const' }, it, cx)
  return it
}

function exForEach(s: ForEachStmt, sc: Scope, cx: TaskCx): Completion {
  const right = ev(s.right, sc, cx)
  const items = s.type === 'ForOf' ? forOfSource(right, cx).items : forInKeys(right)
  for (let i = 0; i < items.length; i++) {
    cx.line = s.line
    const c = ex(s.body, iterationScope(s, items[i], sc, cx), cx)
    if (c === BREAK) return undefined
    if (c instanceof Ret) return c
  }
  return undefined
}

function exWhile(s: WhileStmt, sc: Scope, cx: TaskCx): Completion {
  for (;;) {
    cx.line = s.line
    if (!ev(s.test, sc, cx)) return undefined
    const c = ex(s.body, sc, cx)
    if (c === BREAK) return undefined
    if (c instanceof Ret) return c
  }
}

function exDoWhile(s: DoWhileStmt, sc: Scope, cx: TaskCx): Completion {
  for (;;) {
    const c = ex(s.body, sc, cx)
    if (c === BREAK) return undefined
    if (c instanceof Ret) return c
    cx.line = s.line
    if (!ev(s.test, sc, cx)) return undefined
  }
}

function catchScope(s: TryStmt, error: Value, sc: Scope, cx: TaskCx): Scope {
  if (s.param === null) return sc
  const cs = new Scope(sc)
  bind(s.param, error, { scope: cs, konst: false }, cs, cx)
  return cs
}

/** `try`: a script error goes to `catch`, then `finally` runs; a stop of the plan (slice, cap) passes by both. */
function exTry(s: TryStmt, sc: Scope, cx: TaskCx): Completion {
  let c: Completion = undefined
  let thrown: Thrown | null = null
  try {
    c = exList(s.block.body, sc, cx)
  } catch (e) {
    thrown = asThrown(e, cx)
    if (thrown === null) throw e
  }
  if (thrown !== null && s.handler !== null) {
    const error = thrown.value
    thrown = null
    try {
      c = exList((s.handler as Block).body, catchScope(s, error, sc, cx), cx)
    } catch (e) {
      thrown = asThrown(e, cx)
      if (thrown === null) throw e
    }
  }
  if (s.finalizer !== null) {
    const f = exList(s.finalizer.body, sc, cx)
    if (f !== undefined) return f
  }
  if (thrown !== null) throw thrown
  return c
}

// ---------------------------------------------------------------------------------------------------------------
// The generator walk: the path from a statement to an await
// ---------------------------------------------------------------------------------------------------------------

function* programG(p: Program, sc: Scope, cx: TaskCx): G<Ret> {
  const s = enter(p.body, sc)
  // The value of the last statement when it is an expression statement; a declaration or an empty statement after
  // it keeps it (as in JavaScript), any other statement takes it away (SP_NEXT_01_03).
  let last: Value = undefined
  let lastLine = 0
  for (const stmt of p.body) {
    if (stmt.type !== 'Expr' && stmt.type !== 'Var' && stmt.type !== 'FunctionDecl' && stmt.type !== 'Empty') {
      last = undefined
      lastLine = 0
    }
    if (stmt.type === 'Expr') {
      const st = cx.st
      if (++st.ops >= st.nextCheck) checkSlice(st)
      cx.line = stmt.line
      last = stmt.expr.awaits ? yield* evG(stmt.expr, s, cx) : ev(stmt.expr, s, cx)
      lastLine = stmt.line
      continue
    }
    const c = stmt.awaits ? yield* exG(stmt, s, cx) : ex(stmt, s, cx)
    if (c instanceof Ret) return c
  }
  return new Ret(last, lastLine)
}

function* sub(n: Expr, sc: Scope, cx: TaskCx): G<Value> {
  return n.awaits ? yield* evG(n, sc, cx) : ev(n, sc, cx)
}

function* evArgsG(args: readonly (Expr | Spread)[], sc: Scope, cx: TaskCx): G<Value[]> {
  const out: Value[] = []
  for (const a of args) {
    if (a.type === 'Spread') pushItems(out, yield* sub(a.argument, sc, cx), cx)
    else out.push(a.awaits ? yield* evG(a, sc, cx) : ev(a, sc, cx))
  }
  return out
}

function* evG(n: Expr, sc: Scope, cx: TaskCx): G<Value> {
  if (!n.awaits) return ev(n, sc, cx)
  const st = cx.st
  if (++st.ops >= st.nextCheck) checkSlice(st)
  switch (n.type) {
    case 'Await': {
      const v = yield* sub(n.argument, sc, cx)
      if (v instanceof Pending) v.awaited = true
      const o: Outcome = yield v
      if (!o.ok) throw new Thrown(o.error, cx.line)
      return o.value
    }
    case 'Template': {
      const values: Value[] = []
      for (const e of n.exprs) values.push(yield* sub(e, sc, cx))
      return templateString(n, values, cx)
    }
    case 'TaggedTemplate': {
      const tag = lookup(sc, n.tag.name, cx)
      const args: Value[] = [templateStrings(n.quasi)]
      for (const e of n.quasi.exprs) args.push(yield* sub(e, sc, cx))
      return callValue(tag, args, cx, n.line, n.tag.name)
    }
    case 'Array': {
      const out: Value[] = []
      for (const e of n.elements) {
        if (e === null) out.length++
        else if (e.type === 'Spread') pushItems(out, yield* sub(e.argument, sc, cx), cx)
        else out.push(yield* sub(e, sc, cx))
      }
      return checkItems(out, cx)
    }
    case 'Object': {
      const o = new ScriptObject()
      for (const p of n.properties) {
        if (p.type === 'Spread') copyProps(yield* sub(p.argument, sc, cx), o, cx)
        else {
          const k = p.computed ? String(key(yield* sub(p.key, sc, cx), cx)) : p.key
          o.props.set(k, yield* sub(p.value, sc, cx))
        }
      }
      return o
    }
    case 'Unary': {
      if (n.op === 'delete') {
        const m = (n.argument.type === 'Chain' ? n.argument.expression : n.argument) as MemberExpr
        const o = yield* sub(m.object, sc, cx)
        if (o === SHORT || (m.optional && (o === null || o === undefined))) return true
        return deleteMember(o, yield* memberKeyG(m, sc, cx), cx)
      }
      const v = yield* sub(n.argument, sc, cx)
      if (n.op === '+') return +(v as number)
      if (n.op === '-') return -(v as number)
      if (n.op === '!') return !v
      return typeOf(v)
    }
    case 'Update': {
      const t = n.argument
      if (t.type === 'Identifier') return ev(n, sc, cx)
      const o = yield* sub(t.object, sc, cx)
      const k = yield* memberKeyG(t, sc, cx)
      const [nv, r] = update(n.op, n.prefix, getMember(o, k, cx))
      setMember(o, k, nv, cx)
      return r
    }
    case 'Binary': {
      const l = yield* sub(n.left, sc, cx)
      return binary(n.op, l, yield* sub(n.right, sc, cx), cx)
    }
    case 'Logical': {
      const l = yield* sub(n.left, sc, cx)
      if (n.op === '&&' ? !l : n.op === '||' ? l : l !== null && l !== undefined) return l
      return yield* sub(n.right, sc, cx)
    }
    case 'Conditional':
      return (yield* sub(n.test, sc, cx)) ? yield* sub(n.consequent, sc, cx) : yield* sub(n.alternate, sc, cx)
    case 'Assign':
      return yield* assignG(n.op, n.target, n.value, sc, cx)
    case 'Member': {
      const o = yield* sub(n.object, sc, cx)
      if (o === SHORT) return SHORT
      if (n.optional && (o === null || o === undefined)) return SHORT
      return getMember(o, yield* memberKeyG(n, sc, cx), cx)
    }
    case 'Call':
      return yield* evCallG(n, sc, cx)
    case 'Chain': {
      const v = yield* sub(n.expression, sc, cx)
      return v === SHORT ? undefined : v
    }
    case 'New': {
      const ctor = lookup(sc, n.callee, cx)
      return make(ctor, yield* evArgsG(n.args, sc, cx), cx, n.callee)
    }
    default:
      return ev(n, sc, cx)
  }
}

function* assignG(op: string, t: Target, value: Expr, sc: Scope, cx: TaskCx): G<Value> {
  if (op === '=') {
    if (t.type === 'Identifier') {
      const v = yield* sub(value, sc, cx)
      assignVar(sc, t.name, v, cx)
      return v
    }
    if (t.type === 'Member') {
      const o = yield* sub(t.object, sc, cx)
      const k = yield* memberKeyG(t, sc, cx)
      const v = yield* sub(value, sc, cx)
      setMember(o, k, v, cx)
      return v
    }
    const v = yield* sub(value, sc, cx)
    if (t.awaits) yield* bindG(t, v, null, sc, cx)
    else bind(t, v, null, sc, cx)
    return v
  }
  let o: Value = undefined
  let k: string | number = ''
  let old: Value
  if (t.type === 'Identifier') old = lookup(sc, t.name, cx)
  else {
    const m = t as MemberExpr
    o = yield* sub(m.object, sc, cx)
    k = yield* memberKeyG(m, sc, cx)
    old = getMember(o, k, cx)
  }
  let v: Value
  if (op === '&&=' || op === '||=' || op === '??=') {
    const keep = op === '&&=' ? !old : op === '||=' ? !!old : old !== null && old !== undefined
    if (keep) return old
    v = yield* sub(value, sc, cx)
  } else v = binary(op.slice(0, -1), old, yield* sub(value, sc, cx), cx)
  if (t.type === 'Identifier') assignVar(sc, t.name, v, cx)
  else setMember(o, k, v, cx)
  return v
}

function* evCallG(n: CallExpr, sc: Scope, cx: TaskCx): G<Value> {
  const c = n.callee
  if (c.type === 'Member') {
    const o = yield* sub(c.object, sc, cx)
    if (o === SHORT) return SHORT
    if (c.optional && (o === null || o === undefined)) return SHORT
    const k = yield* memberKeyG(c, sc, cx)
    if (n.optional) {
      const f = getMember(o, k, cx)
      if (f === null || f === undefined) return SHORT
      return callMember(o, f, yield* evArgsG(n.args, sc, cx), cx, n, c)
    }
    const m = getMethod(o, k, cx)
    return callMember(o, m, yield* evArgsG(n.args, sc, cx), cx, n, c)
  }
  const f = yield* sub(c, sc, cx)
  if (f === SHORT) return SHORT
  if (n.optional && (f === null || f === undefined)) return SHORT
  return callValue(f, yield* evArgsG(n.args, sc, cx), cx, n.line, calleeText(c))
}

function* exListG(body: readonly Stmt[], sc: Scope, cx: TaskCx): G<Completion> {
  const s = enter(body, sc)
  for (const stmt of body) {
    const c = stmt.awaits ? yield* exG(stmt, s, cx) : ex(stmt, s, cx)
    if (c !== undefined) return c
  }
  return undefined
}

function* stmtG(s: Stmt, sc: Scope, cx: TaskCx): G<Completion> {
  return s.awaits ? yield* exG(s, sc, cx) : ex(s, sc, cx)
}

function* exG(s: Stmt, sc: Scope, cx: TaskCx): G<Completion> {
  if (!s.awaits) return ex(s, sc, cx)
  const st = cx.st
  if (++st.ops >= st.nextCheck) checkSlice(st)
  cx.line = s.line
  switch (s.type) {
    case 'Var':
      for (const d of s.decls) {
        const v = d.init === null ? undefined : yield* sub(d.init, sc, cx)
        cx.line = s.line
        const decl = { scope: sc, konst: s.kind === 'const' }
        if (d.target.awaits) yield* bindG(d.target, v, decl, sc, cx)
        else bind(d.target, v, decl, sc, cx)
      }
      return undefined
    case 'Expr':
      yield* evG(s.expr, sc, cx)
      return undefined
    case 'Block':
      return yield* exListG(s.body, sc, cx)
    case 'If':
      if (yield* sub(s.test, sc, cx)) return yield* stmtG(s.consequent, sc, cx)
      return s.alternate === null ? undefined : yield* stmtG(s.alternate, sc, cx)
    case 'For':
      return yield* exForG(s, sc, cx)
    case 'ForOf':
    case 'ForIn': {
      const right = yield* sub(s.right, sc, cx)
      const items = s.type === 'ForOf' ? forOfSource(right, cx).items : forInKeys(right)
      for (let i = 0; i < items.length; i++) {
        cx.line = s.line
        let it = sc
        if (s.kind === null) {
          if (s.target.awaits) yield* bindG(s.target, items[i], null, sc, cx)
          else bind(s.target, items[i], null, sc, cx)
        } else {
          it = new Scope(sc)
          const decl = { scope: it, konst: s.kind === 'const' }
          if (s.target.awaits) yield* bindG(s.target, items[i], decl, it, cx)
          else bind(s.target, items[i], decl, it, cx)
        }
        const c = yield* stmtG(s.body, it, cx)
        if (c === BREAK) return undefined
        if (c instanceof Ret) return c
      }
      return undefined
    }
    case 'While':
      for (;;) {
        cx.line = s.line
        if (!(yield* sub(s.test, sc, cx))) return undefined
        const c = yield* stmtG(s.body, sc, cx)
        if (c === BREAK) return undefined
        if (c instanceof Ret) return c
      }
    case 'DoWhile':
      for (;;) {
        const c = yield* stmtG(s.body, sc, cx)
        if (c === BREAK) return undefined
        if (c instanceof Ret) return c
        cx.line = s.line
        if (!(yield* sub(s.test, sc, cx))) return undefined
      }
    case 'Return':
      return new Ret(s.argument === null ? undefined : yield* sub(s.argument, sc, cx), s.line)
    case 'Throw': {
      const v = yield* sub(s.argument, sc, cx)
      throw new Thrown(v, s.line)
    }
    case 'Try':
      return yield* exTryG(s, sc, cx)
    default:
      return ex(s, sc, cx)
  }
}

function* exForG(s: ForStmt, sc: Scope, cx: TaskCx): G<Completion> {
  const head = loopHead(s, sc)
  let loop = head.scope
  if (s.init !== null) {
    if (s.init.type === 'Var') yield* exG(s.init, loop, cx)
    else yield* sub(s.init, loop, cx)
  }
  if (head.names !== null) loop = nextIteration(loop, sc, head.names)
  for (;;) {
    cx.line = s.line
    if (s.test !== null && !(yield* sub(s.test, loop, cx))) return undefined
    const c = yield* stmtG(s.body, loop, cx)
    if (c === BREAK) return undefined
    if (c instanceof Ret) return c
    if (head.names !== null) loop = nextIteration(loop, sc, head.names)
    cx.line = s.line
    if (s.update !== null) yield* sub(s.update, loop, cx)
  }
}

function* exTryG(s: TryStmt, sc: Scope, cx: TaskCx): G<Completion> {
  let c: Completion = undefined
  let thrown: Thrown | null = null
  try {
    c = yield* exListG(s.block.body, sc, cx)
  } catch (e) {
    thrown = asThrown(e, cx)
    if (thrown === null) throw e
  }
  if (thrown !== null && s.handler !== null) {
    const error = thrown.value
    thrown = null
    try {
      const cs = s.param === null ? sc : new Scope(sc)
      if (s.param !== null) {
        if (s.param.awaits) yield* bindG(s.param, error, { scope: cs, konst: false }, cs, cx)
        else bind(s.param, error, { scope: cs, konst: false }, cs, cx)
      }
      c = yield* exListG(s.handler.body, cs, cx)
    } catch (e) {
      thrown = asThrown(e, cx)
      if (thrown === null) throw e
    }
  }
  if (s.finalizer !== null) {
    const f = yield* exListG(s.finalizer.body, sc, cx)
    if (f !== undefined) return f
  }
  if (thrown !== null) throw thrown
  return c
}
