// [SP_LIM_01_07] [SP_LIM_01_08] The constants of the usage-limits mod and every text the agent reads: one home for
// both (STRUCT-01). The numbers other than the host's limits are the agent's choice (SP_LIM_DEC_02).

import type { AgentInfo, Kind, StopRecord, Time } from './types'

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
/** The pause after the reset before the mod's turn, and the longer one of a cut turn: the host goes first. */
export const RESET_SLACK_MS = MIN
export const HOST_YIELD_MS = 3 * MIN
/** The pause after a turn's end when the time has already come. */
export const SETTLE_MS = 5_000
/** The timer's longest step; a machine that slept shows as a late step. */
export const TICK_MS = 5 * MIN
/** Later than this after the moment, the mod waits for the person. */
export const SLEEP_MAX_MS = 30 * MIN
/** A reset further away: only a reminder. */
export const FAR_MS = DAY
/** The continuations in a row without a word of the person; the reminders of one record. */
export const STREAK_MAX = 3
export const REMIND_MAX = 3
/** The one wait for the subagents, and a step of it: a child process sleeps, the host cuts a hook that waits by a timer. */
export const SUB_WAIT_MS = 5 * MIN
export const WAIT_STEP_S = 3
/** The fields of the stop record. */
export const MAX_FIELD_CHARS = 2_000
export const MAX_AGENT_CHARS = 300
export const MAX_RECORD_AGENTS = 20
/** The origins of a person's prompt. */
export const PERSON_ORIGINS: ReadonlySet<string> = new Set(['composer', 'bridge', 'sdk'])
/** The origin of the prompt with which the terminal goes on after a reset by itself (probe P5). */
export const HOST_ORIGIN = 'auto-continuation'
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

/** The skill about the soft stop (SP_LIM_02_11). */
export const SKILL_NAME = `${PLUGIN_NAME}:soft-stop`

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

/** The first line of RESUME: a turn that starts with it takes the record off (SP_LIM_02_08). */
export const RESUME_HEAD = 'usage-limits: the usage limit has reset and your task is not finished; go on with it.'

const RESUME_RULES =
  'Files may have changed since; check them first. Continue a stopped subagent with SendMessage to its id: ask it to check the state ' +
  `of the files, do not retell what it did. If the task turns out to be finished, call ${TOOL_REF} with op "clear" and end the turn.`

export const CUT_LEFT = 'The usage limit cut your turn.'
export const CUT_NEXT = 'Check what the last steps really did, then go on with the task.'
export const SILENT_LEFT = 'You were asked to stop and left no record.'
export const SILENT_NEXT = 'Check whether the task is finished; if not, go on with it.'

/** RECORD: a line per part, none for an empty one. */
export function recordText(r: StopRecord): string {
  return [
    ...(r.done === null || r.done === '' ? [] : [`Done: ${r.done}`]),
    `Left: ${r.left}`,
    `Begin with: ${r.next}`,
    ...(r.agents.length === 0 ? [] : [`Subagents to continue: ${r.agents.map(a => `${a.id} — ${oneLine(a.left)}`).join('; ')}`]),
  ].join('\n')
}

export const resumeText = (r: StopRecord): string => `${RESUME_HEAD}\n${recordText(r)}\n${RESUME_RULES}`

/** `reset`: the record's window is known to have reset. */
export const remindText = (r: StopRecord, reset: boolean): string =>
  `usage-limits: an unfinished task was stopped by the usage limit${reset ? ', which has reset since' : ''}. If the person's message does ` +
  `not say otherwise, go on with it after answering. When you take it up, or it is no longer needed, call ${TOOL_REF} with op "clear".\n` +
  `${recordText(r)}\n${RESUME_RULES}`

// ---------------------------------------------------------------------------------------------------------------
// Lines to the person (SP_LIM_02_10); the host shows the mod's name beside them
// ---------------------------------------------------------------------------------------------------------------

/** Why the mod starts no turn itself. */
export const REASONS = {
  far: 'the reset is more than a day away',
  host: 'Claude Code waits for the reset itself',
  slept: 'the computer slept through the reset',
  streak: `${STREAK_MAX} continuations in a row`,
  off: 'turned off in the settings',
  reopened: 'the session was reopened',
  unidentified: 'the process could not be identified',
  unknown: 'the reset time is unknown',
} as const
export type Reason = keyof typeof REASONS

const REMINDS = 'the agent is reminded with your next message after the reset'

export const savedLine = (at: Time, now: Time): string =>
  `unfinished work is saved; it goes on by itself at ${resetText(at, now)}; /limits cancel drops it`
export const savedRemindLine = (reason: Reason | null): string =>
  `unfinished work is saved; ${REMINDS}${reason === null ? '' : ` (${REASONS[reason]})`}; /limits cancel drops it`
export const remindLine = (reason: Reason): string => `the unfinished work does not go on by itself: ${REASONS[reason]}; ${REMINDS}`
export const resumedLine = (streak: number): string => `the limit has reset; the agent goes on (${streak} of ${STREAK_MAX})`
export const refusedLine = (why: string): string => `Claude Code did not take the continuation (${why}); ${REMINDS}`

export const carefulLine = (w: { kind: Kind; percent: number; resetsAt: Time | null }, exhaustAt: Time, now: Time): string =>
  `${WINDOW_WORDS[w.kind]}: ${percentText(w.percent)}% used, runs out about ${clockText(exhaustAt, now)}, resets at ${resetText(w.resetsAt, now)}`
export const stopLine = (w: { kind: Kind; percent: number; resetsAt: Time | null }, now: Time): string =>
  `${WINDOW_WORDS[w.kind]}: ${percentText(w.percent)}% used; the agent is asked to stop softly, resets at ${resetText(w.resetsAt, now)}`
export const lastsLine = (kind: Kind): string => `${WINDOW_WORDS[kind]}: no longer runs out before its reset`
export const resetLine = (kind: Kind): string => `${WINDOW_WORDS[kind]} has reset`

// ---------------------------------------------------------------------------------------------------------------
// Subagents (SP_LIM_02_05)
// ---------------------------------------------------------------------------------------------------------------

export const SUB_RULE =
  'If the words "usage-limits: stop signal" come with a tool result, the usage limit is about to cut you off: finish the piece in hand, ' +
  'start nothing new, and return your report with what is done and what is left.'
export const SUB_STOP =
  'usage-limits: stop signal. The usage limit is about to run out. Finish the piece in hand, start nothing new, and return your report ' +
  'now: what is done, what is left.'

// ---------------------------------------------------------------------------------------------------------------
// The tool and the command (SP_LIM_02_06, SP_LIM_02_10)
// ---------------------------------------------------------------------------------------------------------------

const field = (description: string): object => ({ type: 'string', minLength: 1, maxLength: MAX_FIELD_CHARS, description: `${description} At most ${MAX_FIELD_CHARS} characters, no secrets.` })

export const TOOL_SPEC = {
  name: TOOL_NAME,
  isDeferred: true,
  description:
    "The plan's usage limits and your stop record. The mod warns you when a window of the limit runs out before its reset and asks you to " +
    'stop softly in time; after the reset it has you go on with the unfinished task. op "status": the windows, how long they last at this ' +
    'pace, and the record that stands. op "wait": wait once, ' +
    `up to ${SUB_WAIT_MS / MIN} minutes, until the subagents asked to wrap up have reported. ` +
    'op "stop": ' +
    'leave the record of the unfinished task (left and next are needed; done and agents are optional). op "clear": nothing is left to go on ' +
    `with, or you have taken the task up: the record goes. A subagent may ask only for "status". How to stop well: the skill ${SKILL_NAME}.`,
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['op'],
    properties: {
      op: { type: 'string', enum: ['status', 'wait', 'stop', 'clear'] },
      done: field('op "stop": what is done.'),
      left: field('op "stop": what is left of the task.'),
      next: field('op "stop": where to begin, concrete enough to go on from.'),
      agents: {
        type: 'array',
        maxItems: MAX_RECORD_AGENTS,
        description: `op "stop": the subagents to continue after the reset, at most ${MAX_RECORD_AGENTS}.`,
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['id', 'left'],
          properties: {
            id: { type: 'string', minLength: 1, maxLength: MAX_AGENT_CHARS, description: 'The id SendMessage takes.' },
            left: { type: 'string', minLength: 1, maxLength: MAX_AGENT_CHARS, description: `What it has left, at most ${MAX_AGENT_CHARS} characters.` },
          },
        },
      },
    },
  },
}

export const COMMAND_SPEC = { name: TOOL_NAME, description: 'Usage limits of the plan and the unfinished work; "/limits cancel" drops it', argumentHint: '[cancel]' }

export const ALLOW_REASON = "usage-limits: the mod's own record of the session"

export const NO_DATA = 'No limit data: it comes with the first answer on a subscription plan.'
export const COMMAND_FORMS = '/limits shows the limits and the unfinished work; /limits cancel drops the unfinished work.'
export const CANCELLED = 'The unfinished work is dropped: the mod neither goes on with it nor reminds the agent.'
export const NOTHING_TO_CANCEL = 'No unfinished work is saved.'
export const CLEARED = 'The stop record is dropped: the mod neither goes on with the task nor reminds you.'
export const NOTHING_TO_CLEAR = 'There was no stop record; noted that nothing is left to go on with.'
export const UNSAVED = 'The record is kept only while this process runs: its file could not be written.'
export const INTERNAL = 'usage-limits: an internal failure; op "status" shows whether a record stands. If none does, tell the person what is left and end the turn: the mod records an unfinished task itself.'
export const COMMAND_FAILED = 'the command failed; the reason is in the debug log.'
