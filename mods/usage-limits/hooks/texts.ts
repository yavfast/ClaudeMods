// [SP_LIM_01_07] [SP_LIM_01_08] The constants of the usage-limits mod and every text the agent reads: one home for
// both (STRUCT-01). The numbers other than the host's limits are the agent's choice (SP_LIM_DEC_02).

import type { AgentInfo, Kind, Time } from './types'

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

// ---------------------------------------------------------------------------------------------------------------
// Constants (SP_LIM_01_08)
// ---------------------------------------------------------------------------------------------------------------

/** The length of a window (SP_LIM_01_01). */
export const WINDOW_MS: Readonly<Record<Kind, number>> = { five_hour: 5 * HOUR, seven_day: 7 * DAY }
/** The difference of two reset times within one window. */
export const SAME_WINDOW_MS = 10 * MIN
/** The stretch the pace of the 5-hour window is counted over, and its least length. */
export const PACE_SPAN_MS = 30 * MIN
export const PACE_MIN_MS = 10 * MIN
/** A fall of the percent by more than this within a window means another account. */
export const PERCENT_FALL = 1
/** The least time a window counts as running: the pace of its first moments would be endless. */
export const ELAPSED_MIN_MS = MIN
/** Below it there is no forecast. */
export const MIN_PERCENT = 10
/** The weekly window has a forecast after a day, or earlier from this percent. */
export const WEEK_MIN_MS = DAY
export const WEEK_SURE_PERCENT = 50
/** The percent forecast for the reset at which the warning goes. */
export const CLEAR_END = 90
/** The time set aside for wrapping the work up. */
export const WRAP_MS = 10 * MIN
/** The reserve in percent: its bounds for the 5-hour window, and the weekly one's. */
export const RESERVE_MIN = 3
export const RESERVE_MAX = 10
export const RESERVE_WEEK = 2
/** A session's file goes after so many days without a change. */
export const KEEP_DAYS = 30
export const DAY_MS = DAY
/** The subagents STOP names; the rest is a count. */
export const LIST_AGENTS_MAX = 10

// ---------------------------------------------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------------------------------------------

export const PLUGIN_NAME = 'usage-limits'
export const TOOL_NAME = 'limits'
/** The tool's full name as the host lists it (STRUCT-08). */
export const TOOL_FULL_NAME = `mcp__${PLUGIN_NAME}__${TOOL_NAME}`
/** `{TOOL}`: the tool is deferred, so its first mention says how to load it. */
export const TOOL_REF = `${TOOL_FULL_NAME} (load it with ToolSearch if it is not among your tools)`

export const WINDOW_WORDS: Readonly<Record<Kind, string>> = { five_hour: '5-hour window', seven_day: 'weekly window' }

// ---------------------------------------------------------------------------------------------------------------
// Moments
// ---------------------------------------------------------------------------------------------------------------

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Local time `17:30`; `Dec 28, 17:30` when it is more than a day away. */
export function clockText(at: Time, now: Time): string {
  const d = new Date(at)
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  return Math.abs(at - now) > DAY ? `${MONTHS[d.getMonth()]} ${d.getDate()}, ${time}` : time
}

/** `25 min`, `1 h 40 min`, `3 d 4 h`: whole minutes, rounded up, at least one. */
export function spanText(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / MIN))
  const d = Math.floor(minutes / 1440)
  const h = Math.floor((minutes % 1440) / 60)
  const m = minutes % 60
  const parts = d > 0 ? [`${d} d`, ...(h > 0 ? [`${h} h`] : [])] : [...(h > 0 ? [`${h} h`] : []), ...(m > 0 ? [`${m} min`] : [])]
  return parts.join(' ')
}

/** `{reset}`: `17:30, in 1 h 40 min`. */
export function resetText(at: Time | null, now: Time): string {
  if (at === null) return 'a time the host does not name'
  return at <= now ? clockText(at, now) : `${clockText(at, now)}, in ${spanText(at - now)}`
}

/** `{percent}`: whole, rounded down. */
export const percentText = (percent: number): string => String(Math.floor(percent))

// ---------------------------------------------------------------------------------------------------------------
// Messages to the agent (SP_LIM_01_07)
// ---------------------------------------------------------------------------------------------------------------

export function carefulText(w: { kind: Kind; percent: number; resetsAt: Time | null }, exhaustAt: Time, now: Time): string {
  return (
    `usage-limits: at this pace the plan's ${WINDOW_WORDS[w.kind]} runs out about ${clockText(exhaustAt, now)}, before it resets ` +
    `(${resetText(w.resetsAt, now)}); ${percentText(w.percent)}% is used. Go on with the work in finished parts and save its state where ` +
    'the project keeps it. Do not start a large piece that will not finish in time, and do not launch many subagents at once. ' +
    'Otherwise work as usual: no rushing, no skipped checks.'
  )
}

export const ASK_WEEK = 'Tell the person when the weekly window runs out and ask which work matters most until it resets.'

const oneLine = (text: string): string => text.replace(/\s+/g, ' ').trim()

/** `{agents_step}` of STOP; `agents` are the subagents still at work. */
export function agentsStep(agents: readonly (readonly [string, AgentInfo])[]): string {
  if (agents.length === 0) return 'no subagents are running;'
  const named = agents.slice(0, LIST_AGENTS_MAX).map(([id, a]) => {
    const about = oneLine(a.description)
    return `${a.name ?? id}${about === '' ? '' : ` (${about})`}`
  })
  const more = agents.length - named.length
  return (
    `these subagents are asked to wrap up: ${named.join(', ')}${more > 0 ? ` and ${more} more` : ''}; wait for them once with op "wait", ` +
    'keep their results, then stop the ones still running and name them in the record;'
  )
}

export function stopText(w: { kind: Kind; percent: number; resetsAt: Time | null }, step: string, now: Time): string {
  return (
    `usage-limits: the plan's ${WINDOW_WORDS[w.kind]} is almost used up (${percentText(w.percent)}%); it resets at ${resetText(w.resetsAt, now)}. ` +
    `Stop softly now: 1) finish the piece in hand, start nothing new; 2) ${step} 3) save the state of the work; 4) call ${TOOL_REF} ` +
    'with op "stop" and say what is left and where to begin, or with op "clear" if nothing is left; 5) tell the person what is done, ' +
    'what is left and that the work goes on after the reset, then end the turn. If only a very small piece is left, finish it first ' +
    'and answer with op "clear". This is not a pause by the person: the task stays in progress. If the person tells you to keep ' +
    'working, or has extra usage, keep working and answer with op "clear" once the task is finished.'
  )
}

export function clearText(kind: Kind): string {
  return (
    `usage-limits: the plan's ${WINDOW_WORDS[kind]} no longer runs out before its reset; the earlier warning is off. If you were ` +
    'stopping because of it, go on with the task. If a stop record of yours stands and you are doing that work, drop it with op ' +
    `"clear" of ${TOOL_REF}.`
  )
}
