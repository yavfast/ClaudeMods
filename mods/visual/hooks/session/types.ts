// [SP_SESS_01_01] [SP_SESS_01_06] [SP_SESS_01_07] [SP_SESS_01_18] The types of the session view part and the
// empty forms of its three state files. The shapes of offers, dialogs and maps are here for the state file's
// sake; the phases that implement them (PL_SESS phases 3, 9, 10) give them their logic.

import { PAGE_SIZE_MAX, REM_MAX, REM_MIN, STATE_VERSION } from './constants'

/** Milliseconds since the epoch by the module's clock. */
export type Time = number
/** A length of time in milliseconds. */
export type Duration = number
/** A target's revision: from the state's `nextRev` counter, only grows within a session. */
export type Rev = number
/** The host's `agentId` of a subagent; `main` for the main agent. */
export type AgentId = string
/** A stage id from the keeper: `[a-z0-9][a-z0-9-]*`, ≤ 40. */
export type StageId = string
/** A stage in a call: a StageId or its number (from 1) in the current plan. */
export type StageRef = StageId | number
/** A map object id: `[a-z0-9][a-z0-9.-]*`, ≤ 40. */
export type ObjectId = string
/** The host's TurnUsage fields. */
export type Tokens = { input: number; output: number; cacheRead: number; cacheWrite: number }
/** Who wrote a record. */
export type Who = 'keeper' | 'narrator' | 'events' | 'tasklist' | 'agent' | 'person' | `script:${string}`
/** [SP_SESS_01_19] The session's levels in order: presentation < choice < full (one home, rule STRUCT-01). */
export const LEVELS = ['presentation', 'choice', 'full'] as const
/** The session's level. */
export type Level = (typeof LEVELS)[number]
/** [SP_SESS_01_19] True when `level` allows an action that needs `need` (LEVELS is in order). */
export function levelAllows(level: Level, need: Level): boolean {
  return LEVELS.indexOf(level) >= LEVELS.indexOf(need)
}
/**
 * [SP_SESS_01_06] [SP_SESS_02_18] [SP_SESS_DEC_41] The page's size a tab reported last: the width of its rows in CSS px
 * and the px in 1 rem; the grid of the snapshot follows it (SP_SESS_02_12).
 */
export type PageSize = { width: number; rem: number }
/** [SP_SESS_02_18] [SP_SESS_DEC_41] A page size in bounds: an integer width 1–PAGE_SIZE_MAX, a rem REM_MIN–REM_MAX. */
export function isPageSize(width: unknown, rem: unknown): boolean {
  return typeof width === 'number' && Number.isInteger(width) && width >= 1 && width <= PAGE_SIZE_MAX
    && typeof rem === 'number' && Number.isFinite(rem) && rem >= REM_MIN && rem <= REM_MAX
}
/** [SP_SESS_01_06] The page's modes. */
export const MODES = ['working', 'presentation'] as const
/** The page's mode. */
export type Mode = (typeof MODES)[number]

/** [SP_SESS_02_24] The views of the project map; the first is the default. */
export const MAP_VIEWS = ['tree', 'tiles', 'graph'] as const
/** [SP_SESS_02_24] A view of the project map. */
export type MapViewKind = (typeof MAP_VIEWS)[number]

/** [SP_SESS_01_06] The task. */
export type Task = { title: string; goal: string | null; by: 'keeper' | 'narrator'; startedAt: Time }

/** [SP_SESS_04_01] The statuses of a stage (one home: the keeper's check and the tool's schema read it, [SP_SESS_02_01]). */
export const STAGE_STATUSES = ['planned', 'running', 'done', 'skipped', 'failed'] as const

/** [SP_SESS_04_01] The status of a stage. */
export type StageStatus = typeof STAGE_STATUSES[number]

/** [SP_SESS_01_06] One attempt of a stage. */
export type Attempt = {
  n: number
  startedAt: Time
  endedAt: Time | null
  status: 'running' | 'done' | 'skipped' | 'failed'
  reason: string | null
}

/**
 * [SP_SESS_01_08] [SP_SESS_DEC_52] An event that usually bounds stages, seen after the keeper's last call: a
 * subagent's final status or a commit of the main agent; `text` goes into the reminder by events.
 */
export type KeeperEvent = { kind: 'agent' | 'commit'; text: string; at: Time }

/** [SP_SESS_01_06] A work item of a stage. */
export type Item = {
  id: string
  text: string
  status: 'open' | 'closed'
  by: 'keeper' | 'tasklist' | 'agent'
  key: string | null
  at: Time
  closedAt: Time | null
}

/** [SP_SESS_01_06] A stage of the plan. */
export type Stage = {
  id: StageId
  n: number
  title: string
  goal: string | null
  status: StageStatus
  attempts: Attempt[]
  rev: Rev
  earlierPlan: boolean
  items: Item[]
  by: 'keeper' | 'narrator'
  /**
   * [SP_SESS_04_01] [SP_SESS_DEC_49] A restart waiting for the next attempt: its reason and moment; the next attempt
   * takes the reason and the field goes. Absent (a file written before PL_SESS phase 21) reads as null.
   */
  restart?: { reason: string; at: Time } | null
}

/** [SP_SESS_01_06] The current plan. */
export type Plan = { rev: Rev; source: 'keeper' | 'events' | 'planmode'; stages: Stage[]; replacedAt: Time | null }

/**
 * [SP_SESS_01_06] A progress note. A subagent's note (`by: agent`, [SP_SESS_02_29]) names its agent and the stage of
 * its own plan, takes the task stage and attempt of its node and is never retold ([C_SESS_DEC_28]).
 */
export type Note = {
  id: string
  stageId: StageId | null
  attempt: number | null
  text: string
  by: 'keeper' | 'narrator' | 'agent'
  at: Time
  retold: string | null
  retoldAt: Time | null
  /** Only and always for `by: agent`: the subagent that gave the note. */
  agent?: AgentId
  /** Only for `by: agent`: the stage of the subagent's own plan, or null. */
  agentStage?: StageId | null
}

/** [SP_SESS_01_06] [SP_SESS_04_06] A stage of a subagent's plan: no attempt records and no items. */
export type AgentStage = {
  id: StageId
  title: string
  goal: string | null
  status: StageStatus
  /** 0 until the first `start`, `skip`, `done` or `fail`, then the number of the current attempt. */
  attempt: number
  startedAt: Time | null
  endedAt: Time | null
  /** The reason of the current attempt's return; of a planned stage, the reason of its restart. */
  reason: string | null
  /**
   * [SP_SESS_02_29] [SP_SESS_DEC_48] The status the stage had before the mod closed it at the node's final status
   * (`close_a`), which `open_a` gives back when the agent works again; absent reads as null.
   */
  auto?: 'running' | 'planned' | null
}

/** [SP_SESS_01_06] [SP_SESS_DEC_34] A subagent's own plan ([SP_SESS_02_29]): one per agent. */
export type AgentPlan = {
  agent: AgentId
  rev: Rev
  title: string
  goal: string | null
  stages: AgentStage[]
  at: Time
  updatedAt: Time
}

/** [SP_SESS_01_17] An offer of the keeper (PL_SESS phase 9). */
export type Offer = {
  id: string
  question: string
  options: { label: string; about: string | null; object: ObjectId | null }[]
  status: 'open' | 'answered' | 'closed'
  rev: Rev
  openedAt: Time
  closedAt: Time | null
  answer: { option: number; requestId: string } | null
}

/** [SP_SESS_01_17] A choice dialog on the page (PL_SESS phase 10). */
export type Dialog = {
  id: string
  toolUseId: string
  questions: { question: string; header: string | null; options: { label: string; description: string | null }[]; multiSelect: boolean }[]
  status: 'open' | 'page' | 'chat' | 'closed'
  answerable: boolean
  rev: Rev
  openedAt: Time
  closedAt: Time | null
}

/** [SP_SESS_01_15] A map object (PL_SESS phase 3). */
export type MapObject = {
  id: ObjectId
  name: string
  kind: 'component' | 'module' | 'document' | 'entity' | 'system' | 'other'
  about?: string
  bind?: string[]
}

/** [SP_SESS_01_15] A map link. */
export type MapLink = { from: ObjectId; to: ObjectId; kind: 'dependsOn' | 'uses' | 'creates' | 'refines' | 'partOf' }

/** [SP_SESS_01_15] A map: the project's file or the task map of the state. */
export type MapData = { version?: number; objects: MapObject[]; links: MapLink[] }

/** [SP_SESS_01_06] The narrator's input that survives a reload (PL_SESS phase 4). */
export type Narration = {
  firstPrompt: string | null
  events: { at: Time; text: string }[]
  groups: Record<string, string>
  unanswered: { plan: boolean; notes: string[]; groups: string[] }
  /** [SP_SESS_DEC_44] Events a successful call carried, the oldest gone past NARRATOR_HISTORY; absent in a file written before PL_SESS phase 19. */
  told?: { at: Time; text: string }[]
  /** [SP_SESS_DEC_44] The last event of actions or main turn end; absent (a file of an earlier version) reads as null. */
  activityAt?: Time | null
}

/** [SP_SESS_01_06] The keeper's account for reminders. */
export type KeeperLog = {
  lastCallAt: Time | null
  calls: number
  lastRemindAt: Time | null
  /** [SP_SESS_02_25] The moment of the hint that the project has no map file; absent in a file of an earlier version. */
  mapHintAt?: Time | null
}

/** [SP_SESS_01_06] `sess/view.json`. */
export type ViewState = {
  version: number
  task: Task | null
  plan: Plan | null
  notes: Note[]
  offers: Offer[]
  dialogs: Dialog[]
  taskMap: MapData
  planDraft: { text: string; at: Time } | null
  narration: Narration
  level: Level
  mode: Mode
  /** [SP_SESS_02_24] The map view the person chose on the page; absent (a file of an earlier version) reads as `tree`. */
  mapView?: MapViewKind
  /** [SP_SESS_02_26] The stages of the current plan the person unfolded on the page; absent in older files — none. */
  openStages?: StageId[]
  /** [SP_SESS_01_06] [SP_SESS_DEC_30] The person closed the strip for the rest of the session; absent in older files — false. */
  stripClosed?: boolean
  /** [SP_SESS_02_29] The subagents' own plans; absent in older files — none. */
  agentPlans?: AgentPlan[]
  /** [SP_SESS_02_32] The subagent nodes the person unfolded on the page; absent in older files — none. */
  openAgents?: AgentId[]
  /** [SP_SESS_02_18] [SP_SESS_DEC_41] The page's size a tab reported last; absent — none yet (the grid of PAGE_WIDTH). */
  pageSize?: PageSize
  /** [SP_SESS_02_05] The subagents the mod already reminded to declare a plan; absent in older files — none. */
  agentHints?: AgentId[]
  /** [SP_SESS_01_20] [SP_SESS_02_37] The keeper's calls that ended a stage, the oldest gone past ENDS_KEPT; absent in older files — none. */
  ends?: StageEnd[]
  keeper: KeeperLog
  budgetWarned: string[]
  sectionWarned: string[]
  nextRev: number
  nextSeq: number
}

/** [SP_SESS_01_20] A file as the use counts it: FNV-1a (32 bits) of its normalized path, in base 36. */
export type FileKey = string

/** [SP_SESS_01_20] The distinct files of one agent in one attempt of a stage. */
export type FileUse = {
  read: FileKey[]
  changed: FileKey[]
  /** A list reached USE_FILES: no more keys are added, and the number reads «at least». */
  over?: true
}

/** [SP_SESS_01_20] [SP_SESS_DEC_57] The main agent's use in one attempt of a stage: calls by tool name, files, the skills opened. */
export type MainUse = { kinds: Record<string, number>; files: FileUse; skills: string[] }

/**
 * [SP_SESS_01_20] [SP_SESS_02_37] [SP_SESS_DEC_58] A call of the keeper that ended a stage: `call` — its
 * `tool_use_id`; `stages` — the attempts it ended, in the plan's order; `task` — the plan was finished after it;
 * `at` — the moment of the call, which is `endedAt` of those attempts.
 */
export type StageEnd = { call: string; stages: { id: StageId; attempt: number }[]; task: boolean; at: Time }

/** [SP_SESS_01_08] [SP_SESS_02_27] The session's state as the host's `session.state` event last gave it (module memory only). */
export type HostState = { status: 'busy' | 'waiting' | 'idle'; waitingFor: string | null; at: Time }

/** [SP_SESS_02_35] A rate-limit window of the plan as the host gives it. */
export type LimitWindow = { kind: 'five_hour' | 'seven_day'; percent: number; resetsAt: Time | null }

/** [SP_SESS_01_08] [SP_SESS_02_35] The plan's limits (module memory only); `at` — the session's last model answer the host could take them from. */
export type PlanLimits = { windows: LimitWindow[]; at: Time }

/** [SP_SESS_01_08] [SP_SESS_01_16] The marks of the strip's buttons (module memory only). */
export type StripMarks = { openFailed: boolean; copied: string | null }

/** [SP_SESS_01_07] A node of the agent tree (PL_SESS phase 2). */
export type AgentNode = {
  id: AgentId
  parent: AgentId | null
  type: string
  description: string
  background: boolean | null
  status: 'running' | 'waiting' | 'done' | 'failed' | 'stopped'
  startedAt: Time
  endedAt: Time | null
  stageId: StageId | null
  attempt: number | null
  turns: number
  time: Duration
  /** [SP_SESS_01_07] The start of the node's turn in progress; null (or absent, older files) between turns. */
  turnAt?: Time | null
  usage: Tokens
  tools: number
  toolKinds: Record<string, number>
  color: number
  /** [SP_SESS_01_20] A subagent's files: its node belongs to one attempt; absent — none yet (and in older files). */
  files?: FileUse
  /** [SP_SESS_01_20] The skills a subagent opened; absent — none yet (and in older files). */
  skills?: string[]
}

/** [SP_SESS_01_07] The metrics of one attempt of a stage; key `""` — outside stages. */
export type AttemptMetric = {
  n: number
  time: Duration
  mainUsage: Tokens
  subUsage: Tokens
  mainTime: Duration
  subTime: Duration
  tools: number
  /** [SP_SESS_01_20] The main agent's use in this attempt; absent — none yet (and in older files); the bucket "" has none. */
  main?: MainUse
}

/** [SP_SESS_01_07] Focus on an object (PL_SESS phase 3). */
export type ObjectFocus = {
  reads: number
  changes: number
  creates: number
  named: number
  lastAt: Time
  lastAgent: AgentId
  lastStage: StageId | null
  agents: AgentId[]
  stages: StageId[]
}

/** [SP_SESS_01_07] A focus mark in the log. */
export type FocusMark = {
  at: Time
  agent: AgentId
  objectId: ObjectId | null
  path: string | null
  kind: 'read' | 'change' | 'create' | 'named'
  stageId: StageId | null
  /** The path of a search (`Grep`, `Glob`): it may be a folder, not a file read. */
  search?: true
}

/** [SP_SESS_01_07] `sess/measure.json`. */
export type MeasureState = {
  version: number
  startedAt: Time | null
  savedAt: Time
  agents: AgentNode[]
  stages: Record<string, AttemptMetric[]>
  minutes: { at: Time; tokens: number; tools: number }[]
  activity: { kind: 'work' | 'person' | 'gap'; from: Time; to: Time | null }[]
  focus: Record<ObjectId, ObjectFocus>
  outside: Record<string, { reads: number; changes: number; lastAt: Time }>
  recent: FocusMark[]
  mainTools: number
  /** [SP_SESS_02_30] The action notes of tool calls; absent in older files — none. */
  actions?: ActionMark[]
  /** [SP_SESS_02_03] [SP_SESS_DEC_36] The main agent's context: its last request's input and the model's window. */
  context?: ContextMark | null
  /**
   * [SP_SESS_DEC_19] The main agent's running turn: the part of it already given to stages at boundaries; survives a
   * reload. [SP_SESS_DEC_55] `tools`, `usage` — the main agent's work since the turn's start or the keeper's last mark;
   * `since` — where that account begins when a boundary of the narrator stands inside it. [SP_SESS_01_20] `use` — the
   * main agent's use outside stages over the same account: what a mark's first stage takes along.
   */
  turn: { turnId: string; split: Duration; tools?: number; usage?: Tokens; since?: Time; use?: MainUse } | null
}

/** [SP_SESS_01_07] [SP_SESS_02_30] The action note of one tool call. */
export type ActionMark = {
  /** The call's `tool_use_id`; empty when the event carried none. */
  id: string
  agent: AgentId
  tool: string
  text: string
  /** The description the agent gave the call, or the mod's label. */
  from: 'call' | 'mod'
  stageId: StageId | null
  attempt: number | null
  at: Time
  endedAt: Time | null
  failed: boolean
}

/** [SP_SESS_01_07] [SP_SESS_DEC_36] The main agent's context: input of its last request, the model's window. */
export type ContextMark = { tokens: number; window: number | null; at: Time }

/** [SP_SESS_01_18] Values the mod fixed at the moment of a page action (PL_SESS phase 9). */
export type FixedData = {
  question?: string
  chosen?: string[]
  answers?: Record<string, string>
  about?: string
  object?: { name: string; bind: string }
  text?: string
}

/** [SP_SESS_01_18] [SP_SESS_01_19] The kinds of a page request, of its target, and its states. */
export const REQUEST_KINDS = ['choice', 'dialog', 'message'] as const
export const TARGET_KINDS = ['offer', 'dialog', 'object'] as const
export const REQUEST_STATES = ['sent', 'queued', 'taken', 'done', 'dialog', 'rejected'] as const

/** [SP_SESS_01_18] A request from the page (PL_SESS phase 9). */
export type PageRequest = {
  id: string
  cid: string
  kind: (typeof REQUEST_KINDS)[number]
  level: Level
  source: { by: 'mod' } | { by: 'script'; name: string }
  target: { kind: (typeof TARGET_KINDS)[number]; id: string; rev: number } | null
  fixed: FixedData
  state: (typeof REQUEST_STATES)[number]
  reason: string | null
  at: Time
  submittedAt: Time | null
  takenAt: Time | null
  doneAt: Time | null
  turnId: string | null
  turnsSeen: number
}

/** [SP_SESS_01_18] `sess/requests.json`. */
export type RequestLog = {
  version: number
  requests: PageRequest[]
  held: string[]
  batch: { ids: string[]; at: Time } | null
}

/** The three state files of a session, as the part holds them in memory. */
export type SessionState = { view: ViewState; measure: MeasureState; requests: RequestLog }

/** The names of the three state files. */
export type StateFile = keyof SessionState

/** [SP_SESS_01_06] The empty view state: no task, no plan, level `choice` ([SP_SESS_DEC_14]), mode `working`. */
export function emptyView(): ViewState {
  return {
    version: STATE_VERSION,
    task: null,
    plan: null,
    notes: [],
    offers: [],
    dialogs: [],
    taskMap: { objects: [], links: [] },
    planDraft: null,
    narration: { firstPrompt: null, events: [], groups: {}, unanswered: { plan: false, notes: [], groups: [] } },
    level: 'choice',
    mode: 'working',
    keeper: { lastCallAt: null, calls: 0, lastRemindAt: null },
    budgetWarned: [],
    sectionWarned: [],
    nextRev: 1,
    nextSeq: 1,
  }
}

/** [SP_SESS_01_07] The empty measurement: nothing measured yet (`savedAt` 0 marks no gap on load). */
export function emptyMeasure(): MeasureState {
  return {
    version: STATE_VERSION,
    startedAt: null,
    savedAt: 0,
    agents: [],
    stages: {},
    minutes: [],
    activity: [],
    focus: {},
    outside: {},
    recent: [],
    mainTools: 0,
    turn: null,
  }
}

/** [SP_SESS_01_18] The empty request log. */
export function emptyRequests(): RequestLog {
  return { version: STATE_VERSION, requests: [], held: [], batch: null }
}

/** The empty state of a session. */
export function emptyState(): SessionState {
  return { view: emptyView(), measure: emptyMeasure(), requests: emptyRequests() }
}

/** [SP_SESS_DEC_04] The stage of a plan that runs, if any: at most one, never one kept from an earlier plan. */
export function runningStageOf(plan: Plan | null): Stage | undefined {
  return plan?.stages.find(s => !s.earlierPlan && s.status === 'running')
}

/** The last attempt of a stage, if any. */
export function lastAttemptOf(stage: Stage): Attempt | undefined {
  return stage.attempts[stage.attempts.length - 1]
}

/** [SP_SESS_01_07] Zero tokens. */
export function noTokens(): Tokens {
  return { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }
}
