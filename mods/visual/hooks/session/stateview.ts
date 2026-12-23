// [SP_SESS_01_09] [SP_SESS_02_02] [C_SESS_DEC_34] [SP_SESS_DEC_51] What the agent reads of the session view: the
// plan's state line that ends each answer of `plan`, `stage` and `note` (a refusal too), and the operation `state`
// — the task's view, or one stage in full; a subagent reads its own plan. Reads only: no change, no write, not a
// keeper's call. Pure: the caller (tool.ts) takes the state on the session's chain.

import { findAgentStage } from './agentplan'
import { agentPlanOf } from './agentplanstate'
import { MAIN, MINUTE_MS, STATE_ITEMS, STATE_MAX, STATE_NOTES, STATE_STAGE_NOTES } from './constants'
import { findStage, isRefusal, progressOf, type Refusal, refused } from './keeper'
import { isFinal } from './measure'
import { attemptKey, sharedAttempts } from './stagetime'
import {
  type AgentId, type AgentNode, type AgentStage, type Attempt, type Item, lastAttemptOf, type Note, type SessionState, type Stage, type Time, type ViewState,
} from './types'


/** Whole minutes from `at` to `now`. */
const minutes = (at: Time, now: Time) => Math.max(0, Math.floor((now - at) / MINUTE_MS))

/** `3 review running (attempt 2)`, `5 test planned (restart)`: a stage of the task's plan in the state line. */
function stageLabel(st: Stage): string {
  const a = lastAttemptOf(st)
  const attempt = st.status === 'running' && a && a.n >= 2 ? ` (attempt ${a.n})` : ''
  const restart = st.status === 'planned' && (st.restart ?? null) !== null ? ' (restart)' : ''
  return `${st.n} ${st.id} ${st.status}${attempt}${restart}`
}

/** A stage of a subagent's plan in its state line; `n` is its position. */
function agentStageLabel(st: AgentStage, n: number): string {
  const attempt = st.status === 'running' && st.attempt >= 2 ? ` (attempt ${st.attempt})` : ''
  const restart = st.status === 'planned' && st.reason !== null ? ' (restart)' : ''
  return `${n} ${st.id} ${st.status}${attempt}${restart}`
}

/** The stages of a subagent's plan, joined with « · ». */
function agentStages(view: ViewState, agent: AgentId): string | null {
  const plan = agentPlanOf(view, agent)
  return plan ? plan.stages.map((st, i) => agentStageLabel(st, i + 1)).join(' · ') : null
}

/**
 * [SP_SESS_01_09] [SP_SESS_DEC_51] The state line of the caller's plan: the main agent's — the keeper's plan with its
 * progress; a subagent's — its own plan. Never cut.
 */
export function stateLine(view: ViewState, who: AgentId): string {
  if (who !== MAIN) {
    const stages = agentStages(view, who)
    return stages === null ? 'your plan: none — declare it with op plan' : `your plan: ${stages}`
  }
  const plan = view.plan
  if (!plan || plan.source !== 'keeper') return 'plan: none from you — declare it with op plan'
  const p = progressOf(plan)
  return `plan: ${plan.stages.filter(st => !st.earlierPlan).map(stageLabel).join(' · ')}${p === null ? '' : `; progress ${p}%`}`
}

/** Who wrote a note, for the main agent: `you`, `narrator` or `agent <id8>`. */
function authorOf(n: Note): string {
  return n.by === 'keeper' ? 'you' : n.by === 'narrator' ? 'narrator' : `agent ${(n.agent ?? '').slice(0, 8)}`
}

/** A subagent's node line: `  <id8> "<description, else type>" <status>` and its plan's stages, if any. */
function nodeLine(view: ViewState, node: AgentNode): string {
  const stages = agentStages(view, node.id)
  return `  ${node.id.slice(0, 8)} "${node.description || node.type}" ${node.status}${stages === null ? '' : ` — its plan: ${stages}`}`
}

/** The items of a stage: the open ones by time, then the newest closed ones; at most `max`. */
function itemLines(items: readonly Item[], max: number, withBy: boolean): { lines: string[]; closed: number } {
  const open = items.filter(it => it.status === 'open').sort((a, b) => a.at - b.at)
  const closed = items.filter(it => it.status === 'closed').sort((a, b) => (b.closedAt ?? b.at) - (a.closedAt ?? a.at))
  const shown = [...open, ...closed].slice(0, max)
  return {
    lines: shown.map(it => `  ${it.id} ${it.status}${withBy ? ` ${it.by}` : ''} "${it.text}"`),
    closed: shown.filter(it => it.status === 'closed').length,
  }
}

/**
 * The parts of an answer of `state`. `items`: the item lines under `itemsHead`, the closed ones last (`closedItems`
 * of them); `notes`: the note lines under `notesHead`, oldest first.
 */
type Parts = {
  head: string[]; itemsHead: string; items: string[]; closedItems: number; tail: string[]; notesHead: string; notes: string[]; end: string[]
}

/** [SP_SESS_02_02] Joins the parts; past STATE_MAX the oldest notes go first, then closed items, with a counting line. */
function assemble(p: Parts): string {
  const notes = [...p.notes]
  const items = [...p.items]
  let notesOut = 0
  let itemsOut = 0
  const text = () => [
    ...p.head, ...(items.length > 0 ? [p.itemsHead, ...items] : []), ...p.tail, ...(notes.length > 0 ? [p.notesHead, ...notes] : []), ...p.end,
  ].join('\n')
  while (text().length > STATE_MAX && notes.length > 0) {
    notes.shift()
    notesOut++
  }
  while (text().length > STATE_MAX && itemsOut < p.closedItems) {
    items.pop()
    itemsOut++
  }
  const out = text()
  return notesOut + itemsOut === 0 ? out : `${out}\n(${notesOut} older notes and ${itemsOut} closed items not shown)`
}

/** [SP_SESS_02_02] `state` of the main agent without a stage: the task's view. */
function taskView(s: SessionState, clients: number, now: Time): string {
  const view = s.view
  const plan = view.plan
  const from = plan ? { keeper: 'you', events: 'events', planmode: 'the plan mode' }[plan.source] : null
  const head = [
    `session_view: state ok — ${view.task ? `task "${view.task.title}"` : 'no task'}${plan ? `; plan rev ${plan.rev} from ${from}` : '; no plan'}`,
    ...(view.task?.goal ? [`goal: ${view.task.goal}`] : []),
    stateLine(view, MAIN),
  ]
  const earlier = plan?.stages.filter(st => st.earlierPlan) ?? []
  if (earlier.length > 0) head.push(`earlier plan: ${earlier.map(st => `${st.id} ${st.status}`).join(', ')}`)
  const running = plan?.stages.find(st => !st.earlierPlan && st.status === 'running')
  let items: string[] = []
  let closedItems = 0
  if (running) {
    const a = lastAttemptOf(running)
    head.push(`running: ${running.id} "${running.title}", attempt ${a?.n ?? 1} for ${a ? minutes(a.startedAt, now) : 0} min${a?.reason ? ` (reason: ${a.reason})` : ''}`)
    const listed = itemLines(running.items, STATE_ITEMS, false)
    items = listed.lines.map(l => `  ${l}`)
    closedItems = listed.closed
  }
  const tail: string[] = []
  const working = s.measure.agents.filter(n => n.id !== MAIN && !isFinal(n.status))
  if (working.length > 0) tail.push('subagents at work:', ...working.map(n => nodeLine(view, n)))
  const offers = view.offers.filter(o => o.status === 'open')
  tail.push(`open offers: ${offers.length === 0 ? 'none' : offers.map(o => `${o.id} "${o.question}"`).join('; ')}`)
  const notes = view.notes.slice(-STATE_NOTES).map(n => `  ${n.id} ${n.stageId ?? 'plan'} (${authorOf(n)}, ${minutes(n.at, now)} min ago) "${n.text}"`)
  return assemble({
    head, itemsHead: '  items:', items, closedItems, tail, notesHead: 'recent notes:', notes, end: [`page: ${clients >= 1 ? 'open' : 'closed'}`],
  })
}

/** [SP_SESS_02_02] `state` of the main agent with a stage: that stage in full. */
function stageView(s: SessionState, st: Stage, now: Time): string {
  const view = s.view
  const head = [`session_view: state ok — stage ${st.n} ${st.id} "${st.title}" ${st.status}`, ...(st.goal ? [`goal: ${st.goal}`] : [])]
  if (st.attempts.length > 0) {
    const { shared } = sharedAttempts(view.plan, s.measure)
    const took = (a: Attempt): string => {
      if (a.endedAt === null) return ''
      const host = shared.get(attemptKey(st.id, a.n))
      return host ? `, counted with ${host.id === st.id ? 'the attempt before it' : host.id}` : `, took ${minutes(a.startedAt, a.endedAt)} min`
    }
    head.push('attempts:', ...st.attempts.map(a =>
      `  ${a.n} ${a.status}, started ${minutes(a.startedAt, now)} min ago${took(a)}${a.reason ? ` (reason: ${a.reason})` : ''}`))
  }
  if ((st.restart ?? null) !== null) head.push(`restart pending: ${st.restart!.reason}`)
  const listed = itemLines(st.items, st.items.length, true)
  const notes = view.notes.filter(n => n.stageId === st.id).slice(-STATE_STAGE_NOTES)
    .map(n => `  ${n.id} attempt ${n.attempt ?? '-'} (${authorOf(n)}, ${minutes(n.at, now)} min ago) "${n.text}"`)
  const nodes = s.measure.agents.filter(n => n.id !== MAIN && n.stageId === st.id)
  const tail = nodes.length === 0 ? [] : ['subagents:', ...nodes.map(n => nodeLine(view, n))]
  return assemble({
    head, itemsHead: 'items:', items: listed.lines, closedItems: listed.closed, tail, notesHead: 'notes:', notes, end: [stateLine(view, MAIN)],
  })
}

/** `a running, attempt 2 (reason: …) (closed by the mod when you ended)`: a subagent's stage. */
function agentStageWords(st: AgentStage): string {
  return `${st.status}, attempt ${st.attempt}${st.reason ? ` (reason: ${st.reason})` : ''}${(st.auto ?? null) !== null ? ' (closed by the mod when you ended)' : ''}`
}

/** [SP_SESS_02_02] `state` of a subagent: its own plan, or one stage of it. */
function agentView(s: SessionState, agent: AgentId, ref: string | number | undefined, now: Time): string | Refusal {
  const view = s.view
  const plan = agentPlanOf(view, agent)
  const own = view.notes.filter(n => n.by === 'agent' && n.agent === agent)
  const noteLine = (n: Note) => `  ${n.id} ${n.agentStage ?? 'plan'} (${minutes(n.at, now)} min ago) "${n.text}"`
  const bare = { itemsHead: '', items: [], closedItems: 0, tail: [] }
  if (ref === undefined) {
    const head = [`session_view: state ok — ${plan ? `your plan "${plan.title}" rev ${plan.rev}` : 'you have no plan'}`]
    if (plan?.goal) head.push(`goal: ${plan.goal}`)
    head.push(stateLine(view, agent))
    if (plan) head.push('stages:', ...plan.stages.map((st, i) => `  ${i + 1} ${st.id} "${st.title}" ${agentStageWords(st)}`))
    return assemble({ ...bare, head, notesHead: 'your notes:', notes: own.slice(-STATE_NOTES).map(noteLine), end: [] })
  }
  if (!plan) return refused('NO_PLAN', 'you have no plan', 'declare your own plan first: op plan')
  const st = findAgentStage(plan, ref)
  if (isRefusal(st)) return st
  const i = plan.stages.indexOf(st)
  const head = [`session_view: state ok — stage ${i + 1} ${st.id} "${st.title}" ${agentStageWords(st)}`]
  const notes = own.filter(n => n.agentStage === st.id).slice(-STATE_STAGE_NOTES).map(noteLine)
  return assemble({ ...bare, head, notesHead: 'notes:', notes, end: [stateLine(view, agent)] })
}

/**
 * [SP_SESS_02_02] [SP_SESS_DEC_51] `state`: the text for the caller (`who`), or a refusal — NO_PLAN or
 * UNKNOWN_STAGE for a stage not there. `clients`: the page's open connections.
 */
export function opState(stageRef: string | number | undefined, s: SessionState, who: AgentId, clients: number, now: Time): string | Refusal {
  if (who !== MAIN) return agentView(s, who, stageRef, now)
  if (stageRef === undefined) return taskView(s, clients, now)
  const plan = s.view.plan
  if (!plan) return refused('NO_PLAN', 'no plan is declared', 'declare the plan first: op plan')
  const st = findStage(plan, stageRef)
  return isRefusal(st) ? st : stageView(s, st, now)
}

