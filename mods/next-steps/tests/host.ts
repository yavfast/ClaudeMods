// [PL_NEXT_P5] A fake host for the hook modules' tests: the port HostPort, and a driver that plays the host's order of
// events for a plan (SP_NEXT_02): the plan's `tool.check` and `tool.run`, then for each step `turn.step`, the step's
// `tool.check` and its `tool.call`, until a step goes to the model.

import type { TurnStepChunk, TurnStepResult } from 'claude-code'
import type { JsonObject } from '../hooks/calls'
import { check, type CheckVerdict } from '../hooks/permission'
import { type CallResult, receipt } from '../hooks/receipt'
import { type HostPort, type Memory, newMemory, type PlanAnswer, planCall } from '../hooks/run'
import { modStep, type StepEvent } from '../hooks/step'
import type { AskRow } from '../hooks/skillask'
import { SKILL_NAME, STOP_REASONS, TOOL_FULL_NAME } from '../hooks/texts'
import { bashOk, readOk } from './steps'

export class FakeHost implements HostPort {
  t = 1_000
  names = new Set(['Bash', 'Read', 'Write', 'Edit', 'TaskCreate', 'Agent', 'AskUserQuestion', TOOL_FULL_NAME])
  mode: unknown = 'acceptEdits'
  /** The preflight's verdict on a call (`$.tool.check`); a throw stands for its failure. */
  preflight: (tool: string, input: JsonObject) => unknown = () => ({ decision: 'allow' })
  lastRows: unknown[] = []
  debugs: string[] = []
  private seed = 7
  /** The monotonic clock of the slice, apart from the wall clock `t`. */
  p = 0
  readonly now = (): number => this.t
  readonly perf = (): number => this.p
  readonly random = (n: number): Uint8Array => {
    const b = new Uint8Array(n)
    for (let i = 0; i < n; i++) b[i] = (this.seed = (this.seed * 1103515245 + 12345) >>> 0) >>> 24
    return b
  }
  readonly toolNames = async (): Promise<ReadonlySet<string>> => this.names
  readonly check = async (tool: string, input: JsonObject): Promise<unknown> => this.preflight(tool, input)
  readonly engineMode = async (): Promise<unknown> => this.mode
  readonly rows = async (): Promise<readonly unknown[]> => this.lastRows
  readonly root = async (): Promise<string> => '/proj'
  sessionId = 'sess-1'
  /** The main conversation SkillAsk reads (SP_NEXT_02_12), or the failure of its read; by default a session that
   *  opened the skill, so the answers of the other tests carry no request. */
  talk: readonly AskRow[] | Error = [{ role: 'assistant', toolUses: [{ tool: 'Skill', input: { skill: SKILL_NAME } }] }]
  readonly session = async (): Promise<string> => this.sessionId
  readonly conversation = async (): Promise<readonly AskRow[]> => {
    if (this.talk instanceof Error) throw this.talk
    return this.talk
  }
  readonly debug = (label: string): void => {
    this.debugs.push(label)
  }
}

/** The reason text of a stop kind. */
export const reason = (k: Parameters<typeof STOP_REASONS.get>[0]): string => STOP_REASONS.get(k) as string

export const MODEL_RESULT: TurnStepResult = { turnId: 't', index: 99, answer: 'model', toolUses: [], stopReason: 'end_turn', usage: null }

/** One `turn.step` through ModStep: the chunks it gave, its result, and whether the step went to the model. */
export async function step(memory: Memory, host: FakeHost, e: StepEvent): Promise<{ chunks: TurnStepChunk[]; result: TurnStepResult; model: boolean }> {
  let model = false
  const next = async function* (): AsyncGenerator<TurnStepChunk, TurnStepResult, unknown> {
    model = true
    return MODEL_RESULT
  }
  const chunks: TurnStepChunk[] = []
  const g = modStep(memory, e, next, host)
  let r = await g.next()
  while (r.done !== true) {
    chunks.push(r.value)
    r = await g.next()
  }
  return { chunks, result: r.value, model }
}

/** The step's id, tool and input from its chunks. */
export function callOf(chunks: readonly TurnStepChunk[]): { id: string; tool: string; input: JsonObject } {
  let id = ''
  let tool = ''
  let input: JsonObject = {}
  for (const c of chunks) {
    if (c.kind === 'tool') {
      id = c.id
      tool = c.name
    }
    if (c.kind === 'input') input = JSON.parse(c.json) as JsonObject
  }
  return { id, tool, input }
}

/** A tool result without an error, by tool: Bash `out:<command>`, Read the file `f:<path>`, else `ok`. */
export function okResult(tool: string, input: JsonObject): CallResult {
  if (tool === 'Bash') return bashOk(`out:${String(input.command)}`) as CallResult
  if (tool === 'Read') return readOk(String(input.file_path), `f:${String(input.file_path)}`) as CallResult
  return { text: 'ok', result: { ok: true } }
}

/** The host's refusal of a step, as `tool.call` gets it (probe P7). */
export const refused = (reason: string): CallResult => ({ isError: true, text: reason, result: `Error: ${reason}` })

export interface DriveOpts {
  readonly agentId?: string
  /** The core's verdict on the `plan` call (default `ask`). */
  readonly planVerdict?: CheckVerdict
  /** The core's verdict on each step (default `allow`). */
  readonly core?: (tool: string, input: JsonObject) => CheckVerdict
  /** What the step's `tool.call` chain beneath returns, given the verdict the mod returned (default: a refusal for
   *  `deny`, else `okResult`). */
  readonly respond?: (tool: string, input: JsonObject, verdict: string) => CallResult
  /** Runs before each `turn.step` after the first (deliveries, time). */
  readonly before?: (n: number) => void
}

export interface StepTrace {
  readonly id: string
  readonly tool: string
  readonly input: JsonObject
  readonly chunks: readonly TurnStepChunk[]
  readonly verdict: CheckVerdict
  readonly result: CallResult
}

export interface Trace {
  readonly planCheck: CheckVerdict
  readonly plan: PlanAnswer | null
  readonly steps: StepTrace[]
  /** The step went to the model at the end. */
  model: boolean
}

let plans = 0

/** Plays one plan: its check and call, then steps until one goes to the model (at most 60). */
export async function drive(memory: Memory, host: FakeHost, script: string, opts: DriveOpts = {}): Promise<Trace> {
  const agentId = opts.agentId
  const planId = `toolu_plan${++plans}`
  const planCheck = await check(memory, { tool: TOOL_FULL_NAME, tool_use_id: planId, agentId }, async () => opts.planVerdict ?? { decision: 'ask' }, host)
  const trace: Trace = { planCheck, plan: null, steps: [], model: false }
  if (planCheck.decision === 'deny') return trace
  ;(trace as { plan: PlanAnswer | null }).plan = await planCall(memory, { tool_use_id: planId, agentId, script }, host)
  for (let n = 0; n < 60; n++) {
    if (n > 0) opts.before?.(n)
    const s = await step(memory, host, { turnId: 't', index: n, agentId })
    if (s.model) {
      trace.model = true
      return trace
    }
    const { id, tool, input } = callOf(s.chunks)
    const verdict = await check(memory, { tool, tool_use_id: id, agentId }, async () => opts.core?.(tool, input) ?? { decision: 'allow' }, host)
    const respond = opts.respond ?? ((t: string, i: JsonObject, v: string) => (v === 'deny' ? refused('Permission denied') : okResult(t, i)))
    const result = await receipt(memory, { tool_use_id: id, agentId }, async () => respond(tool, input, verdict.decision), host)
    trace.steps.push({ id, tool, input, chunks: s.chunks, verdict, result })
  }
  return trace
}

export const memoryOf = newMemory

/** The text the model reads at the end: the context of the last step, or its deny. */
export function endText(t: Trace): string | undefined {
  const last = t.steps[t.steps.length - 1]
  if (last === undefined) return undefined
  return last.result.deny ?? last.result.context?.[last.result.context.length - 1]
}
