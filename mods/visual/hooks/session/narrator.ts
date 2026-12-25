// [PL_SESS_P4] [SP_SESS_02_04] [SP_SESS_01_08] The narrator: one completion of sonnet outside the conversation
// that retells the keeper's notes in plain language, makes a plan when the keeper declared none (from the request,
// the narrator's events or the approved plan of the host's plan mode), writes notes while the keeper is silent and
// names the folders «from events». It runs only while the page is open, at most once per NARRATOR_MIN_MS (longer
// after failures), never two at once in one session; work it was asked and did not answer counts again only after
// a new event.
// The decision and the change run as steps of the session's chain; the call itself runs outside it, so a slow
// answer holds no other change. The port (NarratorPort) is bound to `$` of `session.start` (plugin-hooks 121).

import { isObj } from '../model'
import { firstLine, messageOf } from '../store'
import {
  COMMAND_LIST_MS, EVENTS_PLAN_AFTER, GOAL_MAX, MAIN, MAX_STAGES, NARRATOR_BATCH, NARRATOR_HISTORY, NARRATOR_MAX_TOKENS, NARRATOR_MIN_MS,
  NARRATOR_NOTES, NARRATOR_TIMEOUT_MS, NOTE_MAX, RETELL_MAX, TITLE_MAX,
} from './constants'
import { eventFolders } from './focus'
import { addNote, stampAttempt } from './keeper'
import type { MapIndex } from './map'
import { activeStage, activityEvent, type Changed, dropStages, sameActive, shareTaken, shareTurn, stillThere, type TurnMemory } from './measure'
import type { NarratorPort, SessionIO } from './port'
import type { SessionMemory } from './state'
import { cleanText, clipText, commandOf, requestOf } from './text'
import { type AgentId, lastAttemptOf, type Plan, type SessionState, type Stage, type StageStatus, type Time } from './types'

/**
 * [SP_SESS_01_08] The narrator's state in the module: a call in flight, the last call and stage boundary, the
 * deferred check (`timer`; its moment and generation: a check re-armed in place makes the older one a no-op) and
 * the failures in a row; `asked` — an event of actions waits for its check ([SP_SESS_DEC_44]). Lost with a reload of
 * the module, as is every field of §01_08.
 */
export type NarratorMemory = {
  inFlight: boolean
  asked: boolean
  lastCallAt: Time | null
  lastBoundaryAt: Time | null
  timer: boolean
  timerAt: Time | null
  gen: number
  failures: number
}

/** [SP_SESS_02_06] The narrator of a session just loaded: nothing in flight, no call, no failure. */
export function emptyNarrator(): NarratorMemory {
  return { inFlight: false, asked: false, lastCallAt: null, lastBoundaryAt: null, timer: false, timerAt: null, gen: 0, failures: 0 }
}

/**
 * [SP_SESS_02_04] «Збій»: the least gap after the last call — NARRATOR_MIN_MS without failures, then
 * NARRATOR_MIN_MS · 2^(f − 1), at most 10 · NARRATOR_MIN_MS.
 */
export function delay(failures: number): number {
  return failures <= 0 ? NARRATOR_MIN_MS : Math.min(NARRATOR_MIN_MS * 2 ** (failures - 1), 10 * NARRATOR_MIN_MS)
}

/** [SP_SESS_02_04] «Коли»: the keeper's operations after which the mod checks the narrator. */
export const NARRATED_OPS: ReadonlySet<string> = new Set(['plan', 'stage', 'note'])

/** [SP_SESS_02_04] «Коли»: what the narrator has to do now; the call asks only this. */
export type Work = {
  /** The oldest keeper's notes without a retelling, not left unanswered: up to NARRATOR_BATCH. */
  notes: { id: string; text: string }[]
  /** A plan is wanted and not left unanswered. */
  plan: boolean
  /** The input carries the approved plan of the plan mode (the plan's source is then `planmode`). */
  draft: boolean
  /** The moment of the draft the input carries: an answer clears `planDraft` only while it is still this one. */
  draftAt: Time | null
  /** Folders «from events» with no name, not left unanswered. */
  groups: string[]
  /** A stage boundary since the last call, while the keeper has declared no plan (the narrator's notes follow it). */
  boundary: boolean
}

/**
 * [SP_SESS_02_04] The narrator's work: keeper's notes without a retelling, a stage boundary after the last call
 * while the keeper is silent, folders «from events» without a name (both up to NARRATOR_BATCH), or a plan — no
 * keeper's plan and either the plan mode's draft, or EVENTS_PLAN_AFTER main-agent calls with no plan yet, or new
 * events after a plan of the narrator. Work a successful call left unanswered does not count until a new event or,
 * for the plan, a new draft ([SP_SESS_02_04], «Робота без відповіді»).
 */
export function workOf(s: SessionState, n: NarratorMemory, index: MapIndex | null): Work {
  const v = s.view
  const un = v.narration.unanswered
  const notes = v.notes
    .filter(x => x.by === 'keeper' && x.retold === null && !un.notes.includes(x.id))
    .slice(0, NARRATOR_BATCH)
    .map(x => ({ id: x.id, text: x.text }))
  const keeperPlan = v.plan?.source === 'keeper'
  const wanted = v.planDraft !== null || (v.plan === null ? s.measure.mainTools >= EVENTS_PLAN_AFTER : v.narration.events.length > 0)
  const plan = !keeperPlan && !un.plan && wanted
  const groups = eventFolders(s, index)
    .filter(d => !Object.hasOwn(v.narration.groups, d) && !un.groups.includes(d))
    .slice(0, NARRATOR_BATCH)
  const boundary = !keeperPlan && n.lastBoundaryAt !== null && (n.lastCallAt === null || n.lastBoundaryAt > n.lastCallAt)
  const draft = plan && v.planDraft !== null
  return { notes, plan, draft, draftAt: draft ? v.planDraft!.at : null, groups, boundary }
}

/** True when the narrator has something to do. */
export function hasWork(w: Work): boolean {
  return w.notes.length > 0 || w.plan || w.groups.length > 0 || w.boundary
}

/** [SP_SESS_02_04] «Інструкція»: in English, as the spec gives its content. */
export const NARRATOR_INSTRUCTION = [
  'You retell the progress of a coding task for a person outside the task. The input is one JSON object.',
  'Answer with one JSON object only, no other text, in this shape:',
  '{"retold":[{"id":string,"text":string}],"plan":null|{"title":string,"goal":string|null,"stages":[{"title":string}],"current":int|null},"notes":[{"stage":int|null,"text":string}],"groups":[{"path":string,"name":string}]}',
  '- retold: retell the text of each entry of "notes" (by its "id") in 0 to 3 sentences of plain language in the language "lang" (en: English, uk: Ukrainian) for an audience outside the task, with no judgements, paths, identifiers or jargon.',
  '- Add no fact that is not in the input.',
  '- plan: when "askPlan" is true, make a plan of 3 to 7 stages from "request", "history", "events" or "planDraft" and give in "current" the number (from 1) of the stage that runs now, or null; when "askPlan" is false, null.',
  '- "request" may be a slash command: "/<name> <arguments> — command: <description>". The arguments are the person\'s words; the description says what kind of work the command runs.',
  '- Keep the stages listed in "stages" while they still fit, in their order and with their titles. When "events" show the work of a later stage (for example a review or a check after the changes), make that stage "current". When the work fits no stage, add a stage for it after the stages done or running, never before them.',
  '- "history" lists the events already told, oldest first, with their age in minutes ("minAgo"); "events" are the new ones.',
  `- notes: when "keeperSilent" is true, add up to ${NARRATOR_NOTES} short notes in the language "lang" on what happened by "events", each with the number of its stage in the plan or null; otherwise an empty list.`,
  '- groups: give each folder path of "groups" a short clear name in the language "lang".',
].join('\n')

/** [SP_SESS_02_04] One slash command of the host's list (`$.command.list()`) as the request reads it. */
export type CommandEntry = { name: string; description: string }

/** [SP_SESS_02_04] [SP_SESS_02_36] A main turn's text as the part reads it: the narrator's request, and the command to count as a skill. */
export type TurnCommand = { request: string; skill: string | null }

/**
 * [SP_SESS_02_04] «Запит-команда» [SP_SESS_DEC_47]: the request of the main agent's turn for the narrator — for a
 * command, its line with the description of the host's list, which the hook waits for at most COMMAND_LIST_MS (a
 * failure or no answer: no description and one debug line, rule ERR-01); any other text as it is, with no call.
 * [SP_SESS_02_36] «Навичка командою людини» [SP_SESS_DEC_60]: the command a turn began with is `skill`, whatever the
 * list says of it — the host's list calls the skills it ships with (`code-review`, `init`) `builtin` like its own
 * commands, and a command that starts no model turn never reaches `turn.start`.
 */
export async function turnCommand(io: Pick<SessionIO, 'host' | 'after'>, commands: () => Promise<readonly CommandEntry[]>, text: string): Promise<TurnCommand> {
  const cmd = commandOf(text)
  if (cmd === null) return { request: text, skill: null }
  let about: string | null = null
  try {
    const late = new Promise<'late'>(resolve => io.after(COMMAND_LIST_MS, () => resolve('late')))
    const got = await Promise.race([commands(), late])
    if (got === 'late') {
      io.host.debug(`visual: session view: no command list in ${COMMAND_LIST_MS} ms; the request goes without a description`)
    } else {
      const entry = got.find(c => c.name === cmd.name)
      const description = entry?.description.trim() ?? ''
      if (description !== '') about = description
    }
  } catch (err) {
    io.host.debug(`visual: session view: command list failed: ${firstLine(messageOf(err))}`)
  }
  return { request: requestOf(text, about), skill: cmd.name }
}

/** [SP_SESS_02_04] «Запит-команда»: the narrator's request alone (turnCommand). */
export async function turnRequest(io: Pick<SessionIO, 'host' | 'after'>, commands: () => Promise<readonly CommandEntry[]>, text: string): Promise<string> {
  return (await turnCommand(io, commands, text)).request
}

/** [SP_SESS_02_04] «Вхід»: one JSON object, the text of the request after the instruction. */
export function narratorInput(s: SessionState, w: Work, lang: string, now: Time): Record<string, unknown> {
  const v = s.view
  const input: Record<string, unknown> = {
    lang,
    task: v.task ? { title: v.task.title, goal: v.task.goal } : null,
    stages: (v.plan?.stages ?? []).filter(st => !st.earlierPlan).map(st => ({ title: st.title, status: st.status })),
    notes: w.notes,
    events: v.narration.events.map(e => e.text),
    history: historyOf(s, now),
    askPlan: w.plan,
    groups: w.groups,
    keeperSilent: v.plan?.source !== 'keeper',
  }
  // The request only for a plan from events; the draft whenever it is there.
  if (w.plan && !w.draft && v.narration.firstPrompt !== null) input.request = v.narration.firstPrompt
  if (v.planDraft !== null) input.planDraft = v.planDraft.text
  return input
}

/** [SP_SESS_02_04] «Вхід» `history`: the told events, oldest first, each with its age in whole minutes. */
function historyOf(s: SessionState, now: Time): { minAgo: number; text: string }[] {
  return (s.view.narration.told ?? []).map(e => ({ minAgo: Math.max(0, Math.floor((now - e.at) / 60_000)), text: e.text }))
}

/** The narrator's prompt: the instruction, then the input. */
export function narratorPrompt(s: SessionState, w: Work, lang: string, now: Time): string {
  return `${NARRATOR_INSTRUCTION}\n\nInput:\n${JSON.stringify(narratorInput(s, w, lang, now))}`
}

/** [SP_SESS_02_04] «Вихід», checked. */
export type NarratorOutput = {
  retold: { id: string; text: string }[]
  plan: { title: string; goal: string | null; stages: { title: string }[]; current: number | null } | null
  notes: { stage: number | null; text: string }[]
  groups: { path: string; name: string }[]
}

type Obj = Record<string, unknown>
const isStr = (v: unknown): v is string => typeof v === 'string'

/**
 * [SP_SESS_02_04] The answer as NarratorOutput, or why it is a failure: not JSON, or not of the schema. One code
 * fence around the object is taken off (the agent's reading: a fenced JSON is still the JSON asked for).
 */
export function parseOutput(text: string): NarratorOutput | string {
  let body = text.trim()
  const fence = /^```[a-zA-Z]*\n([\s\S]*)\n```$/.exec(body)
  if (fence) body = fence[1]!.trim()
  let v: unknown
  try {
    v = JSON.parse(body)
  } catch {
    return 'the answer is not JSON'
  }
  if (!isObj(v)) return 'the answer is not a JSON object'
  if (!Array.isArray(v.retold) || !v.retold.every(r => isObj(r) && isStr(r.id) && isStr(r.text))) return 'retold is not a list of {id, text}'
  let plan: NarratorOutput['plan'] = null
  if (v.plan !== null && v.plan !== undefined) {
    const p = v.plan
    if (!isObj(p) || !isStr(p.title) || !(p.goal === undefined || p.goal === null || isStr(p.goal))) return 'plan is not {title, goal, stages, current}'
    if (!Array.isArray(p.stages) || p.stages.length < 1 || p.stages.length > MAX_STAGES) return `plan.stages is not a list of 1–${MAX_STAGES} stages`
    if (!p.stages.every(st => isObj(st) && isStr(st.title) && cleanText(st.title) !== '')) return 'a stage of the plan has no title'
    const current = p.current ?? null
    if (current !== null && !(Number.isInteger(current) && (current as number) >= 1 && (current as number) <= p.stages.length)) return 'plan.current is not a stage number'
    if (cleanText(p.title) === '') return 'the plan has no title'
    plan = {
      title: p.title, goal: isStr(p.goal) ? p.goal : null,
      stages: (p.stages as Obj[]).map(st => ({ title: st.title as string })), current: current as number | null,
    }
  }
  const notes = v.notes ?? []
  if (!Array.isArray(notes) || !notes.every(x => isObj(x) && isStr(x.text) && (x.stage === undefined || x.stage === null || Number.isInteger(x.stage)))) {
    return 'notes is not a list of {stage, text}'
  }
  const groups = v.groups ?? []
  if (!Array.isArray(groups) || !groups.every(g => isObj(g) && isStr(g.path) && isStr(g.name))) return 'groups is not a list of {path, name}'
  return {
    retold: (v.retold as Obj[]).map(r => ({ id: r.id as string, text: r.text as string })),
    plan,
    notes: (notes as Obj[]).map(x => ({ stage: typeof x.stage === 'number' ? x.stage : null, text: x.text as string })),
    groups: (groups as Obj[]).map(g => ({ path: g.path as string, name: g.name as string })),
  }
}

/**
 * [SP_SESS_02_04] «Дія» of a plan: the narrator's plan replaces the plan when the keeper declared none. Stages
 * `e1…` by the narrator, before `current` done, `current` running, after it planned (`current` null: all
 * planned); the mod keeps their attempts on each change of `current` — the running stage's attempt closes (done,
 * or skipped when the stage went back to planned) and the stage that runs now opens one. A stage of the
 * narrator's earlier plan keeps its attempts and items under its id; one that is gone takes its metrics to the
 * bucket "" and leaves the focus marks (dropStages). A moved active stage shares the main agent's turn as a keeper's boundary does
 * ([SP_SESS_DEC_19]). The source is `planmode` from the plan mode's draft (or while the plan came from one),
 * else `events`; the draft is used up unless a newer one came during the call.
 */
function narratorPlan(s: SessionState, mem: TurnMemory, p: NonNullable<NarratorOutput['plan']>, w: Work, now: Time): void {
  const v = s.view
  const m = s.measure
  const old = v.plan
  const was = activeStage(v)
  const rev = v.nextRev++
  const stages: Stage[] = p.stages.map((st, i) => {
    const id = `e${i + 1}`
    const n = i + 1
    const status: StageStatus = p.current === null || n > p.current ? 'planned' : n < p.current ? 'done' : 'running'
    const title = clipText(cleanText(st.title), TITLE_MAX)
    const before = old?.stages.find(x => x.id === id && !x.earlierPlan)
    const stage: Stage = before
      ? { ...before, n, title, goal: null, status, rev, earlierPlan: false }
      : { id, n, title, goal: null, status, attempts: [], rev, earlierPlan: false, items: [], by: 'narrator' }
    const a = lastAttemptOf(stage)
    const open = a !== undefined && a.endedAt === null
    if (open && status !== 'running') {
      a.endedAt = now
      a.status = status === 'done' ? 'done' : 'skipped'
      stampAttempt(m, stage)
    } else if (!open && status === 'running') {
      stage.attempts = [...stage.attempts, { n: stage.attempts.length + 1, startedAt: now, endedAt: null, status: 'running', reason: null }]
      stampAttempt(m, stage)
    }
    return stage
  })
  const source: Plan['source'] = w.draft || old?.source === 'planmode' ? 'planmode' : 'events'
  v.plan = { rev, source, stages, replacedAt: old ? now : null }
  const title = clipText(cleanText(p.title), TITLE_MAX)
  const goal = p.goal === null ? null : clipText(cleanText(p.goal), GOAL_MAX) || null
  if (v.task === null || v.task.by === 'narrator') v.task = { title, goal, by: 'narrator', startedAt: v.task?.startedAt ?? m.startedAt ?? now }
  if (w.draft && v.planDraft?.at === w.draftAt) v.planDraft = null
  const turn = mem.mainTurn
  if (turn !== null && !sameActive(was, activeStage(v))) {
    shareTurn(m, turn, stillThere(v, was), now, false)
    shareTaken(turn, now)
  }
  const gone = (old?.stages ?? []).map(st => st.id).filter(id => !stages.some(st => st.id === id))
  dropStages(m, gone)
}

/**
 * [SP_SESS_02_04] «Дія»: the retellings of known notes, the plan while the keeper declared none, the narrator's
 * notes while the keeper is silent (at most NARRATOR_NOTES, by the stage number of the narrator's plan, else on
 * the plan), the names of the folders asked. The events the call carried go (`sent` — the last of them); work it
 * was asked and did not answer goes to `narration.unanswered`, unless an event came during the call (an event
 * clears it) or, for the plan, a newer draft.
 */
export function applyOutput(s: SessionState, mem: TurnMemory, w: Work, out: NarratorOutput, sent: { at: Time; text: string } | null, now: Time): Changed {
  const v = s.view
  let measure = false
  const answered = new Set<string>()
  for (const r of out.retold) {
    const note = v.notes.find(x => x.id === r.id)
    if (!note) continue
    note.retold = clipText(cleanText(r.text), RETELL_MAX)
    note.retoldAt = now
    answered.add(r.id)
  }
  const silent = v.plan?.source !== 'keeper'
  const planTaken = out.plan !== null && silent && w.plan
  if (out.plan !== null && planTaken) {
    narratorPlan(s, mem, out.plan, w, now)
    measure = true
  }
  if (silent) {
    const current = (v.plan?.stages ?? []).filter(st => !st.earlierPlan)
    for (const x of out.notes.slice(0, NARRATOR_NOTES)) {
      const text = clipText(cleanText(x.text), NOTE_MAX)
      if (text === '') continue
      const stage = x.stage === null ? undefined : current.find(st => st.n === x.stage)
      addNote(v, stage?.id ?? null, stage ? lastAttemptOf(stage)?.n ?? null : null, text, now, 'narrator')
    }
  }
  const named = new Set<string>()
  for (const g of out.groups) {
    const name = clipText(cleanText(g.name), TITLE_MAX)
    if (!w.groups.includes(g.path) || name === '') continue
    v.narration.groups[g.path] = name
    named.add(g.path)
  }
  const events = v.narration.events
  if (sent !== null) {
    let i = events.length - 1
    while (i >= 0 && !(events[i]!.at === sent.at && events[i]!.text === sent.text)) i--
    const carried = i >= 0 ? events.slice(0, i + 1) : events.filter(e => e.at <= sent.at)
    v.narration.events = i >= 0 ? events.slice(i + 1) : events.filter(e => e.at > sent.at)
    // [SP_SESS_02_04] [SP_SESS_DEC_44] The events the call carried become the history of the next calls.
    v.narration.told = [...(v.narration.told ?? []), ...carried].slice(-NARRATOR_HISTORY)
  }
  if (v.narration.events.length === 0) {
    const un = v.narration.unanswered
    // A newer draft from during the call is new plan input: the plan stays wanted.
    if (w.plan && !planTaken && (v.planDraft?.at ?? null) === w.draftAt) un.plan = true
    for (const x of w.notes) if (!answered.has(x.id) && !un.notes.includes(x.id)) un.notes.push(x.id)
    for (const d of w.groups) if (!named.has(d) && !un.groups.includes(d)) un.groups.push(d)
  }
  return { view: true, measure }
}

/**
 * [SP_SESS_02_04] A check point (after `plan`, `stage`, `note`, the main agent's turn start and end, the page's
 * first connection, the load of a session, the deferred check): as a step of the session's chain, so it sees every
 * change queued before it. With the page open, no call in flight and work to do, the narrator is called now, or
 * the deferred check is armed for the moment the next call is allowed. A failure leaves one debug line (rule ERR-01).
 */
export function checkNarrator(port: NarratorPort, mem: SessionMemory): Promise<void> {
  return mem.chain(async () => decide(port, mem)).catch((err: unknown) => {
    port.host.debug(`visual: session view: narrator check failed: ${firstLine(messageOf(err))}`)
  })
}

/**
 * [SP_SESS_02_04] [SP_SESS_DEC_44] The reaction to a call of the main agent after its action note: the event of
 * actions, when due, marks the narrator `asked`; other agents give none.
 */
export function onMainCall(s: SessionState, mem: { narrator: NarratorMemory }, agent: AgentId, now: Time): Changed {
  if (agent !== MAIN) return { view: false, measure: false }
  const { changed, added } = activityEvent(s, now)
  if (added) mem.narrator.asked = true
  return changed
}

/**
 * [SP_SESS_02_04] «Коли» after an event of actions: a step of the chain behind the call's reaction; it checks the
 * narrator only when that reaction asked, so a call without an event costs no reading of the work.
 */
export function checkAsked(port: NarratorPort, mem: SessionMemory): Promise<void> {
  return mem.chain(async () => {
    if (!mem.narrator.asked) return
    mem.narrator.asked = false
    decide(port, mem)
  }).catch((err: unknown) => {
    port.host.debug(`visual: session view: narrator check failed: ${firstLine(messageOf(err))}`)
  })
}

/** [SP_SESS_02_04] The decision of one check (on the chain). */
function decide(port: NarratorPort, mem: SessionMemory): void {
  const n = mem.narrator
  const dir = mem.dir
  // The end of a call in flight arms the check itself: a note added meanwhile is taken then.
  if (mem.clients < 1 || n.inFlight || dir === null) return
  const w = workOf(mem.state, n, mem.maps)
  if (!hasWork(w)) return
  const now = port.host.now()
  const due = n.lastCallAt === null ? now : n.lastCallAt + delay(n.failures)
  if (now < due) {
    arm(port, mem, n, due)
    return
  }
  n.inFlight = true
  n.lastCallAt = now
  const events = mem.state.view.narration.events
  const sent = events.length > 0 ? { ...events[events.length - 1]! } : null
  void call(port, mem, n, dir, w, sent, narratorPrompt(mem.state, w, mem.lang, now))
}

/**
 * [SP_SESS_02_04] One call: the completion outside the chain, then its answer as a step of the chain — applied
 * to the session it was asked for (a switch of session drops it), or counted as a failure (the state unchanged,
 * the events kept). Either end arms the deferred check at `lastCallAt + delay(failures)`.
 */
async function call(port: NarratorPort, mem: SessionMemory, n: NarratorMemory, dir: string, w: Work, sent: { at: Time; text: string } | null, prompt: string): Promise<void> {
  let reply: { text: string } | { failed: string }
  try {
    reply = await port.complete(prompt, NARRATOR_TIMEOUT_MS, NARRATOR_MAX_TOKENS)
  } catch (err) {
    reply = { failed: firstLine(messageOf(err)) || 'the call failed' }
  }
  await mem.chain(async () => {
    n.inFlight = false
    if (mem.narrator !== n || mem.dir !== dir) return
    const out = 'text' in reply ? parseOutput(reply.text) : reply.failed
    if (typeof out === 'string') {
      n.failures += 1
      port.host.debug(`visual: session view: narrator failed (${n.failures} in a row): ${out}`)
    } else {
      const changed = applyOutput(mem.state, mem, w, out, sent, port.host.now())
      n.failures = 0
      mem.markDue()
      mem.save(port.host, dir, changed, false)
    }
    arm(port, mem, n, (n.lastCallAt ?? port.host.now()) + delay(n.failures))
  }).catch((err: unknown) => {
    n.inFlight = false
    port.host.debug(`visual: session view: narrator answer not applied: ${firstLine(messageOf(err))}`)
  })
}

/**
 * [SP_SESS_02_04] The one deferred check, re-armed in place: a check armed for the same moment stands, any other
 * makes the earlier one a no-op (its generation is old). It is a check, not a call: no work then — no call and
 * no new check.
 */
function arm(port: NarratorPort, mem: SessionMemory, n: NarratorMemory, at: Time): void {
  if (n.timer && n.timerAt === at) return
  n.gen += 1
  const gen = n.gen
  n.timer = true
  n.timerAt = at
  port.after(Math.max(0, at - port.host.now()), () => {
    if (n.gen !== gen || mem.narrator !== n) return
    n.timer = false
    n.timerAt = null
    void checkNarrator(port, mem)
  })
}

/**
 * [SP_SESS_01_08] [SP_SESS_02_04] The page's connections by its server's report (PL_SESS phase 8 feeds it): the
 * first connection is a check point of the narrator.
 */
export function setClients(port: NarratorPort, mem: SessionMemory, count: number): void {
  const rose = mem.clients < 1 && count >= 1
  mem.clients = count
  if (rose) void checkNarrator(port, mem)
}
