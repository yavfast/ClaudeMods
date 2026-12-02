// [SP_SESS_02_05] [SP_SESS_DEC_07] The reminder to a silent keeper: checked at each `tool.call` of the main agent
// (but `session_view` and `AskUserQuestion`), it goes as `context` of the call's answer — the model reads it
// after the tool's result, mid-turn, and the person does not see it. Pure: the hook (register.tsx) passes the
// call on, adds the text to the answer unless it is a refusal, and records the moment.
// [SP_SESS_02_25] [SP_SESS_DEC_27] The hint about a missing project map goes the same way, once per session.

import { KEEPER_STALE_MS, MAP_SKILL, REMIND_EVERY_MS } from './constants'
import type { MapIndex, ProjectMap } from './map'
import type { Changed } from './measure'
import { PROJECT_DIR } from './project'
import type { SessionState, Time } from './types'

/** One minute. */
const MINUTE_MS = 60_000

/**
 * [SP_SESS_02_05] The reminder's text when one is due, else null. Due: the page is open (`clients ≥ 1`); the
 * keeper has been silent for KEEPER_STALE_MS since its last call (with none: since the task started, without a
 * task: since the measurement started); the last reminder — the state's or, not yet written, the module's
 * `remindAt` — is at least REMIND_EVERY_MS old.
 */
export function reminderDue(s: SessionState, clients: number, remindAt: Time | null, now: Time): string | null {
  if (clients < 1) return null
  const view = s.view
  const since = view.keeper.lastCallAt ?? view.task?.startedAt ?? s.measure.startedAt
  if (since === null || now - since < KEEPER_STALE_MS) return null
  const last = Math.max(view.keeper.lastRemindAt ?? Number.NEGATIVE_INFINITY, remindAt ?? Number.NEGATIVE_INFINITY)
  if (now - last < REMIND_EVERY_MS) return null
  if (view.plan?.source !== 'keeper') {
    return 'The session page is open and no plan is declared yet. Declare it with session_view op plan when you know the stages.'
  }
  const minutes = Math.floor((now - since) / MINUTE_MS)
  return `The session page is open and the session view was last updated ${minutes} min ago. At the next stage boundary or notable result, update it with session_view (op stage or note).`
}

/** The fields of a `tool.call` answer the reminder reads and adds to. */
export type Answer = { deny?: string; context?: readonly string[] }

/**
 * [SP_SESS_02_05] [SP_SESS_DEC_07] The answer to the main agent's call with the reminder in its `context`, or
 * null when none goes: not for `AskUserQuestion` (its answer is the person's), not for a refusal (it carries no
 * `context`, [SP_SESS_01_04]: the reminder waits for the next call), and only when one is due.
 */
export function remindAnswer<R extends Answer>(tool: string, res: R, s: SessionState, clients: number, remindAt: Time | null, now: Time): R | null {
  if (tool === 'AskUserQuestion' || res.deny !== undefined) return null
  const text = reminderDue(s, clients, remindAt, now)
  return text === null ? null : { ...res, context: [...(res.context ?? []), text] }
}

/** [SP_SESS_02_05] The reminder went with a call's answer: `keeper.lastRemindAt` (a reaction on the session's chain). */
export function markReminded(s: SessionState, at: Time): Changed {
  s.view.keeper.lastRemindAt = at
  return { view: true, measure: false }
}

/** [SP_SESS_02_25] What the hint about a missing project map reads besides the state: the page's clients and the maps as read. */
/**
 * What the hook passes for the hint: the page's clients, the project map as read, the index, the session's folder
 * (`dir`, null before the storage is ready) and the folder the module's last hint went in (`hintDir`).
 */
export type MapHintInput = { clients: number; project: ProjectMap; maps: MapIndex | null; dir: string | null; hintDir: string | null }

/** [SP_SESS_02_25] The hint's text (verbatim in the spec). */
export const MAP_HINT = `visual mod: the person has the session page open, and this project has no project map (${PROJECT_DIR}/map.json), so the page shows them only the folders you touch. Make the map as a side step of this turn, before your final answer: open the skill ${MAP_SKILL} and follow it, then tell the person in one line that you added the file. The mod asks this once per session.`

/**
 * [SP_SESS_02_25] [SP_SESS_DEC_27] The hint that the project has no map file, once per session: the page is open,
 * the project map was read with the index built and the file is not there (`status: none` — a file with an empty
 * map is the project's own choice), and no hint went yet (`keeper.mapHintAt`, or the module's mark before the write).
 */
export function mapHintDue(s: SessionState, input: MapHintInput): string | null {
  const hinted = input.dir !== null && input.hintDir === input.dir
  if (input.clients < 1 || hinted || (s.view.keeper.mapHintAt ?? null) !== null) return null
  return input.maps !== null && input.project.status === 'none' ? MAP_HINT : null
}

/**
 * [SP_SESS_02_25] The answer to the main agent's call with the hint in its `context`, or null when none goes: the
 * same calls as the reminder ([SP_SESS_02_05]) — not `AskUserQuestion`, not a refusal.
 */
export function mapHintAnswer<R extends Answer>(tool: string, res: R, s: SessionState, input: MapHintInput): R | null {
  if (tool === 'AskUserQuestion' || res.deny !== undefined) return null
  const text = mapHintDue(s, input)
  return text === null ? null : { ...res, context: [...(res.context ?? []), text] }
}

/** [SP_SESS_02_25] The hint went with a call's answer: `keeper.mapHintAt` (a reaction on the session's chain). */
export function markMapHinted(s: SessionState, at: Time): Changed {
  s.view.keeper.mapHintAt = at
  return { view: true, measure: false }
}
