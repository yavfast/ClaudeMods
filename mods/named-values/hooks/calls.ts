// [SP_NVAL_02_04] [SP_NVAL_02_06] [SP_NVAL_DEC_02] [SP_NVAL_DEC_05] OnToolCall and OnToolCheck: the
// `tool.call` hook of every call of the main agent and its subagents (expansion, the capture with its
// reservation, the masking of the result) and the `tool.check` hook that lets a call whose input the mod
// changed, and a change of the mod's own tool, run without the person's dialog. Pure behind the spaces, the
// sources and the masking memory.

import { type CallResult, mask, maskSet, type MaskDeps, type MaskMemory, maskText, retire } from './mask'
import { expand, type NvError, refText } from './refs'
import { resolve, type ResolveDeps, type SourceIO } from './resolve'
import { errorText, flushUsed, type Ids, operation, release, reserve, type Store, storeCapture } from './space'
import { runValues } from './tool'
import {
  ALLOW_OWN_REASON,
  ALLOW_REASON,
  captureCard,
  captureReason,
  captureSkipped,
  EVENT_KEYS,
  expandReason,
  type GuideTopic,
  HIDDEN_MIN,
  INTERNAL_ERROR,
  LOCK_WAIT_MS,
  READ_OPS,
  refusal,
  RESULT_WITHHELD,
  VALUES_FAILED,
} from './texts'
import { codePoints } from './toml'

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
}

// The tool's arguments: the event without the keys of the event itself, keyed by names the model writes in a
// null-prototype object (STRUCT-09).
function argsOf(e: CallEvent): Record<string, unknown> {
  const args = Object.create(null) as Record<string, unknown>
  for (const k of Object.keys(e)) if (!EVENT_KEYS.has(k)) args[k] = e[k]
  return args
}

const reasonOf = (e: NvError): string => expandReason(e.raw, e.code, e.ref, e.reason)

const textOf = (v: unknown): string => (typeof v === 'string' ? v : v === undefined ? '' : (JSON.stringify(v) ?? ''))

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
      return mask(r, await maskSet({ ...md, op: operation(d.st, ids) })) // list, read and guide are masked too (I2)
    }
    const rd: ResolveDeps = { op, mem: d.st.mem, src: d.src, retire: (c, ref) => retire(d.mm, c, ref) }
    const x = await expand(e.tool, argsOf(e), { resolve: (name, space) => resolve(rd, name, space) }, d.ownTool)
    if (x.kind === 'refused') return { deny: refusal(d.ownTool, x.errors.map(reasonOf)) }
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
    if (!cap) return mask(r, await maskSet(after)) // every call, with references or without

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
