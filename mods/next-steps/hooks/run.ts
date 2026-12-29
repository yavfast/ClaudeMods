// [PL_NEXT_P5] [SP_NEXT_01_04] [SP_NEXT_02_02] [SP_NEXT_02_06] The run of a plan: PlanRun and its registry in the
// module's memory, PlanCall (the tool `plan`), the host's part of Advance (the slice outcome, PLAN_TOTAL_MS,
// `nested`, NO_TOOL, the preflight), SettleAndAdvance (SP_NEXT_02_05) and Finish with its StopReason.
//
// Pure behind HostPort: register.ts binds the port to `$` (STRUCT-02). Nothing here writes to disk (SP_NEXT_DEC_15):
// the port has no write.

import type { TurnStepChunk, TurnStepResult } from 'claude-code'
import { callGlobals, enqueueStep, type JsonObject, StepCall } from './calls'
import { advance, type InterpreterState, settle, start, unawaited } from './interp'
import { checkScript } from './parser'
import { type PlanEnd, type ReturnInput, returnText, type StopReason, unawaitedLines } from './returntext'
import { settledValue, type StepResult } from './settle'
import { type AskRow, newSkillAsk, skillAsk, type SkillAskMemory } from './skillask'
import {
  ACCEPTED,
  type CallRef,
  MAX_LOG_LINES,
  noTool,
  PLAN_BUSY,
  PLAN_CODE_MODE,
  PLAN_FAILED,
  PLAN_SCHEMA,
  PLAN_TOTAL_MS,
  refusedCheck,
  STALE_RUN_MS,
  type StopKind,
  type StopPlace,
  TOOL_DESCRIPTION,
  TOOL_FULL_NAME,
  TOOL_NAME,
} from './texts'

// ---------------------------------------------------------------------------------------------------------------
// The host port and the module's memory
// ---------------------------------------------------------------------------------------------------------------

/** What the mod reads from the host; register.ts binds it to `$`. */
export interface HostPort {
  /** The wall clock in ms: `startedAt`, `movedAt`, STALE_RUN_MS and PLAN_TOTAL_MS. */
  readonly now: () => number
  /** A monotonic clock in ms (`performance.now()`): the interpreter's slice (SLICE_MS), which a wall clock's jump
   *  must not end early or stretch. */
  readonly perf: () => number
  /** `n` bytes of a cryptographic source (the ids of the steps). */
  readonly random: (n: number) => Uint8Array
  /** The names of the session's tools (`$.tool.list()`). */
  readonly toolNames: () => Promise<ReadonlySet<string>>
  /** The permission chain's verdict on a call, running nothing (`$.tool.check`). */
  readonly check: (tool: string, input: JsonObject) => Promise<unknown>
  /** The session's permission mode: the value of the engine's state `mode`. */
  readonly engineMode: () => Promise<unknown>
  /** The last two rows of the agent's conversation (`$.session.messages({ agentId, last: 2 })`). */
  readonly rows: (agentId: string | undefined) => Promise<readonly unknown[]>
  /** The session's project root (`$.session.root()`, STRUCT-03): where the relative paths of `file` start. */
  readonly root: () => Promise<string>
  /** The session's id (`$.session.id()`): SkillAsk's mark of a session (SP_NEXT_02_12). */
  readonly session: () => Promise<string>
  /** The rows of the main conversation (`$.session.messages()`): where SkillAsk looks for an opening of the skill. */
  readonly conversation: () => Promise<readonly AskRow[]>
  /** One debug line of a swallowed failure: a label and the error, never content (ERR-01). */
  readonly debug: (label: string, error: unknown) => void
}

/** The module's memory (SP_NEXT_DEC_15): it is gone with a reload of the module. */
export interface Memory {
  /** One PlanRun per agent (`main` or the subagent's `agentId`). */
  readonly runs: Map<string, PlanRun>
  /** The `tool_use` ids of `plan` calls the auto mode classifier judged (SP_NEXT_02_03); the main turn's end clears it. */
  readonly judgedPlans: Set<string>
  /** The agents that called REPL (SP_NEXT_02_09). */
  readonly codeModeAgents: Set<string>
  /** A subagent's permission mode from its `agent.spawn` (SP_NEXT_02_03). */
  readonly agentModes: Map<string, string>
  /** Per agent, the step that last gave a chunk: its key `<agent>:<turnId>:<index>`, its chunks, how many of them
   *  the mod yielded and its result. The `.catch` of `turn.step` reads it (SP_NEXT_02_04); agents that step at the same
   *  time do not share it. */
  readonly lastYield: Map<string, GivenStep>
  /** The sessions whose first plan was checked for the skill (SP_NEXT_02_12). */
  readonly skillAsk: SkillAskMemory
}

/** A step the mod gave (SP_NEXT_02_04). */
export interface GivenStep {
  readonly key: string
  readonly chunks: readonly TurnStepChunk[]
  taken: number
  readonly result: TurnStepResult
}

export const MAIN = 'main'

export const newMemory = (): Memory => ({ runs: new Map(), judgedPlans: new Set(), codeModeAgents: new Set(), agentModes: new Map(), lastYield: new Map(), skillAsk: newSkillAsk() })

/** The agent of an event: the subagent's `agentId`, or `main`. */
export const agentOf = (agentId: string | undefined): string => agentId ?? MAIN

/** The tool's registration (SP_NEXT_02_01): `isReadOnly` and `isConcurrencySafe` are not set (the host type takes
 *  only `true` for them). */
export const PLAN_SPEC = {
  name: TOOL_NAME,
  description: TOOL_DESCRIPTION,
  inputSchema: PLAN_SCHEMA,
  isDeferred: false,
  runsCode: true,
} as const

// ---------------------------------------------------------------------------------------------------------------
// PlanRun (SP_NEXT_01_04)
// ---------------------------------------------------------------------------------------------------------------

export class PlanRun {
  state: 'waiting' | 'stepping' = 'waiting'
  movedAt: number
  calls = 0
  readonly queue: StepCall[] = []
  current: StepCall | null = null
  readonly stepIds = new Set<string>()
  /** Only `person` with no place (SP_NEXT_02_08). */
  stop: StopReason | null = null
  readonly logs: string[] = []
  logsDropped = 0
  unawaited: readonly string[] = []
  /** Set right after construction by `startRun`. */
  interp!: InterpreterState
  /** The last call that got its outcome: the place `after` of a slice limit. */
  lastSettled: StepCall | null = null
  /** The call the port refused at MAX_CALLS: the place `before` of `limit-calls`. */
  capped: StepCall | null = null
  constructor(
    readonly agent: string,
    /** The `tool_use` id of the `plan` call that made the run. */
    readonly planId: string,
    readonly judged: boolean,
    readonly startedAt: number,
  ) {
    this.movedAt = startedAt
  }
}

/** A stop tied to a call. */
export const stopAt = (kind: StopKind, place: StopPlace, c: StepCall, reason: string | null = null): StopReason => ({
  kind,
  place,
  no: c.no,
  tool: c.tool,
  reason,
})

/** A stop with no call to tie it to. */
export const stopBare = (kind: StopKind): StopReason => ({ kind, place: null, no: null, tool: null, reason: null })

/** The run of the step `id`, if a plan gave it. */
export function runOfStep(memory: Memory, id: string): PlanRun | undefined {
  for (const run of memory.runs.values()) if (run.stepIds.has(id)) return run
  return undefined
}

/** The run whose current call is the step `id`. */
export function runOfCurrent(memory: Memory, id: string): PlanRun | undefined {
  for (const run of memory.runs.values()) if (run.current !== null && run.current.id === id) return run
  return undefined
}

/** Finish (SP_NEXT_02_06): the run leaves the registry in the same event, and the text of its end is assembled.
 *  Only the registered run itself is removed, so a run that already left is never mistaken for a newer one. */
export function finish(memory: Memory, run: PlanRun, end: PlanEnd): ReturnInput {
  if (memory.runs.get(run.agent) === run) memory.runs.delete(run.agent)
  run.queue.length = 0
  const u = unawaited(run.interp)
  run.unawaited = unawaitedLines(
    u.calls.map(c => ({ no: c.no, tool: (c.handle as StepCall).tool, error: c.error })),
    u.tasks,
  )
  return { end, calls: run.calls, unawaited: run.unawaited, logs: run.logs, logsDropped: run.logsDropped }
}

/** Finish with a stop. */
export const stopped = (memory: Memory, run: PlanRun, stop: StopReason): ReturnInput => finish(memory, run, { kind: 'stopped', stop })

/** The run is still the agent's registered run: a hook checks it after each await, since another event may have
 *  removed it meanwhile (CONC-03, SP_NEXT_02_08). */
export const alive = (memory: Memory, run: PlanRun): boolean => memory.runs.get(run.agent) === run

/** [SP_NEXT_02_08] Removes the waiting runs that did not move for longer than STALE_RUN_MS (`lost`, no text, a debug
 *  line). A stepping run waits for its receipt, its next step or its agent's turn end: a step may run longer (`Agent`,
 *  a permission dialog), and PLAN_TOTAL_MS stops it with a text at its next step. */
export function sweepStale(memory: Memory, host: Pick<HostPort, 'now' | 'debug'>): void {
  const now = host.now()
  for (const run of [...memory.runs.values()]) {
    if (run.state !== 'waiting' || now - run.movedAt <= STALE_RUN_MS) continue
    host.debug('plan', new Error(`the plan of ${run.agent} did not move for longer than STALE_RUN_MS (lost)`))
    stopped(memory, run, stopBare('lost'))
  }
}

/** A debug line's text: the label and what failed, never content (ERR-01): an Error's name and message, the host's
 *  HookFailure of a `.catch` (`next.error`: plain data `{ kind, message? }`) by its kind and message, else the type. */
export function errorLine(label: string, error: unknown): string {
  let what: string = typeof error
  if (error instanceof Error) what = `${error.name}: ${error.message}`
  else if (error !== null && typeof error === 'object' && typeof (error as { kind?: unknown }).kind === 'string') {
    const f = error as { kind: string; message?: unknown }
    what = typeof f.message === 'string' ? `${f.kind}: ${f.message}` : f.kind
  }
  return `next-steps: ${label} failed: ${what}`
}

/** [SP_NEXT_02_08] A failure of a mod's hook: a debug line, and the event agent's run goes (`failure`, no text). */
export function hookFailed(memory: Memory, agentId: string | undefined, host: Pick<HostPort, 'debug'>, label: string, err: unknown): void {
  host.debug(label, err)
  const run = memory.runs.get(agentOf(agentId))
  if (run !== undefined) stopped(memory, run, stopBare('failure'))
}

// ---------------------------------------------------------------------------------------------------------------
// The interpreter's ports
// ---------------------------------------------------------------------------------------------------------------

/** Starts the interpreter of a run: its calls go to the run's queue (the cap counts the steps given and the calls
 *  queued), its log lines to the run's first MAX_LOG_LINES, its globals add `tools`, `$` and `file`. */
function startRun(run: PlanRun, program: Parameters<typeof start>[0], host: HostPort, root: string): void {
  run.interp = start(program, {
    now: host.perf,
    enqueue: request => {
      const r = enqueueStep(run.queue, run.calls, request)
      if (!r.ok && request instanceof StepCall) {
        request.no = r.no
        run.capped = request
      }
      return r
    },
    log: line => {
      if (run.logs.length < MAX_LOG_LINES) run.logs.push(line)
      else run.logsDropped++
    },
    globals: callGlobals({ root }),
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Advance: the host's part (SP_NEXT_02_06)
// ---------------------------------------------------------------------------------------------------------------

/** What Advance leaves: the run waits for its next step, it ended and its text is ready, or another event removed it
 *  while Advance awaited the host (`gone`: its end has no text here). */
export type RunOutcome = { readonly kind: 'waiting' } | { readonly kind: 'done'; readonly input: ReturnInput } | { readonly kind: 'gone' }

const GONE: RunOutcome = { kind: 'gone' }

const done = (input: ReturnInput): RunOutcome => ({ kind: 'done', input })

/** Runs the script to its next call or its end, then checks the head of the queue: the total time, a nested plan,
 *  a name the session does not have, the preflight's deny. */
export async function advanceRun(memory: Memory, run: PlanRun, host: HostPort): Promise<RunOutcome> {
  const r = advance(run.interp)
  if (r.kind === 'limit-slice') {
    const last = run.lastSettled
    return done(stopped(memory, run, last === null ? stopBare('limit-slice') : stopAt('limit-slice', 'after', last)))
  }
  if (r.kind === 'limit-calls') {
    const c = run.capped
    if (c === null) throw new Error('next-steps: limit-calls without the refused call')
    return done(stopped(memory, run, stopAt('limit-calls', 'before', c)))
  }
  if (r.kind === 'threw') {
    const dropped: CallRef[] = r.dropped.map(h => ({ no: (h as StepCall).no, tool: (h as StepCall).tool }))
    return done(finish(memory, run, { kind: 'threw', value: r.value, line: r.line, dropped }))
  }
  if (r.kind === 'ended') return done(finish(memory, run, { kind: 'ended', value: r.value }))
  const c = run.queue[0]
  if (c === undefined) throw new Error('next-steps: the script waits with no call queued')
  if (host.now() - run.startedAt > PLAN_TOTAL_MS) return done(stopped(memory, run, stopAt('limit-total', 'before', c)))
  if (c.tool === TOOL_FULL_NAME) return done(stopped(memory, run, stopAt('nested', 'before', c)))
  const names = await toolNames(host)
  if (!alive(memory, run)) return GONE
  if (names !== null && !names.has(c.tool)) return done(stopped(memory, run, stopAt('refused', 'before', c, noTool(c.tool))))
  const v = await preflight(host, c)
  if (!alive(memory, run)) return GONE
  if (v !== null && v.decision === 'deny') return done(stopped(memory, run, stopAt('refused', 'before', c, refusedCheck(v.reason))))
  run.state = 'waiting'
  return { kind: 'waiting' }
}

/** The session's tool names; a failed read checks nothing (the host refuses a missing name at the step, `lost`). */
async function toolNames(host: HostPort): Promise<ReadonlySet<string> | null> {
  try {
    return await host.toolNames()
  } catch (err) {
    host.debug('tool list', err)
    return null
  }
}

/** Preflight: `$.tool.check` with the call's tool and input. A failure or an answer of unknown shape reads as `ask`
 *  (null here): the step goes and the host decides at the call (SP_NEXT_DEC_07). */
async function preflight(host: HostPort, c: StepCall): Promise<{ readonly decision: string; readonly reason?: string } | null> {
  let v: unknown
  try {
    v = await host.check(c.tool, c.input)
  } catch (err) {
    host.debug('preflight', err)
    return null
  }
  if (v === null || typeof v !== 'object') return null
  const decision = (v as { decision?: unknown }).decision
  const reason = (v as { reason?: unknown }).reason
  if (decision !== 'allow' && decision !== 'ask' && decision !== 'deny') return null
  return typeof reason === 'string' ? { decision, reason } : { decision }
}

/** [SP_NEXT_02_05] SettleAndAdvance: the current call gets the outcome of its step, then Advance. */
export async function settleAndAdvance(memory: Memory, run: PlanRun, r: StepResult, host: HostPort): Promise<RunOutcome> {
  const c = run.current
  if (c === null) throw new Error('next-steps: a receipt with no current call')
  run.current = null
  run.movedAt = host.now()
  run.lastSettled = c
  settle(run.interp, c, settledValue(c, r))
  return advanceRun(memory, run, host)
}

// ---------------------------------------------------------------------------------------------------------------
// PlanCall (SP_NEXT_02_02)
// ---------------------------------------------------------------------------------------------------------------

/** The event of the tool `plan` at `tool.run`: its input fields stand on the event. */
export interface PlanEvent {
  readonly tool_use_id: string
  readonly agentId?: string
  readonly script?: unknown
}

/** The tool's answer: ACCEPTED or the text of a plan that ended before its first step, with SkillAsk's line in its
 *  `context` (SP_NEXT_02_12), or a refusal the model reads as an error. */
export type PlanAnswer = { readonly result: string; readonly context?: readonly string[] } | { readonly deny: string }

/** Takes a script and runs it to its first call. The slot of the agent is taken with no await between its check and
 *  its write (CONC-03). */
export async function planCall(memory: Memory, e: PlanEvent, host: HostPort): Promise<PlanAnswer> {
  const agent = agentOf(e.agentId)
  sweepStale(memory, host)
  if (memory.codeModeAgents.has(agent)) return { deny: PLAN_CODE_MODE }
  const checked = checkScript(e)
  if (!checked.ok) return { deny: checked.text }
  const root = await host.root()
  if (memory.runs.has(agent)) return { deny: PLAN_BUSY }
  const run = new PlanRun(agent, e.tool_use_id, memory.judgedPlans.has(e.tool_use_id), host.now())
  startRun(run, checked.program, host, root)
  memory.runs.set(agent, run)
  const out = await advanceRun(memory, run, host)
  const result = out.kind === 'done' ? returnText(out.input) : ACCEPTED
  // [SP_NEXT_02_12] The main agent's first accepted plan of a session without the skill: one line in the context.
  const ask = e.agentId === undefined ? await skillAsk(memory.skillAsk, host) : undefined
  return ask === undefined ? { result } : { result, context: [ask] }
}

/** The `.catch` of PlanCall: the run this call made, if it is still there, goes (`failure`); the tool answers
 *  PLAN_FAILED (SP_NEXT_02_08). */
export function planFailed(memory: Memory, e: PlanEvent): PlanAnswer {
  const run = memory.runs.get(agentOf(e.agentId))
  if (run !== undefined && run.planId === e.tool_use_id) stopped(memory, run, stopBare('failure'))
  return { deny: PLAN_FAILED }
}
