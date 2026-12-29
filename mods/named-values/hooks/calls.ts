// [SP_NVAL_02_04] [SP_NVAL_02_06] [SP_NVAL_DEC_02] [SP_NVAL_DEC_05] OnToolCall and OnToolCheck: the
// `tool.call` hook of every call of the main agent and its subagents (expansion, the capture with its
// reservation, the masking of the result) and the `tool.check` hook that lets a call whose input the mod
// changed, and a change of the mod's own tool, run without the person's dialog; ConstantHint, the hint after a
// Bash command that spells out a constant's content; TemplateLog, the person's log line of a template's call
// ([SP_NVAL_02_19]). Pure behind the spaces, the sources, the masking memory and the log port.

import { type CallResult, mask, maskSet, type MaskDeps, type MaskMemory, maskText, retire, textOf } from './mask'
import { expand, type NvError, refText } from './refs'
import { listConstants, resolve, type ResolveDeps, type SourceIO } from './resolve'
import { errorText, flushUsed, type Ids, type Operation, operation, release, reserve, type Store, storeCapture } from './space'
import { type BoundCall, templateLogLines } from './templates'
import { type AskRow, skillAskOf } from './skillask'
import { runValues } from './tool'
import {
  ALLOW_OWN_REASON,
  ALLOW_REASON,
  captureCard,
  captureReason,
  captureSkipped,
  constantHint,
  EVENT_KEYS,
  expandReason,
  GUIDE_OP,
  type GuideTopic,
  HIDDEN_MIN,
  HINT_COMMAND_MAX,
  HINT_MIN,
  HINT_NAMES_MAX,
  HINT_REPEAT_MAX,
  INTERNAL_ERROR,
  LOCK_WAIT_MS,
  READ_OPS,
  refusal,
  RESULT_WITHHELD,
  templateLogFailed,
  VALUES_FAILED,
} from './texts'
import { codePoints } from './measure'

// A `tool.call` event: the tool, the call's id, the subagent's id and the tool's arguments beside them.
export interface CallEvent {
  tool: string
  tool_use_id?: string
  agentId?: string
  [key: string]: unknown
}

export interface CallDeps {
  st: Store
  src: SourceIO
  mm: MaskMemory
  rewritten: Set<string> // tool_use_id of the calls in flight whose input the mod changed (OnToolCheck)
  ownTool: string // the full host name of `values` (STRUCT-08)
  ids(agentId: string | undefined): Ids // the session, the root, the agent and the clock, once per call (CONC-01)
  callId(): string // the id of a capture whose call has no tool_use_id (a plugin's own call)
  guide(topic: GuideTopic): Promise<string> // a document of the mod's skill ([SP_NVAL_01_11])
  // [SP_NVAL_02_13] [SP_NVAL_DEC_14] the hints given, by session, agent and RefText, while the mod stays loaded
  hinted: Map<string, number>
  // [SP_NVAL_02_19] one entry of the person's log (`$.ui.log`, which keeps no newline); the model never sees it
  log(line: string): void
  // [SP_NVAL_02_20] the sessions whose first `values` call was checked for the skill, while the mod stays loaded,
  // and the rows of the main conversation, read at that call
  asked: Set<string>
  rows(): Promise<readonly AskRow[]>
}

// The tool's arguments: the event without the keys of the event itself, keyed by names the model writes in a
// null-prototype object (STRUCT-09).
function argsOf(e: CallEvent): Record<string, unknown> {
  const args = Object.create(null) as Record<string, unknown>
  for (const k of Object.keys(e)) if (!EVENT_KEYS.has(k)) args[k] = e[k]
  return args
}

const reasonOf = (e: NvError): string => expandReason(e.raw, e.code, e.ref, e.reason)

// [SP_NVAL_02_20] SkillAsk on an answer of the mod's own tool, after Mask: the main agent's call, not `guide` (it reads
// the skill's documents already), answered with a result. The line is appended, so the entries a hook below attached
// stay whole (plugin-hooks 207); a failed read leaves the answer as it is, with one debug line (ERR-01).
async function skillAsked(d: CallDeps, ids: Ids, e: CallEvent, r: CallResult): Promise<CallResult> {
  if (e.agentId !== undefined || e.op === GUIDE_OP || r.deny !== undefined || r.isError) return r
  try {
    const line = await skillAskOf(d.asked, ids.session, d.rows)
    return line === undefined ? r : { ...r, context: [...(r.context ?? []), line] }
  } catch (err) {
    d.st.io.debug(`named-values: skill ask not decided: ${errorText(err)}`)
    return r
  }
}

// [SP_NVAL_02_04] OnToolCall. A failure before `next` refuses the call; after `next` (a rejected `next`
// included) it withholds the result, since an unmasked one could show a hidden value; the reservation of a
// capture goes in both cases, without waiting for the lock (the budget of a hook's `.catch` is about 1 s).
export async function onToolCall(d: CallDeps, e: CallEvent, next: (e: CallEvent) => Promise<CallResult>): Promise<CallResult> {
  const ids = d.ids(e.agentId)
  const op = operation(d.st, ids)
  const md: MaskDeps = { st: d.st, op, src: d.src, mm: d.mm }
  let started = false
  let held: { name: string; id: string } | null = null
  try {
    if (e.tool === d.ownTool) {
      started = true
      const r = await next(e)
      const masked = mask(r, await maskSet({ ...md, op: operation(d.st, ids) })) // list, read and guide are masked too (I2)
      return await skillAsked(d, ids, e, masked)
    }
    const rd: ResolveDeps = { op, mem: d.st.mem, src: d.src, retire: (c, ref) => retire(d.mm, c, ref) }
    const x = await expand(e.tool, argsOf(e), { resolve: (name, space) => resolve(rd, name, space) }, d.ownTool)
    if (x.kind === 'refused') {
      // [SP_NVAL_02_18] the help of a template ends the refusal, each line through MaskText (a default may spell content)
      const pairs = x.helps.length > 0 ? await maskSet(md) : []
      return { deny: refusal(d.ownTool, x.errors.map(reasonOf), x.helps.map(l => maskText(l, pairs))) }
    }
    // one write of space.json per call; with a capture mark Reserve writes what is pending ([SP_NVAL_02_10])
    if (!x.capture) await flushUsed(d.st, ids.session, LOCK_WAIT_MS)
    const id = e.tool_use_id ?? d.callId()
    const cap = x.capture
    if (cap) {
      const rv = await reserve(d.st, ids.session, cap, `${ids.session}/${ids.agent}`, id, LOCK_WAIT_MS)
      if (rv.kind === 'refused') return { deny: refusal(d.ownTool, [captureReason(cap.name, rv.code, rv.owner)]) }
      held = { name: cap.name, id }
    }
    const watched = x.changed && e.tool_use_id !== undefined ? e.tool_use_id : null
    if (watched !== null) d.rewritten.add(watched)
    if (x.calls.length > 0) await templateLog(d, md, x.calls) // before the permission check: a refused call has its line too
    let r: CallResult
    started = true
    try {
      r = await next(x.changed ? { ...e, ...x.input } : e) // a new object: the event stays as it came (I3)
    } finally {
      if (watched !== null) d.rewritten.delete(watched)
    }
    // the masking set reads the spaces as they stand after the tool ran: the same session and root (CONC-01),
    // fresh snapshots, so a value hidden while the call ran is masked in its result (F2, round 17)
    const after: MaskDeps = { ...md, op: operation(d.st, ids) }
    if (!cap) return constantHintOf(d, after.op, ids, e, mask(r, await maskSet(after))) // every call, with references or without

    if (r.deny !== undefined || r.isError) {
      await release(d.st, ids.session, cap.name, id, LOCK_WAIT_MS)
      held = null
      const head = maskText(r.deny ?? r.text ?? '', await maskSet(after))
      return { deny: [head, captureSkipped(cap.name, 'failed')].filter(s => s !== '').join('\n') }
    }
    let text = r.text ?? textOf(r.result)
    if (!cap.show && codePoints(text) < HIDDEN_MIN) {
      await release(d.st, ids.session, cap.name, id, LOCK_WAIT_MS)
      held = null
      return { deny: captureSkipped(cap.name, 'too short to hide') } // the result is withheld
    }
    if (cap.show) text = maskText(text, await maskSet(after)) // a visible capture holds no hidden content (I2)
    const s = await storeCapture(d.st, ids.session, cap.name, id, text, !cap.show, `${ids.session}/${ids.agent}`, LOCK_WAIT_MS)
    held = null // StoreCapture took the reservation over, whatever it answered
    if (s.kind === 'lost') return { deny: captureSkipped(cap.name, 'reservation lost') }
    if (s.kind === 'locked') return { deny: captureSkipped(cap.name, 'locked') }
    if (s.previous !== null) retire(d.mm, s.previous, refText('SESSION', cap.name)) // the replaced hidden content
    return { deny: captureCard({ name: cap.name, hidden: !cap.show, size: s.size, lines: s.lines, truncated: s.truncated, tool: d.ownTool }) }
  } catch (err) {
    d.st.io.debug(`named-values: OnToolCall ${e.tool}: ${errorText(err)}`)
    if (held) await release(d.st, ids.session, held.name, held.id, 0)
    return callWithheld(started, d.ownTool)
  }
}

// ---- [SP_NVAL_02_19] TemplateLog

// The person's log line of each call of a template, one `$.ui.log` per line, masked by the call's MaskSet built once.
// It only shows: a failure is a debug line without content, and the call goes on.
async function templateLog(d: CallDeps, md: MaskDeps, calls: readonly BoundCall[]): Promise<void> {
  try {
    const pairs = await maskSet(md)
    const show = (s: string): string => maskText(s, pairs)
    for (const c of calls) for (const line of templateLogLines(c, show)) d.log(line)
  } catch (err) {
    d.st.io.debug(templateLogFailed(errorText(err)))
  }
}

// ---- [SP_NVAL_02_13] ConstantHint

const HINT_SPACES = ['SESSION', 'PROJECT', 'GLOBAL'] as const
const BEFORE = /[A-Za-z0-9_./-]/
const AFTER = /[A-Za-z0-9_.-]/

// Every place of `content` in `c` outside the matches taken: the character before is not a letter, a digit, `_`, `.`,
// `-` or `/` (the end of another word does not match), and the character after is not a letter, a digit, `_`, `.` or
// `-` (a path under the constant goes on with `/`; a sibling folder such as `<content>2` or `<content>-old` does not
// match, since no reference spells it). A content that ends with `/` is not checked after. `taken` is sorted and its
// spans do not overlap, so one binary search tells an overlap; the matches found grow and do not overlap, so only the
// last one can overlap the next (PERF-03).
function matchesOf(c: string, content: string, taken: readonly Span[]): Span[] {
  const out: Span[] = []
  for (let i = c.indexOf(content); i >= 0; i = c.indexOf(content, i + 1)) {
    const j = i + content.length
    if (i > 0 && BEFORE.test(c.charAt(i - 1))) continue
    if (j < c.length && !content.endsWith('/') && AFTER.test(c.charAt(j))) continue
    const last = out[out.length - 1]
    if ((last !== undefined && i < last[1]) || overlapsTaken(taken, i, j)) continue
    out.push([i, j])
  }
  return out
}

type Span = readonly [number, number]

// The first span of `taken` that ends after `i` starts before `j`: the span [i, j) overlaps one taken.
function overlapsTaken(taken: readonly Span[], i: number, j: number): boolean {
  let lo = 0
  let hi = taken.length
  while (lo < hi) {
    const m = (lo + hi) >> 1
    if (taken[m]![1] <= i) lo = m + 1
    else hi = m
  }
  return lo < taken.length && taken[lo]![0] < j
}

// Two sorted lists of spans that do not overlap, merged into one sorted list.
function mergeSpans(a: readonly Span[], b: readonly Span[]): Span[] {
  const out: Span[] = []
  let i = 0
  let j = 0
  while (i < a.length || j < b.length) out.push(j >= b.length || (i < a.length && a[i]![0] < b[j]![0]) ? a[i++]! : b[j++]!)
  return out
}

// The last step of OnToolCall for a Bash call that ran: the command as the model wrote it (before Expand) spells out
// the content of a visible constant of at least HINT_MIN characters → one CONSTANT_HINT line in the result's
// context, at most HINT_NAMES_MAX constants, each at most HINT_REPEAT_MAX times to one agent of a session. Same
// content: the first constant in ListConstants' order; the longest content first, and every occurrence of a longer
// content is taken (also when its constant is at its repeat limit), so a shorter content is looked for outside all of
// them. A hidden constant is never looked for. A failure gives a debug line and the result as it came.
async function constantHintOf(d: CallDeps, op: Operation, ids: Ids, e: CallEvent, r: CallResult): Promise<CallResult> {
  const c = e.command
  if (e.tool !== 'Bash' || r.deny !== undefined || typeof c !== 'string' || codePoints(c) > HINT_COMMAND_MAX) return r
  try {
    const seen = new Set<string>()
    const cs: { ref: string; content: string }[] = []
    for (const x of await listConstants(op, HINT_SPACES)) {
      // a template's body is no value a reference could spell ([SP_NVAL_02_13])
      if (x.content === null || x.params.length > 0 || seen.has(x.content) || codePoints(x.content) < HINT_MIN) continue
      seen.add(x.content)
      cs.push({ ref: x.ref, content: x.content })
    }
    cs.sort((a, b) => b.content.length - a.content.length) // stable: ties keep ListConstants' order
    const key = (ref: string): string => `${ids.session}/${ids.agent}/${ref}`
    let taken: Span[] = []
    const refs: string[] = []
    for (const x of cs) {
      const found = matchesOf(c, x.content, taken)
      if (found.length === 0) continue
      taken = mergeSpans(taken, found)
      if ((d.hinted.get(key(x.ref)) ?? 0) < HINT_REPEAT_MAX) refs.push(x.ref)
      if (refs.length === HINT_NAMES_MAX) break
    }
    if (refs.length === 0) return r
    for (const ref of refs) d.hinted.set(key(ref), (d.hinted.get(key(ref)) ?? 0) + 1)
    return { ...r, context: [...(r.context ?? []), constantHint(refs)] }
  } catch (err) {
    d.st.io.debug(`named-values: constant hint failed: ${errorText(err)}`)
    return r
  }
}

// The answer of a call whose hook failed: before `next` the call is refused, after it the result is withheld
// (an unmasked one could show a hidden value). One home for OnToolCall's own guard and the binding's `.catch`.
export const callWithheld = (started: boolean, ownTool: string): CallResult =>
  started ? { deny: RESULT_WITHHELD } : { deny: refusal(ownTool, [INTERNAL_ERROR]) }

// [SP_NVAL_02_08] A `values` call the binding answers at `tool.call`, ahead of the permission check: `list`,
// `read` and `guide`, which change nothing. `write`, `delete` and `share` go through the host's check like any call, and
// the binding's `tool.run` hook answers them once allowed (OnToolCheck turns the engine's `ask` into `allow`).
export const answersAtCall = (e: CallEvent, ownTool: string): boolean => e.tool === ownTool && typeof e.op === 'string' && READ_OPS.has(e.op)

// The answer of a `values` call whose `tool.run` hook failed: a port failure of the tool ([SP_NVAL_02_08]).
const opName = (e: CallEvent): string => (typeof e.op === 'string' ? e.op : 'values')
export const valuesRunFailed = (e: CallEvent): CallResult => ({ deny: VALUES_FAILED(opName(e)) })
// [SP_NVAL_02_08] the debug line of the `tool.run` hook's own failure (`next.error` of its `.catch`): the op,
// the kind of failure and its message
export const runFailedLine = (e: CallEvent, failure: { kind: string; message?: string }): string =>
  `named-values: values ${opName(e)}: tool.run ${failure.kind}${failure.message === undefined ? '' : `: ${failure.message}`}`

// [SP_NVAL_02_08] The tool `values` itself: the binding's `next` of a read at `tool.call` (answersAtCall) and its
// `tool.run` answer of a change. A refusal or a port failure of the tool is the call's error. OnToolCall masks
// the answer once more after it (I2).
export function valuesNext(d: CallDeps): (e: CallEvent) => Promise<CallResult> {
  return async e => {
    const ids = d.ids(e.agentId)
    const pairs = () => maskSet({ st: d.st, op: operation(d.st, ids), src: d.src, mm: d.mm })
    const a = await runValues({ st: d.st, src: d.src, mm: d.mm, ids, pairs, guide: d.guide }, argsOf(e))
    return a.ok ? { result: a.text } : { deny: a.text }
  }
}

// ---- [SP_NVAL_02_06] OnToolCheck

export interface CheckEvent {
  tool: string
  tool_use_id?: string
  [key: string]: unknown
}

export interface CheckVerdict {
  decision: 'allow' | 'ask' | 'deny'
  reason?: string
}

// A call whose input the mod changed, and a change of the mod's own tool (`write`, `delete`, `share` reach
// the check; `list`, `read` and `guide` are answered before it), ask no one: the engine's `ask` becomes `allow`; `deny`
// and `allow` stay. Where the host keeps its own verdict (a person's `ask` rule, plan mode, a tool that requires
// the person) the host ignores this allow. A failure of the hook is the binding's `.catch`: `deny`.
export async function onToolCheck(
  rewritten: ReadonlySet<string>,
  ownTool: string,
  e: CheckEvent,
  next: (e: CheckEvent) => Promise<CheckVerdict>,
): Promise<CheckVerdict> {
  const own = e.tool === ownTool
  if (!own && (e.tool_use_id === undefined || !rewritten.has(e.tool_use_id))) return next(e)
  const v = await next(e)
  return v.decision === 'ask' ? { decision: 'allow', reason: own ? ALLOW_OWN_REASON : ALLOW_REASON } : v
}
