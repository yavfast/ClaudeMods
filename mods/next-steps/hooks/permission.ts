// [PL_NEXT_P5] [SP_NEXT_02_03] [SP_NEXT_DEC_18] PermissionCheck: the mod's `tool.check` for the plan and its steps,
// by the mode of the agent. Outside the auto mode the plan itself is allowed and each step keeps the core's verdict;
// in the auto mode the classifier judges the plan, and a step of a judged plan gets the mod's allow only on a bare ask
// of the mode (no rule, setting, hook, plugin or ceiling; not a tool that requires the person). The verdict the mod
// returns on a step is kept in `current.verdict`: the receipt judges a refusal by it (SP_NEXT_02_05).

import { agentOf, MAIN, type HostPort, type Memory, runOfStep, sweepStale } from './run'
import { CHECK_FAILED, PERSON_TOOLS, PLAN_ALLOW, STEP_ALLOW, TOOL_FULL_NAME } from './texts'

/** The fields of the `tool.check` event the mod reads. */
export interface CheckEvent {
  readonly tool: string
  readonly tool_use_id?: string
  readonly agentId?: string
}

/** The verdict of the permission chain (the host's ToolCheckResult). */
export interface CheckVerdict {
  readonly decision: 'allow' | 'ask' | 'deny'
  readonly reason?: string
  readonly rule?: string
  readonly hook?: string
  readonly setting?: string
  readonly plugin?: string
  readonly ceiling?: 'allow' | 'ask' | 'deny'
}

/** The agent's permission mode, read at each check: a subagent's `permissionMode` from its `agent.spawn` when it gave
 *  one, else the session's mode; a value that is no string, or a failed read, is an unknown mode (null). */
export async function modeOf(memory: Memory, agent: string, host: HostPort): Promise<string | null> {
  if (agent !== MAIN) {
    const own = memory.agentModes.get(agent)
    if (own !== undefined) return own
  }
  try {
    const v = await host.engineMode()
    return typeof v === 'string' ? v : null
  } catch (err) {
    host.debug('mode', err)
    return null
  }
}

/** Bare: an ask of the mode alone (SP_NEXT_DEC_18). */
export function bare(tool: string, v: CheckVerdict): boolean {
  return (
    v.decision === 'ask' &&
    v.rule === undefined &&
    v.setting === undefined &&
    v.hook === undefined &&
    v.plugin === undefined &&
    v.ceiling === undefined &&
    !PERSON_TOOLS.has(tool)
  )
}

const allow = (reason: string): CheckVerdict => ({ decision: 'allow', reason })

/** Check (SP_NEXT_02_03). `next` runs the chain beneath; any other call passes unchanged. */
export async function check(memory: Memory, e: CheckEvent, next: () => Promise<CheckVerdict>, host: HostPort): Promise<CheckVerdict> {
  sweepStale(memory, host)
  if (e.tool === TOOL_FULL_NAME) {
    const v = await next()
    const mode = await modeOf(memory, agentOf(e.agentId), host)
    if (mode === 'auto') {
      // the classifier judges the whole script; an allow by a rule is no judgement
      if (v.decision === 'ask' && e.tool_use_id !== undefined) memory.judgedPlans.add(e.tool_use_id)
      return v
    }
    if (mode === null) return v
    return v.decision === 'ask' ? allow(PLAN_ALLOW) : v
  }
  const run = e.tool_use_id === undefined ? undefined : runOfStep(memory, e.tool_use_id)
  if (run === undefined) return next()
  let v = await next()
  if (run.judged && bare(e.tool, v) && (await modeOf(memory, run.agent, host)) === 'auto') v = allow(STEP_ALLOW)
  if (run.current !== null && run.current.id === e.tool_use_id) run.current.verdict = v.decision
  return v
}

/** What the `.catch` of the check answers: `deny` on a plan or a step (the step's verdict becomes `deny`); null for
 *  any other call, which the binding passes on (`next(e)`, replay-safe). */
export function checkFailed(memory: Memory, e: CheckEvent): CheckVerdict | null {
  if (e.tool === TOOL_FULL_NAME) return { decision: 'deny', reason: CHECK_FAILED }
  const run = e.tool_use_id === undefined ? undefined : runOfStep(memory, e.tool_use_id)
  if (run === undefined) return null
  if (run.current !== null && run.current.id === e.tool_use_id) run.current.verdict = 'deny'
  return { decision: 'deny', reason: CHECK_FAILED }
}
