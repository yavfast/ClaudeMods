// [SP_SESS_02_05] [SP_SESS_DEC_07] The reminder to a silent keeper: checked at each `tool.call` of the main agent
// (but `session_view` and `AskUserQuestion`), it goes as `context` of the call's answer — the model reads it
// after the tool's result, mid-turn, and the person does not see it. Pure: the hook (register.tsx) passes the
// call on, adds the text to the answer unless it is a refusal, and records the moment.
// [SP_SESS_02_25] [SP_SESS_DEC_27] The hint about a missing project map goes the same way, once per session.

// [SP_SESS_02_05] [C_SESS_DEC_28] [SP_SESS_DEC_35] The reminder to a subagent to declare its own plan goes the
// same way, with the answer of its own call, once per subagent per session.
// [SP_SESS_02_05] [SP_SESS_DEC_43] The keeper's brief line goes beside the person's prompt (`prompt.submit`'s
// `context`) while the page is open and the keeper has declared no plan: a request at the start of the work, as the
// subagent's brief line is; the reminder above stays for the middle of it.

import { AGENT_HINTS_KEPT, AGENT_PLAN_AFTER, KEEPER_STALE_MS, MAIN, MAP_SKILL, REMIND_EVERY_MS } from './constants'
import type { MapIndex, ProjectMap } from './map'
import { type Changed, isFinal, SESSION_TOOL_NAME } from './measure'
import { PROJECT_DIR } from './project'
import type { AgentId, SessionState, Time } from './types'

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
  if (view.plan?.source !== 'keeper') return noPlanText(s)
  const minutes = Math.floor((now - since) / MINUTE_MS)
  return `The session page is open and the session view was last updated ${minutes} min ago. At the next stage boundary or notable result, update it with session_view (op stage or note).`
}

/**
 * [SP_SESS_02_05] [SP_SESS_DEC_43] [SP_SESS_DEC_46] The reminder's text with no keeper's plan: the stages of the
 * narrator's current plan, to confirm or correct with one `plan` call that carries their status; without any plan,
 * the bare request.
 */
function noPlanText(s: SessionState): string {
  const stages = (s.view.plan?.stages ?? []).filter(st => !st.earlierPlan)
  if (stages.length === 0) {
    return 'The session page is open and the task has no plan from you. Declare the task\'s plan now with one session_view call (op plan, the stages of the task with their status), then mark each stage with op stage as you go.'
  }
  const list = stages.map(st => `${st.n} "${st.title}" ${st.status}`).join('; ')
  return `The session page is open and the task has no plan from you, so the page shows stages guessed from events: ${list}. Declare the task's plan now with one session_view call (op plan, each stage with its status): keep these stages or correct them, then mark each stage with op stage as you go.`
}

/**
 * [SP_SESS_02_05] [SP_SESS_DEC_43] «Рядок доручення ведучому»: the text the mod adds to the `context` of the person's
 * prompt while the page is open and the keeper has declared no plan, verbatim.
 */
export const KEEPER_BRIEF = `(The session page is open and shows this task to the person. If the request takes several steps, first declare the task's plan with the session_view tool (${SESSION_TOOL_NAME}), op plan, then mark each stage with op stage as you go and add op note for a finding. Until you do, the page shows stages guessed from events.)`

/** [SP_SESS_02_05] The origins of a prompt that are the person's words: the terminal's Enter, Remote Control, the SDK host's turn (VS Code). */
const PERSON_ORIGINS: ReadonlySet<string> = new Set(['composer', 'bridge', 'sdk'])

/** The fields of a `prompt.submit` event the brief line reads. */
export type PromptEvent = { text?: unknown; isMeta?: true; origin?: { kind?: unknown }; context?: readonly string[] }

/**
 * [SP_SESS_02_05] [SP_SESS_DEC_43] The prompt's `context` with the keeper's brief line, or null when it stays: the
 * page closed, a keeper's plan declared, a prompt that is not the person's words (a plugin's, a task notification,
 * a peer's, a scheduled one) or not seen as typed (`isMeta`), or one that already names `session_view`. The state
 * counts only when it is the prompt's session (`promptDir` = `loadedDir`): a prompt after `/clear` or `/resume` comes
 * before the turn that loads its session, so it is judged as without a keeper's plan; so is one with no folder.
 */
export function keeperBrief(e: PromptEvent, s: SessionState, clients: number, promptDir: string | null, loadedDir: string | null): string[] | null {
  const loaded = promptDir !== null && promptDir === loadedDir
  if (clients < 1 || (loaded && s.view.plan?.source === 'keeper') || e.isMeta === true) return null
  if (!PERSON_ORIGINS.has(String(e.origin?.kind ?? '')) || (typeof e.text === 'string' && e.text.includes('session_view'))) return null
  return [...(e.context ?? []), KEEPER_BRIEF]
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

/**
 * [SP_SESS_02_05] «Рядок доручення» ([SP_SESS_DEC_35] C): the line the mod appends to a subagent's launch prompt
 * while the page is open, verbatim. Words of the brief are the task's own: the live run L12 showed a subagent reads
 * the reminder of a call's `context` and leaves it (twice, a dictated brief and a loose one).
 */
export const AGENT_BRIEF = `(The session page is open and shows your work under your node in its agent tree. If your task has several steps, first declare your own plan with the session_view tool (${SESSION_TOOL_NAME}), op plan, then mark each stage with op stage as you go and add op note for a finding. The task's plan belongs to the main agent.)`

/**
 * [SP_SESS_02_05] The launch prompt of a subagent with the brief line, or null when it stays: the page closed, a
 * resumed run (`resume`: the host ignores a rewrite and says so), an empty prompt (a resume without a message, a fork
 * with no text after its command), or a prompt that already names `session_view` (the main agent asked itself).
 */
export function briefPrompt(prompt: unknown, clients: number, resumed: boolean): string | null {
  if (clients < 1 || resumed || typeof prompt !== 'string' || prompt.trim() === '' || prompt.includes('session_view')) return null
  return `${prompt.trimEnd()}\n\n${AGENT_BRIEF}`
}

/** [SP_SESS_02_05] The reminder to a subagent after its calls, verbatim: the fallback of the brief line. */
export const AGENT_HINT = 'The session page is open and shows your work under your node in the agent tree. Declare your own plan now with session_view op plan (the stages of your task), then mark each stage with op stage as you go and add op note for a finding; skip it only for a task of one or two steps. The task\'s plan belongs to the main agent.'

/**
 * [SP_SESS_02_05] «Нагадування субагентові»: due when the page is open, the subagent has no plan, its node has
 * made AGENT_PLAN_AFTER calls or more and is not final, and it was not reminded yet — neither in the state nor in
 * the module's memory `hinted`, which the hook sets at once.
 */
export function agentReminderDue(s: SessionState, agent: AgentId, clients: number, hinted: ReadonlySet<AgentId>): boolean {
  if (agent === MAIN || clients < 1 || hinted.has(agent) || s.view.agentHints?.includes(agent)) return false
  if (s.view.agentPlans?.some(p => p.agent === agent)) return false
  const node = s.measure.agents.find(a => a.id === agent)
  return node !== undefined && !isFinal(node.status) && node.tools >= AGENT_PLAN_AFTER
}

/** [SP_SESS_02_05] The answer to a subagent's call with its reminder in `context`, or null: never for a refusal, only when due. */
export function agentRemindAnswer<R extends Answer>(res: R, s: SessionState, agent: AgentId, clients: number, hinted: ReadonlySet<AgentId>): R | null {
  if (res.deny !== undefined || !agentReminderDue(s, agent, clients, hinted)) return null
  return { ...res, context: [...(res.context ?? []), AGENT_HINT] }
}

/** [SP_SESS_02_05] The subagent was reminded: into `view.agentHints` (a reaction on the chain); the oldest go past AGENT_HINTS_KEPT. */
export function markAgentHinted(s: SessionState, agent: AgentId): Changed {
  const hints = s.view.agentHints ?? (s.view.agentHints = [])
  if (hints.includes(agent)) return { view: false, measure: false }
  hints.push(agent)
  if (hints.length > AGENT_HINTS_KEPT) hints.splice(0, hints.length - AGENT_HINTS_KEPT)
  return { view: true, measure: false }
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
