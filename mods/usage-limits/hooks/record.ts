// [SP_LIM_02_07] [SP_LIM_04_02] The stop record: made by the agent (`stop`) or, when it left none, by the mod at the
// turn's end; and what ends it. Pure: a step takes the session's state and gives the next one.

import { CUT_LEFT, CUT_NEXT, FAR_MS, REMIND_MAX, type Reason, remindText, RESUME_HEAD, SILENT_LEFT, SILENT_NEXT } from './texts'
import type { Limits, LimitWindow, SessionState, StopRecord, Time, WindowKey } from './types'
import { hasEnded, sameWindow } from './windows'

/** [SP_LIM_01_06] The facts of the host's process, with the mod's setting. */
export type Process = {
  /** null: not known yet; taken as interactive (the mod only reminds after a cut). */
  interactive: boolean | null
  host: string | null
  autoContinue: boolean
}

/** The latest reset of the windows; null when one of them has no time. */
export function latestReset(windows: readonly WindowKey[]): Time | null {
  let latest = 0
  for (const w of windows) {
    if (w.resetsAt === null) return null
    latest = Math.max(latest, w.resetsAt)
  }
  return windows.length === 0 ? null : latest
}

/** [SP_LIM_02_07] A reset unknown or too far away leaves only the reminder. */
export const farReason = (resetsAt: Time | null, now: Time): Reason | null =>
  resetsAt === null ? 'unknown' : resetsAt - now > FAR_MS ? 'far' : null

/** The record with another reset time, and why it became a reminder, if it did. */
export function withReset(r: StopRecord, resetsAt: Time | null, now: Time): { record: StopRecord; reason: Reason | null } {
  const reason = farReason(resetsAt, now)
  return { record: { ...r, resetsAt, remindOnly: r.remindOnly || reason !== null }, reason }
}

export type Asked = { done: string | null; left: string; next: string; agents: { id: string; left: string }[] }

/** What a step did to the record, for the person's line. */
export type RecordStep = { state: SessionState; reason: Reason | null }

/** [SP_LIM_02_06] op `stop`: the agent's record in place of the one that stands. The caller has checked that a window is not `normal`. */
export function agentStop(state: SessionState, asked: Asked, process: Process, now: Time): RecordStep {
  const stop = state.windows.filter(w => w.stage === 'stop')
  const resetsAt = latestReset(stop.length > 0 ? stop : state.windows.filter(w => w.stage === 'careful'))
  const { record, reason } = withReset(
    { ...asked, seq: state.lastSeq + 1, by: 'agent', why: 'asked', cut: false, createdAt: now, resetsAt, remindOnly: false, reminded: 0, host: process.host },
    resetsAt, now,
  )
  return { state: { ...state, record, lastSeq: record.seq, request: state.request && { ...state.request, answered: true } }, reason }
}

/** [SP_LIM_02_06] op `clear`: the record goes, the request is answered, its subagents get no more signals. */
export const agentClear = (state: SessionState): SessionState => ({
  ...state, record: null, request: state.request && { ...state.request, answered: true, quiet: true },
})

export type TurnEnd = {
  reason: string
  /** The measurement at the turn's end, and the one before it. */
  limits: Limits
  before: Limits
  /** When the turn started; null when this module did not see it. */
  startedAt: Time | null
  process: Process
  now: Time
}

/**
 * The windows at 100 % now; for a turn that ended in an error also one that reset while the turn ran, for the host no
 * longer names a window that reset (run reset1). One that had reset before the turn has cut nothing.
 */
function fullWindows({ reason, limits, before, startedAt, now }: TurnEnd): LimitWindow[] {
  const spent = (l: Limits): LimitWindow[] => l.windows.filter(w => w.percent >= 100)
  const full = spent(limits).filter(w => !hasEnded(w, now))
  if (reason !== 'error' || startedAt === null) return full
  const ran = [...spent(limits), ...spent(before)].filter(w => hasEnded(w, now) && !hasEnded(w, startedAt))
  return [...full, ...ran.filter((w, i) => ran.findIndex(x => sameWindow(x, w)) === i)]
}

/** [SP_LIM_02_07] TurnEnd of the main conversation, after Measure. */
export function turnEnd(state: SessionState, turn: TurnEnd): RecordStep {
  const { process, now } = turn
  const full = fullWindows(turn)
  const cut = turn.reason === 'error' && full.length > 0
  const r = state.request
  const silent =
    turn.reason !== 'aborted' && !cut && r !== null && !r.closed && !r.answered && (r.delivered || full.length > 0)
  let { record, lastSeq } = state
  let reason: Reason | null = null
  const take = (step: { record: StopRecord; reason: Reason | null }): void => {
    // a reason is news only when the record was not a reminder before
    if (record === null || record.seq !== step.record.seq || !record.remindOnly) reason = step.reason ?? reason
    record = step.record
  }
  if (record === null && (cut || silent)) {
    lastSeq++
    const why = cut ? 'cut' : 'silent'
    const text = cut ? { left: CUT_LEFT, next: CUT_NEXT } : { left: SILENT_LEFT, next: SILENT_NEXT }
    const resetsAt = cut || r === null ? latestReset(full) : r.resetsAt
    take(withReset(
      { ...text, seq: lastSeq, by: 'mod', why, cut, done: null, agents: [], createdAt: now, resetsAt, remindOnly: false, reminded: 0, host: process.host },
      resetsAt, now,
    ))
  }
  if (record !== null && full.length > 0) {
    // the window that cuts the work now may be a later one than the record's
    const resetsAt = latestReset(full)
    if (resetsAt !== record.resetsAt) take(withReset(record, resetsAt, now))
    // work went on under the record and was cut here: this process continues it, and the reminders start anew
    if (cut) record = { ...record, cut: true, reminded: 0, host: process.host }
    // the terminal goes on by itself with a cut turn only; after a soft stop at 100 % nobody but the mod does (run m5)
    if (cut && process.interactive !== false && !record.remindOnly) take({ record: { ...record, remindOnly: true }, reason: 'host' })
  }
  let request = r
  if (r !== null && (r.delivered || full.length > 0)) {
    const stage = state.windows.find(w => sameWindow(w, r))?.stage
    request = stage === 'stop' && !hasEnded(r, now) ? { ...r, closed: true } : null
  }
  return { state: { ...state, record, lastSeq, request }, reason }
}

/** [SP_LIM_02_04] RESUME and REMIND say themselves that the window has reset: no CLEAR after them. */
const withoutClear = (state: SessionState): SessionState => ({
  ...state, windows: state.windows.map(w => (w.stage === 'normal' && w.owesClear ? { ...w, owesClear: false } : w)),
})

/**
 * [SP_LIM_02_08] [SP_LIM_02_01] The start of a main turn. RESUME in its text (the host may have merged prompts) takes the
 * record off and counts a continuation; a prompt of the person takes off the request of a turn that has ended. `sent`: the
 * number of the record RESUME was sent for, null when this module did not send it (a reload in between).
 */
export function turnStarted(state: SessionState, turn: { text: string; person: boolean; sent: number | null }): { state: SessionState; resumed: boolean } {
  const resumed = state.record !== null && turn.text.includes(RESUME_HEAD) && (turn.sent === null || turn.sent === state.record.seq)
  let next = resumed ? { ...withoutClear(state), record: null, streak: state.streak + 1 } : state
  if (turn.person && next.request?.closed) next = { ...next, request: null }
  return { state: next, resumed }
}

/** [SP_LIM_02_08] The host went on with the cut turn itself (prompt origin `auto-continuation`): the mod's own record goes. */
export function hostContinued(state: SessionState, now: Time): SessionState {
  const r = state.record
  if (r === null || r.by !== 'mod' || !r.cut || r.resetsAt === null || now < r.resetsAt) return state
  return { ...state, record: null }
}

/** [SP_LIM_02_09] REMIND with a person's prompt that starts a turn; `mark` counts it once the prompt was taken. */
export function reminder(state: SessionState, now: Time): { text: string; mark(state: SessionState): SessionState } | null {
  const r = state.record
  if (r === null || r.reminded >= REMIND_MAX || (r.resetsAt !== null && now < r.resetsAt)) return null
  const reset = r.resetsAt !== null
  return {
    text: remindText(r, reset),
    mark: s => {
      if (s.record?.seq !== r.seq) return s
      const next = { ...s, record: { ...s.record, reminded: s.record.reminded + 1 } }
      return reset ? withoutClear(next) : next
    },
  }
}
