// [SP_LIM_01_06] [SP_LIM_03_02] The mod's files under `~/.claude/usage-limits/`: the state of a session (one chain of
// changes, kept in memory and written after each), the machine's weekly question, and the sweep of old session files.

import { DAY_MS, KEEP_DAYS } from './texts'
import { EMPTY_STATE, type Kind, type SessionState, type Stage, type StopRecord, type StopRequest, type Time, type WindowState } from './types'
import { KINDS, sameWindow } from './windows'

/** The files as the host gives them; bound in register.ts. */
export type StateIO = {
  /** The text, or null when there is no file. */
  read(path: string): Promise<string | null>
  /** Replaces the file whole, mode 600, its folders 700. */
  write(path: string, text: string): Promise<void>
  /** The files of a folder; empty when there is none. */
  list(dir: string): Promise<{ name: string; mtimeMs: number }[]>
  remove(path: string): Promise<void>
  now(): Time
  debug(line: string): void
}

const VERSION = 1
const SESSION_ID = /^[A-Za-z0-9_-]+$/
const SESSIONS = 'sessions'
const SHARED = 'shared.json'

export const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e))

/** [SP_LIM_01_06] The file of a session; null for an id that names no file: its state lives in memory only. */
export const sessionPath = (root: string | null, id: string): string | null => (root !== null && SESSION_ID.test(id) ? `${root}/${SESSIONS}/${id}.json` : null)

// ---------------------------------------------------------------------------------------------------------------
// The form on disk
// ---------------------------------------------------------------------------------------------------------------

type Fields = Record<string, unknown>

const isObject = (v: unknown): v is Fields => typeof v === 'object' && v !== null && !Array.isArray(v)
const isTime = (v: unknown): v is Time => typeof v === 'number' && Number.isFinite(v)
const isTimeOrNull = (v: unknown): v is Time | null => v === null || isTime(v)
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0
const isKind = (v: unknown): v is Kind => KINDS.some(k => k === v)
const isStage = (v: unknown): v is Stage => v === 'normal' || v === 'careful' || v === 'stop'
const isText = (v: unknown): v is string => typeof v === 'string'
const flags = (v: Fields, names: readonly string[]): boolean => names.every(n => typeof v[n] === 'boolean')

function parseWindow(v: unknown): WindowState | null {
  if (!isObject(v) || !isKind(v.kind) || !isTimeOrNull(v.resetsAt) || !isStage(v.stage)) return null
  if (!flags(v, ['toldCareful', 'toldStop', 'owesClear'])) return null
  const { kind, resetsAt, stage, toldCareful, toldStop, owesClear } = v as WindowState
  return { kind, resetsAt, stage, toldCareful, toldStop, owesClear }
}

function parseRequest(v: unknown): StopRequest | null {
  if (!isObject(v) || !isKind(v.kind) || !isTimeOrNull(v.resetsAt) || !isTime(v.openedAt)) return null
  if (!flags(v, ['delivered', 'answered', 'closed', 'quiet'])) return null
  const { kind, resetsAt, openedAt, delivered, answered, closed, quiet } = v as StopRequest
  return { kind, resetsAt, openedAt, delivered, answered, closed, quiet, agents: new Map(), signalled: new Set(), ended: new Set(), waitUntil: null }
}

function parseRecord(v: unknown): StopRecord | null {
  if (!isObject(v) || !isCount(v.seq) || (v.by !== 'agent' && v.by !== 'mod')) return null
  if (v.why !== 'asked' && v.why !== 'silent' && v.why !== 'cut') return null
  if (!flags(v, ['cut', 'remindOnly']) || !isText(v.left) || !isText(v.next) || !(v.done === null || isText(v.done))) return null
  if (!isTime(v.createdAt) || !isTimeOrNull(v.resetsAt) || !isCount(v.reminded) || !(v.host === null || isText(v.host))) return null
  if (!Array.isArray(v.agents) || !(v.agents as unknown[]).every(a => isObject(a) && isText(a.id) && isText(a.left))) return null
  const { seq, by, why, cut, done, left, next, agents, createdAt, resetsAt, remindOnly, reminded, host } = v as StopRecord
  return { seq, by, why, cut, done, left, next, agents: agents.map(a => ({ id: a.id, left: a.left })), createdAt, resetsAt, remindOnly, reminded, host }
}

/** [SP_LIM_03_02] The state in a file's text; an unreadable record alone goes, any other bad field voids the file (null). */
export function parseState(text: string): { state: SessionState; badRecord: boolean } | null {
  let v: unknown
  try {
    v = JSON.parse(text)
  } catch {
    return null
  }
  if (!isObject(v) || v.version !== VERSION || !Array.isArray(v.windows) || !isCount(v.streak) || !isCount(v.lastSeq)) return null
  const windows = (v.windows as unknown[]).flatMap(w => parseWindow(w) ?? [])
  if (windows.length !== v.windows.length || new Set(windows.map(w => w.kind)).size !== windows.length) return null
  const request = v.request === null ? null : parseRequest(v.request)
  if (request === null && v.request !== null) return null
  const record = v.record === null ? null : parseRecord(v.record)
  return { state: { windows, request, record, streak: v.streak, lastSeq: v.lastSeq }, badRecord: record === null && v.record !== null }
}

/** [SP_LIM_01_06] The text of a session's file: the request less the fields that live in memory only. */
export function stateText(s: SessionState): string {
  const r = s.request
  const request = r && { kind: r.kind, resetsAt: r.resetsAt, openedAt: r.openedAt, delivered: r.delivered, answered: r.answered, closed: r.closed, quiet: r.quiet }
  return `${JSON.stringify({ version: VERSION, windows: s.windows, request, record: s.record, streak: s.streak, lastSeq: s.lastSeq }, null, 2)}\n`
}

// ---------------------------------------------------------------------------------------------------------------
// The session's store
// ---------------------------------------------------------------------------------------------------------------

export type Changed = { state: SessionState; /** false: the state lives only while this process runs */ saved: boolean }

export type SessionStore = {
  readonly id: string
  /** The state after every change begun before. */
  state(): Promise<SessionState>
  /** [SP_LIM_03_02] One change on the session's chain; `change` is synchronous: a wait of the caller stays out of the chain (CONC-03). */
  change(change: (state: SessionState) => SessionState): Promise<Changed>
  /** The state with what another process of the same session wrote meanwhile (SP_LIM_02_08, step 1). */
  reread(): Promise<SessionState>
}

/** The file's request with the memory-only fields this process holds for the same one. */
const mergeRequest = (mine: StopRequest | null, theirs: StopRequest | null): StopRequest | null =>
  mine !== null && theirs !== null && mine.openedAt === theirs.openedAt
    ? { ...theirs, agents: mine.agents, signalled: mine.signalled, ended: mine.ended, waitUntil: mine.waitUntil }
    : theirs

/** The store of one session: its id and path are taken once (CONC-01), the file is read before the first use. */
export function sessionStore(io: StateIO, root: string | null, id: string): SessionStore {
  const path = sessionPath(root, id)
  let state: SessionState | undefined
  /** What the file holds, as far as this process knows. */
  let onDisk: string | null = null
  let chain: Promise<unknown> = Promise.resolve()

  async function load(): Promise<SessionState> {
    if (state !== undefined) return state
    let loaded = EMPTY_STATE
    if (path !== null) {
      try {
        const text = await io.read(path)
        const parsed = text === null ? null : parseState(text)
        if (text !== null && parsed === null) io.debug(`usage-limits: state: ${id}: unreadable file, starting anew`)
        if (parsed?.badRecord) io.debug(`usage-limits: state: ${id}: unreadable stop record dropped`)
        if (parsed !== null) {
          loaded = parsed.state
          onDisk = text
        } else if (text === null) onDisk = stateText(EMPTY_STATE) // no file for a session that has nothing to keep
      } catch (e) {
        io.debug(`usage-limits: state: ${id}: ${errorText(e)}`)
      }
    }
    state = loaded
    return loaded
  }

  function onChain<T>(work: () => Promise<T>): Promise<T> {
    const run = chain.then(work)
    chain = run.catch(() => undefined)
    return run
  }

  return {
    id,
    state: () => onChain(load),
    reread: () =>
      onChain(async () => {
        const mine = await load()
        if (path === null || onDisk === null) return mine // nothing of this state is in the file
        try {
          const text = await io.read(path)
          if (text === onDisk) return mine
          const parsed = text === null ? null : parseState(text)
          if (text !== null && (parsed === null || parsed.badRecord)) {
            io.debug(`usage-limits: state: ${id}: unreadable file, this process keeps its own`)
            onDisk = null // the next change writes it anew
            return mine
          }
          const theirs = parsed?.state ?? EMPTY_STATE
          onDisk = text ?? stateText(EMPTY_STATE)
          state = { ...theirs, request: mergeRequest(mine.request, theirs.request) }
        } catch (e) {
          io.debug(`usage-limits: state: ${id}: ${errorText(e)}`)
        }
        return state ?? mine
      }),
    change: change =>
      onChain(async () => {
        const next = change(await load())
        state = next
        if (path === null) return { state: next, saved: false }
        const text = stateText(next)
        if (text === onDisk) return { state: next, saved: true }
        try {
          await io.write(path, text)
          onDisk = text
          return { state: next, saved: true }
        } catch (e) {
          onDisk = null // a failed write may have left anything behind
          io.debug(`usage-limits: state: ${id}: ${errorText(e)}`)
          return { state: next, saved: false }
        }
      }),
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The machine's file and the sweep
// ---------------------------------------------------------------------------------------------------------------

/**
 * [SP_LIM_02_04] ClaimWeek: whether this session is the one to ask the person about the weekly window that resets at
 * `resetsAt`; the window is written down at once. Two sessions at the same moment may both ask (SP_LIM_DEC_05).
 */
export async function claimWeek(io: StateIO, root: string, resetsAt: Time): Promise<boolean> {
  const path = `${root}/${SHARED}`
  try {
    let asked: unknown = null
    const text = await io.read(path)
    if (text !== null) {
      try {
        const v: unknown = JSON.parse(text)
        if (isObject(v) && v.version === VERSION) asked = v.weekAskedFor
        else io.debug('usage-limits: shared: another form, starting anew')
      } catch (e) {
        io.debug(`usage-limits: shared: ${errorText(e)}`)
      }
    }
    if (isTime(asked) && sameWindow({ kind: 'seven_day', resetsAt: asked }, { kind: 'seven_day', resetsAt })) return false
    await io.write(path, `${JSON.stringify({ version: VERSION, weekAskedFor: resetsAt })}\n`)
  } catch (e) {
    io.debug(`usage-limits: shared: ${errorText(e)}`)
  }
  return true
}

/** [SP_LIM_02_01] The files of sessions unchanged for KEEP_DAYS go, except the current session's. */
export async function sweepSessions(io: StateIO, root: string, current: string): Promise<void> {
  try {
    const dir = `${root}/${SESSIONS}`
    const now = io.now()
    for (const f of await io.list(dir)) {
      const id = f.name.endsWith('.json') ? f.name.slice(0, -'.json'.length) : ''
      if (!SESSION_ID.test(id) || id === current || now - f.mtimeMs < KEEP_DAYS * DAY_MS) continue
      await io.remove(`${dir}/${f.name}`).catch(e => io.debug(`usage-limits: sweep: ${id}: ${errorText(e)}`))
    }
  } catch (e) {
    io.debug(`usage-limits: sweep: ${errorText(e)}`)
  }
}
