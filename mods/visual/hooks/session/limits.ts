// [PL_SESS_P24] [SP_SESS_02_35] [C_SESS_DEC_38] The plan's rate-limit windows on the session page: what the host's list
// gives (ParseLimits), the moment of the measurement by the host's events, the views the header and a layout draw from,
// and the one timer that draws an idle page again when a view changes with time. Module memory only (SP_SESS_DEC_56).

import { LIMIT_CLOCK_MS, LIMIT_STALE_MS, LIMIT_WARN_PERCENT } from './constants'
import type { Labels } from './labels'
import type { SessionIO } from './port'
import type { LimitWindow, PlanLimits, Time } from './types'

/** [SP_SESS_01_13] LimitView. */
export type LimitView = {
  kind: LimitWindow['kind']
  label: string
  /** 0–100, rounded down; null once the window has reset. */
  percent: number | null
  until: string | null
  /** The pair's value as the header draws it. */
  text: string
  reset: boolean
  tone: 'normal' | 'warn'
  at: Time
  stale: boolean
}

/** The kinds the page shows, in its order. */
const KINDS: readonly LimitWindow['kind'][] = ['five_hour', 'seven_day']

/** [SP_SESS_02_35] The host's list as windows: known kinds with a finite percent, the last record of a kind; anything else is left out. */
export function parseLimits(list: unknown): LimitWindow[] {
  if (!Array.isArray(list)) return []
  const found = new Map<string, LimitWindow>()
  for (const item of list as unknown[]) {
    if (typeof item !== 'object' || item === null) continue
    const { kind, percentUsed, resetsAt } = item as { kind?: unknown; percentUsed?: unknown; resetsAt?: unknown }
    const known = KINDS.find(k => k === kind)
    if (known === undefined || typeof percentUsed !== 'number' || !Number.isFinite(percentUsed) || percentUsed < 0) continue
    const at = typeof resetsAt === 'string' ? Date.parse(resetsAt) : Number.NaN
    found.set(known, { kind: known, percent: percentUsed, resetsAt: Number.isFinite(at) ? at : null })
  }
  return KINDS.flatMap(k => found.get(k) ?? [])
}

/** [SP_SESS_02_35] The end of a request of any agent: the host's numbers are as fresh as this answer. */
export function afterRequest(current: PlanLimits | null, now: Time): PlanLimits | null {
  return current === null ? null : { ...current, at: now }
}

/**
 * [SP_SESS_02_35] The host's list from `session.measure` or from `$.session.usage()` at the main agent's turn end: the
 * windows, the moment as it was (only an answer renews it: the host also drops a window that reset, with none).
 */
export function afterList(current: PlanLimits | null, list: unknown, now: Time): PlanLimits | null {
  const windows = parseLimits(list)
  return windows.length === 0 ? null : { windows, at: current?.at ?? now }
}

/** [SP_SESS_02_35] `$.session.usage()` at the module's load: an event that came first wins; `requestAt` — the main agent's last request on disk. */
export function atLoad(current: PlanLimits | null, list: unknown, requestAt: Time | null, now: Time): PlanLimits | null {
  if (current !== null) return current
  const windows = parseLimits(list)
  return windows.length === 0 ? null : { windows, at: requestAt ?? now }
}

const hasReset = (w: LimitWindow, now: Time): boolean => w.resetsAt !== null && w.resetsAt <= now

/** [SP_SESS_02_35] The views of the windows at `now`; `time` formats a clock time of the page's language. */
export function limitViews(limits: PlanLimits | null, now: Time, labels: Labels, time: (at: Time) => string): LimitView[] {
  if (limits === null) return []
  const l = labels.limits
  // Inclusive ahead: the timer of `resetsAt − LIMIT_CLOCK_MS` already finds the clock time.
  const moment = (at: Time): string => (at - now <= LIMIT_CLOCK_MS && now - at < LIMIT_CLOCK_MS ? time(at) : l.day(new Date(at)))
  const old = now - limits.at >= LIMIT_STALE_MS
  // The moment is one for both windows: the last pair that still holds a percent names it.
  const named = old ? limits.windows.filter(w => !hasReset(w, now)).at(-1) : undefined
  return limits.windows.map(w => {
    const reset = hasReset(w, now)
    const percent = reset ? null : Math.min(100, Math.floor(w.percent))
    const until = reset || w.resetsAt === null ? null : moment(w.resetsAt)
    const parts = percent === null ? [l.reset] : [`${percent} %`, ...(until === null ? [] : [l.until(until)]), ...(w === named ? [l.asOf(moment(limits.at))] : [])]
    return {
      kind: w.kind, label: l.kind[w.kind], percent, until, text: parts.join(' · '), reset,
      tone: percent !== null && percent >= LIMIT_WARN_PERCENT ? 'warn' : 'normal', at: limits.at, stale: old && !reset,
    }
  })
}

/** [SP_SESS_02_35] The next moment after `now` at which a view changes by time alone; null without one. */
export function limitsDue(limits: PlanLimits | null, now: Time): Time | null {
  if (limits === null) return null
  const moments = [limits.at + LIMIT_STALE_MS, limits.at + LIMIT_CLOCK_MS]
  for (const w of limits.windows) if (w.resetsAt !== null) moments.push(w.resetsAt - LIMIT_CLOCK_MS, w.resetsAt)
  const next = Math.min(...moments.filter(m => m > now))
  return Number.isFinite(next) ? next : null
}

/** What the idle timer reads and writes in the module's memory. */
export type LimitsMemory = { limits: PlanLimits | null; limitsDueAt: Time | null; markDue(): void }

/**
 * [SP_SESS_02_35] «Знімок у простої»: one timer in force, known by its moment (`limitsDueAt`) as the port cancels none.
 * It is set when there is none, the one before is overdue (lost), or the new moment is earlier; at most a day ahead.
 * `io` is the port of `session.start` (plugin-hooks 121).
 */
export function armLimits(io: Pick<SessionIO, 'after' | 'host'>, mem: LimitsMemory): void {
  const now = io.host.now()
  const next = limitsDue(mem.limits, now)
  if (next === null) return
  const due = Math.min(next, now + LIMIT_CLOCK_MS)
  if (mem.limitsDueAt !== null && mem.limitsDueAt > now && due >= mem.limitsDueAt) return
  mem.limitsDueAt = due
  try {
    io.after(due - now, () => {
      if (mem.limitsDueAt !== due) return
      mem.limitsDueAt = null
      mem.markDue()
      armLimits(io, mem)
    })
  } catch (e) {
    mem.limitsDueAt = null
    io.host.debug(`visual: session view limits timer not planned: ${e instanceof Error ? e.message : String(e)}`)
  }
}
