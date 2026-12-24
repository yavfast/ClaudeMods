// [SP_LIM_02_06] [SP_LIM_02_10] The tool `limits` and the command `/limits`: the input's checks, the four operations, the
// texts of their answers, and the permission of the mod's own tool.

import { agentClear, agentStop, type Asked, type Process } from './record'
import { blocked, dueOf, recordLine } from './resume'
import {
  CANCELLED, CLEARED, clockText, COMMAND_FORMS, MAX_AGENT_CHARS, MAX_FIELD_CHARS, MAX_RECORD_AGENTS, NO_DATA, NOTHING_TO_CANCEL,
  NOTHING_TO_CLEAR, percentText, REASONS, recordText, resetText, SUB_WAIT_MS, UNSAVED, WINDOW_WORDS, ALLOW_REASON,
} from './texts'
import type { SessionStore } from './state'
import type { Limits, SessionState, StopRequest, Time } from './types'
import { forecast, hasEnded, sameWindow } from './windows'

// ---------------------------------------------------------------------------------------------------------------
// Permission
// ---------------------------------------------------------------------------------------------------------------

/** The host's verdict on a call (its ToolCheckResult). */
export type Verdict = {
  readonly decision: 'allow' | 'ask' | 'deny'
  readonly reason?: string
  readonly rule?: string
  readonly hook?: string
  readonly setting?: string
  readonly plugin?: string
  readonly ceiling?: 'allow' | 'ask' | 'deny'
}

/** [SP_LIM_02_06] [SP_LIM_DEC_06] The mod's own tool goes without the person when the mode alone asks. */
export const ownVerdict = (v: Verdict): Verdict =>
  v.decision === 'ask' && v.rule === undefined && v.setting === undefined && v.hook === undefined && v.plugin === undefined && v.ceiling === undefined
    ? { decision: 'allow', reason: ALLOW_REASON }
    : v

// ---------------------------------------------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------------------------------------------

export type Code = 'BAD_ARGS' | 'TOO_LONG' | 'MAIN_ONLY' | 'NO_REQUEST' | 'NOT_NEEDED'

export const refusal = (code: Code, text: string): string => `usage-limits: not done (${code}): ${text}`

export type Call = { op: 'status' } | { op: 'wait' } | { op: 'clear' } | { op: 'stop'; asked: Asked }

/** The fields the host puts beside the input in a tool event. */
const HOST_FIELDS: ReadonlySet<string> = new Set(['tool', 'tool_use_id', 'agentId', 'requestMeta'])
const OPS: ReadonlySet<unknown> = new Set(['status', 'wait', 'stop', 'clear'])
const STOP_FIELDS: ReadonlySet<string> = new Set(['done', 'left', 'next', 'agents'])

/** [SP_LIM_02_06] The call in the event's fields, or the refusal's text. */
export function parseCall(e: Readonly<Record<string, unknown>>): Call | string {
  if (!OPS.has(e.op)) return refusal('BAD_ARGS', 'op is "status", "wait", "stop" or "clear".')
  const op = e.op as Call['op']
  for (const name of Object.keys(e)) {
    if (name === 'op' || HOST_FIELDS.has(name) || e[name] === undefined) continue
    if (!STOP_FIELDS.has(name)) return refusal('BAD_ARGS', `there is no field "${name}".`)
    if (op !== 'stop') return refusal('BAD_ARGS', `the field "${name}" belongs to op "stop".`)
  }
  if (op !== 'stop') return { op }
  for (const name of ['done', 'left', 'next']) {
    const v = e[name]
    if (v === undefined && name === 'done') continue
    if (typeof v !== 'string' || v.trim() === '') return refusal('BAD_ARGS', `op "stop" needs text in "${name}".`)
    if (v.length > MAX_FIELD_CHARS) return refusal('TOO_LONG', `"${name}" has ${v.length} characters; at most ${MAX_FIELD_CHARS}.`)
  }
  const agents: Asked['agents'] = []
  if (e.agents !== undefined) {
    if (!Array.isArray(e.agents)) return refusal('BAD_ARGS', '"agents" is a list of { id, left }.')
    if (e.agents.length > MAX_RECORD_AGENTS) return refusal('TOO_LONG', `"agents" has ${e.agents.length} entries; at most ${MAX_RECORD_AGENTS}.`)
    for (const a of e.agents as unknown[]) {
      const { id, left } = (a ?? {}) as { id?: unknown; left?: unknown }
      if (typeof id !== 'string' || id.trim() === '' || typeof left !== 'string' || left.trim() === '') {
        return refusal('BAD_ARGS', 'each entry of "agents" needs text in "id" and "left".')
      }
      const long = Math.max(id.length, left.length)
      if (long > MAX_AGENT_CHARS) return refusal('TOO_LONG', `a field of "agents" has ${long} characters; at most ${MAX_AGENT_CHARS}.`)
      agents.push({ id, left })
    }
  }
  return { op, asked: { done: (e.done as string | undefined) ?? null, left: e.left as string, next: e.next as string, agents } }
}

// ---------------------------------------------------------------------------------------------------------------
// Answers
// ---------------------------------------------------------------------------------------------------------------

/** When the work goes on, or why the agent is only reminded. */
function goesOn(state: SessionState, process: Process, now: Time): string {
  const r = state.record
  const held = blocked(state, process, now)
  if (r !== null && held === null) return `The mod starts a turn with this record at ${clockText(dueOf(r, now), now)}.`
  const why = held?.why ?? null
  return `The mod starts no turn itself${why === null ? '' : ` (${REASONS[why]})`}: it reminds you with the person's next message after the reset.`
}

/** [SP_LIM_02_06] op `status`, the same for `/limits`: a line per window, then the record that stands. */
export function statusText(state: SessionState, limits: Limits, process: Process, now: Time): string {
  const windows = limits.windows.filter(w => !hasEnded(w, now))
  const lines = windows.map(w => {
    const f = forecast(w, limits.samples, now)
    const stage = state.windows.find(s => sameWindow(s, w))?.stage ?? 'normal'
    const pace = f.pace > 0 ? `, ${(f.pace * 3_600_000).toFixed(1)}% an hour` : ''
    const end = w.percent >= 100 ? 'used up' : !f.known ? 'no forecast yet' : f.runsOut && f.exhaustAt !== null ? `runs out about ${clockText(f.exhaustAt, now)}` : 'lasts until the reset'
    return `${WINDOW_WORDS[w.kind]}: ${percentText(w.percent)}% used, resets at ${resetText(w.resetsAt, now)}${pace}; ${end}; stage: ${stage}`
  })
  if (lines.length === 0) lines.push(NO_DATA)
  if (state.record !== null) lines.push('', 'Unfinished work:', recordText(state.record), goesOn(state, process, now))
  return lines.join('\n')
}

/** What the operations need of the mod's memory and the host. */
export type ToolIO = {
  now(): Time
  limits(): Limits
  process(): Process
  /** The ids of the subagents at work by the host's list; null when it cannot be read. */
  working(): Promise<ReadonlySet<string> | null>
  /** A step of `wait`, slept by a child process: a hook's own timer counts against its budget (probe P6). */
  pause(): Promise<void>
  /** Sets the continuation's timer anew; never rejects. */
  arm(): Promise<void>
  /** A line for the person. */
  log(line: string): void
}

const named = (r: StopRequest, ids: readonly string[]): string =>
  ids.map(id => { const a = r.agents.get(id); return a?.name ? `${a.name} (${id})` : id }).join(', ')

/** [SP_LIM_02_06] op `wait`: until every subagent of the request has ended, `waitUntil`, a window that comes to 100 %, or a cancel. */
async function wait(io: ToolIO, store: SessionStore, cancelled: () => boolean): Promise<string> {
  const started = await store.change(s =>
    s.request === null || s.request.waitUntil !== null ? s : { ...s, request: { ...s.request, waitUntil: io.now() + SUB_WAIT_MS } })
  let r = started.state.request
  if (r === null) return refusal('NO_REQUEST', 'the mod has not asked you to stop; go on with the work.')
  const until = r.waitUntil ?? io.now()
  // 100 % reached during the wait cuts the subagents; reached before it, while the agent still gets answers, it does not
  const full = (): boolean => io.limits().windows.some(w => w.percent >= 100)
  const already = full()
  for (;;) {
    const live = await io.working()
    r = (await store.state()).request ?? r
    const at = r
    const ids = [...at.agents.keys()]
    const left = ids.filter(id => !at.ended.has(id) && (live === null || live.has(id)))
    if (left.length > 0 && io.now() < until && (already || !full()) && !cancelled()) {
      await io.pause()
      continue
    }
    const ended = ids.filter(id => !left.includes(id))
    return [
      ids.length === 0 ? 'No subagents were running.' : ended.length > 0 ? `Ended: ${named(at, ended)}; their reports come to you with this result or soon after.` : 'None has ended.',
      ...(left.length > 0 ? [`Still running: ${named(at, left)}. Do not wait again: stop them with TaskStop and name them in "agents" of the record.`] : []),
    ].join('\n')
  }
}

/** [SP_LIM_02_06] A call of the tool. */
export async function runCall(io: ToolIO, store: SessionStore, e: Readonly<Record<string, unknown>>, cancelled: () => boolean): Promise<string> {
  const call = parseCall(e)
  if (typeof call === 'string') return call
  if (call.op === 'status') return statusText(await store.state(), io.limits(), io.process(), io.now())
  if (typeof e.agentId === 'string') return refusal('MAIN_ONLY', `op "${call.op}" belongs to the main agent; say what is left in your report.`)
  if (call.op === 'wait') return wait(io, store, cancelled)
  if (call.op === 'clear') {
    const had = (await store.state()).record !== null
    await store.change(agentClear)
    await io.arm()
    return had ? CLEARED : NOTHING_TO_CLEAR
  }
  const { asked } = call
  let line: string | null = null
  const { state, saved } = await store.change(s => {
    if (s.windows.every(w => w.stage === 'normal')) return s
    const step = agentStop(s, asked, io.process(), io.now())
    line = recordLine(step.state, step.reason, io.process(), io.now())
    return step.state
  })
  if (line === null) return refusal('NOT_NEEDED', 'no window runs out before its reset; go on with the work.')
  io.log(line)
  await io.arm()
  return [`Saved. ${goesOn(state, io.process(), io.now())}`, ...(saved ? [] : [UNSAVED])].join('\n')
}

/** [SP_LIM_02_10] `/limits`, `/limits cancel`. */
export async function runCommand(io: ToolIO, store: SessionStore, args: string): Promise<string> {
  const word = args.trim()
  if (word === '') return statusText(await store.state(), io.limits(), io.process(), io.now())
  if (word !== 'cancel') return COMMAND_FORMS
  if ((await store.state()).record === null) return NOTHING_TO_CANCEL
  await store.change(s => ({ ...s, record: null }))
  await io.arm()
  return CANCELLED
}

