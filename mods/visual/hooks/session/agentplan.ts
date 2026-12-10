// [SP_SESS_02_29] [SP_SESS_04_06] [C_SESS_DEC_28] [SP_SESS_DEC_34] A subagent's own plan: the operations `plan`,
// `stage` and `note` of a `session_view` call that carries `agentId`, over a copy of the session state. The same
// input checks as the keeper's (§03_03), the one table of transitions of [SP_SESS_04_01] (`checkMove`,
// [SP_SESS_DEC_49]) and the moves of kept stages by the statuses of `plan` (`planMoves`, [SP_SESS_DEC_50]), but no
// attempt records, no items, and nothing of the task: the keeper's account, the task, the task's plan, its items,
// offers, the maps and the narrator stay as they were. The node's final status closes the plan and its next run
// opens it again (closeAgentPlan, openAgentPlan in agentplanstate.ts, [SP_SESS_DEC_45], [SP_SESS_DEC_48]).
// Pure: the caller (tool.ts) owns the chain and the write.

import { counted } from '../result'
import { agentPlanOf, runningAgentStage } from './agentplanstate'
import { AGENT_PLANS_KEPT, AGENT_STAGES_MAX, GOAL_MAX, MAX_NOTES, NOTE_MAX, TITLE_MAX } from './constants'
import {
  ACTION_TO, checkMove, checkStages, isRefusal, maybeText, needText, noteForm, type OpInput, type OpOutcome, planMoves, progressOfStages,
  type Refusal, refused, STAGE_ACTIONS, unknownNote,
} from './keeper'
import { nodeOf, subNode } from './measure'
import { cleanText } from './text'
import type { AgentId, AgentNode, AgentPlan, AgentStage, MeasureState, Note, SessionState, Time, ViewState } from './types'

/** [SP_SESS_02_29] A StageRef in a subagent's plan: a number is its position (1…N), a string its id. */
/** [SP_SESS_02_29] A stage of a subagent's own plan by its id or number (1…N). */
export function findAgentStage(plan: AgentPlan, ref: string | number): AgentStage | Refusal {
  const found = typeof ref === 'number' ? (Number.isInteger(ref) && ref >= 1 ? plan.stages[ref - 1] : undefined) : plan.stages.find(st => st.id === ref)
  if (found) return found
  return refused('UNKNOWN_STAGE', `no stage ${ref} in your plan`, `stages: ${plan.stages.map(st => st.id).join(', ')}`)
}

/**
 * [SP_SESS_02_29] The subagent's node: made as on «Поява субагента» ([SP_SESS_02_03]) when the call comes before
 * any other event of the agent. `measure` is the changed measurement when the node was made.
 */
function nodeFor(s: SessionState, agent: AgentId, now: Time): { node: AgentNode; measure?: MeasureState } {
  const existed = nodeOf(s.measure, agent) !== undefined
  const { node } = subNode(s, agent, 'running', now)
  return existed ? { node } : { node, measure: s.measure }
}

/** [SP_SESS_01_06] A subagent's note: the task stage and attempt of its node, never retold; the oldest note goes past MAX_NOTES. */
function addAgentNote(view: ViewState, node: AgentNode, agentStage: string | null, text: string, now: Time): Note {
  const note: Note = {
    id: `n${view.nextSeq++}`, stageId: node.stageId, attempt: node.attempt, text, by: 'agent', at: now, retold: null, retoldAt: null,
    agent: node.id, agentStage,
  }
  view.notes.push(note)
  if (view.notes.length > MAX_NOTES) view.notes.splice(0, view.notes.length - MAX_NOTES)
  return note
}

/** `; progress 50%` over the subagent's plan ([SP_SESS_02_03] «Прогрес»), or nothing when every stage is skipped. */
function progressNote(plan: AgentPlan): string {
  const p = progressOfStages(plan.stages)
  return p === null ? '' : `; progress ${p}%`
}

/** `b done`, `c running (attempt 2)`, `d planned (restarted)`. */
function stageWord(stage: AgentStage): string {
  if (stage.status === 'running') return `${stage.id} running (attempt ${stage.attempt})`
  if (stage.status === 'planned' && stage.attempt > 0) return `${stage.id} planned (restarted)`
  return `${stage.id} ${stage.status}`
}

// --- plan ---

/** [SP_SESS_02_29] `plan` of a subagent: declare or replace its own plan; `new` has no effect. */
export function opAgentPlan(input: OpInput, s: SessionState, now: Time, agent: AgentId): OpOutcome {
  const title = needText(input, 'title', TITLE_MAX)
  if (isRefusal(title)) return title
  const goal = maybeText(input, 'goal', GOAL_MAX)
  if (isRefusal(goal)) return goal
  const stages = checkStages(input, AGENT_STAGES_MAX)
  if (isRefusal(stages)) return stages
  const reason = maybeText(input, 'reason', NOTE_MAX)
  if (isRefusal(reason)) return reason
  if (stages.filter(st => st.status === 'running').length > 1) return refused('BAD_INPUT', 'at most one stage running', 'give status running to one stage at most')

  const view = s.view
  const old = agentPlanOf(view, agent)
  const running = runningAgentStage(old)
  if (running && !stages.some(st => st.id === running.id)) {
    return refused('PLAN_DROPS_RUNNING', `the new plan has no stage ${running.id}, which is running`, `keep ${running.id} in the plan, or finish it first`)
  }
  // [SP_SESS_02_29] [SP_SESS_DEC_50] The statuses of the input move kept stages by the keeper's rule.
  const moves = planMoves(stages, old?.stages ?? [])
  if (isRefusal(moves)) return moves
  const restarted = moves.filter(m => m.action === 'restart')
  if (restarted.length > 0 && reason === null) {
    return refused('REASON_REQUIRED', `restarting ${restarted.map(m => m.id).join(', ')}: give reason`, 'reason: why these stages run again')
  }
  const seededRunning = stages.find(st => st.status === 'running' && !old?.stages.some(x => x.id === st.id))
  const started = seededRunning?.id ?? moves.find(m => m.action === 'start')?.id
  const endsRunning = running !== undefined && moves.some(m => m.id === running.id && m.action !== 'start')
  if (running && started !== undefined && !endsRunning) {
    return refused('STAGE_BUSY', `${running.id} is running`, `finish ${running.id} first (give it status done), or declare ${started} without status running`)
  }
  if (old && moves.length === 0 && old.title === title && old.goal === goal && old.stages.length === stages.length
    && old.stages.every((st, i) => st.id === stages[i]!.id && st.title === stages[i]!.title && st.goal === stages[i]!.goal)) {
    return { kind: 'unchanged', why: 'the same plan and stages' }
  }
  const { node, measure } = nodeFor(s, agent, now)
  const kept: AgentStage[] = []
  const seeded: AgentStage[] = []
  const next: AgentStage[] = stages.map(st => {
    const before = old?.stages.find(x => x.id === st.id)
    if (!before) {
      // [SP_SESS_02_29] [SP_SESS_DEC_50] A new stage in the status the call gives, as the keeper's.
      const status = st.status ?? 'planned'
      const stage: AgentStage = status === 'planned'
        ? { id: st.id, title: st.title, goal: st.goal, status, attempt: 0, startedAt: null, endedAt: null, reason: null }
        : { id: st.id, title: st.title, goal: st.goal, status, attempt: 1, startedAt: now, endedAt: status === 'running' ? null : now, reason: null }
      if (status !== 'planned') seeded.push(stage)
      return stage
    }
    const stage = { ...before, title: st.title, goal: st.goal }
    kept.push(stage)
    return stage
  })
  const rev = view.nextRev++
  const draft: AgentPlan = { agent, rev, title, goal, stages: next, at: old?.at ?? now, updatedAt: now }
  const movedWords: string[] = []
  for (const m of [...moves.filter(x => x.action !== 'start'), ...moves.filter(x => x.action === 'start')]) {
    const stage = next.find(st => st.id === m.id)!
    const from = stage.status
    const failed = moveAgentStage(draft, stage, m.action, now, m.action === 'restart' ? reason : null)
    if (failed) return failed
    if (m.action !== 'restart') movedWords.push(`${stage.id} ${from} → ${stage.status}`)
  }
  if (restarted.length > 0 && reason !== null) addAgentNote(view, node, null, reason, now)
  const plan = draft
  const plans = (view.agentPlans ?? []).filter(p => p.agent !== agent)
  plans.push(plan)
  // [SP_SESS_01_06] Past AGENT_PLANS_KEPT the plan updated longest ago goes (never the one just declared).
  while (plans.length > AGENT_PLANS_KEPT) {
    let oldest = 0
    for (let i = 1; i < plans.length - 1; i++) if (plans[i]!.updatedAt < plans[oldest]!.updatedAt) oldest = i
    plans.splice(oldest, 1)
  }
  view.agentPlans = plans
  // [SP_SESS_02_29] The kept stages are named with their status (rule STRUCT-07: a bare count reads as kept definitions).
  const statuses = kept.length === 0 ? '' : ` (${kept.length} kept with their status: ${kept.map(st => `${st.id} ${st.status}`).join(', ')})`
  const words = (seeded.length === 0 ? '' : `; status from the input: ${seeded.map(st => `${st.id} ${st.status}`).join(', ')}`)
    + (movedWords.length === 0 ? '' : `; moved: ${movedWords.join(', ')}`)
    + (restarted.length === 0 ? '' : `; restarted: ${restarted.map(m => m.id).join(', ')} (attempts kept)`)
  const summary = `plan rev ${rev}: ${counted(next.length, 'stage')} of your own plan${statuses}${words}`
  return { kind: 'ok', view, measure, summary }
}

// --- stage ---

/**
 * [SP_SESS_04_06] [SP_SESS_DEC_49] One transition of a subagent's stage in place by the table of [SP_SESS_04_01]
 * without attempt records; a refusal leaves it as it was. A new attempt is attempt + 1 and keeps the reason of a
 * restart waiting.
 */
function moveAgentStage(plan: AgentPlan, stage: AgentStage, action: string, now: Time, reason: string | null): Refusal | null {
  const move = checkMove(stage.id, stage.status, action, runningAgentStage(plan), stage.attempt > 0)
  if (isRefusal(move)) return move
  if (move === 'start' || move === 'end-planned') {
    stage.attempt += 1
    stage.startedAt = now
    stage.endedAt = move === 'start' ? null : now
  } else if (move === 'end') {
    stage.endedAt = now
  } else if (move === 'return') {
    stage.attempt += 1
    stage.reason = reason
    stage.startedAt = now
    stage.endedAt = null
  } else if (move === 'restart') {
    if (stage.status === 'running') stage.endedAt = now
    stage.reason = reason
  } else {
    stage.attempt = 0
    stage.startedAt = null
    stage.endedAt = null
    stage.reason = null
  }
  stage.status = ACTION_TO[action]!
  stage.auto = null
  return null
}

/** [SP_SESS_02_29] `stage` of a subagent: change a stage of its own plan; `then` starts the next one in the same call. */
export function opAgentStage(input: OpInput, s: SessionState, now: Time, agent: AgentId): OpOutcome {
  const action = input.action as string
  if (!Object.hasOwn(ACTION_TO, action)) return refused('BAD_INPUT', `action "${action}" is unknown`, `action: ${STAGE_ACTIONS}`)
  const note = maybeText(input, 'note', NOTE_MAX)
  if (isRefusal(note)) return note
  const reason = maybeText(input, 'reason', NOTE_MAX)
  if (isRefusal(reason)) return reason
  if ((action === 'return' || action === 'restart') && reason === null) return refused('REASON_REQUIRED', `${action} needs a reason`)
  const thenRef = input.then as string | number | undefined | null
  const hasThen = thenRef !== undefined && thenRef !== null
  if (hasThen && action !== 'done' && action !== 'skip' && action !== 'fail') {
    return refused('BAD_INPUT', `then goes with done, skip or fail, not ${action}`, 'then: a stage to start after done, skip or fail')
  }

  const view = s.view
  const plan = agentPlanOf(view, agent)
  if (!plan) return refused('NO_PLAN', 'you have no plan', 'declare your own plan first: op plan')
  const stage = findAgentStage(plan, input.stage as string | number)
  if (isRefusal(stage)) return stage
  if (ACTION_TO[action] === stage.status && !(action === 'reset' && stage.attempt > 0)) {
    const skipped = [hasThen ? 'then' : '', note !== null ? 'note' : ''].filter(Boolean)
    return { kind: 'unchanged', why: `${stage.id} is already ${stage.status}${skipped.length ? `; ${skipped.join(' and ')} not applied` : ''}` }
  }
  const from = stage.status
  const failed = moveAgentStage(plan, stage, action, now, reason)
  if (failed) return failed
  // [SP_SESS_02_29] «Етап без старту»: done or fail of a planned stage ends it at once (live run L12, SP_SESS_DEC_45).
  const ended = from === 'planned' && (action === 'done' || action === 'fail')
  const words = [ended ? `${stage.id} started and ${stage.status}` : action === 'reset' ? `${stage.id} planned (reset)` : stageWord(stage)]
  const { node, measure } = nodeFor(s, agent, now)
  // [SP_SESS_02_29] A return's or restart's reason is a note of the agent before its note; a note with the same text does not repeat it.
  const reasoned = action === 'return' || action === 'restart'
  if (reasoned && reason !== null) addAgentNote(view, node, stage.id, reason, now)
  if (note !== null && !(reasoned && note === reason)) addAgentNote(view, node, stage.id, note, now)
  if (hasThen) {
    const next = findAgentStage(plan, thenRef)
    if (isRefusal(next)) return next
    const thenFailed = moveAgentStage(plan, next, 'start', now, null)
    if (thenFailed) return thenFailed
    words.push(stageWord(next))
    // [SP_SESS_02_29] [SP_SESS_DEC_45] Stages `then` passed over stay planned: the answer names them (rule STRUCT-07).
    const left = plan.stages.slice(0, plan.stages.indexOf(next)).filter(st => st.status === 'planned' && st !== stage)
    if (left.length > 0) words.push(`still planned before ${next.id}: ${left.map(st => st.id).join(', ')}`)
  }
  plan.rev = view.nextRev++
  plan.updatedAt = now
  return { kind: 'ok', view, measure, summary: `${words.join('; ')}${progressNote(plan)}` }
}

// --- note ---

/** [SP_SESS_02_29] [SP_SESS_DEC_51] `note` with `edit` or `remove`: correct or remove a note of the agent's own. */
function editAgentNote(input: OpInput, form: 'edit' | 'remove', s: SessionState, agent: AgentId): OpOutcome {
  const view = s.view
  const id = cleanText(input[form] as string)
  const own = view.notes.filter(n => n.by === 'agent' && n.agent === agent)
  const note = own.find(n => n.id === id)
  if (!note) return unknownNote(id, own)
  if (form === 'remove') {
    view.notes = view.notes.filter(n => n !== note)
    return { kind: 'ok', view, summary: `note ${id} removed` }
  }
  const hasText = input.text !== undefined && input.text !== null
  if (!hasText && input.stage === undefined) return refused('BAD_INPUT', 'give text or stage', 'note: {edit: id, text?, stage?}')
  const text = hasText ? needText(input, 'text', NOTE_MAX) : note.text
  if (isRefusal(text)) return text
  let agentStage = note.agentStage ?? null
  if (input.stage !== undefined) {
    if (input.stage === null) agentStage = null
    else {
      const plan = agentPlanOf(view, agent)
      if (!plan) return refused('UNKNOWN_STAGE', `no stage ${input.stage as string | number}: you have no plan`, 'declare your own plan first: op plan, or give stage null')
      const found = findAgentStage(plan, input.stage as string | number)
      if (isRefusal(found)) return found
      agentStage = found.id
    }
  }
  if (text === note.text && agentStage === (note.agentStage ?? null)) return { kind: 'unchanged', why: `note ${id} is already so` }
  note.text = text
  note.agentStage = agentStage
  return { kind: 'ok', view, summary: `note ${id} edited` }
}

/** [SP_SESS_02_29] `note` of a subagent: to a stage of its plan, to its running stage, or to no stage of it (`stage: null`, no plan). */
export function opAgentNote(input: OpInput, s: SessionState, now: Time, agent: AgentId): OpOutcome {
  const form = noteForm(input)
  if (isRefusal(form)) return form
  if (form !== 'text') return editAgentNote(input, form, s, agent)
  const text = needText(input, 'text', NOTE_MAX)
  if (isRefusal(text)) return text
  const view = s.view
  const plan = agentPlanOf(view, agent)
  let agentStage: string | null
  if (input.stage !== undefined && input.stage !== null) {
    if (!plan) return refused('UNKNOWN_STAGE', `no stage ${input.stage as string | number}: you have no plan`, 'declare your own plan first: op plan, or give no stage')
    const found = findAgentStage(plan, input.stage as string | number)
    if (isRefusal(found)) return found
    agentStage = found.id
  } else {
    agentStage = input.stage === null ? null : runningAgentStage(plan)?.id ?? null
  }
  const last = [...view.notes].reverse().find(n => n.by === 'agent' && n.agent === agent)
  if (last && last.text === text && (last.agentStage ?? null) === agentStage) return { kind: 'unchanged', why: 'the same as your last note' }
  const { node, measure } = nodeFor(s, agent, now)
  const note = addAgentNote(view, node, agentStage, text, now)
  // [SP_SESS_02_29] [SP_SESS_DEC_51] «your own plan»: «on your task» read as a note on the task's plan (session 4sharedFlutter).
  return { kind: 'ok', view, measure, summary: `note ${note.id} ${agentStage === null ? 'on your own plan' : `on ${agentStage} of your own plan`}` }
}
