// [SP_SESS_02_03] «Спільний час» і «Робота перед позначкою» [C_SESS_DEC_37] [SP_SESS_DEC_55] The time of stages the
// keeper marked late. Two rules, both the mod's own, without a word from the agent: an attempt with no work of its
// own (closed in a pack after the work of several stages) shares the time of the attempt that holds that work
// (sharedAttempts, read from the state as it stands, so nothing is stored); the main agent's work outside stages
// right before a mark goes to the stage the mark opened or closed first (claimSegment, one step of the keeper's change).

import { counted } from '../result'
import { MINUTE_MS, SHARED_MS } from './constants'
import { type Active, activeStage, addTokens, MAIN, type MainTurn, metricOf, moveNode, newTokens, shareTurn, subTokens } from './measure'
import type { AgentNode, Attempt, AttemptMetric, MeasureState, Plan, SessionState, Stage, Time, ViewState } from './types'
import { emptyUse, mergeUse } from './use'

/** [SP_SESS_02_03] An agent's time as every surface shows it: its finished turns, and the turn that runs. */
export function nodeTime(node: AgentNode, now: Time): number {
  return node.time + (node.status === 'running' && typeof node.turnAt === 'number' ? Math.max(0, now - node.turnAt) : 0)
}

/**
 * The time of an attempt as the page and the resource summary show it ([SP_SESS_01_13], [SP_SESS_02_38]): by the
 * keeper's marks once it ended, else from its start to now.
 */
export function attemptTime(a: Attempt, metric: AttemptMetric | undefined, now: Time): number {
  if (a.endedAt === null) return Math.max(0, now - a.startedAt)
  return metric && metric.time > 0 ? metric.time : Math.max(0, a.endedAt - a.startedAt)
}

/** The key of an attempt in the maps of this module. */
export const attemptKey = (stageId: string, attempt: number): string => `${stageId}#${attempt}`

/** An attempt on the line of time: its stage and, for one with work, the end of the pack it holds so far. */
type Slot = { stage: Stage; attempt: Attempt; end: number }

/** The attempts without a time of their own: `shared` — each with the stage that holds its work; `passed` — passed over at once. */
export type SharedTime = { shared: ReadonlyMap<string, Stage>; passed: ReadonlySet<string> }

/** The attempts that hold work of their own: a tool call, a subagent, or a subagent's metrics. */
function worked(plan: Plan, m: MeasureState): Set<string> {
  const out = new Set<string>()
  for (const node of m.agents) if (node.stageId !== null && node.attempt !== null) out.add(attemptKey(node.stageId, node.attempt))
  for (const stage of plan.stages) {
    for (const metric of m.stages[stage.id] ?? []) {
      if (metric.tools > 0 || metric.subTime > 0 || newTokens(metric.subUsage) > 0) out.add(attemptKey(stage.id, metric.n))
    }
  }
  return out
}

/**
 * [SP_SESS_02_03] «Спільний час»: for each ended attempt (`done` or `failed`) shorter than SHARED_MS and without work
 * of its own, the stage whose attempt holds the work: the attempt that began at least SHARED_MS before it, the latest
 * such, while it still runs or its pack ended less than SHARED_MS ago. An attempt with no such neighbour is not in
 * `shared`: it shows its own time.
 */
export function sharedAttempts(plan: Plan | null, m: MeasureState): SharedTime {
  const out = new Map<string, Stage>()
  const passed = new Set<string>()
  if (!plan) return { shared: out, passed }
  const own = worked(plan, m)
  const slots: Slot[] = plan.stages.flatMap(stage => stage.attempts.map(attempt => ({ stage, attempt, end: attempt.endedAt ?? Infinity })))
  slots.sort((a, b) => a.attempt.startedAt - b.attempt.startedAt || a.end - b.end || a.stage.n - b.stage.n)
  const hosts: Slot[] = []
  for (const slot of slots) {
    const { stage, attempt } = slot
    if (slot.end - attempt.startedAt >= SHARED_MS || own.has(attemptKey(stage.id, attempt.n))) {
      hosts.push(slot)
      continue
    }
    // A stage passed over took no time at all: it neither shares one nor holds another's.
    if (attempt.status === 'skipped') {
      passed.add(attemptKey(stage.id, attempt.n))
      continue
    }
    let i = hosts.length - 1
    while (i >= 0 && attempt.startedAt - hosts[i]!.attempt.startedAt < SHARED_MS) i--
    const host = hosts[i]
    if (!host || attempt.startedAt - host.end >= SHARED_MS) continue
    out.set(attemptKey(stage.id, attempt.n), host.stage)
    host.end = Math.max(host.end, slot.end)
  }
  return { shared: out, passed }
}

/**
 * [SP_SESS_02_03] «Спільний час» of a whole stage: the stage its last sharing attempt names, when it ended and none of
 * its attempts has a time of its own (a returned stage whose first attempt worked shows that time); else null.
 */
export function sharedStage(stage: Stage, times: SharedTime): Stage | null {
  if (stage.status !== 'done' && stage.status !== 'failed') return null
  let host: Stage | null = null
  for (const a of stage.attempts) {
    const key = attemptKey(stage.id, a.n)
    const named = times.shared.get(key)
    if (!named && !times.passed.has(key)) return null
    host = named ?? host
  }
  return host
}

/** The attempt of a stage of the plan by its number. */
function attemptOf(view: ViewState, stageId: string, n: number): Attempt | undefined {
  return view.plan?.stages.find(st => st.id === stageId)?.attempts.find(a => a.n === n)
}

/**
 * [SP_SESS_02_03] The attempt active before a change of the keeper as it stands after it: the same start, not a namesake
 * of a new task; null when nothing ran, or when the change took that attempt out of the plan.
 */
export function keptActive(before: ViewState, view: ViewState): Active {
  const was = activeStage(before)
  const old = was && attemptOf(before, was.id, was.attempt)
  return was && old && attemptOf(view, was.id, was.attempt)?.startedAt === old.startedAt ? was : null
}

/**
 * [SP_SESS_02_03] «Робота перед позначкою»: the stage a change of the keeper gives the work before it to — the first
 * stage it closed at once, else the one it started; null when a stage ran before the change and still stands in the
 * plan (the work is that stage's), when the change opened no attempt, or in a plan that stays the narrator's (its
 * stages hold parts of that work already).
 */
export function claimTarget(before: ViewState, view: ViewState, now: Time): Stage | null {
  if (view.plan?.source !== 'keeper') return null
  if (keptActive(before, view) !== null) return null
  const opened = (view.plan?.stages ?? []).filter(st => {
    const last = st.attempts[st.attempts.length - 1]
    return !st.earlierPlan && last !== undefined && last.startedAt === now && last.status !== 'skipped'
      && attemptOf(before, st.id, last.n)?.startedAt !== now
  })
  return opened.find(st => st.status !== 'running') ?? opened[0] ?? null
}

/**
 * [SP_SESS_02_03] «Робота перед позначкою»: the main agent's work since the turn's start or its last mark, counted in
 * the bucket "" so far, goes to the last attempt of `stage`: its time, tokens, calls, action notes and the subagents
 * launched in it; the attempt begins where that work began, and so does a task declared after that. Nothing moves
 * without a tool call but the use outside stages ([SP_SESS_02_36]: tool names, files, skills), which goes to the
 * attempt's `main` either way. `s` is the state after the change, as it will be written; the answer's words are
 * returned, or '' when no work moved.
 */
export function claimSegment(s: SessionState, turn: MainTurn, stage: Stage, now: Time): string {
  const m = s.measure
  const attempt = stage.attempts[stage.attempts.length - 1]!
  const work = m.turn?.turnId === turn.turnId ? m.turn : null
  // [SP_SESS_02_36] The use outside stages goes with the mark, a skill the person's command opened even when no call followed it.
  if (work?.use) {
    mergeUse((metricOf(m, stage.id, attempt.n).main ??= emptyUse()), work.use)
    delete work.use
  }
  const tools = work?.tools ?? 0
  if (tools === 0) return ''
  // A boundary of the narrator inside the work gave its time to a stage that has left the plan: it is in the bucket "".
  const from = work?.since ?? turn.segmentAt
  const outside = metricOf(m, '', 1)
  const metric = metricOf(m, stage.id, attempt.n)
  if (work?.usage) {
    subTokens(outside.mainUsage, work.usage)
    addTokens(metric.mainUsage, work.usage)
  }
  outside.tools = Math.max(0, outside.tools - tools)
  metric.tools += tools
  attempt.startedAt = from
  if (attempt.endedAt !== null) metric.time = Math.max(0, attempt.endedAt - from)
  const given = Math.min(outside.mainTime, turn.segmentAt - from)
  outside.mainTime -= given
  metric.mainTime += given
  shareTurn(m, turn, { id: stage.id, attempt: attempt.n }, now)
  for (const mark of m.actions ?? []) {
    if (mark.agent !== MAIN || mark.at < from) continue
    mark.stageId = stage.id
    mark.attempt = attempt.n
  }
  const moved: AgentNode[] = []
  for (const node of m.agents) {
    if (node.id === MAIN || node.parent !== MAIN || node.stageId !== null || node.startedAt < from) continue
    moveNode(s, node, { id: stage.id, attempt: attempt.n }, now)
    moved.push(node)
  }
  if (s.view.task && s.view.task.startedAt > from) s.view.task.startedAt = from
  const minutes = Math.floor((now - from) / MINUTE_MS)
  const agents = moved.map(n => `, subagent "${n.description || n.type}"`).join('')
  return `; counted in ${stage.id}: ${counted(tools, 'call')}${minutes > 0 ? ` over ${minutes} min` : ''} before this mark${agents}`
}
