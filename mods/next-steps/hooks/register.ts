// [PL_NEXT_P5] [SP_NEXT_02] The binding of the next-steps mod: the hooks of SP_NEXT §02 and the host port over `$`.
// Every decision lives in a pure module with tests (STRUCT-02): run.ts (PlanRun, PlanCall, Advance, Finish),
// permission.ts (Check), step.ts (ModStep), receipt.ts (StepReceipt), stops.ts (Stops, CodeModeGate).

import type { EngineInterface, Register } from 'claude-code'
import { check, checkFailed } from './permission'
import { type CallResult, receipt, receiptFailed } from './receipt'
import { errorLine, type HostPort, hookFailed, newMemory, PLAN_SPEC, planCall, type PlanEvent, planFailed } from './run'
import { caughtStep, modStep } from './step'
import { agentEnd, noteDelivery, noteRepl, noteSpawn, turnEnd } from './stops'

/** The module's memory (SP_NEXT_DEC_15): runs, judged plans, Code Mode marks, subagents' modes. */
const memory = newMemory()

/** The host port over `$`. */
function hostOf($: EngineInterface): HostPort {
  return {
    now: () => Date.now(),
    perf: () => performance.now(),
    random: n => {
      const bytes = new Uint8Array(n)
      crypto.getRandomValues(bytes)
      return bytes
    },
    toolNames: async () => new Set((await $.tool.list()).map(t => t.name)),
    check: (tool, input) => $.tool.check({ tool, input }),
    engineMode: async () => (await $.state.get({ plugin: 'engine', key: 'mode' })).value,
    rows: async agentId => {
      const r = await $.session.messages(agentId === undefined ? { last: 2 } : { agentId, last: 2 })
      return Array.isArray(r) ? r : []
    },
    root: () => $.session.root(),
    session: () => $.session.id(),
    conversation: () => $.session.messages(), // [SP_NEXT_02_12] [SP_VIS_DEC_22] the main conversation, read at the call
    debug: (label, error) => {
      $.ui.log(errorLine(label, error), { to: 'debug' })
    },
  }
}

export const register: Register = on => {
  // [SP_NEXT_02_01] the tool `plan` in every session; a refusal leaves a debug line, and with no tool no plan runs
  on('session.start', async ($, e, next) => {
    try {
      await $.tool.register(PLAN_SPEC)
    } catch (err) {
      hostOf($).debug('register', err)
    }
    return next(e)
  })

  // [SP_NEXT_02_02] PlanCall
  on('tool.run', { tool: 'mcp__next-steps__plan' }, async ($, e) => (await planCall(memory, e as unknown as PlanEvent, hostOf($))) as never).catch(
    ($, e, next) => {
      hostOf($).debug('plan', next.error)
      return planFailed(memory, e as unknown as PlanEvent) as never
    },
  )

  // [SP_NEXT_02_03] PermissionCheck
  on('tool.check', async ($, e, next) => check(memory, e, () => next(e), hostOf($))).catch(($, e, next) => {
    hostOf($).debug('check', next.error)
    return checkFailed(memory, e) ?? next(e)
  })

  // [SP_NEXT_02_04] ModStep
  on('turn.step', async function* ($, e, next) {
    return yield* modStep(memory, e, () => next(e), hostOf($))
  }).catch(async function* ($, e, next) {
    return yield* caughtStep(memory, e, () => next(e), hostOf($), next.error)
  })

  // [SP_NEXT_02_05] StepReceipt; the `.catch` passes the event on: `next(e)` is replay-safe
  on('tool.call', async ($, e, next) => (await receipt(memory, e, () => next(e) as Promise<CallResult>, hostOf($))) as never).catch(($, e, next) => {
    receiptFailed(memory, e, hostOf($), next.error)
    return next(e)
  })

  // [SP_NEXT_02_09] CodeModeGate: only a hook whose matcher spells REPL hears it (plugin-hooks 192)
  on('tool.call', { tool: 'REPL' }, async ($, e, next) => {
    noteRepl(memory, e.agentId)
    return next(e)
  }).catch(($, e, next) => {
    hookFailed(memory, e.agentId, hostOf($), 'repl', next.error)
    return next(e)
  })

  // [SP_NEXT_02_08] Stops. A failing hook's `.catch` stops the event agent's run (`failure`, a debug line) and passes
  // the event on: `next(e)` of a `.catch` is replay-safe, it settles with what the chain beneath already gave.
  on('session.append', { door: 'delivery' }, async ($, e, next) => {
    noteDelivery(memory, e)
    return next(e)
  }).catch(($, e, next) => {
    hookFailed(memory, e.agentId, hostOf($), 'delivery', next.error)
    return next(e)
  })

  on('agent.spawn', async ($, e, next) => {
    const r = await next(e)
    noteSpawn(memory, r.agentId, e.permissionMode)
    return r
  }).catch(($, e, next) => {
    // the event's agent is the one the spawn happened in: `parentAgentId`, left out for main
    hookFailed(memory, e.parentAgentId, hostOf($), 'spawn', next.error)
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    turnEnd(memory, e.agentId)
    return r
  }).catch(($, e, next) => {
    hookFailed(memory, e.agentId, hostOf($), 'turn end', next.error)
    return next(e)
  })

  on('agent.report', async ($, e, next) => {
    const r = await next(e)
    agentEnd(memory, e.agentId)
    return r
  }).catch(($, e, next) => {
    hookFailed(memory, e.agentId, hostOf($), 'report', next.error)
    return next(e)
  })
}
