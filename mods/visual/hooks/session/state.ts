// [SP_SESS_02_06] [SP_SESS_03_01] [SP_SESS_03_02] The state of the session view part: its three files in the
// session folder (`sess/view.json`, `sess/measure.json`, `sess/requests.json`), read on the first change of a
// session and on a session switch (and then recovered: measure.ts), changed on one serial chain per session and
// written through one write queue per file (one write in flight, the next one with the newest state). A
// keeper's operation waits for its writes before its state stands; a measurement's reaction stands at once and
// `measure.json` follows at most every MEASURE_SAVE_MS. A missing file is the empty state; a file that does not
// read as JSON, fails its field check or has another `version` goes to `.bad` and the state starts empty; a file
// that is there but cannot be read is kept in memory as empty and never written over.

import { SnapshotQueue } from '../snapshotfile'
import { Chains, firstLine, type HostIO, messageOf, readJson, writeJson } from '../store'
import { MEASURE_SAVE_MS, STATE_VERSION } from './constants'
import { LayoutMemory } from './layout'
import { badBind, buildIndex, emptyMap, LINK_KINDS, type MapIndex, OBJECT_KINDS, type ProjectMap, readProjectMap, resolveMaps } from './map'
import { closeLostDialogs, type DialogRace } from './dialog'
import { refileOutside } from './focus'
import { type Changed, recover, type TurnMemory } from './measure'
import { emptyNarrator, type NarratorMemory } from './narrator'
import type { DeliveryPort, SessionIO } from './port'
import { requestsLoaded } from './requests'
import { loadedHostState } from './start'
import type { SessionSnapshot } from './snapshot'
import { isObjectId } from './text'
import {
  type AgentId, emptyMeasure, emptyRequests, emptyState, emptyView, type HostState, isPageSize, type KeeperEvent, LEVELS, MAP_VIEWS, type MeasureState, MODES, type PlanLimits, REQUEST_KINDS, REQUEST_STATES, type RequestLog,
  type SessionState, STAGE_STATUSES, type StateFile, type StripMarks, TARGET_KINDS, type Time, type ViewState,
} from './types'

/** [SP_SESS_01_02] The path of a state file in the session folder. */
export function statePath(dir: string, file: StateFile): string {
  return `${dir}/sess/${file}.json`
}

/** A plain copy of a state value (the state is JSON): a change works on its copy, never on the live state. */
export function copyOf<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

// --- Field checks: a file that fails them goes to `.bad` ([SP_SESS_02_06], «Читання»). ---

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const isStr = (v: unknown): v is string => typeof v === 'string'
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isInt = (v: unknown): v is number => Number.isInteger(v)
const isBool = (v: unknown): v is boolean => typeof v === 'boolean'
const orNull = <T>(check: (v: unknown) => v is T) => (v: unknown): v is T | null => v === null || check(v)
const oneOf = (...values: string[]) => (v: unknown): v is string => isStr(v) && values.includes(v)
const listOf = (check: (v: unknown) => boolean) => (v: unknown): boolean => Array.isArray(v) && v.every(check)
const recordOf = (check: (v: unknown) => boolean) => (v: unknown): boolean => isObj(v) && Object.values(v).every(check)

/** True when every named field passes its check. */
function fields(v: unknown, checks: Record<string, (x: unknown) => boolean>): boolean {
  if (!isObj(v)) return false
  for (const [name, check] of Object.entries(checks)) if (!check(v[name])) return false
  return true
}

// [SP_SESS_01_06] An attempt written before PL_SESS phase 15 also holds `accepted`: the field check passes over it.
const isAttempt = (v: unknown) => fields(v, {
  n: isInt, startedAt: isNum, endedAt: orNull(isNum), status: oneOf('running', 'done', 'skipped', 'failed'),
  reason: orNull(isStr),
})
const isItem = (v: unknown) => fields(v, {
  id: isStr, text: isStr, status: oneOf('open', 'closed'), by: oneOf('keeper', 'tasklist', 'agent'),
  key: orNull(isStr), at: isNum, closedAt: orNull(isNum),
})
const isStage = (v: unknown) => fields(v, {
  id: isStr, n: isInt, title: isStr, goal: orNull(isStr), status: oneOf(...STAGE_STATUSES),
  attempts: listOf(isAttempt), rev: isInt, earlierPlan: isBool, items: listOf(isItem), by: oneOf('keeper', 'narrator'),
  // [SP_SESS_01_06] `restart` (PL_SESS phase 21): absent in an older file.
  restart: x => x === undefined || x === null || fields(x, { reason: isStr, at: isNum }),
})
// [SP_SESS_01_06] A subagent's note (`by: agent`, PL_SESS phase 17) names its agent; no other note has the fields.
const isNote = (v: unknown) => fields(v, {
  id: isStr, stageId: orNull(isStr), attempt: orNull(isInt), text: isStr, by: oneOf('keeper', 'narrator', 'agent'), at: isNum,
  retold: orNull(isStr), retoldAt: orNull(isNum),
}) && ((v as Obj).by === 'agent'
  ? isStr((v as Obj).agent) && ((v as Obj).agentStage === undefined || orNull(isStr)((v as Obj).agentStage))
  : (v as Obj).agent === undefined && (v as Obj).agentStage === undefined)
// [SP_SESS_01_06] [SP_SESS_04_06] A subagent's plan and its stages.
const isAgentStage = (v: unknown) => fields(v, {
  id: isStr, title: isStr, goal: orNull(isStr), status: oneOf(...STAGE_STATUSES),
  attempt: x => isInt(x) && x >= 0, startedAt: orNull(isNum), endedAt: orNull(isNum), reason: orNull(isStr),
  // [SP_SESS_01_06] `auto` (PL_SESS phase 21): absent in an older file.
  auto: x => x === undefined || x === null || x === 'running' || x === 'planned',
})
const isAgentPlan = (v: unknown) => fields(v, {
  agent: isStr, rev: isInt, title: isStr, goal: orNull(isStr), stages: x => listOf(isAgentStage)(x) && (x as unknown[]).length >= 1,
  at: isNum, updatedAt: isNum,
})

/** [SP_SESS_01_20] [SP_SESS_02_37] A keeper's call that ended a stage. */
const isStageEnd = (v: unknown) => fields(v, {
  call: x => isStr(x) && x !== '', stages: x => listOf(st => fields(st, { id: isStr, attempt: isInt }))(x),
  task: isBool, at: isNum,
})

/** [SP_SESS_01_17] An offer as the operation `offer` and a page's choice write it. */
const isOffer = (v: unknown) => fields(v, {
  id: isStr, question: isStr,
  options: listOf(o => fields(o, { label: isStr, about: orNull(isStr), object: orNull(isStr) })),
  status: oneOf('open', 'answered', 'closed'), rev: isInt, openedAt: isNum, closedAt: orNull(isNum),
  answer: a => a === null || fields(a, { option: isInt, requestId: isStr }),
})
/** [SP_SESS_01_17] A dialog as the call of `AskUserQuestion` and its end write it. */
const isDialog = (v: unknown) => fields(v, {
  id: isStr, toolUseId: isStr,
  questions: listOf(q => fields(q, {
    question: isStr, header: orNull(isStr), options: listOf(o => fields(o, { label: isStr, description: orNull(isStr) })), multiSelect: isBool,
  })),
  status: oneOf('open', 'page', 'chat', 'closed'), answerable: isBool, rev: isInt, openedAt: isNum, closedAt: orNull(isNum),
})

/**
 * [SP_SESS_01_06] The view state through its field check; null for another version or shape. Offers and dialogs are
 * checked element by element ([SP_SESS_01_17]); the task map as the operation `map` writes it.
 */
export function asView(v: unknown): ViewState | null {
  const ok = fields(v, {
    version: x => x === STATE_VERSION,
    task: x => x === null || fields(x, { title: isStr, goal: orNull(isStr), by: oneOf('keeper', 'narrator'), startedAt: isNum }),
    plan: x => x === null || fields(x, {
      rev: isInt, source: oneOf('keeper', 'events', 'planmode'), stages: listOf(isStage), replacedAt: orNull(isNum),
    }),
    notes: listOf(isNote),
    offers: listOf(isOffer),
    dialogs: listOf(isDialog),
    // [SP_SESS_01_15] The task map as the operation `map` writes it: a hand-edited bind that is no bind never
    // reaches the pattern of `grep`.
    taskMap: x => fields(x, {
      objects: listOf(o => fields(o, {
        id: v => isStr(v) && isObjectId(v), name: isStr, kind: oneOf(...OBJECT_KINDS), about: v => v === undefined || isStr(v),
        bind: b => b === undefined || listOf(v => isStr(v) && badBind(v) === null)(b),
      })),
      links: listOf(l => fields(l, { from: isStr, to: isStr, kind: oneOf(...LINK_KINDS) })),
    }),
    planDraft: x => x === null || fields(x, { text: isStr, at: isNum }),
    narration: x => fields(x, {
      firstPrompt: orNull(isStr), events: listOf(e => fields(e, { at: isNum, text: isStr })), groups: recordOf(isStr),
      unanswered: u => fields(u, { plan: isBool, notes: listOf(isStr), groups: listOf(isStr) }),
      // [SP_SESS_01_06] [SP_SESS_DEC_44] Optional: a file written before PL_SESS phase 19 has neither.
      told: x => x === undefined || listOf(e => fields(e, { at: isNum, text: isStr }))(x),
      activityAt: x => x === undefined || orNull(isNum)(x),
    }),
    level: oneOf(...LEVELS),
    mode: oneOf(...MODES),
    // [SP_SESS_02_24] [SP_SESS_02_25] Optional: a file written before PL_SESS phase 14 has neither.
    mapView: x => x === undefined || oneOf(...MAP_VIEWS)(x),
    // [SP_SESS_02_26] Optional: a file written before PL_SESS phase 15 has none.
    openStages: x => x === undefined || listOf(isStr)(x),
    // [SP_SESS_01_06] Optional: a file written before PL_SESS phase 16 has none.
    stripClosed: x => x === undefined || isBool(x),
    // [SP_SESS_02_29] [SP_SESS_02_32] [SP_SESS_02_05] Optional: a file written before PL_SESS phase 17 has none.
    agentPlans: x => x === undefined || listOf(isAgentPlan)(x),
    openAgents: x => x === undefined || listOf(isStr)(x),
    agentHints: x => x === undefined || listOf(isStr)(x),
    // [SP_SESS_01_20] Optional: a file written before PL_SESS phase 25 has none.
    ends: x => x === undefined || listOf(isStageEnd)(x),
    // [SP_SESS_DEC_41] Optional: a file written before it has none.
    pageSize: x => x === undefined || (isObj(x) && Object.keys(x).length === 2 && isPageSize(x.width, x.rem)),
    keeper: x => fields(x, {
      lastCallAt: orNull(isNum), calls: isInt, lastRemindAt: orNull(isNum), mapHintAt: v => v === undefined || v === null || isNum(v),
    }),
    budgetWarned: listOf(isStr),
    sectionWarned: listOf(isStr),
    nextRev: x => isInt(x) && x >= 1,
    nextSeq: x => isInt(x) && x >= 1,
  })
  return ok ? (v as ViewState) : null
}

const isTokens = (v: unknown) => fields(v, { input: isNum, output: isNum, cacheRead: isNum, cacheWrite: isNum })
// [SP_SESS_01_20] The use of an agent in a stage; every field that holds it is optional: a file written before PL_SESS phase 25 has none.
const isFileUse = (v: unknown) => fields(v, { read: listOf(isStr), changed: listOf(isStr), over: x => x === undefined || x === true })
const isMainUse = (v: unknown) => fields(v, { kinds: recordOf(isInt), files: isFileUse, skills: listOf(isStr) })
const isNode = (v: unknown) => fields(v, {
  id: isStr, parent: orNull(isStr), type: isStr, description: isStr, background: orNull(isBool),
  status: oneOf('running', 'waiting', 'done', 'failed', 'stopped'), startedAt: isNum, endedAt: orNull(isNum),
  stageId: orNull(isStr), attempt: orNull(isInt), turns: isInt, time: isNum, usage: isTokens, tools: isInt,
  toolKinds: recordOf(isInt), color: isInt, turnAt: x => x === undefined || x === null || isNum(x),
  files: x => x === undefined || isFileUse(x), skills: x => x === undefined || listOf(isStr)(x),
})
// [SP_SESS_01_07] [SP_SESS_02_30] An action note of a tool call.
const isAction = (v: unknown) => fields(v, {
  id: isStr, agent: isStr, tool: isStr, text: isStr, from: oneOf('call', 'mod'), stageId: orNull(isStr), attempt: orNull(isInt),
  at: isNum, endedAt: orNull(isNum), failed: isBool,
})
const isMetric = (v: unknown) => fields(v, {
  n: isInt, time: isNum, mainUsage: isTokens, subUsage: isTokens, mainTime: isNum, subTime: isNum, tools: isInt,
  main: x => x === undefined || isMainUse(x),
})

/**
 * [SP_SESS_01_07] The measurement through its field check: the agent tree, the attempts' metrics, the minute
 * buckets and the activity by their fields; focus, paths outside the map and the focus log by their outer
 * shape (PL_SESS phase 3 checks their elements).
 */
export function asMeasure(v: unknown): MeasureState | null {
  const ok = fields(v, {
    version: x => x === STATE_VERSION, startedAt: orNull(isNum), savedAt: isNum, agents: listOf(isNode),
    stages: recordOf(listOf(isMetric)), minutes: listOf(m => fields(m, { at: isNum, tokens: isNum, tools: isInt })),
    activity: listOf(a => fields(a, { kind: oneOf('work', 'person', 'gap'), from: isNum, to: orNull(isNum) })),
    focus: recordOf(isObj), outside: recordOf(isObj), recent: listOf(isObj), mainTools: isInt,
    // A file written before PL_SESS phase 2 has no `turn`: it reads as null.
    turn: x => x === undefined || x === null || fields(x, { turnId: isStr, split: isNum, tools: t => t === undefined || isInt(t), usage: u => u === undefined || isTokens(u), since: x => x === undefined || isNum(x), use: x => x === undefined || isMainUse(x) }),
    // [SP_SESS_02_30] [SP_SESS_02_03] Optional: a file written before PL_SESS phase 17 has neither.
    actions: x => x === undefined || listOf(isAction)(x),
    context: x => x === undefined || x === null || fields(x, { tokens: isNum, window: orNull(isNum), at: isNum }),
  })
  if (!ok) return null
  const m = v as MeasureState
  if (m.turn === undefined) m.turn = null
  return m
}

const isTarget = (v: unknown) => v === null || fields(v, { kind: oneOf(...TARGET_KINDS), id: isStr, rev: isInt })
const isSource = (v: unknown) => fields(v, { by: oneOf('mod') }) || fields(v, { by: oneOf('script'), name: isStr })
const isRequest = (v: unknown) => fields(v, {
  id: isStr, cid: isStr, kind: oneOf(...REQUEST_KINDS), level: oneOf(...LEVELS),
  source: isSource, target: isTarget, fixed: isObj, state: oneOf(...REQUEST_STATES),
  reason: orNull(isStr), at: isNum, submittedAt: orNull(isNum), takenAt: orNull(isNum), doneAt: orNull(isNum),
  turnId: orNull(isStr), turnsSeen: isInt,
})

/**
 * [SP_SESS_01_18] A log written before PL_SESS phase 15 may hold requests of the kind `accept` (the mark «accepted»,
 * gone since): they leave the log, and their ids leave `held` and `batch.ids`; a batch left without ids is null.
 */
function withoutAccepts(v: unknown): unknown {
  if (!isObj(v) || !Array.isArray(v.requests)) return v
  const isAccept = (r: unknown): boolean => isObj(r) && r.kind === 'accept'
  const gone = new Set<unknown>(v.requests.filter(isAccept).map(r => (r as Obj).id))
  if (gone.size === 0) return v
  const kept = (ids: unknown): unknown => (Array.isArray(ids) ? ids.filter(id => !gone.has(id)) : ids)
  const batch = isObj(v.batch) ? { ...v.batch, ids: kept(v.batch.ids) } : v.batch
  return {
    ...v,
    requests: v.requests.filter(r => !isAccept(r)),
    held: kept(v.held),
    batch: isObj(batch) && Array.isArray(batch.ids) && batch.ids.length === 0 ? null : batch,
  }
}

/** [SP_SESS_01_18] The request log through its field check, its requests by their fields (PL_SESS phase 9). */
export function asRequests(v: unknown): RequestLog | null {
  const log = withoutAccepts(v)
  const ok = fields(log, {
    version: x => x === STATE_VERSION, requests: listOf(isRequest), held: listOf(isStr),
    batch: x => x === null || fields(x, { ids: listOf(isStr), at: isNum }),
  })
  return ok ? (log as RequestLog) : null
}

/** One state file: its check and its empty form. */
const FILES: { [K in StateFile]: { check: (v: unknown) => SessionState[K] | null; empty: () => SessionState[K] } } = {
  view: { check: asView, empty: emptyView },
  measure: { check: asMeasure, empty: emptyMeasure },
  requests: { check: asRequests, empty: emptyRequests },
}
const FILE_NAMES = Object.keys(FILES) as StateFile[]

/**
 * [SP_SESS_02_06] The write queue of one file: one write in flight; a value queued meanwhile replaces an
 * older queued one, so the next write carries the newest state. A waiter learns whether a write that carried
 * its value (or a newer one) succeeded.
 */
class WriteQueue {
  private pending: { value: unknown; waiters: ((ok: boolean) => void)[] } | null = null
  private busy = false

  write(host: HostIO, path: string, value: unknown): Promise<boolean> {
    return new Promise(resolve => {
      if (this.pending) {
        this.pending.value = value
        this.pending.waiters.push(resolve)
      } else {
        this.pending = { value, waiters: [resolve] }
      }
      if (!this.busy) void this.pump(host, path)
    })
  }

  private async pump(host: HostIO, path: string): Promise<void> {
    this.busy = true
    try {
      while (this.pending) {
        const { value, waiters } = this.pending
        this.pending = null
        let ok = true
        try {
          await writeJson(host, path, value)
        } catch (e) {
          ok = false
          host.debug(`visual: session view: ${path} not written: ${firstLine(messageOf(e))}`)
        }
        for (const done of waiters) done(ok)
      }
    } finally {
      // A queue never stays busy: a later write of the file would wait forever and block the chain.
      this.busy = false
    }
  }
}

/** What a commit gave: written and taken, or why not. */
export type Committed = { ok: true } | { ok: false; reason: string }

/**
 * [SP_SESS_01_08] [SP_SESS_02_06] The part's memory in the module: the loaded session and its state, the
 * chain of changes, the write queues, and the module-only fields of §01_08 this phase uses. It is lost with a
 * reload of the module; the state comes back from the files.
 */
export class SessionMemory implements TurnMemory {
  /** The session folder whose state is loaded; null before the first change. */
  dir: string | null = null
  /** The state as the last committed change left it. */
  state: SessionState = emptyState()
  /** Files that were there but could not be read: kept empty in memory, never written over. */
  readonly unreadable = new Set<StateFile>()
  /** [SP_SESS_01_08] The page snapshot must be rewritten: set by markDue, which wakes the render. */
  snapshotDue = false
  /** [SP_SESS_02_12] What markDue calls: a render planned on the port of `session.start` (register.tsx); null in the tests. */
  wake: (() => void) | null = null
  /** [SP_SESS_04_03] The layout in force and its working version (the project's, kept across sessions). */
  readonly layout = new LayoutMemory()
  /** [SP_SESS_01_16] The strip as last rendered; '' before the first render. */
  strip = ''
  /** [SP_SESS_02_15] The band's Markdown: the strip with the page's state linked to this session's running page. */
  stripText = ''
  /** [SP_SESS_01_08] [SP_SESS_01_16] The marks of the strip's buttons: a failed open until the next press, the address copied. */
  stripMarks: StripMarks = { openFailed: false, copied: null }
  /** [SP_SESS_01_08] [SP_SESS_02_27] The session's state by the last `session.state` event; null until the first one after a load. */
  host: HostState | null = null
  /** [SP_SESS_01_08] [SP_SESS_02_35] The plan's limits by the host's last word; the account's, so another session loaded leaves them. */
  limits: PlanLimits | null = null
  /** [SP_SESS_01_08] [SP_SESS_02_35] The moment of the limits' timer in force; null without one. */
  limitsDueAt: Time | null = null
  /** [SP_SESS_02_35] Arms that timer on the port of `session.start`. */
  armLimits: (() => void) | null = null
  /** [SP_SESS_01_08] [SP_SESS_02_28] The first surface the part saw (`session.start` or `AbovePrompt`); null without one. */
  surface: string | null = null
  /** [SP_SESS_01_08] [SP_SESS_02_28] The session folder the part already started the page for by itself. */
  autoStarted: string | null = null
  /** [SP_SESS_02_28] The part's own start runs in this module instance (a second sign waits for none). */
  autoRunning = false
  /** [SP_SESS_02_12] The last render and whether a render is planned. */
  lastRenderAt = Number.NEGATIVE_INFINITY
  renderArmed = false
  /** When the armed render's timer is due (a timer overdue by SNAPSHOT_MIN_MS is planned again). */
  renderDueAt = Number.NEGATIVE_INFINITY
  /** [SP_SESS_01_10] The writes of `page/session.json` and the body the next write takes. */
  readonly snap = new SnapshotQueue()
  pending: { dir: string; body: SessionSnapshot } | null = null
  /** [SP_SESS_01_08] [SP_SESS_02_04] The narrator's state; a new one with each session read anew. */
  narrator: NarratorMemory = emptyNarrator()
  /** [SP_SESS_02_04] The language of the page for the narrator (`Page.lang`; the layout gives it from PL_SESS phase 7). */
  lang: 'en' | 'uk' = 'en'
  /** [SP_SESS_01_08] The main agent's running turn. */
  mainTurn: TurnMemory['mainTurn'] = null
  /** [SP_SESS_01_08] The subagents' running turns. */
  agentTurns: TurnMemory['agentTurns'] = {}
  /** [SP_SESS_01_08] A main turn was seen since the load. */
  turnSeen = false
  /**
   * [SP_SESS_01_08] [SP_SESS_DEC_53] The launch window: the time of the main agent's first `Agent` call since which it
   * called no tool but `Agent` and `session_view` and its turn did not end; null — none.
   */
  launchAt: Time | null = null
  /** [SP_SESS_01_08] Open connections of the page by its server's report; PL_SESS phase 8 feeds it, 0 until then. */
  clients = 0
  /**
   * [SP_SESS_01_20] [SP_SESS_02_38] [SP_SESS_DEC_58] The text each resource summary card last drew, by its call: what
   * the card shows once its stages have left the plan; a reload of the module or another session loses them.
   */
  readonly summaryTexts = new Map<string, string>()
  /** [SP_SESS_02_20] The delivery's port, bound to `$` of `session.start` (register.tsx); null: requests stay held. */
  deliver: DeliveryPort | null = null
  /** [SP_SESS_02_20] Main `turn.start`s seen by this module: a delivery's timer finds whether a turn started since. */
  mainStarts = 0
  /** [SP_SESS_02_20] Deliveries a change planned: they run once the change stands (drainOutbox). */
  readonly outbox: (() => void)[] = []
  /** [SP_SESS_02_22] The races of the loaded session's dialogs, by dialog id; lost with a reload or a switch of session. */
  readonly races = new Map<string, DialogRace>()
  /** [SP_SESS_02_05] The last reminder, set at once in the hook: two close calls never both remind. */
  remindAt: Time | null = null
  /** [SP_SESS_02_05] The subagents reminded to declare a plan, set at once in the hook as `remindAt` is (the state's list follows on the chain). */
  agentHinted = new Set<AgentId>()
  /** [SP_SESS_02_25] The session folder whose hint about a missing map went, set at once in the hook as `remindAt` is. */
  mapHintDir: string | null = null
  /**
   * [SP_SESS_01_08] [SP_SESS_02_05] [SP_SESS_DEC_52] The keeper's events since its last call that usually bound
   * stages (a subagent's end, a commit), waiting for a reminder; a reload loses them (then no reminder by them).
   */
  keeperEvents: KeeperEvent[] = []
  /** [SP_SESS_02_10] The project's map of the last read. */
  project: ProjectMap = { status: 'none', map: emptyMap(), reason: null }
  /** [SP_SESS_02_14] The index of the project's map and the loaded session's task map; null without a read or a root. */
  maps: MapIndex | null = null
  /** The session folder the index was built for. */
  private mapsDir: string | null = null
  /** [SP_SESS_02_06] When `measure.json` was last queued for a write, and whether the measurement changed since. */
  private measureQueuedAt = Number.NEGATIVE_INFINITY
  private measureDirty = false
  private readonly chains = new Chains()
  private readonly queues = new Map<string, WriteQueue>()

  /** [SP_SESS_02_12] The snapshot (and the strip) must be drawn again: marks it and wakes the render. */
  markDue(): void {
    this.snapshotDue = true
    this.wake?.()
  }

  /**
   * [SP_SESS_02_27] [SP_SESS_DEC_32] The host's own record at the module's load (`$.session.info().state`): it fills
   * `host` when no `session.state` came first, and a change marks the snapshot due.
   */
  loadHost(state: { status: HostState['status']; waitingFor?: string } | undefined, now: Time): void {
    const before = this.host
    this.host = loadedHostState(before, state, now)
    if (this.host !== before) this.markDue()
  }

  /** [SP_SESS_02_35] New limits: the snapshot is due and the idle timer is set by them; no state file changes. */
  setLimits(next: PlanLimits | null): Changed {
    if (next !== null || this.limits !== null) {
      this.limits = next
      this.markDue()
      this.armLimits?.()
    }
    return { view: false, measure: false }
  }

  /** [SP_SESS_02_06] Runs one change on the session's chain: a change waits for the one before it. */
  chain<T>(work: () => Promise<T>): Promise<T> {
    return this.chains.run('session', work)
  }

  /**
   * [SP_SESS_02_06] Makes `dir` the loaded session (call it on the chain): another folder is read anew and
   * recovered (a gap, waiting nodes, the module's turn memory cleared), its maps read (a held request about an
   * object is checked against them), and its held page requests delivered; the same one retries only its
   * unreadable files.
   */
  async ready(io: SessionIO, dir: string): Promise<void> {
    const host = io.host
    if (dir !== this.dir) {
      this.dir = dir
      this.state = emptyState()
      this.unreadable.clear()
      this.narrator = emptyNarrator()
      // A race belongs to its session: the hook that holds it ends by the host's answer.
      this.races.clear()
      // [SP_SESS_01_08] The keeper's events belong to their session too.
      this.keeperEvents = []
      // [SP_SESS_01_20] And so do the texts of its summary cards.
      this.summaryTexts.clear()
      this.markDue()
      this.measureDirty = false
      this.measureQueuedAt = Number.NEGATIVE_INFINITY
      for (const file of FILE_NAMES) await this.load(host, dir, file)
      if (recover(this.state, this, host.now()).measure) this.measureDirty = true
      // [SP_SESS_02_06] No race is left after a load: the dialogs still open are closed.
      const lost = closeLostDialogs(this.state.view, host.now())
      // [SP_SESS_02_06] No delivery waits after a load; the held requests go at once, checked against this session's maps.
      await this.mapsReady(io, dir)
      const loaded = requestsLoaded(this.state, this, host.now())
      this.save(host, dir, { ...loaded, view: loaded.view || lost }, false)
      this.drainOutbox(host)
      return
    }
    for (const file of [...this.unreadable]) await this.load(host, dir, file)
  }

  /**
   * [SP_SESS_02_03] [SP_SESS_02_06] One reaction of the measurement (or the reminder's mark) as a step of the
   * session's chain; the hook that raised it does not wait for it. The reaction changes the state in place (no
   * refusal to roll back);
   * `view.json` is queued after each change, `measure.json` at most every MEASURE_SAVE_MS and at once with
   * `flush` (the main agent's `turn.complete`). A failure leaves one debug line (rule ERR-01). It resolves true when
   * the reaction ran.
   */
  react(io: SessionIO, reaction: (s: SessionState, mem: SessionMemory) => Changed, flush = false, needsMaps = false): Promise<boolean> {
    // Rule CONC-01: the folder is taken at the event; the step may run after a `/clear`.
    const taken = io.folder()
    return this.chain(async () => {
      const folder = await taken
      if (!('dir' in folder)) {
        io.host.debug(`visual: session view not measured: ${folder.reason}`)
        return false
      }
      await this.ready(io, folder.dir)
      if (needsMaps) await this.mapsReady(io, folder.dir)
      this.outbox.length = 0
      const changed = reaction(this.state, this)
      // [SP_SESS_02_12] The page shows the measurement too: any file's change redraws it.
      if (changed.view || changed.measure || changed.requests) this.markDue()
      this.save(io.host, folder.dir, changed, flush)
      this.drainOutbox(io.host)
      return true
    }).catch((err: unknown) => {
      io.host.debug(`visual: session view not measured: ${firstLine(messageOf(err))}`)
      return false
    })
  }

  /**
   * [SP_SESS_02_20] A change a deferred action asks for (a delivery's timer, the host's answer to it) as a step of the
   * chain, for the session it was made in: another session loaded since leaves it. It stands at once, as a reaction.
   */
  later(host: HostIO, dir: string, reaction: (s: SessionState, mem: SessionMemory) => Changed): Promise<void> {
    return this.chain(async () => {
      if (this.dir !== dir) return
      this.outbox.length = 0
      const changed = reaction(this.state, this)
      if (changed.view || changed.measure || changed.requests) this.markDue()
      this.save(host, dir, changed, false)
      this.drainOutbox(host)
    }).catch((err: unknown) => {
      host.debug(`visual: session view: page requests not updated: ${firstLine(messageOf(err))}`)
    })
  }

  /** [SP_SESS_02_20] Runs the deliveries the change that now stands planned; a failure leaves one debug line (rule ERR-01). */
  drainOutbox(host: HostIO): void {
    const due = this.outbox.splice(0)
    for (const run of due) {
      try {
        run()
      } catch (err) {
        host.debug(`visual: session view: page requests not delivered: ${firstLine(messageOf(err))}`)
      }
    }
  }

  /**
   * [SP_SESS_02_06] «Читання»: loads the session of the event (a session start or switch) as a step of the chain,
   * the folder taken at the event (rule CONC-01); a failure leaves one debug line (rule ERR-01).
   */
  loadFrom(io: SessionIO): Promise<void> {
    const taken = io.folder()
    return this.chain(async () => {
      const folder = await taken
      if ('dir' in folder) {
        await this.ready(io, folder.dir)
        await this.mapsReady(io, folder.dir)
      } else io.host.debug(`visual: session view state not loaded: ${folder.reason}`)
    }).catch((err: unknown) => {
      io.host.debug(`visual: session view state not loaded: ${firstLine(messageOf(err))}`)
    })
  }

  /**
   * [SP_SESS_02_10] Reads `.session-view/map.json` again (call it on the chain); the index follows with indexMaps.
   * Without a project root the project's map is none.
   */
  async readProject(io: SessionIO): Promise<void> {
    const root = await io.root()
    this.project = root === undefined ? { status: 'none', map: emptyMap(), reason: null } : await readProjectMap(io.host, root)
    // Rule ERR-01: the reason also reaches the keeper with the next answer of `map` (and `layout`).
    if (this.project.status === 'invalid') io.host.debug(`visual: session view: MAP_INVALID — ${this.project.reason}`)
  }

  /**
   * [SP_SESS_01_15] [SP_SESS_02_14] Builds the index of the project's map of the last read and the loaded task map:
   * `id:` resolved, «no match» marked (one `grep`, one `git ls-files`). Without a project root there is no index
   * and no focus, with one debug line (rule ERR-01).
   */
  async indexMaps(io: SessionIO, dir: string): Promise<void> {
    // The index is this folder's or none: a failed read never leaves another session's index (it is tried again
    // with the next `map` or session switch, not on every call).
    this.maps = null
    this.mapsDir = dir
    try {
      const root = await io.root()
      if (root === undefined) {
        io.host.debug('visual: session view: the project root is unknown; no map and no focus')
        return
      }
      const task = this.state.view.taskMap
      this.maps = buildIndex(root, this.project.map, task, await resolveMaps(io.host, root, this.project.map, task), text => io.host.debug(text))
      // [SP_SESS_02_14] A map made or changed in the session takes the paths touched before it.
      if (this.dir === dir && refileOutside(this.state.measure, this.maps)) {
        this.save(io.host, dir, { view: false, measure: true }, false)
        this.markDue()
      }
    } catch (err) {
      io.host.debug(`visual: session view: the maps are not read: ${firstLine(messageOf(err))}`)
    }
  }

  /** [SP_SESS_02_10] The maps read for the loaded session: on the first need and after a session switch (call it on the chain). */
  async mapsReady(io: SessionIO, dir: string): Promise<void> {
    if (this.mapsDir === dir) return
    await this.readProject(io)
    await this.indexMaps(io, dir)
  }

  /**
   * [SP_SESS_02_06] The measurement a keeper's operation changed (an attempt's bucket and time, a turn's share)
   * stands once the operation's `view.json` is written, and goes to disk by the measurement's own rule: a
   * problem with `measure.json` never refuses the keeper (call it on the chain).
   */
  takeMeasure(host: HostIO, dir: string, measure: MeasureState): void {
    if (this.dir !== dir) return
    this.state = { ...this.state, measure }
    this.save(host, dir, { view: false, measure: true }, false)
  }

  /** [SP_SESS_02_06] Queues the writes of a change that stands at once (a measurement, the narrator's answer); an unreadable file is not written over. */
  save(host: HostIO, dir: string, changed: Changed, flush: boolean): void {
    if (changed.view && !this.unreadable.has('view')) void this.queue(statePath(dir, 'view')).write(host, statePath(dir, 'view'), this.state.view)
    if (changed.requests && !this.unreadable.has('requests')) void this.queue(statePath(dir, 'requests')).write(host, statePath(dir, 'requests'), this.state.requests)
    if (changed.measure) this.measureDirty = true
    const now = host.now()
    if (!this.measureDirty || this.unreadable.has('measure')) return
    if (!flush && now - this.measureQueuedAt < MEASURE_SAVE_MS) return
    this.measureDirty = false
    this.measureQueuedAt = now
    this.state.measure.savedAt = now
    void this.queue(statePath(dir, 'measure')).write(host, statePath(dir, 'measure'), this.state.measure).then(ok => {
      // A failed write is tried again with the next one ([SP_SESS_02_06], «Запис»).
      if (!ok) this.measureDirty = true
    })
  }

  /** Reads one state file into the state by the rules of [SP_SESS_02_06], «Читання». */
  private async load<K extends StateFile>(host: HostIO, dir: string, file: K): Promise<void> {
    const { check, empty } = FILES[file] as { check: (v: unknown) => SessionState[K] | null; empty: () => SessionState[K] }
    try {
      const value = (await readJson(host, statePath(dir, file), check)) ?? empty()
      this.state = { ...this.state, [file]: value }
      this.unreadable.delete(file)
    } catch (e) {
      if (!this.unreadable.has(file)) host.debug(`visual: session view: ${file}.json unreadable: ${firstLine(messageOf(e))}`)
      this.state = { ...this.state, [file]: empty() }
      this.unreadable.add(file)
    }
  }

  /**
   * [SP_SESS_02_06] Writes the changed files of one change and, once each write succeeded, takes them as the
   * state (rule CONC-02: nothing is taken before the last check). An unreadable file is not written over. When
   * one file of several fails, the files already written get their state before the change back, so a failed
   * write leaves no change on disk either (a reload would read it).
   */
  async commit(host: HostIO, dir: string, next: Partial<SessionState>): Promise<Committed> {
    const files = Object.keys(next) as StateFile[]
    const locked = files.find(file => this.unreadable.has(file))
    if (locked) return { ok: false, reason: `sess/${locked}.json cannot be read; it is not written over` }
    if (next.measure) next = { ...next, measure: { ...next.measure, savedAt: host.now() } }
    const write = (file: StateFile, value: unknown) => this.queue(statePath(dir, file)).write(host, statePath(dir, file), value)
    const written = await Promise.all(files.map(file => write(file, next[file])))
    const failed = files.filter((_, i) => !written[i])
    if (failed.length > 0) {
      const done = files.filter((_, i) => written[i])
      if (this.dir === dir) await Promise.all(done.map(file => write(file, this.state[file])))
      return { ok: false, reason: `${failed.map(f => `sess/${f}.json`).join(', ')} not written` }
    }
    if (this.dir === dir) {
      this.state = { ...this.state, ...next }
      // The measurement written with the change holds every reaction before it.
      if (next.measure) {
        this.measureDirty = false
        this.measureQueuedAt = next.measure.savedAt
      }
    }
    return { ok: true }
  }

  private queue(path: string): WriteQueue {
    let q = this.queues.get(path)
    if (!q) {
      q = new WriteQueue()
      this.queues.set(path, q)
    }
    return q
  }
}
