// [SP_VIS_02_05] Values of time and the rows of a Gantt (C_VIS_DEC_15, SP_VIS_DEC_15): one reading for the
// validation (`bad-interval`), the drawing, the text alternative and the conversions of §02_20 (rule STRUCT-01).
// Pure: no host, no clock of the machine; a date and time is wall time as written, its zone dropped.

import type { Value } from './validate'

/** [SP_VIS_02_05] The kind of a value of time: a number in the unit, a time of day, a date with an optional time. */
export type TimeKind = 'number' | 'clock' | 'datetime'

/** A value of time: `at` — the number itself, or seconds (from 00:00 for `clock`, from 1970-01-01 00:00 for `datetime`). */
export type TimeValue = { kind: TimeKind; at: number }

/** A text longer than this is no value of time: the longest form, `YYYY-MM-DDTHH:MM:SS +HH:MM`, is 26. */
const MAX_TIME_TEXT = 32

/**
 * [SP_VIS_02_05] The value of time of a cell: a finite number; `HH:MM[:SS]`; `YYYY-MM-DD` with an optional
 * ` HH:MM[:SS]` or `THH:MM[:SS]` and an optional zone after the time (`Z`, `+02:00`, ` +0200`), which is
 * dropped. Read by an index scan (rule PERF-01). Anything else — null.
 */
export function timeValue(value: Value | undefined): TimeValue | null {
  if (typeof value === 'number') return Number.isFinite(value) ? { kind: 'number', at: value } : null
  if (typeof value !== 'string' || value.length > MAX_TIME_TEXT) return null
  const s = value
  const clock = clockAt(s, 0)
  if (clock && clock.end === s.length) return { kind: 'clock', at: clock.seconds }
  const date = dateAt(s)
  if (date === null) return null
  if (s.length === 10) return { kind: 'datetime', at: date }
  if (s[10] !== ' ' && s[10] !== 'T') return null
  const time = clockAt(s, 11)
  if (!time) return null
  if (time.end !== s.length && !isZone(s, time.end)) return null
  return { kind: 'datetime', at: date + time.seconds }
}

/** `HH:MM` or `HH:MM:SS` at `i`: its seconds and where it ends; null when the text there is not one. */
function clockAt(s: string, i: number): { seconds: number; end: number } | null {
  const h = twoDigits(s, i)
  if (h === null || h > 23 || s[i + 2] !== ':') return null
  const m = twoDigits(s, i + 3)
  if (m === null || m > 59) return null
  if (s[i + 5] !== ':') return { seconds: h * 3600 + m * 60, end: i + 5 }
  const sec = twoDigits(s, i + 6)
  if (sec === null || sec > 59) return null
  return { seconds: h * 3600 + m * 60 + sec, end: i + 8 }
}

/** `YYYY-MM-DD` at the start, a real day of the calendar: seconds from 1970-01-01 00:00; null otherwise. */
function dateAt(s: string): number | null {
  if (s.length < 10 || s[4] !== '-' || s[7] !== '-') return null
  const y = digits(s, 0, 4)
  const mo = twoDigits(s, 5)
  const d = twoDigits(s, 8)
  if (y === null || mo === null || d === null || mo < 1 || mo > 12 || d < 1 || d > daysIn(y, mo)) return null
  // setUTCFullYear, not Date.UTC: Date.UTC reads the years 0–99 as 1900–1999.
  const t = new Date(0)
  t.setUTCFullYear(y, mo - 1, d)
  return t.getTime() / 1000
}

/** A zone after the time: `Z`, or an optional space and `+HH:MM`, `+HHMM`, `-…`; it must end the text. */
function isZone(s: string, i: number): boolean {
  if (s[i] === 'Z') return i + 1 === s.length
  const at = s[i] === ' ' ? i + 1 : i
  if (s[at] !== '+' && s[at] !== '-') return false
  if (twoDigits(s, at + 1) === null) return false
  const rest = s[at + 3] === ':' ? at + 4 : at + 3
  return twoDigits(s, rest) !== null && rest + 2 === s.length
}

function twoDigits(s: string, i: number): number | null {
  return digits(s, i, 2)
}

function digits(s: string, i: number, n: number): number | null {
  if (i + n > s.length) return null
  let v = 0
  for (let k = i; k < i + n; k++) {
    const c = s.charCodeAt(k) - 48
    if (c < 0 || c > 9) return null
    v = v * 10 + c
  }
  return v
}

function daysIn(year: number, month: number): number {
  if (month === 2) return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28
  return [4, 6, 9, 11].includes(month) ? 30 : 31
}

/** One row of a Gantt with a bar: its name, the written start and end, and their values of time. */
export type GanttBar = { name: string; start: TimeValue; end: TimeValue; startText: string; endText: string }

/**
 * One row as drawn: a bar, or a name without one and why (`bad-interval`); `null` — an explicit `null` row,
 * an empty line without a name.
 */
export type GanttRow = { name: string; bar: GanttBar | null; problem: string | null; startText: string; endText: string } | null

/** [SP_VIS_02_05] The rows of a Gantt as drawn and the kind of its time (the kind of the first row with a bar; null — none). */
export type GanttData = { kind: TimeKind | null; rows: GanttRow[] }

/**
 * [SP_VIS_02_05] The rows of a Gantt: a row gives a bar when it has three positions, its start and end are values
 * of time of one kind — the kind of the first such row with its end not before its start —, and its end is not
 * before its start; otherwise the row keeps its name with no bar and the reason of `bad-interval`.
 */
export function ganttData(rows: readonly Value[]): GanttData {
  let kind: TimeKind | null = null
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== 3) continue
    const s = timeValue(row[1])
    const e = timeValue(row[2])
    if (s && e && s.kind === e.kind && e.at >= s.at) {
      kind = s.kind
      break
    }
  }
  return {
    kind,
    rows: rows.map((row): GanttRow => {
      if (row === null || !Array.isArray(row)) return null
      const name = cellText(row[0])
      const startText = cellText(row[1])
      const endText = cellText(row[2])
      const out = (problem: string): GanttRow => ({ name, bar: null, problem, startText, endText })
      if (row.length !== 3) return out('it needs [name, start, end]')
      if (row[1] === null || row[1] === undefined) return out('its start is empty')
      if (row[2] === null || row[2] === undefined) return out('its end is empty')
      const s = timeValue(row[1])
      if (!s) return out(`"${startText}" is not a number, "YYYY-MM-DD HH:MM" or "HH:MM"`)
      const e = timeValue(row[2])
      if (!e) return out(`"${endText}" is not a number, "YYYY-MM-DD HH:MM" or "HH:MM"`)
      if (s.kind !== e.kind) return out('its start and end are of different kinds')
      if (e.at < s.at) return out('it ends before it starts')
      if (s.kind !== kind) return out('its times are not of the kind of the first row with a bar')
      return { name, bar: { name, start: s, end: e, startText, endText }, problem: null, startText, endText }
    }),
  }
}

/** A cell as written: a text as is, a number as its shortest record, anything else empty. */
export function cellText(value: Value | undefined): string {
  if (typeof value === 'string') return value
  if (typeof value === 'number') return String(value)
  return ''
}

/** [SP_VIS_02_08] A number to at most two decimals, trailing zeros dropped (`82`, `1.5`, `0.33`). */
export function shortNumber(value: number): string {
  const text = (Math.round(value * 100) / 100).toFixed(2).replace(/\.?0+$/, '')
  return text === '-0' ? '0' : text
}

/**
 * [SP_VIS_02_08] The duration of a bar as its label: `<n> <unit>` (or `<n>`) for a number; for time
 * `<d> d <h> h`, `<h> h <m> min`, `<m> min` or `<s> s`, rounded to the smaller part, a zero smaller part left out.
 */
export function durationText(bar: GanttBar, unit: string | null): string {
  const d = bar.end.at - bar.start.at
  if (bar.start.kind === 'number') return unit ? `${shortNumber(d)} ${unit}` : shortNumber(d)
  if (d < 60) return `${Math.round(d)} s`
  const minutes = Math.round(d / 60)
  if (minutes < 60) return `${minutes} min`
  if (minutes < 1440) {
    const h = Math.floor(minutes / 60)
    const m = minutes % 60
    return m === 0 ? `${h} h` : `${h} h ${m} min`
  }
  const hours = Math.round(d / 3600)
  const days = Math.floor(hours / 24)
  const h = hours % 24
  return h === 0 ? `${days} d` : `${days} d ${h} h`
}

/**
 * [SP_VIS_02_20] The durations of the bars as numbers of one unit, for bars of durations: for a number — the
 * unit of the Gantt; for time — minutes when the longest is under 3 h, hours when under 3 days, else days, to 0.1.
 */
export function durationValues(data: GanttData, unit: string | null): { values: (number | null)[]; unit: string | null } {
  const bars = data.rows.map(row => row?.bar ?? null)
  if (data.kind === 'number' || data.kind === null) {
    return { values: bars.map(b => (b ? b.end.at - b.start.at : null)), unit }
  }
  const longest = bars.reduce((m, b) => (b ? Math.max(m, b.end.at - b.start.at) : m), 0)
  const [per, name] = longest < 3 * 3600 ? [60, 'min'] : longest < 3 * 86400 ? [3600, 'h'] : [86400, 'd']
  return { values: bars.map(b => (b ? Math.round(((b.end.at - b.start.at) / per) * 10) / 10 : null)), unit: name }
}
