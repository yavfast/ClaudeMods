// [SP_LIM_02_02] [SP_LIM_03_01] The windows of the plan's limit: the host's list as windows, the samples of the 5-hour
// window's pace, and the forecast whether a window runs out before its reset. Pure.

import {
  ELAPSED_MIN_MS, MIN_PERCENT, PACE_MIN_MS, PACE_SPAN_MS, PERCENT_FALL, RESERVE_MAX, RESERVE_MIN, RESERVE_WEEK, SAME_WINDOW_MS,
  WEEK_MIN_MS, WEEK_SURE_PERCENT, WINDOW_MS, WRAP_MS,
} from './texts'
import type { Kind, Limits, LimitWindow, Sample, Time, WindowKey } from './types'

/** The kinds the mod takes, in the order of its texts. */
export const KINDS: readonly Kind[] = ['five_hour', 'seven_day']

export const NO_LIMITS: Limits = { windows: [], samples: [] }

/** [SP_LIM_03_01] The host's list: known kinds with a finite percent, the last record of a kind; the rest is left out. */
export function parseWindows(list: unknown): LimitWindow[] {
  if (!Array.isArray(list)) return []
  const found = new Map<Kind, LimitWindow>()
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

/** [SP_LIM_01_01] The same window: one kind, reset times no further apart than SAME_WINDOW_MS, or both unknown. */
export function sameWindow(a: WindowKey, b: WindowKey): boolean {
  if (a.kind !== b.kind) return false
  if (a.resetsAt === null || b.resetsAt === null) return a.resetsAt === b.resetsAt
  return Math.abs(a.resetsAt - b.resetsAt) <= SAME_WINDOW_MS
}

/** The window has ended: its reset time has passed. */
export const hasEnded = (w: WindowKey, now: Time): boolean => w.resetsAt !== null && w.resetsAt <= now

/** Whether `a` resets later than `b`; an unknown time counts as the latest. */
export const resetsLater = (a: WindowKey, b: WindowKey): boolean => (a.resetsAt ?? Infinity) > (b.resetsAt ?? Infinity)

/** [SP_LIM_02_02] Measure: the host's list in place of the last one, and the 5-hour window's samples with the new one. */
export function measure(before: Limits, list: unknown, now: Time): Limits {
  const windows = parseWindows(list)
  const five = windows.find(w => w.kind === 'five_hour')
  if (five === undefined) return { windows, samples: [] }
  const old = before.windows.find(w => w.kind === 'five_hour')
  // [SP_LIM_01_02] another window, or a percent that fell (another account): the pace starts anew
  const goesOn = old !== undefined && sameWindow(old, five) && old.percent - five.percent <= PERCENT_FALL
  const kept = goesOn ? before.samples.filter(s => now - s.at <= PACE_SPAN_MS) : []
  return { windows, samples: [...kept, { at: now, percent: five.percent }] }
}

export type Forecast = {
  /** There is enough to judge by; only then `runsOut` and `end` move a stage. */
  known: boolean
  runsOut: boolean
  /** The percent at the reset. */
  end: number
  exhaustAt: Time | null
  /** The percent to keep for wrapping up. */
  reserve: number
  /** Percent per millisecond. */
  pace: number
}

const UNKNOWN: Forecast = { known: false, runsOut: false, end: 0, exhaustAt: null, reserve: 0, pace: 0 }

/** [SP_LIM_02_02] Forecast of a window at its pace: the last stretch of the 5-hour one, the average of the weekly one. */
export function forecast(w: LimitWindow, samples: readonly Sample[], now: Time): Forecast {
  if (w.percent >= 100) return { known: true, runsOut: true, end: 100, exhaustAt: now, reserve: 0, pace: 0 }
  if (w.resetsAt === null || w.resetsAt <= now) return UNKNOWN
  const elapsed = Math.max(ELAPSED_MIN_MS, now - (w.resetsAt - WINDOW_MS[w.kind]))
  let pace = w.percent / elapsed
  if (w.kind === 'five_hour') {
    const s = samples.find(x => now - x.at <= PACE_SPAN_MS)
    if (s !== undefined && now - s.at >= PACE_MIN_MS) pace = Math.max(0, w.percent - s.percent) / (now - s.at)
  }
  const end = w.percent + pace * (w.resetsAt - now)
  const reserve = w.kind === 'seven_day' ? RESERVE_WEEK : Math.min(RESERVE_MAX, Math.max(RESERVE_MIN, pace * WRAP_MS))
  const known = w.percent >= MIN_PERCENT && (w.kind === 'five_hour' || elapsed >= WEEK_MIN_MS || w.percent >= WEEK_SURE_PERCENT)
  return { known, runsOut: end >= 100, end, exhaustAt: pace > 0 ? now + (100 - w.percent) / pace : null, reserve, pace }
}
