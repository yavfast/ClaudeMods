// [SP_SESS_02_05] [SP_SESS_DEC_07] The reminder to a silent keeper: checked at each `tool.call` of the main agent
// (but `session_view` and `AskUserQuestion`), it goes as `context` of the call's answer — the model reads it
// after the tool's result, mid-turn, and the person does not see it. Pure: the hook (register.tsx) passes the
// call on, adds the text to the answer unless it is a refusal, and records the moment.

import { KEEPER_STALE_MS, REMIND_EVERY_MS } from './constants'
import type { Changed } from './measure'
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
