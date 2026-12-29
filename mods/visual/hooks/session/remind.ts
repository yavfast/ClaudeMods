// [SP_SESS_02_05] [SP_SESS_DEC_07] The reminders to the keeper, "no plan" (none, or a finished one) and by events
// (an open plan): checked at each `tool.call` of the main agent (but `session_view` and `AskUserQuestion`), they go
// as `context` of the call's answer — the model reads it after the tool's result, mid-turn, and the person does not
// see it. Pure: the hook (register.tsx) passes the call on, adds the text to the answer unless it is a refusal, and
// records the moment.
// [SP_SESS_02_25] [SP_SESS_DEC_27] The hint about a missing project map goes the same way, once per session.

// [SP_SESS_02_05] [C_SESS_DEC_28] [SP_SESS_DEC_35] The reminder to a subagent to declare its own plan goes the
// same way, with the answer of its own call, once per subagent per session.
// [SP_SESS_02_05] [SP_SESS_DEC_43] The keeper's brief line goes beside the person's prompt (`prompt.submit`'s
// `context`) while the keeper's plan is not open (none, or a finished one: then the line asks for a new plan): a
// request at the start of the work, as the subagent's brief line is; the reminder above stays for the middle of it.
// [C_SESS_DEC_34] [SP_SESS_DEC_52] The plan is the agent's own working list: the requests and reminders go whether
// the page is open or not (only the map's hint asks for an open page); the keeper's silence counts in work time,
// the person's waits left out.
// [C_SESS_DEC_35] [SP_SESS_DEC_54] With a keeper's open plan the mod does not remind of its age: the keeper marks
// each boundary itself, in the same step as its other records of it, by the skill PLAN_SKILL that the tool's
// description, the brief line and the reminder «no plan» name; a reminder by events still comes after a subagent's
// end or a commit. A finished plan (no stage planned or running) counts as none for the brief line and the reminder
// «no plan», whose texts then ask for a new plan.

import { AGENT_HINTS_KEPT, AGENT_PLAN_AFTER, EVENT_REMIND_MS, KEEPER_EVENTS_MAX, KEEPER_STALE_MS, MAIN, MAP_SKILL, PLAN_SKILL, REMIND_EVERY_MS } from './constants'
import type { MapIndex, ProjectMap } from './map'
import { type Changed, isFinal, SESSION_TOOL_NAME } from './measure'
import { PROJECT_DIR } from './project'
import { stateLine } from './stateview'
import type { AgentId, AgentNode, KeeperEvent, MeasureState, SessionState, Time, ViewState } from './types'


/**
 * [SP_SESS_02_05] [SP_SESS_DEC_52] The work time from `from` to `now`: the overlap of the activity's `work` intervals
 * ([SP_SESS_02_03] «Активність») with [from, now], the open one up to now; the person's waits (`person`: no agent
 * works, or a choice dialog is open) and the gaps without the mod are left out.
 */
export function workSince(m: MeasureState, from: Time, now: Time): number {
  let sum = 0
  for (const a of m.activity) {
    if (a.kind !== 'work') continue
    const start = Math.max(a.from, from)
    const end = Math.min(a.to ?? now, now)
    if (end > start) sum += end - start
  }
  // A module reload closes the open interval (a gap) and none opens until the next `turn.start`: the main agent's
  // call shows its turn runs, so the time since the last interval is work.
  const last = m.activity[m.activity.length - 1]
  if (last && last.to !== null) sum += Math.max(0, now - Math.max(last.to, from))
  return sum
}

/** The last reminder: the state's or, not yet written, the module's `remindAt`. */
function lastRemind(s: SessionState, remindAt: Time | null): number {
  return Math.max(s.view.keeper.lastRemindAt ?? Number.NEGATIVE_INFINITY, remindAt ?? Number.NEGATIVE_INFINITY)
}

/**
 * [SP_SESS_02_05] [C_SESS_DEC_35] [SP_SESS_DEC_54] True when the keeper's plan is open: a plan of the keeper with a
 * stage of the current plan (not one kept from an earlier plan) planned or running. A finished plan counts as none
 * for the brief line and the reminder «no plan», and gives no reminder by events. One home for the predicate
 * (rule STRUCT-01).
 */
export function openKeeperPlan(view: ViewState): boolean {
  const plan = view.plan
  return plan?.source === 'keeper' && plan.stages.some(st => !st.earlierPlan && (st.status === 'planned' || st.status === 'running'))
}

/**
 * [SP_SESS_02_05] [C_SESS_DEC_35] The reminder «no plan» when one is due, else null. Due: the keeper's plan is not
 * open (none, or finished); its work time since its last call (with none: since the task started, without a task:
 * since the measurement started) is KEEPER_STALE_MS or more; the last reminder is at least REMIND_EVERY_MS old.
 * With an open plan none goes: its boundaries get the reminder by events ([SP_SESS_DEC_54]).
 */
export function reminderDue(s: SessionState, remindAt: Time | null, now: Time): string | null {
  const view = s.view
  if (openKeeperPlan(view)) return null
  const since = view.keeper.lastCallAt ?? view.task?.startedAt ?? s.measure.startedAt
  if (since === null) return null
  if (workSince(s.measure, since, now) < KEEPER_STALE_MS || now - lastRemind(s, remindAt) < REMIND_EVERY_MS) return null
  return noPlanText(s)
}

/**
 * [SP_SESS_02_05] [C_SESS_DEC_40] What the keeper owes a request to open the skill PLAN_SKILL: the sentence that ends
 * the brief line and the reminder without any plan, verbatim.
 */
const PLAN_ANSWER = 'If, having read the skill, you will keep no plan, tell the person in your reply why and what would make you.'

/**
 * [SP_SESS_02_05] [SP_SESS_DEC_43] [SP_SESS_DEC_46] The reminder's text: for the keeper's finished plan, the request
 * for a new one (`new: true`); else the stages of the narrator's current plan, to confirm or correct with one `plan`
 * call that carries their status; without any plan, the bare request. All name the skill PLAN_SKILL
 * ([SP_SESS_DEC_54]).
 */
function noPlanText(s: SessionState): string {
  if (s.view.plan?.source === 'keeper') {
    return `Your session_view plan is finished: no stage is planned or running. If you have moved on to a new task of several steps, declare its plan now with one session_view call (op plan, new: true, the stages with their status), then mark each stage boundary when it happens. The skill ${PLAN_SKILL} says how.`
  }
  const stages = (s.view.plan?.stages ?? []).filter(st => !st.earlierPlan)
  if (stages.length === 0) {
    return `The task has no plan from you. If it takes several steps, open the skill ${PLAN_SKILL} and declare your plan now with one session_view call (op plan, the stages with their status) — it is your working list, and the session page shows it to the person — then mark each stage boundary when it happens. ${PLAN_ANSWER}`
  }
  const list = stages.map(st => `${st.n} "${st.title}" ${st.status}`).join('; ')
  return `The task has no plan from you, so the session page shows stages guessed from events: ${list}. Declare your plan now with one session_view call (op plan, each stage with its status): keep these stages or correct them, then mark each stage boundary when it happens. The skill ${PLAN_SKILL} says how.`
}

// --- The keeper's events ([SP_SESS_02_05] «Нагадування за подіями») ---

/** [SP_SESS_02_05] A subagent's final status as the keeper's event. */
export function agentEndEvent(node: AgentNode, now: Time): KeeperEvent {
  return { kind: 'agent', text: `the subagent "${node.description || node.type}" ended: ${node.status}`, at: now }
}

/** [SP_SESS_02_05] A commit of the main agent as the keeper's event. */
export function commitEvent(now: Time): KeeperEvent {
  return { kind: 'commit', text: 'a commit was made', at: now }
}

/**
 * [SP_SESS_02_03] «Коміт» The keeper's event of a main agent's call, or null: a `Bash` call neither refused nor
 * failed whose command commits. A subagent's commit is no event: the main agent commits.
 */
export function commitEventOf(tool: string, agent: AgentId, input: Record<string, unknown>, res: { deny?: string; isError?: true }, now: Time): KeeperEvent | null {
  if (tool !== 'Bash' || agent !== MAIN || res.deny !== undefined || res.isError === true || !isCommit(input.command)) return null
  return commitEvent(now)
}

/** The separators of shell commands before which a command starts: `;`, `&`, `|`, `(` and a line break. */
const COMMAND_STARTS: ReadonlySet<string> = new Set([';', '&', '|', '(', '\n'])

/** True for a whitespace character of a command line. */
const isSpace = (c: string) => c === ' ' || c === '\t' || c === '\r' || c === '\n'

/**
 * [SP_SESS_02_03] «Коміт» [SP_SESS_DEC_52] A commit in a shell command: `git` at the start of a command (the line's
 * start or after `;`, `&`, `|`, `(` or a line break), then only git's options (`-c x` and `-C x` take a value), then
 * `commit` as a word — COMMIT_PATTERN of the spec, as one pass over the words (rule PERF-01).
 */
export function isCommit(command: unknown): boolean {
  if (typeof command !== 'string') return false
  // The words of the line, each with whether a command may start at it.
  const words: { text: string; head: boolean }[] = []
  let head = true
  let word = ''
  const flush = () => {
    if (word !== '') {
      words.push({ text: word, head })
      head = false
    }
    word = ''
  }
  for (const c of command) {
    if (COMMAND_STARTS.has(c)) {
      flush()
      head = true
    } else if (isSpace(c)) flush()
    else word += c
  }
  flush()
  for (let i = 0; i < words.length; i++) {
    if (!words[i]!.head || words[i]!.text !== 'git') continue
    let k = i + 1
    while (k < words.length && !words[k]!.head && words[k]!.text.startsWith('-')) {
      k += words[k]!.text === '-c' || words[k]!.text === '-C' ? 2 : 1
    }
    if (k < words.length && !words[k]!.head && words[k]!.text === 'commit') return true
  }
  return false
}

/** [SP_SESS_01_08] The events with one more, the oldest past KEEPER_EVENTS_MAX left out. */
export function withEvent(events: readonly KeeperEvent[], event: KeeperEvent): KeeperEvent[] {
  return [...events, event].slice(-KEEPER_EVENTS_MAX)
}

/**
 * [SP_SESS_02_05] The events still waiting: none without the keeper's open plan (then the brief line and the
 * reminder «no plan» ask for a plan), else those after the keeper's last call — the ones it answered by a call go.
 */
export function pendingEvents(events: readonly KeeperEvent[], s: SessionState): KeeperEvent[] {
  if (!openKeeperPlan(s.view)) return []
  const last = s.view.keeper.lastCallAt
  return last === null ? [...events] : events.filter(e => e.at > last)
}

/** [SP_SESS_02_05] The events with one per subagent node that just reached its final status. */
export function withEnded(events: readonly KeeperEvent[], nodes: readonly AgentNode[], now: Time): KeeperEvent[] {
  return nodes.reduce((list, node) => withEvent(list, agentEndEvent(node, now)), [...events])
}

/**
 * [SP_SESS_02_05] [SP_SESS_DEC_52] The reminder by events, when due: events wait, the keeper's plan is open, and the
 * last reminder is at least EVENT_REMIND_MS old.
 */
export function eventReminderDue(events: readonly KeeperEvent[], s: SessionState, remindAt: Time | null, now: Time): string | null {
  if (events.length === 0 || !openKeeperPlan(s.view) || now - lastRemind(s, remindAt) < EVENT_REMIND_MS) return null
  return `Since your last session_view update: ${events.map(e => e.text).join('; ')}. If a stage ended or a result came, mark it now (op stage done, then the next; op note for the result).\n${stateLine(s.view, MAIN)}`
}

/**
 * [SP_SESS_02_05] [SP_SESS_DEC_52] The main agent's call answered (rule STRUCT-02: the decision here, the hook only
 * assigns): the commit this call made joins the events, the events the keeper answered go, then the reminder — by
 * events with an open plan, else «no plan» — goes into the answer's `context`; after a reminder by events none waits.
 */
export function keeperReminder<R extends Answer & { isError?: true }>(
  events: readonly KeeperEvent[], s: SessionState, remindAt: Time | null, tool: string, agent: AgentId, input: Record<string, unknown>, res: R, now: Time,
): { reminded: { answer: R; kind: 'events' | 'time' } | null; events: KeeperEvent[] } {
  const commit = commitEventOf(tool, agent, input, res, now)
  const waiting = pendingEvents(commit === null ? events : withEvent(events, commit), s)
  const reminded = remindAnswer(tool, res, s, remindAt, now, waiting)
  return { reminded, events: reminded?.kind === 'events' ? [] : waiting }
}

/**
 * [SP_SESS_02_05] «Рядок доручення ведучому»: the text the mod adds to the `context` of the person's prompt while
 * the keeper has declared no plan, verbatim; it names the skill PLAN_SKILL ([SP_SESS_DEC_54]) and ends with what the
 * request is owed, PLAN_ANSWER ([C_SESS_DEC_40]).
 */
export const KEEPER_BRIEF = `(If the request takes several steps, first open the skill ${PLAN_SKILL}, then declare the task's plan with the session_view tool (${SESSION_TOOL_NAME}), op plan — it is your working list, and the session page shows it to the person — and mark each stage boundary when it happens, in the same step as your other records of it. ${PLAN_ANSWER})`

/**
 * [SP_SESS_02_05] [C_SESS_DEC_35] The brief line while the keeper's plan is finished, verbatim: the request for a
 * new plan (`new: true`); the skill is named, not to open again before each plan.
 */
export const KEEPER_BRIEF_FINISHED = `(Your session_view plan is finished. If this request takes several steps, declare its plan with the session_view tool (${SESSION_TOOL_NAME}), op plan with new: true — the skill ${PLAN_SKILL} says how — and mark each stage boundary when it happens, in the same step as your other records of it.)`

/** [SP_SESS_02_05] The origins of a prompt that are the person's words: the terminal's Enter, Remote Control, the SDK host's turn (VS Code). */
const PERSON_ORIGINS: ReadonlySet<string> = new Set(['composer', 'bridge', 'sdk'])

/** The fields of a `prompt.submit` event the brief line reads. */
export type PromptEvent = { text?: unknown; isMeta?: true; origin?: { kind?: unknown }; context?: readonly string[] }

/**
 * [SP_SESS_02_05] [SP_SESS_DEC_43] The prompt's `context` with the keeper's brief line, or null when it stays: the
 * keeper's plan open, a prompt that is not the person's words (a plugin's, a task notification, a peer's, a
 * scheduled one) or not seen as typed (`isMeta`), or one that already names `session_view`. A finished plan gets the
 * line that asks for a new plan ([C_SESS_DEC_35]). The state counts only when it is the prompt's session
 * (`promptDir` = `loadedDir`): a prompt after `/clear` or `/resume` comes before the turn that loads its session, so
 * it is judged as without a keeper's plan; so is one with no folder.
 */
export function keeperBrief(e: PromptEvent, s: SessionState, promptDir: string | null, loadedDir: string | null): string[] | null {
  const loaded = promptDir !== null && promptDir === loadedDir
  if ((loaded && openKeeperPlan(s.view)) || e.isMeta === true) return null
  if (!PERSON_ORIGINS.has(String(e.origin?.kind ?? '')) || (typeof e.text === 'string' && e.text.includes('session_view'))) return null
  const finished = loaded && s.view.plan?.source === 'keeper'
  return [...(e.context ?? []), finished ? KEEPER_BRIEF_FINISHED : KEEPER_BRIEF]
}

/** The fields of a `tool.call` answer the reminder reads and adds to. */
export type Answer = { deny?: string; context?: readonly string[] }

/**
 * [SP_SESS_02_05] [SP_SESS_DEC_07] [SP_SESS_DEC_52] The answer to the main agent's call with a reminder in its
 * `context`, or null when none goes: not for `AskUserQuestion` (its answer is the person's), not for a refusal (it
 * carries no `context`, [SP_SESS_01_04]: the reminder waits for the next call). The reminder by events goes with the
 * keeper's open plan, the reminder «no plan» without it (by work time, `time`); `kind` says which went (the hook
 * empties the events after one by events).
 */
export function remindAnswer<R extends Answer>(tool: string, res: R, s: SessionState, remindAt: Time | null, now: Time, events: readonly KeeperEvent[] = []): { answer: R; kind: 'events' | 'time' } | null {
  if (tool === 'AskUserQuestion' || res.deny !== undefined) return null
  const byEvents = eventReminderDue(events, s, remindAt, now)
  const text = byEvents ?? reminderDue(s, remindAt, now)
  if (text === null) return null
  return { answer: { ...res, context: [...(res.context ?? []), text] }, kind: byEvents !== null ? 'events' : 'time' }
}

/**
 * [SP_SESS_02_05] «Рядок доручення» ([SP_SESS_DEC_35] C, [SP_SESS_DEC_52]): the line the mod appends to a
 * subagent's launch prompt, verbatim. Words of the brief are the task's own: the live run L12 showed a subagent
 * reads the reminder of a call's `context` and leaves it (twice, a dictated brief and a loose one).
 */
export const AGENT_BRIEF = `(If your task has several steps, first declare your own plan with the session_view tool (${SESSION_TOOL_NAME}), op plan — the main agent and the session page see it under your node — then mark each stage with op stage as you go and add op note for a finding. The task's plan belongs to the main agent.)`

/** The tool's name as a word of the prompt, short or full, not a part of a path or a longer name. */
const TOOL_NAMED = /(?:^|[^\w./-])(?:mcp__visual__)?session_view(?![\w/-]|\.\w)/

/**
 * [SP_SESS_02_05] The launch prompt of a subagent with the brief line, or null when it stays: a resumed run
 * (`resume`: the host ignores a rewrite and says so), an empty prompt (a resume without a message, a fork with no
 * text after its command), or a prompt that already names `session_view` (the main agent asked itself; a path with
 * that word is no such name: named-values, above this mod, has put its constants into the prompt).
 */
export function briefPrompt(prompt: unknown, resumed: boolean): string | null {
  if (resumed || typeof prompt !== 'string' || prompt.trim() === '' || TOOL_NAMED.test(prompt)) return null
  return `${prompt.trimEnd()}\n\n${AGENT_BRIEF}`
}

/** [SP_SESS_02_05] The reminder to a subagent after its calls, verbatim: the fallback of the brief line. */
export const AGENT_HINT = 'Your work shows under your node in the session view\'s agent tree. Declare your own plan now with session_view op plan (the stages of your task), then mark each stage with op stage as you go and add op note for a finding; skip it only for a task of one or two steps. The task\'s plan belongs to the main agent.'

/**
 * [SP_SESS_02_05] «Нагадування субагентові»: due when the subagent has no plan, its node has made AGENT_PLAN_AFTER
 * calls or more and is not final, and it was not reminded yet — neither in the state nor in the module's memory
 * `hinted`, which the hook sets at once.
 */
export function agentReminderDue(s: SessionState, agent: AgentId, hinted: ReadonlySet<AgentId>): boolean {
  if (agent === MAIN || hinted.has(agent) || s.view.agentHints?.includes(agent)) return false
  if (s.view.agentPlans?.some(p => p.agent === agent)) return false
  const node = s.measure.agents.find(a => a.id === agent)
  return node !== undefined && !isFinal(node.status) && node.tools >= AGENT_PLAN_AFTER
}

/** [SP_SESS_02_05] The answer to a subagent's call with its reminder in `context`, or null: never for a refusal, only when due. */
export function agentRemindAnswer<R extends Answer>(res: R, s: SessionState, agent: AgentId, hinted: ReadonlySet<AgentId>): R | null {
  if (res.deny !== undefined || !agentReminderDue(s, agent, hinted)) return null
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

/** [SP_SESS_02_25] The hint's text (verbatim in the spec); it says what the request to open the skill is owed ([C_SESS_DEC_40]). */
export const MAP_HINT = `visual mod: the person has the session page open, and this project has no project map (${PROJECT_DIR}/map.json), so the page shows them only the folders you touch. Make the map as a side step of this turn, before your final answer: open the skill ${MAP_SKILL} and follow it, then tell the person in one line that you added the file. If, having read the skill, you will not make the map, tell the person in your reply why and what would make you. The mod asks this once per session.`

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
