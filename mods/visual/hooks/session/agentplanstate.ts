// [SP_SESS_02_29] [SP_SESS_DEC_45] A subagent's own plan as state: its lookup, its running stage and its closing at
// the node's final status. Imports only types, so measure.ts and viewdata.ts read it without the operations' module
// (agentplan.ts imports keeper.ts and measure.ts). Pure: the caller owns the chain and the write.

import type { Labels } from './labels'
import type { AgentId, AgentPlan, AgentStage, Time, ViewState } from './types'

/** [SP_SESS_02_29] The subagent's own plan, if it declared one. */
export function agentPlanOf(view: ViewState, agent: AgentId): AgentPlan | undefined {
  return view.agentPlans?.find(p => p.agent === agent)
}

/** [SP_SESS_04_06] The running stage of a subagent's plan: at most one. */
export function runningAgentStage(plan: AgentPlan | undefined): AgentStage | undefined {
  return plan?.stages.find(st => st.status === 'running')
}

/**
 * [SP_SESS_02_29] [SP_SESS_04_06] [SP_SESS_DEC_45] `close_a`: the subagent's node reached its final status — its plan
 * closes. The running stage ends by the node's status (`stopped`: skipped, with the reason `stopped`), each planned
 * stage is skipped with the reason `notMarked`, in the page's language at this moment; done, skipped and failed stay.
 * Each stage it changed keeps its status before in `auto` ([SP_SESS_DEC_48]), which openAgentPlan gives back.
 * True when a stage changed (then `rev` and `updatedAt` are new).
 */
export function closeAgentPlan(view: ViewState, agent: AgentId, final: 'done' | 'failed' | 'stopped', words: Labels['closed'], now: Time): boolean {
  const plan = agentPlanOf(view, agent)
  if (!plan) return false
  let changed = false
  for (const stage of plan.stages) {
    if (stage.status === 'running') {
      stage.status = final === 'done' ? 'done' : final === 'failed' ? 'failed' : 'skipped'
      stage.endedAt = now
      if (final === 'stopped') stage.reason = words.stopped
      stage.auto = 'running'
      changed = true
    } else if (stage.status === 'planned') {
      stage.status = 'skipped'
      stage.attempt += 1
      stage.startedAt = now
      stage.endedAt = now
      stage.reason = words.notMarked
      stage.auto = 'planned'
      changed = true
    }
  }
  if (!changed) return false
  plan.rev = view.nextRev++
  plan.updatedAt = now
  return true
}

/**
 * [SP_SESS_02_29] [SP_SESS_04_06] [SP_SESS_DEC_48] `open_a`: the subagent's node runs again after a final status (a
 * background agent woken by its background task, or a resume) — the stages the mod closed (`auto`) get back their
 * status: the one closed while running runs again in the same attempt, unless another stage runs by now (then it
 * is planned, the invariant of one running stage); one closed while planned is planned again with its attempt
 * taken back. Stages the agent marked itself stay. True when a stage changed (then `rev` and `updatedAt` are new).
 */
export function openAgentPlan(view: ViewState, agent: AgentId, now: Time): boolean {
  const plan = agentPlanOf(view, agent)
  if (!plan) return false
  let changed = false
  for (const stage of plan.stages) {
    const auto = stage.auto ?? null
    if (auto === null) continue
    if (auto === 'running' && !plan.stages.some(st => st !== stage && st.status === 'running')) {
      // The same attempt runs again; only the reason close_a set (`stopped`) goes.
      if (stage.status === 'skipped') stage.reason = null
      stage.status = 'running'
      stage.endedAt = null
    } else {
      // Planned again, as before its start (another stage runs by now: the invariant of one running stage).
      stage.status = 'planned'
      stage.attempt = Math.max(0, stage.attempt - 1)
      stage.startedAt = null
      stage.endedAt = null
      stage.reason = null
    }
    stage.auto = null
    changed = true
  }
  if (!changed) return false
  plan.rev = view.nextRev++
  plan.updatedAt = now
  return true
}
