// [PL_NEXT_P5] [SP_NEXT_02_04] ModStep: the next call of the script goes out as a step of the turn with no API request
// (a `turn.step` hook that never calls `next`, plugin-hooks 191): a text block STEP_MARK, the tool block and its
// input, a stop with no usage. A step whose receipt never reached the mod's `tool.call` takes its result from the
// agent's rows; a missing or failed row stops the plan (`lost`). A failure inside the hook stops the plan
// (`failure`) and lets the step go to the model when the hook gave nothing yet.

import type { TurnStepChunk, TurnStepResult } from 'claude-code'
import { agentOf, alive, type HostPort, hookFailed, type Memory, type PlanRun, settleAndAdvance, stopBare, stopped, sweepStale } from './run'
import { PLAN_TOTAL_MS, stepMark } from './texts'

/** The fields of the `turn.step` event the mod reads. */
export interface StepEvent {
  readonly turnId: string
  readonly index: number
  readonly agentId?: string
}

type Next = () => AsyncGenerator<TurnStepChunk, TurnStepResult, unknown>

const ID_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'

/** The id of a step's `tool_use`: `toolu_01` and 22 characters of `[A-Za-z0-9]` from a cryptographic source; bytes of
 *  248 and more are skipped, so each character is uniform. */
export function newToolUseId(random: (n: number) => Uint8Array): string {
  let s = 'toolu_01'
  while (s.length < 30) for (const b of random(32)) if (b < 248 && s.length < 30) s += ID_CHARS[b % 62]
  return s
}

/** The key of a step for the `.catch` of `turn.step`. */
export const stepKey = (e: StepEvent): string => `${agentOf(e.agentId)}:${e.turnId}:${e.index}`

/** The item of the step's result in the agent's last rows: `{ tool_use_id, text, isError, result }` (probe P11). */
function resultInRows(rows: readonly unknown[], id: string): { readonly text?: unknown; readonly isError?: unknown; readonly result?: unknown } | null {
  for (let i = rows.length - 1; i >= 0; i--) {
    const results = (rows[i] as { toolResults?: unknown } | null)?.toolResults
    if (!Array.isArray(results)) continue
    for (const item of results) if (item !== null && typeof item === 'object' && (item as { tool_use_id?: unknown }).tool_use_id === id) return item as object
  }
  return null
}

/** What the step does: give the next call, or let the model have the step. */
type Decision = { readonly give: true; readonly run: PlanRun } | { readonly give: false }

/** The decision of ModStep, every state change included; the chunks follow from it. */
async function decide(memory: Memory, e: StepEvent, host: HostPort): Promise<Decision> {
  sweepStale(memory, host)
  const run = memory.runs.get(agentOf(e.agentId))
  if (run === undefined) return { give: false }
  if (run.state === 'stepping') {
    const c = run.current
    if (c === null || c.id === null) throw new Error('next-steps: a stepping run with no current step')
    const item = resultInRows(await host.rows(e.agentId), c.id)
    if (!alive(memory, run)) return { give: false }
    if (item === null || item.isError === true) {
      host.debug('step receipt', new Error(item === null ? "the step's result is not in the agent's rows (lost)" : "the step's result row is an error (lost)"))
      stopped(memory, run, stopBare('lost'))
      return { give: false }
    }
    // a receipt read from the rows: its end has no place to go (SP_NEXT_02_07); `gone` also lets the model step
    const out = await settleAndAdvance(memory, run, item, host)
    if (out.kind !== 'waiting') return { give: false }
  }
  if (run.stop !== null) {
    stopped(memory, run, run.stop)
    return { give: false }
  }
  if (host.now() - run.startedAt > PLAN_TOTAL_MS) {
    stopped(memory, run, stopBare('limit-total'))
    return { give: false }
  }
  return { give: true, run }
}

/** ModStep (SP_NEXT_02_04). */
export async function* modStep(memory: Memory, e: StepEvent, next: Next, host: HostPort): AsyncGenerator<TurnStepChunk, TurnStepResult, unknown> {
  let d: Decision
  try {
    d = await decide(memory, e, host)
  } catch (err) {
    stepFailed(memory, e, host, err)
    return yield* next()
  }
  if (!d.give) return yield* next()
  const run = d.run
  // another event may have removed the run between decide's return and here (CONC-03)
  if (!alive(memory, run)) return yield* next()
  const c = run.queue.shift()
  if (c === undefined) {
    stepFailed(memory, e, host, new Error('next-steps: a waiting run with an empty queue'))
    return yield* next()
  }
  c.id = newToolUseId(host.random)
  run.current = c
  run.stepIds.add(c.id)
  run.calls += 1
  run.state = 'stepping'
  run.movedAt = host.now()
  const mark = stepMark(c.no)
  memory.lastYield.set(run.agent, stepKey(e))
  yield { kind: 'text', index: 0, text: mark }
  yield { kind: 'tool', index: 1, id: c.id, name: c.tool }
  yield { kind: 'input', index: 1, json: JSON.stringify(c.input) }
  yield { kind: 'stop', stopReason: 'tool_use', usage: null }
  return { turnId: e.turnId, index: e.index, answer: mark, toolUses: [{ name: c.tool, input: c.input }], stopReason: 'tool_use', usage: null }
}

/** A failure inside ModStep: the agent's run goes (`failure`) with a debug line. */
export function stepFailed(memory: Memory, e: StepEvent, host: HostPort, err: unknown): void {
  hookFailed(memory, e.agentId, host, 'step', err)
}

/** The `.catch` of `turn.step` (the hook threw past ModStep's own guard, misreturned or overran): the run goes, and
 *  the step goes to the model only when the mod gave no chunk of it. */
export function stepCaught(memory: Memory, e: StepEvent, host: HostPort, err: unknown): boolean {
  stepFailed(memory, e, host, err)
  return memory.lastYield.get(agentOf(e.agentId)) !== stepKey(e)
}
