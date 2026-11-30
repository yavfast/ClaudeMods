// [SP_SESS_02_06] [SP_SESS_03_01] [SP_SESS_03_02] The state of the session view part: its three files in the
// session folder (`sess/view.json`, `sess/measure.json`, `sess/requests.json`), read on the first change of a
// session and on a session switch, changed on one serial chain per session and written through one write queue
// per file (one write in flight, the next one with the newest state). A missing file is the empty state; a
// file that does not read as JSON, fails its field check or has another `version` goes to `.bad` and the state
// starts empty; a file that is there but cannot be read is kept in memory as empty and never written over.

import { Chains, firstLine, type HostIO, messageOf, readJson, writeJson } from '../store'
import { STATE_VERSION } from './constants'
import {
  emptyMeasure, emptyRequests, emptyState, emptyView, type MeasureState, type RequestLog, type SessionState,
  type StateFile, type Time, type ViewState,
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

const isAttempt = (v: unknown) => fields(v, {
  n: isInt, startedAt: isNum, endedAt: orNull(isNum), status: oneOf('running', 'done', 'skipped', 'failed'),
  reason: orNull(isStr), accepted: (a: unknown) => a === null || fields(a, { at: isNum, by: isStr, requestId: isStr }),
})
const isItem = (v: unknown) => fields(v, {
  id: isStr, text: isStr, status: oneOf('open', 'closed'), by: oneOf('keeper', 'tasklist', 'agent'),
  key: orNull(isStr), at: isNum, closedAt: orNull(isNum),
})
const isStage = (v: unknown) => fields(v, {
  id: isStr, n: isInt, title: isStr, goal: orNull(isStr), status: oneOf('planned', 'running', 'done', 'skipped', 'failed'),
  attempts: listOf(isAttempt), rev: isInt, earlierPlan: isBool, items: listOf(isItem), by: oneOf('keeper', 'narrator'),
})
const isNote = (v: unknown) => fields(v, {
  id: isStr, stageId: orNull(isStr), attempt: orNull(isInt), text: isStr, by: oneOf('keeper', 'narrator'), at: isNum,
  retold: orNull(isStr), retoldAt: orNull(isNum),
})

/**
 * [SP_SESS_01_06] The view state through its field check; null for another version or shape. Offers, dialogs
 * and the task map are checked for their outer shape; their phases (9, 10, 3) check their elements.
 */
export function asView(v: unknown): ViewState | null {
  const ok = fields(v, {
    version: x => x === STATE_VERSION,
    task: x => x === null || fields(x, { title: isStr, goal: orNull(isStr), by: oneOf('keeper', 'narrator'), startedAt: isNum }),
    plan: x => x === null || fields(x, {
      rev: isInt, source: oneOf('keeper', 'events', 'planmode'), stages: listOf(isStage), replacedAt: orNull(isNum),
    }),
    notes: listOf(isNote),
    offers: listOf(isObj),
    dialogs: listOf(isObj),
    taskMap: x => fields(x, { objects: listOf(isObj), links: listOf(isObj) }),
    planDraft: x => x === null || fields(x, { text: isStr, at: isNum }),
    narration: x => fields(x, {
      firstPrompt: orNull(isStr), events: listOf(e => fields(e, { at: isNum, text: isStr })), groups: recordOf(isStr),
      unanswered: u => fields(u, { plan: isBool, notes: listOf(isStr), groups: listOf(isStr) }),
    }),
    level: oneOf('presentation', 'choice', 'full'),
    mode: oneOf('presentation', 'working'),
    keeper: x => fields(x, { lastCallAt: orNull(isNum), calls: isInt, lastRemindAt: orNull(isNum) }),
    budgetWarned: listOf(isStr),
    sectionWarned: listOf(isStr),
    nextRev: x => isInt(x) && x >= 1,
    nextSeq: x => isInt(x) && x >= 1,
  })
  return ok ? (v as ViewState) : null
}

/** [SP_SESS_01_07] The measurement through its field check (outer shape; PL_SESS phase 2 checks the elements). */
export function asMeasure(v: unknown): MeasureState | null {
  const ok = fields(v, {
    version: x => x === STATE_VERSION, startedAt: orNull(isNum), savedAt: isNum, agents: listOf(isObj),
    stages: recordOf(listOf(isObj)), minutes: listOf(isObj), activity: listOf(isObj), focus: recordOf(isObj),
    outside: recordOf(isObj), recent: listOf(isObj), mainTools: isInt,
  })
  return ok ? (v as MeasureState) : null
}

/** [SP_SESS_01_18] The request log through its field check (outer shape; PL_SESS phase 9 checks the elements). */
export function asRequests(v: unknown): RequestLog | null {
  const ok = fields(v, {
    version: x => x === STATE_VERSION, requests: listOf(isObj), held: listOf(isStr),
    batch: x => x === null || fields(x, { ids: listOf(isStr), at: isNum }),
  })
  return ok ? (v as RequestLog) : null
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
export class SessionMemory {
  /** The session folder whose state is loaded; null before the first change. */
  dir: string | null = null
  /** The state as the last committed change left it. */
  state: SessionState = emptyState()
  /** Files that were there but could not be read: kept empty in memory, never written over. */
  readonly unreadable = new Set<StateFile>()
  /** [SP_SESS_01_08] The page snapshot must be rewritten. */
  snapshotDue = false
  /** [SP_SESS_02_02] The last stage boundary, for the narrator (PL_SESS phase 4). */
  lastBoundaryAt: Time | null = null
  private readonly chains = new Chains()
  private readonly queues = new Map<string, WriteQueue>()

  /** [SP_SESS_02_06] Runs one change on the session's chain: a change waits for the one before it. */
  chain<T>(work: () => Promise<T>): Promise<T> {
    return this.chains.run('session', work)
  }

  /**
   * [SP_SESS_02_06] Makes `dir` the loaded session (call it on the chain): another folder is read anew, the
   * same one retries only its unreadable files.
   */
  async ready(host: HostIO, dir: string): Promise<void> {
    if (dir !== this.dir) {
      this.dir = dir
      this.state = emptyState()
      this.unreadable.clear()
      this.lastBoundaryAt = null
      this.snapshotDue = true
      for (const file of FILE_NAMES) await this.load(host, dir, file)
      return
    }
    for (const file of [...this.unreadable]) await this.load(host, dir, file)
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
    if (this.dir === dir) this.state = { ...this.state, ...next }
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
