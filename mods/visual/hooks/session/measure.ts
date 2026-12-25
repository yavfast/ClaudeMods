// [SP_SESS_02_03] [SP_SESS_04_02] [SP_SESS_DEC_05] [SP_SESS_DEC_06] The mod's measurement from the host's
// events, without the keeper: the agent tree (a subagent's node from its first event, completed by
// `agent.spawn`), the metrics of attempts (the main agent's into the active stage's last attempt, a
// subagent's into the attempt of its launch; outside stages the bucket ""), minute buckets, activity
// intervals, the task list's items and the subagents' items, the plan of the host's plan mode. Each reaction
// changes the session state in place — it runs as one step of the session's chain ([SP_SESS_02_06], so no
// other change sees it half done, and a measurement has no refusal to roll back) — and says which files it
// changed. Pure: the binding (register.tsx) owns the chain and the writes (state.ts).

import {
  ACTIVITY_KEPT, DESCRIPTION_MAX, FIRST_PROMPT_MAX, GAP_MIN_MS, MAIN, MAX_ITEMS, MINUTE_MS, MINUTES_KEPT, NARRATOR_ACTIVITY_CALLS,
  NARRATOR_ACTIVITY_MAX, NARRATOR_EVENTS, NOTE_MAX, PLAN_DRAFT_MAX, TITLE_MAX,
} from './constants'
import { activitySince, addAction, closeActions, endAction } from './actions'
import { closeAgentPlan, openAgentPlan } from './agentplanstate'
import type { Labels } from './labels'
import { charCount, cleanText, clipText } from './text'
import {
  type AgentId, type AgentNode, type AttemptMetric, type Item, lastAttemptOf, type MeasureState, noTokens, runningStageOf,
  type SessionState, type StageId, type Time, type Tokens, type ViewState,
} from './types'

/** [SP_SESS_01_01] The AgentId of the main agent (its home is `session/constants`). */
export { MAIN }

/** The tool of the keeper: the measurement does not count it ([SP_SESS_02_03]). */
export const SESSION_TOOL_NAME = 'mcp__visual__session_view'

/** [SP_SESS_02_03] [SP_SESS_DEC_53] The host's tool that launches a subagent: its main call opens the launch window. */
export const AGENT_TOOL = 'Agent'

/** [SP_SESS_02_03] The tools whose call the measurement reads only from a successful result (onToolResult). */
export const RESULT_TOOLS: ReadonlySet<string> = new Set(['ExitPlanMode', 'TaskCreate', 'TaskUpdate'])

/** One minute, the width of a minute bucket. */

/**
 * [SP_SESS_01_08] The main agent's running turn: `segmentAt` — the turn's start or its last stage boundary. The
 * part already given to stages at boundaries is `measure.turn.split`, on disk: it survives a reload ([SP_SESS_DEC_19]).
 */
export type MainTurn = { turnId: string; startedAt: Time; segmentAt: Time }

/** [SP_SESS_01_08] The module-only memory of turns the measurement keeps; lost with a reload of the module. */
export type TurnMemory = {
  /** The main agent's running turn. */
  mainTurn: MainTurn | null
  /** The subagents' running turns. */
  agentTurns: Record<AgentId, string>
  /** A main `turn.start` or `turn.complete` was seen since the load ([SP_SESS_02_20]). */
  turnSeen: boolean
  /**
   * [SP_SESS_02_03] «Переприв'язка субагента» [SP_SESS_DEC_53] The launch window: the moment of the main agent's
   * first `Agent` call after which it called no other tool but `Agent` and `session_view`, within its turn; null —
   * no window (launchWindow).
   */
  launchAt: Time | null
}

/** What a reaction changed: the files to write. */
export type Changed = { view: boolean; measure: boolean; requests?: boolean }

const NONE: Changed = { view: false, measure: false }
const MEASURE: Changed = { view: false, measure: true }
const BOTH: Changed = { view: true, measure: true }
const VIEW: Changed = { view: true, measure: false }

/** Two changes as one. */
export function both(a: Changed, b: Changed): Changed {
  return { view: a.view || b.view, measure: a.measure || b.measure, requests: !!(a.requests || b.requests) }
}

/** [SP_SESS_02_14] A project path's top-level folder (`.` for a file at the root): a group «from events» and a narrator event's folder. */
export function topFolder(path: string): string {
  return path.includes('/') ? path.slice(0, path.indexOf('/')) : '.'
}

/**
 * [SP_SESS_02_04] «Події оповідача»: one line for the narrator, kept until a successful call took it; the oldest go
 * past NARRATOR_EVENTS. A new event makes the work the narrator left unanswered count again: it clears
 * `narration.unanswered`.
 */
export function addEvent(view: ViewState, text: string, now: Time): void {
  const events = view.narration.events
  events.push({ at: now, text: clipText(cleanText(text), NOTE_MAX) })
  if (events.length > NARRATOR_EVENTS) events.splice(0, events.length - NARRATOR_EVENTS)
  view.narration.unanswered = { plan: false, notes: [], groups: [] }
}

/** How a narrator event names a subagent: its type and its task's description. */
function agentWords(node: AgentNode): string {
  const type = node.type === '' ? 'subagent' : node.type
  return node.description === '' ? type : `${type}: ${node.description}`
}

/**
 * [SP_SESS_02_02] [SP_SESS_02_04] Stages that leave the plan without being kept (the narrator's plan replaced, a
 * new task, SP_SESS_DEC_33): the metrics of their attempts go to the bucket "" (the totals keep them, no stage owns
 * them) and their records go; a subagent launched in one of them measures into the bucket "" from now on; the focus
 * on map objects names them no more. A stage of a later plan with the same id starts from zero.
 */
export function dropStages(m: MeasureState, ids: readonly StageId[]): boolean {
  let changed = false
  const gone = new Set(ids)
  for (const f of Object.values(m.focus)) {
    if (f.stages.some(id => gone.has(id))) {
      f.stages = f.stages.filter(id => !gone.has(id))
      changed = true
    }
    if (f.lastStage !== null && gone.has(f.lastStage)) {
      f.lastStage = null
      changed = true
    }
  }
  for (const mark of m.recent) {
    if (mark.stageId === null || !gone.has(mark.stageId)) continue
    mark.stageId = null
    changed = true
  }
  for (const id of ids) {
    const list = m.stages[id]
    if (list) {
      const bucket = metricOf(m, '', 1)
      for (const a of list) {
        addTokens(bucket.mainUsage, a.mainUsage)
        addTokens(bucket.subUsage, a.subUsage)
        bucket.mainTime += a.mainTime
        bucket.subTime += a.subTime
        bucket.tools += a.tools
      }
      delete m.stages[id]
      changed = true
    }
    for (const node of m.agents) {
      if (node.stageId !== id) continue
      node.stageId = null
      node.attempt = null
      changed = true
    }
  }
  return changed
}

/** The host's `TurnUsage` (or any value carrying its four fields). */
export type HostUsage = {
  input_tokens: number
  output_tokens: number
  cache_read_input_tokens: number
  cache_creation_input_tokens: number
}

/** [SP_SESS_01_01] Tokens from the host's usage; null without one. */
export function tokensOf(u: HostUsage | null | undefined): Tokens | null {
  if (!u) return null
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0)
  return { input: n(u.input_tokens), output: n(u.output_tokens), cacheRead: n(u.cache_read_input_tokens), cacheWrite: n(u.cache_creation_input_tokens) }
}

/** Adds `b` into `a`. */
export function addTokens(a: Tokens, b: Tokens): void {
  a.input += b.input
  a.output += b.output
  a.cacheRead += b.cacheRead
  a.cacheWrite += b.cacheWrite
}

/**
 * [SP_SESS_02_03] «Міра токенів» [C_SESS_DEC_30]: the new tokens of a usage — input without the cache, the cache
 * write and the output; never the cache read, which every request of a conversation repeats. Every token number
 * of the page and the strip is this of its sum; only the working mode's split shows the four fields.
 */
export function newTokens(t: Tokens): number {
  return t.input + t.cacheWrite + t.output
}

// --- Stages and buckets ---

/** The stage of the current plan that runs ([SP_SESS_DEC_04]: at most one). */
const runningStage = (view: ViewState) => runningStageOf(view.plan)

/** The active stage and its attempt; null — outside stages. */
export type Active = { id: StageId; attempt: number } | null

/** [SP_SESS_02_03] The active stage: the running stage and its last attempt, or null — the bucket "" ([SP_SESS_DEC_06]). */
export function activeStage(view: ViewState): Active {
  const stage = runningStage(view)
  const attempt = stage ? lastAttemptOf(stage) : undefined
  return stage && attempt ? { id: stage.id, attempt: attempt.n } : null
}

/**
 * [SP_SESS_02_03] The active stage of a moment as it stands after a change: null when the change removed that
 * stage's attempt from the plan (its metrics went to the bucket ""), so a share never makes them again.
 */
export function stillThere(view: ViewState, was: Active): Active {
  if (!was) return null
  const stage = view.plan?.stages.find(s => s.id === was.id)
  return stage && stage.attempts.some(a => a.n === was.attempt) ? was : null
}

/** True when two moments have the same active stage and attempt. */
export function sameActive(a: Active, b: Active): boolean {
  return a === null || b === null ? a === b : a.id === b.id && a.attempt === b.attempt
}

/**
 * [SP_SESS_02_03] [SP_SESS_DEC_19] «Час ходу через межу етапу»: when a keeper's change moves the active stage
 * while the main agent's turn runs, the turn's time since its start or last boundary goes to the stage active
 * before the change (`mainTime` of its attempt, or the bucket "" — pass it through stillThere), and
 * `measure.turn.split` grows by it. The account of the main agent's work since its last mark (calls and tokens,
 * [SP_SESS_DEC_55]) starts anew, but at a boundary of the narrator (`marked` false): that is no mark of the keeper's, so
 * the account goes on from where it began, and so does the use outside stages (`use`, [SP_SESS_02_36]). The caller
 * moves `segmentAt` once the change stands (shareTaken).
 */
export function shareTurn(m: MeasureState, turn: MainTurn, was: Active, now: Time, marked = true): number {
  const share = Math.max(0, now - turn.segmentAt)
  const bucket = was ? metricOf(m, was.id, was.attempt) : metricOf(m, '', 1)
  bucket.mainTime += share
  const before = m.turn?.turnId === turn.turnId ? m.turn : null
  // [SP_SESS_02_36] The use outside stages follows the same account: anew after a keeper's mark, kept at a narrator's.
  const account = marked || !before ? {} : { tools: before.tools, usage: before.usage, since: before.since ?? turn.segmentAt, use: before.use }
  m.turn = { turnId: turn.turnId, split: (before?.split ?? 0) + share, ...account }
  return share
}

/** [SP_SESS_02_03] The share given at a boundary stands: the turn's next segment starts at `now`. */
export function shareTaken(turn: MainTurn, now: Time): void {
  turn.segmentAt = now
}

/**
 * [SP_SESS_01_07] The metrics of an attempt, made when missing (the key "" has one attempt, n 1). `time` is
 * the attempt's length by the keeper's marks: the keeper's `stage` operation sets it when the attempt ends.
 */
export function metricOf(m: MeasureState, stageId: string, n: number): AttemptMetric {
  const list = (m.stages[stageId] ??= [])
  let metric = list.find(a => a.n === n)
  if (!metric) {
    metric = { n, time: 0, mainUsage: noTokens(), subUsage: noTokens(), mainTime: 0, subTime: 0, tools: 0 }
    list.push(metric)
    list.sort((a, b) => a.n - b.n)
  }
  return metric
}

/** The bucket a metric of `agent` goes into: the active stage for the main agent, the node's attempt for a subagent. */
function bucketOf(s: SessionState, node: AgentNode): AttemptMetric {
  if (node.id === MAIN) {
    const active = activeStage(s.view)
    return active ? metricOf(s.measure, active.id, active.attempt) : metricOf(s.measure, '', 1)
  }
  return node.stageId !== null && node.attempt !== null ? metricOf(s.measure, node.stageId, node.attempt) : metricOf(s.measure, '', 1)
}

/** The minute bucket of `now`, made when missing; the oldest go past MINUTES_KEPT. */
function minuteOf(m: MeasureState, now: Time): { at: Time; tokens: number; tools: number } {
  const at = Math.floor(now / MINUTE_MS) * MINUTE_MS
  let last = m.minutes[m.minutes.length - 1]
  if (!last || last.at !== at) {
    last = { at, tokens: 0, tools: 0 }
    m.minutes.push(last)
    if (m.minutes.length > MINUTES_KEPT) m.minutes.splice(0, m.minutes.length - MINUTES_KEPT)
  }
  return last
}

// --- The agent tree ---

/** True for a final status of a node. */
export function isFinal(status: AgentNode['status']): boolean {
  return status === 'done' || status === 'failed' || status === 'stopped'
}

/** A node of the tree by its id. */
export function nodeOf(m: MeasureState, id: AgentId): AgentNode | undefined {
  return m.agents.find(a => a.id === id)
}

/** The item `agent` of a subagent's node, in whatever stage of the plan it stands. */
function agentItem(view: ViewState, id: AgentId): Item | undefined {
  for (const stage of view.plan?.stages ?? []) {
    const item = stage.items.find(it => it.by === 'agent' && it.key === id)
    if (item) return item
  }
  return undefined
}

/** [SP_SESS_02_03] The main agent's node, made on its first event; the first event also starts the measurement. */
function mainNode(s: SessionState, now: Time): { node: AgentNode; changed: Changed } {
  const m = s.measure
  m.startedAt ??= now
  const found = nodeOf(m, MAIN)
  if (found) return { node: found, changed: NONE }
  const node: AgentNode = {
    id: MAIN, parent: null, type: 'main', description: '', background: null, status: 'running', startedAt: now, endedAt: null,
    // The main agent's metrics follow the active stage of each moment (§02_03): its node holds no stage.
    stageId: null, attempt: null, turns: 0, time: 0, usage: noTokens(), tools: 0, toolKinds: {}, color: 0,
  }
  m.agents.unshift(node)
  return { node, changed: MEASURE }
}

/**
 * [SP_SESS_02_03] «Поява субагента»: a subagent's node, made by the first of its events (`turn.start` comes
 * before `agent.spawn` resolves, [SP_SESS_01_04]) in the stage and attempt that are active then, with its item
 * `agent` there while the stage has room ([SP_SESS_01_06]).
 */
export function subNode(s: SessionState, id: AgentId, status: AgentNode['status'], now: Time): { node: AgentNode; changed: Changed } {
  const m = s.measure
  m.startedAt ??= now
  const found = nodeOf(m, id)
  if (found) return { node: found, changed: NONE }
  const active = activeStage(s.view)
  const final = isFinal(status)
  const node: AgentNode = {
    id, parent: MAIN, type: '', description: '', background: null, status, startedAt: now, endedAt: final ? now : null,
    stageId: active?.id ?? null, attempt: active?.attempt ?? null, turns: 0, time: 0, usage: noTokens(), tools: 0, toolKinds: {},
    color: m.agents.filter(a => a.id !== MAIN).length + 1,
  }
  m.agents.push(node)
  const stage = runningStage(s.view)
  if (!stage || stage.items.length >= MAX_ITEMS) return { node, changed: MEASURE }
  stage.items.push({
    id: `i${s.view.nextSeq++}`, text: 'subagent', status: final ? 'closed' : 'open', by: 'agent', key: id, at: now, closedAt: final ? now : null,
  })
  return { node, changed: BOTH }
}

/** A node of `agent`: the main agent's, else a subagent's (made `running` when missing). */
function anyNode(s: SessionState, agent: AgentId, now: Time): { node: AgentNode; changed: Changed } {
  return agent === MAIN ? mainNode(s, now) : subNode(s, agent, 'running', now)
}

/**
 * [SP_SESS_04_02] A node's status: a final one closes its item `agent`, a run again from a final one opens it
 * again; the main agent's node has only `running` and `waiting`.
 */
function setStatus(s: SessionState, node: AgentNode, status: AgentNode['status'], now: Time, words?: Labels['closed']): Changed {
  if (node.status === status) return NONE
  const wasFinal = isFinal(node.status)
  node.status = status
  if (node.id === MAIN) return MEASURE
  const item = agentItem(s.view, node.id)
  if (status === 'done' || status === 'failed' || status === 'stopped') {
    node.endedAt = now
    node.turnAt = null
    // [SP_SESS_02_30] The report, or the host's list's final status, closes the agent's open action notes.
    closeActions(s.measure, node.id, now)
    // [SP_SESS_02_29] [SP_SESS_DEC_45] … and its own plan: the running stage ends, planned ones are skipped.
    // A final status comes only from onReport and onListed, which take the page's words.
    const closed = words !== undefined && closeAgentPlan(s.view, node.id, status, words, now)
    if (item && item.status !== 'closed') {
      item.status = 'closed'
      item.closedAt = now
      return BOTH
    }
    if (closed) return BOTH
  } else if (wasFinal) {
    node.endedAt = null
    // [SP_SESS_02_29] [SP_SESS_DEC_48] `open_a`: the stages the mod closed at the final status open again.
    const opened = openAgentPlan(s.view, node.id, now)
    if (item && item.status !== 'open') {
      item.status = 'open'
      item.closedAt = null
      return BOTH
    }
    if (opened) return BOTH
  }
  return MEASURE
}

// --- Activity ---

/**
 * [SP_SESS_02_03] «Активність»: `work` while a turn of any agent runs and no choice dialog is open, `person`
 * otherwise; the current interval is closed and a new one opened when the kind changes, the oldest go past
 * ACTIVITY_KEPT.
 */
export function recountActivity(s: SessionState, mem: TurnMemory, now: Time): Changed {
  const working = mem.mainTurn !== null || Object.keys(mem.agentTurns).length > 0
  const dialog = s.view.dialogs.some(d => d.status === 'open')
  const kind = working && !dialog ? 'work' : 'person'
  const list = s.measure.activity
  const last = list[list.length - 1]
  if (last && last.to === null && last.kind === kind) return NONE
  if (last && last.to === null) last.to = now
  list.push({ kind, from: now, to: null })
  if (list.length > ACTIVITY_KEPT) list.splice(0, list.length - ACTIVITY_KEPT)
  return MEASURE
}

// --- Reactions to the host's events ---

/**
 * [SP_SESS_02_03] `turn.start`: the turn is remembered; the node runs (a subagent's from a final status: run
 * again). The main agent's first turn gives the narrator its request (`narration.firstPrompt`, [SP_SESS_02_04]).
 */
export function onTurnStart(s: SessionState, mem: TurnMemory, agent: AgentId, turnId: string, now: Time, text = ''): Changed {
  let first = NONE
  if (agent === MAIN) {
    mem.mainTurn = { turnId, startedAt: now, segmentAt: now }
    mem.turnSeen = true
    mem.launchAt = null
    s.measure.turn = { turnId, split: 0 }
    const prompt = clipText(cleanText(text), FIRST_PROMPT_MAX)
    if (s.view.narration.firstPrompt === null && prompt !== '') {
      s.view.narration.firstPrompt = prompt
      first = { view: true, measure: false }
    }
  } else {
    mem.agentTurns[agent] = turnId
  }
  const { node, changed } = anyNode(s, agent, now)
  node.turnAt = now
  return both(both(both(both(first, changed), MEASURE), setStatus(s, node, 'running', now)), recountActivity(s, mem, now))
}

/**
 * [SP_SESS_02_03] The end of a request with `usage` (`turn.step`): to the node, to the main agent's active
 * attempt (`mainUsage`) or the subagent's attempt (`subUsage`), its new tokens to the minute bucket. The main
 * agent's usage holds no subagent's ([SP_SESS_01_04]), so nothing is subtracted. [SP_SESS_DEC_36] The main
 * agent's request also gives its context: the request's whole input, as the status line and `/context` count it.
 */
export function onRequest(s: SessionState, agent: AgentId, usage: Tokens, now: Time): Changed {
  const { node, changed } = anyNode(s, agent, now)
  addTokens(node.usage, usage)
  const bucket = bucketOf(s, node)
  addTokens(agent === MAIN ? bucket.mainUsage : bucket.subUsage, usage)
  minuteOf(s.measure, now).tokens += newTokens(usage)
  // [SP_SESS_DEC_55] The segment's account: what a mark with no stage before it takes along (claimSegment).
  if (agent === MAIN && s.measure.turn) addTokens((s.measure.turn.usage ??= noTokens()), usage)
  if (agent === MAIN) s.measure.context = { tokens: usage.input + usage.cacheRead + usage.cacheWrite, window: s.measure.context?.window ?? null, at: now }
  return both(changed, MEASURE)
}

/**
 * [SP_SESS_02_03] «Контекст головного агента» [SP_SESS_DEC_36]: the model's window from `$.session.usage()` at the
 * main agent's turn end; a window that is not a positive number leaves it as it was.
 */
export function onWindow(s: SessionState, window: unknown, now: Time): Changed {
  if (typeof window !== 'number' || !Number.isFinite(window) || window <= 0) return NONE
  const context = s.measure.context
  if (context && context.window === window) return NONE
  s.measure.context = context ? { ...context, window } : { tokens: 0, window, at: now }
  return MEASURE
}

/**
 * [SP_SESS_02_03] `turn.complete`: the turn's time to the node, `turns++`, the node waits (unless final); to the
 * attempt — a subagent's whole turn to its attempt, the main agent's turn less what its stage boundaries already
 * gave (`measure.turn.split` of this turn, kept on disk through a reload) to the stage active at its end.
 */
export function onTurnEnd(s: SessionState, mem: TurnMemory, agent: AgentId, turnId: string, durationMs: number, now: Time): Changed {
  const ms = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 0
  let rest = ms
  let files = NONE
  if (agent === MAIN) {
    if (mem.mainTurn !== null) files = turnFiles(s, mem.mainTurn.startedAt, now)
    // [SP_SESS_02_04] [SP_SESS_DEC_44] The turn's end gives its own line of files: the next event of actions counts anew.
    if (s.view.plan?.source !== 'keeper') {
      s.view.narration.activityAt = now
      files = both(files, VIEW)
    }
    const turn = s.measure.turn
    if (turn && turn.turnId === turnId) rest = Math.max(0, ms - turn.split)
    s.measure.turn = null
    mem.mainTurn = null
    mem.turnSeen = true
    mem.launchAt = null
  } else {
    delete mem.agentTurns[agent]
  }
  // [SP_SESS_02_30] A call the host cut off with the turn stands in the stage's trail as ended, not as running.
  closeActions(s.measure, agent, now)
  const { node, changed } = anyNode(s, agent, now)
  node.time += ms
  node.turnAt = null
  node.turns += 1
  const bucket = bucketOf(s, node)
  if (agent === MAIN) bucket.mainTime += rest
  else bucket.subTime += ms
  const status = isFinal(node.status) ? NONE : setStatus(s, node, 'waiting', now)
  return both(both(both(both(changed, MEASURE), status), recountActivity(s, mem, now)), files)
}

/**
 * [SP_SESS_02_04] «Події оповідача» at the main agent's turn end: the files read and changed in the turn (by any
 * agent; file tools only: a `Grep` or `Glob` path may be a folder), counted once each by their top-level folder,
 * from the log of focus marks (`measure.recent`, at most FOCUS_RECENT marks); no line for a turn without files.
 */
function turnFiles(s: SessionState, since: Time, now: Time): Changed {
  const folders = new Map<string, { read: Set<string>; changed: Set<string> }>()
  for (const mark of s.measure.recent) {
    if (mark.at < since || mark.path === null || mark.kind === 'named' || mark.search === true) continue
    const dir = topFolder(mark.path)
    let f = folders.get(dir)
    if (!f) folders.set(dir, (f = { read: new Set(), changed: new Set() }))
    ;(mark.kind === 'read' ? f.read : f.changed).add(mark.path)
  }
  if (folders.size === 0) return NONE
  const parts = [...folders].map(([dir, f]) => {
    const name = dir === '.' ? 'the project root' : `${dir}/`
    const words = [f.read.size > 0 ? `read ${f.read.size}` : '', f.changed.size > 0 ? `changed ${f.changed.size}` : ''].filter(Boolean)
    return `${name} ${words.join(', ')}`
  })
  addEvent(s.view, `files this turn: ${parts.join('; ')}`, now)
  return { view: true, measure: false }
}

/** The fields of a tool call as the hook gets them: flat in the event ([SP_SESS_01_04]). */
export type ToolInput = Record<string, unknown>

/**
 * [SP_SESS_02_03] A `tool.call` of any agent but the keeper's tool: `tools++` of the node and its bucket,
 * `toolKinds`, `mainTools` for the main agent, the minute bucket; then the main agent's `TodoWrite` (by its
 * input). The tools of RESULT_TOOLS wait for the call's successful result: onToolResult.
 */
export function onTool(s: SessionState, agent: AgentId, tool: string, input: ToolInput, now: Time): Changed {
  if (tool === SESSION_TOOL_NAME) return NONE
  const { node, changed } = anyNode(s, agent, now)
  node.tools += 1
  if (tool !== '__proto__') node.toolKinds[tool] = (Object.hasOwn(node.toolKinds, tool) ? node.toolKinds[tool]! : 0) + 1
  bucketOf(s, node).tools += 1
  if (agent === MAIN) s.measure.mainTools += 1
  if (agent === MAIN && s.measure.turn) s.measure.turn.tools = (s.measure.turn.tools ?? 0) + 1
  minuteOf(s.measure, now).tools += 1
  // [SP_SESS_02_30] The call's action note, in the attempt its count went to (the bucket "" — none).
  const active = agent === MAIN ? activeStage(s.view) : node.stageId !== null && node.attempt !== null ? { id: node.stageId, attempt: node.attempt } : null
  addAction(s.measure, agent, tool, input, active ? { stageId: active.id, attempt: active.attempt } : null, now)
  let out = both(changed, MEASURE)
  if (agent === MAIN && tool === 'TodoWrite') out = both(out, mirrorTodos(s.view, input.todos, now))
  return out
}

/**
 * [SP_SESS_02_04] [SP_SESS_DEC_44] «Подія дій»: with no keeper's plan, once the main agent's action notes after
 * `narration.activityAt` reach NARRATOR_ACTIVITY_CALLS, the event `actions: …` of their texts, and `activityAt ← now`
 * (bare labels alone give no event, the moment moves all the same). The oldest texts leave the event until it fits
 * NOTE_MAX. `added`: the event is there (a narrator check).
 */
export function activityEvent(s: SessionState, now: Time): { changed: Changed; added: boolean } {
  const narration = s.view.narration
  if (s.view.plan?.source === 'keeper') return { changed: NONE, added: false }
  const { count, texts } = activitySince(s.measure, MAIN, narration.activityAt ?? null, NARRATOR_ACTIVITY_MAX)
  if (count < NARRATOR_ACTIVITY_CALLS) return { changed: NONE, added: false }
  narration.activityAt = now
  if (texts.length === 0) return { changed: VIEW, added: false }
  // addEvent keeps the head of a long event: the oldest texts go first, so the newest stay within NOTE_MAX.
  let kept = texts
  while (kept.length > 1 && charCount(`actions: ${kept.join('; ')}`) > NOTE_MAX) kept = kept.slice(1)
  addEvent(s.view, `actions: ${kept.join('; ')}`, now)
  return { changed: VIEW, added: true }
}

/** What `next(e)` of a `tool.call` answered, as the measurement reads it. */
export type ToolAnswer = { deny?: string; isError?: true; result?: unknown; text?: string }

/** [SP_SESS_02_30] «on end»: `next(e)` of any agent's call (but `session_view`) answered — its action note ends. */
export function onToolEnd(s: SessionState, agent: AgentId, tool: string, input: ToolInput, res: ToolAnswer, now: Time): Changed {
  if (tool === SESSION_TOOL_NAME) return NONE
  const id = typeof input.tool_use_id === 'string' ? input.tool_use_id : ''
  return endAction(s.measure, agent, id, tool, res.deny !== undefined || res.isError === true, now) ? MEASURE : NONE
}

/** The text of a call's result: its `text`, a string result, or the result as JSON. */
function resultText(res: ToolAnswer): string {
  if (typeof res.text === 'string') return res.text
  if (typeof res.result === 'string') return res.result
  try {
    return JSON.stringify(res.result) ?? ''
  } catch {
    return ''
  }
}

/**
 * [SP_SESS_02_03] After the main agent's call returned (RESULT_TOOLS): the plan of the host's plan mode
 * (`ExitPlanMode`: the approved plan is in the result, not the input, [SP_SESS_01_04]) while the keeper has
 * declared no plan — new plan input, so a plan the narrator left unanswered is wanted again ([SP_SESS_02_04]) —,
 * the item of a created task (`TaskCreate`), a closed task (`TaskUpdate`). A refused or failed call changes nothing.
 */
export function onToolResult(s: SessionState, agent: AgentId, tool: string, input: ToolInput, res: ToolAnswer, now: Time): Changed {
  if (agent !== MAIN || res.deny !== undefined || res.isError) return NONE
  if (tool === 'ExitPlanMode') {
    const plan = (res.result as { plan?: unknown } | null | undefined)?.plan
    if (typeof plan !== 'string' || plan.trim() === '' || s.view.plan?.source === 'keeper') return NONE
    s.view.planDraft = { text: clipText(plan, PLAN_DRAFT_MAX), at: now }
    s.view.narration.unanswered.plan = false
    return { view: true, measure: false }
  }
  if (tool === 'TaskCreate') return createTask(s.view, input, resultText(res), now)
  if (tool === 'TaskUpdate') return updateTask(s.view, input, now)
  return NONE
}

/** [SP_SESS_02_03] `agent.spawn` answered with an agentId: the node (made if no event came first) gets its parent, type, description and item text. */
export function onSpawn(
  s: SessionState,
  agentId: AgentId,
  e: { parentAgentId?: string; subagentType?: string; description?: string; background?: boolean },
  now: Time,
): Changed {
  const { node, changed } = subNode(s, agentId, 'running', now)
  node.parent = typeof e.parentAgentId === 'string' && e.parentAgentId !== '' ? e.parentAgentId : MAIN
  node.type = typeof e.subagentType === 'string' ? e.subagentType : ''
  node.description = clipText(cleanText(typeof e.description === 'string' ? e.description : ''), DESCRIPTION_MAX)
  node.background = typeof e.background === 'boolean' ? e.background : null
  // [SP_SESS_02_04] «Події оповідача»: the launch with its task's description.
  addEvent(s.view, `agent started (${agentWords(node)})`, now)
  const item = agentItem(s.view, agentId)
  if (!item) return BOTH
  item.text = agentItemText(node)
  return BOTH
}

/** [SP_SESS_02_03] The text of a subagent's item `agent`: its description, else its type, else "subagent". */
function agentItemText(node: AgentNode): string {
  return node.description !== '' ? clipText(node.description, TITLE_MAX) : node.type !== '' ? clipText(node.type, TITLE_MAX) : 'subagent'
}

// --- The launch window and the move of its subagents ([SP_SESS_02_03] «Переприв'язка субагента») ---

/**
 * [SP_SESS_02_03] [SP_SESS_DEC_53] The launch window at the main agent's `tool.call`, before the call goes on:
 * `Agent` opens it (an open window keeps its start), any other tool but `session_view` closes it. A subagent's call
 * leaves it; the main agent's `turn.start` and `turn.complete` close it too (onTurnStart, onTurnEnd).
 */
export function launchWindow(mem: TurnMemory, agent: AgentId, tool: string, now: Time): void {
  if (agent !== MAIN || tool === SESSION_TOOL_NAME) return
  mem.launchAt = tool === AGENT_TOOL ? mem.launchAt ?? now : null
}

/** The metrics of an attempt when they are there (metricOf makes them). */
function metricIn(m: MeasureState, stageId: string, n: number): AttemptMetric | undefined {
  return m.stages[stageId]?.find(a => a.n === n)
}

/** Takes `b` out of `a`, each field not below 0. */
export function subTokens(a: Tokens, b: Tokens): void {
  a.input = Math.max(0, a.input - b.input)
  a.output = Math.max(0, a.output - b.output)
  a.cacheRead = Math.max(0, a.cacheRead - b.cacheRead)
  a.cacheWrite = Math.max(0, a.cacheWrite - b.cacheWrite)
}

/**
 * [SP_SESS_02_03] The item `agent` of node `n` leaves the stage it stands in; the stage `id` takes it while it has room
 * (MAX_ITEMS). With no item before, a new one, as «Поява субагента» makes it.
 */
function moveAgentItem(view: ViewState, n: AgentNode, id: StageId, now: Time): void {
  let item: Item | undefined
  for (const stage of view.plan?.stages ?? []) {
    const at = stage.items.findIndex(it => it.by === 'agent' && it.key === n.id)
    if (at < 0) continue
    item = stage.items.splice(at, 1)[0]
    break
  }
  const target = view.plan?.stages.find(st => st.id === id)
  if (!target || target.items.length >= MAX_ITEMS) return
  const final = isFinal(n.status)
  target.items.push(item ?? {
    id: `i${view.nextSeq++}`, text: agentItemText(n), status: final ? 'closed' : 'open', by: 'agent', key: n.id, at: now, closedAt: final ? n.endedAt ?? now : null,
  })
}

/**
 * [SP_SESS_02_03] «Переприв'язка субагента»: node `n` moves into the attempt `a` — its metrics (from its attempt, or
 * the bucket "", each field not below 0), its item `agent`, its action notes and its plan notes of the old attempt, its
 * stage and attempt.
 */
export function moveNode(s: SessionState, n: AgentNode, a: { id: StageId; attempt: number }, now: Time): void {
  const m = s.measure
  const was = { stageId: n.stageId, attempt: n.attempt }
  const from = was.stageId !== null && was.attempt !== null ? metricIn(m, was.stageId, was.attempt) : metricIn(m, '', 1)
  if (from) {
    subTokens(from.subUsage, n.usage)
    from.subTime = Math.max(0, from.subTime - n.time)
    from.tools = Math.max(0, from.tools - n.tools)
  }
  const to = metricOf(m, a.id, a.attempt)
  addTokens(to.subUsage, n.usage)
  to.subTime += n.time
  to.tools += n.tools
  moveAgentItem(s.view, n, a.id, now)
  for (const mark of m.actions ?? []) {
    if (mark.agent !== n.id || mark.stageId !== was.stageId || mark.attempt !== was.attempt) continue
    mark.stageId = a.id
    mark.attempt = a.attempt
  }
  for (const note of s.view.notes) {
    if (note.by !== 'agent' || note.agent !== n.id || note.stageId !== was.stageId || note.attempt !== was.attempt) continue
    note.stageId = a.id
    note.attempt = a.attempt
  }
  n.stageId = a.id
  n.attempt = a.attempt
}

/**
 * [SP_SESS_02_03] «Переприв'язка субагента» [C_SESS_DEC_36] [SP_SESS_DEC_53] A main agent's `session_view` change
 * made `a` the active stage while the launch window (from `launchAt`) is open: each subagent the main agent launched
 * in the window that is not final and not in `a` already moves into `a` (moveNode). `s` is the state after the change,
 * as it will be written; the nodes moved are returned, in the tree's order, for the answer to name them.
 */
export function relocateLaunched(s: SessionState, launchAt: Time, a: { id: StageId; attempt: number }, now: Time): AgentNode[] {
  const moved: AgentNode[] = []
  for (const n of s.measure.agents) {
    if (n.id === MAIN || n.parent !== MAIN || n.startedAt < launchAt || isFinal(n.status)) continue
    if (n.stageId === a.id && n.attempt === a.attempt) continue
    moveNode(s, n, a, now)
    moved.push(n)
  }
  return moved
}

/** [SP_SESS_02_03] The answer's words for the subagents moved: `; moved to <id>: subagent "<description or type>"[, …]`, or ''. */
export function movedText(moved: readonly AgentNode[], id: StageId): string {
  if (moved.length === 0) return ''
  return `; moved to ${id}: ${moved.map(n => `subagent "${n.description || n.type}"`).join(', ')}`
}

/** [SP_SESS_04_02] The report's status as a node's. */
const REPORTED: Record<string, AgentNode['status']> = { completed: 'done', failed: 'failed', stopped: 'stopped' }

/**
 * [SP_SESS_02_03] `agent.report`: the node's final status, `endedAt`, the parent when given; an unknown agent's node
 * is made with it. `ended` gets the node when it reached its final status here (the keeper's event, [SP_SESS_02_05]).
 */
export function onReport(s: SessionState, e: { agentId: string; parentAgentId?: string; status: string }, now: Time, words: Labels['closed'], ended?: AgentNode[]): Changed {
  const status = REPORTED[e.status]
  if (!status) return NONE
  const { node, changed } = subNode(s, e.agentId, status, now)
  if (typeof e.parentAgentId === 'string' && e.parentAgentId !== '') node.parent = e.parentAgentId
  // [SP_SESS_04_02] A node already final keeps its status: a later event changes nothing but its metrics.
  if (changed === NONE && isFinal(node.status)) return MEASURE
  // [SP_SESS_02_04] «Події оповідача»: the report, once per node reaching its final status.
  addEvent(s.view, `agent ${status} (${agentWords(node)})`, now)
  setStatus(s, node, status, now, words)
  ended?.push(node)
  return BOTH
}

/**
 * [SP_SESS_DEC_05] [SP_SESS_DEC_52] The host's list is read at the main agent's turn end, the page open or not: a
 * background agent's end without a report closes its node and its plan.
 */
export function listDue(agent: AgentId): boolean {
  return agent === MAIN
}

/** [SP_SESS_DEC_05] The host's list's status of a background agent as a node's; the other statuses change nothing. */
const LISTED: Record<string, AgentNode['status']> = { completed: 'done', failed: 'failed', killed: 'stopped' }

/**
 * [SP_SESS_02_03] [SP_SESS_DEC_05] `$.agent.list()` at a main `turn.complete`: only a background node with no report
 * yet takes the list's final status; `ended` gets each such node (the keeper's event, [SP_SESS_02_05]).
 */
export function onListed(s: SessionState, entries: readonly { id: string; status: string }[], now: Time, words: Labels['closed'], ended?: AgentNode[]): Changed {
  let out = NONE
  for (const entry of entries) {
    const status = LISTED[entry.status]
    const node = status ? nodeOf(s.measure, entry.id) : undefined
    // A node whose turn runs is not ended, whatever the list says: a background agent woken by its own background
    // task runs again after its final status, and the list may still name that status (SP_SESS_DEC_48).
    if (!status || !node || node.background !== true || isFinal(node.status) || (node.turnAt ?? null) !== null) continue
    out = both(out, setStatus(s, node, status, now, words))
    ended?.push(node)
  }
  return out
}

// --- The task list's items ([SP_SESS_02_03]) ---

/** A task's text as an item's: cleaned and cut to TITLE_MAX (a mirror, never refused). */
function itemText(v: unknown): string {
  return typeof v === 'string' ? clipText(cleanText(v), TITLE_MAX) : ''
}

/**
 * [SP_SESS_02_03] `TodoWrite`: the running stage's `tasklist` items are replaced by `todos` (`content` → text,
 * `completed` → closed); an item with the same text keeps its id. Without a running stage, nothing.
 */
function mirrorTodos(view: ViewState, todos: unknown, now: Time): Changed {
  const stage = runningStage(view)
  if (!stage || !Array.isArray(todos)) return NONE
  const others = stage.items.filter(it => it.by !== 'tasklist')
  const old = stage.items.filter(it => it.by === 'tasklist')
  const room = Math.max(0, MAX_ITEMS - others.length)
  const next: Item[] = []
  for (const todo of todos) {
    if (next.length >= room) break
    const t = todo as { content?: unknown; status?: unknown } | null
    const text = itemText(t?.content)
    if (text === '') continue
    const closed = t?.status === 'completed'
    const i = old.findIndex(it => it.text === text)
    const before = i >= 0 ? old.splice(i, 1)[0]! : undefined
    next.push({
      id: before?.id ?? `i${view.nextSeq++}`, text, status: closed ? 'closed' : 'open', by: 'tasklist', key: null,
      at: before?.at ?? now, closedAt: closed ? before?.closedAt ?? now : null,
    })
  }
  const items = [...others, ...next]
  if (JSON.stringify(items) === JSON.stringify(stage.items)) return NONE
  stage.items = items
  return { view: true, measure: false }
}

/** The first `#<number>` of a text, as a task key; null when there is none. */
function taskKey(text: string): string | null {
  const m = /#(\d+)/.exec(text)
  return m ? m[1]! : null
}

/** [SP_SESS_02_03] `TaskCreate`: an item `tasklist` with `subject` in the running stage, its key the first `#<number>` of the result. */
function createTask(view: ViewState, input: ToolInput, result: string, now: Time): Changed {
  const stage = runningStage(view)
  const key = taskKey(result)
  const text = itemText(input.subject)
  if (!stage || key === null || text === '' || stage.items.length >= MAX_ITEMS) return NONE
  if (stage.items.some(it => it.by === 'tasklist' && it.key === key)) return NONE
  stage.items.push({ id: `i${view.nextSeq++}`, text, status: 'open', by: 'tasklist', key, at: now, closedAt: null })
  return { view: true, measure: false }
}

/** [SP_SESS_02_03] `TaskUpdate`: the item with `key = taskId` closes when `status = completed`. */
function updateTask(view: ViewState, input: ToolInput, now: Time): Changed {
  if (input.status !== 'completed') return NONE
  const key = typeof input.taskId === 'string' || typeof input.taskId === 'number' ? String(input.taskId) : null
  if (key === null) return NONE
  for (const stage of view.plan?.stages ?? []) {
    const item = stage.items.find(it => it.by === 'tasklist' && it.key === key)
    if (!item) continue
    if (item.status === 'closed') return NONE
    item.status = 'closed'
    item.closedAt = now
    return { view: true, measure: false }
  }
  return NONE
}

// --- Recovery ([SP_SESS_02_06]) ---

/**
 * [SP_SESS_02_06] «Відновлення»: the state of a session read anew (a load of the module, a switch of session).
 * A pause of at least GAP_MIN_MS since the last write of the measurement is a `gap` (the interval open then
 * ends at `savedAt`); running nodes wait — their turns were lost with the module's memory. `measure.turn` stays:
 * a turn that goes on ends with its shares subtracted ([SP_SESS_DEC_19]). The narrator's check follows the load
 * (`loadSession` in register.tsx); the dialogs still open and the request batch are closed by SessionMemory.ready.
 */
export function recover(s: SessionState, mem: TurnMemory, now: Time): Changed {
  mem.mainTurn = null
  mem.agentTurns = {}
  mem.turnSeen = false
  mem.launchAt = null
  const m = s.measure
  let out = NONE
  if (m.savedAt > 0 && now - m.savedAt >= GAP_MIN_MS) {
    const last = m.activity[m.activity.length - 1]
    if (last && last.to === null) last.to = Math.max(last.from, m.savedAt)
    m.activity.push({ kind: 'gap', from: m.savedAt, to: now })
    if (m.activity.length > ACTIVITY_KEPT) m.activity.splice(0, m.activity.length - ACTIVITY_KEPT)
    out = MEASURE
  }
  for (const node of m.agents) {
    if (node.status !== 'running') continue
    node.status = 'waiting'
    node.turnAt = null
    out = MEASURE
  }
  // [SP_SESS_02_06] [SP_SESS_02_30] No call of before the reload is still running.
  if (closeActions(m, null, now)) out = MEASURE
  return out
}
