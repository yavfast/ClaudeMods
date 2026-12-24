// [SP_LIM_02_03] [SP_LIM_02_04] [SP_LIM_04_01] The stage of each window with the request to stop it opens, and what the
// main agent is told at a safe moment. Pure: a step takes the session's state, the last measurement and the time.

import { agentsStep, ASK_WEEK, carefulText, CLEAR_END, clearText, stopText } from './texts'
import type { AgentInfo, Limits, LimitWindow, SessionState, Stage, StopRequest, Time, WindowKey, WindowState } from './types'
import { forecast, hasEnded, KINDS, resetsLater, sameWindow, type Forecast } from './windows'

/** A change of a window's stage, for the person's line (SP_LIM_02_10). */
export type Move = {
  window: WindowKey
  from: Stage
  to: Stage
  /** The window ended, or a new one took its place; false: the forecast moved it. */
  reset: boolean
  /** The measurement behind the move; null when the window ended with none. */
  percent: number | null
  exhaustAt: Time | null
}

export function newRequest(w: WindowKey, now: Time): StopRequest {
  return {
    kind: w.kind, resetsAt: w.resetsAt, openedAt: now, agents: new Map(), signalled: new Set(), ended: new Set(),
    delivered: false, answered: false, closed: false, quiet: false, waitUntil: null,
  }
}

/** [SP_LIM_02_03] The stage after a measurement: `stop` within the reserve, `careful` when it runs out, back at CLEAR_END. */
function nextStage(stage: Stage, w: LimitWindow, f: Forecast): Stage {
  if (w.percent >= 100 || (f.known && f.runsOut && 100 - w.percent <= f.reserve)) return 'stop'
  if (!f.known) return stage
  if (stage === 'normal') return f.runsOut ? 'careful' : 'normal'
  return f.end <= CLEAR_END ? 'normal' : stage
}

/** A request whose window is over goes, unless the agent is wrapping up for it right now: that turn's end decides. */
const released = (r: StopRequest): StopRequest | null => (r.delivered && !r.closed ? r : null)

/**
 * [SP_LIM_02_03] StageMove. `opened`: the request is new, so the caller puts the working subagents of the host's list
 * into its `agents`.
 */
export function stageMove(state: SessionState, limits: Limits, now: Time): { state: SessionState; moves: Move[]; opened: boolean } {
  const moves: Move[] = []
  // The host may give a window's reset a little differently each time: the last one it gave stands.
  const latest = <T extends WindowKey>(x: T): T => {
    const w = limits.windows.find(l => sameWindow(l, x))
    return w === undefined || w.resetsAt === x.resetsAt ? x : { ...x, resetsAt: w.resetsAt }
  }
  let request = state.request && latest(state.request)
  const over = (w: WindowKey): void => {
    if (request !== null && sameWindow(request, w)) request = released(request)
  }
  // A window whose reset has passed is over even when the host's list no longer names it (run reset1).
  let windows = state.windows.map(latest).map((s): WindowState => {
    if (!hasEnded(s, now)) return s
    over(s)
    if (s.stage === 'normal') return s
    moves.push({ window: s, from: s.stage, to: 'normal', reset: true, percent: null, exhaustAt: null })
    return { ...s, stage: 'normal' }
  })
  const untold: LimitWindow[] = [] // on `stop`, the agent not asked yet
  const moved = new Set<LimitWindow>()
  for (const w of limits.windows) {
    if (hasEnded(w, now)) continue
    const old = windows.find(s => s.kind === w.kind)
    let s = old
    if (s === undefined || !sameWindow(s, w)) {
      if (old !== undefined) {
        over(old)
        if (old.stage !== 'normal') moves.push({ window: old, from: old.stage, to: 'normal', reset: true, percent: w.percent, exhaustAt: null })
      }
      s = { kind: w.kind, resetsAt: w.resetsAt, stage: 'normal', toldCareful: false, toldStop: false, owesClear: old?.owesClear ?? false }
    }
    const f = forecast(w, limits.samples, now)
    const stage = nextStage(s.stage, w, f)
    if (stage !== s.stage) {
      moves.push({ window: s, from: s.stage, to: stage, reset: false, percent: w.percent, exhaustAt: f.exhaustAt })
      if (stage === 'normal') over(s)
      if (stage === 'stop') moved.add(w)
      s = { ...s, stage }
    }
    if (s.stage === 'stop' && !s.toldStop) untold.push(w)
    const next = s
    windows = old === undefined ? [...windows, next] : windows.map(x => (x === old ? next : x))
  }
  windows.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind))
  const stops = (r: WindowKey): boolean => windows.some(s => s.stage === 'stop' && sameWindow(s, r))
  let opened = false
  for (const w of untold) {
    const open: StopRequest | null = request
    if (open === null || (open.closed && moved.has(w))) {
      request = newRequest(w, now)
      opened = true
    } else if (!open.closed && (resetsLater(w, open) || !stops(open))) request = { ...open, kind: w.kind, resetsAt: w.resetsAt }
  }
  return { state: { ...state, windows, request }, moves, opened }
}

/** What to tell the main agent now; `mark` writes down that it was delivered, once it was. */
export type Delivery = {
  text: string
  /** The reset of the weekly window CAREFUL names: the caller asks ClaimWeek and adds ASK_WEEK (withWeekQuestion). */
  week: Time | null
  mark(state: SessionState): SessionState
}

/** The windows after a warning about `told`; a window replaced since the text was made leaves its successor owing the CLEAR. */
const warnedOf = (state: SessionState, told: readonly WindowKey[], change: Partial<WindowState>): WindowState[] =>
  state.windows.map(s => {
    if (told.some(w => sameWindow(w, s))) return { ...s, ...change, owesClear: true }
    return told.some(w => w.kind === s.kind) ? { ...s, owesClear: true } : s
  })

/** [SP_LIM_02_04] Delivery, computed from the state at the moment itself, so a stale message never goes. */
export function delivery(state: SessionState, limits: Limits, now: Time): Delivery | null {
  // STOP and CAREFUL speak of a window of the last measurement only; CLEAR of a state alone.
  const measured = (s: WindowState): LimitWindow | undefined => limits.windows.find(w => sameWindow(w, s) && !hasEnded(w, now))
  const stopping = state.windows.filter(s => s.stage === 'stop')
  const untold = stopping.filter(s => !s.toldStop && measured(s) !== undefined)
  if (untold.length > 0) {
    const named = untold.flatMap(s => measured(s) ?? []).reduce((a, b) => (resetsLater(b, a) ? b : a))
    const r = state.request
    const working = r === null ? [] : [...r.agents].filter(([id]) => !r.ended.has(id))
    return {
      text: stopText(named, agentsStep(working), now),
      week: null,
      mark: s => ({
        ...s,
        windows: warnedOf(s, untold, { toldStop: true, toldCareful: true }),
        // an answer to an earlier request is none to this one
        request: { ...(s.request ?? newRequest(named, now)), delivered: true, closed: false, answered: false, quiet: false },
      }),
    }
  }
  const warned: { w: LimitWindow; text: string }[] = []
  for (const s of state.windows) {
    if (s.stage !== 'careful' || s.toldCareful) continue
    const w = measured(s)
    if (w === undefined) continue
    // Between CLEAR_END and 100 the stage stands while the forecast no longer runs out: the text would be false now.
    const f = forecast(w, limits.samples, now)
    if (f.runsOut && f.exhaustAt !== null) warned.push({ w, text: carefulText(w, f.exhaustAt, now) })
  }
  if (warned.length > 0) {
    const keys = warned.map(x => x.w)
    return {
      text: warned.map(x => x.text).join('\n'),
      week: keys.find(w => w.kind === 'seven_day')?.resetsAt ?? null,
      mark: s => ({ ...s, windows: warnedOf(s, keys, { toldCareful: true }) }),
    }
  }
  if (stopping.length > 0) return null
  const cleared = state.windows.filter(s => s.stage === 'normal' && s.owesClear)
  if (cleared.length === 0) return null
  return {
    text: cleared.map(s => clearText(s.kind)).join('\n'),
    week: null,
    mark: s => {
      // a window that came to `stop` since the text was made keeps its request
      const still = (kind: string): boolean => cleared.some(c => c.kind === kind) && !s.windows.some(w => w.kind === kind && w.stage === 'stop')
      return {
        ...s,
        windows: s.windows.map(w => (cleared.some(c => sameWindow(c, w)) ? { ...w, owesClear: false } : w)),
        request: s.request !== null && still(s.request.kind) ? null : s.request,
      }
    },
  }
}

/** [SP_LIM_02_04] CAREFUL with the question about the week's priorities; the weekly text is the last one. */
export const withWeekQuestion = (text: string): string => `${text} ${ASK_WEEK}`

/** [SP_LIM_02_01] A prompt of the person that starts a turn takes a delivered request off, before the delivery is computed. */
export const withoutDelivered = (state: SessionState): SessionState =>
  state.request !== null && (state.request.delivered || state.request.closed) ? { ...state, request: null } : state

// ---------------------------------------------------------------------------------------------------------------
// Subagents (SP_LIM_01_04, SP_LIM_02_05)
// ---------------------------------------------------------------------------------------------------------------

const onRequest = (state: SessionState, change: (r: StopRequest) => StopRequest): SessionState => {
  const r = state.request
  if (r === null) return state
  const next = change(r)
  return next === r ? state : { ...state, request: next }
}

/** Subagents at work join the request; one that comes back is no longer `ended`. */
export const withAgents = (state: SessionState, agents: readonly (readonly [string, AgentInfo])[]): SessionState =>
  onRequest(state, r => ({
    ...r,
    agents: new Map([...r.agents, ...agents]),
    ended: new Set([...r.ended].filter(id => !agents.some(([a]) => a === id))),
  }))

/** A subagent has reported or its turn has ended. */
export const agentEnded = (state: SessionState, id: string): SessionState =>
  onRequest(state, r => (r.ended.has(id) ? r : { ...r, ended: new Set([...r.ended, id]) }))

/** [SP_LIM_02_05] A subagent's tool result: it joins the request when unknown, and gets the signal once. */
export function signal(state: SessionState, id: string): { state: SessionState; signalled: boolean } {
  const r = state.request
  if (r === null) return { state, signalled: false }
  const known = r.agents.has(id) ? state : withAgents(state, [[id, { name: null, description: '' }]])
  const stops = state.windows.some(w => w.stage === 'stop' && sameWindow(w, r))
  if (r.quiet || !stops || r.signalled.has(id)) return { state: known, signalled: false }
  return { state: onRequest(known, x => ({ ...x, signalled: new Set([...x.signalled, id]) })), signalled: true }
}
