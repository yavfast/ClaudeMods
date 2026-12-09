// [SP_SESS_02_02] [SP_SESS_03_03] [SP_SESS_04_01] [SP_SESS_DEC_04] The keeper's operations `plan`, `stage`,
// `item` and `note` over a copy of the session state: the input checked first (§03_03), then the change of the
// copy; an operation answers `ok` with the changed copy, `unchanged` or a refusal, and a refusal changes
// nothing. The progress of the plan ([SP_SESS_02_03], «Прогрес»). Pure: the caller (tool.ts) owns the chain,
// the write and the keeper's account.

import { counted } from '../result'
import { GOAL_MAX, MAX_ITEMS, MAX_NOTES, MAX_STAGES, MESSAGE_MAX, NOTE_MAX, TITLE_MAX } from './constants'
import { addEvent, dropStages, metricOf } from './measure'
import { charCount, cleanText, clipText, isStageId, orList } from './text'
import {
  type Attempt, lastAttemptOf as lastAttempt, type MeasureState, type Note, type Plan, runningStageOf as runningStage, type SessionState,
  type Stage, STAGE_STATUSES, type StageStatus, type Time, type ViewState,
} from './types'

/** [SP_SESS_01_09] The refusal codes of the keeper's operations. */
export type RefusalCode =
  | 'BAD_INPUT' | 'EMPTY' | 'TOO_LONG' | 'BAD_ID' | 'DUPLICATE_ID' | 'LIMIT' | 'NO_PLAN' | 'UNKNOWN_STAGE' | 'NO_STAGE'
  | 'BAD_TRANSITION' | 'STAGE_BUSY' | 'REASON_REQUIRED' | 'PLAN_DROPS_RUNNING' | 'UNKNOWN_ITEM' | 'STORAGE' | 'NOT_KEEPER' | 'INTERNAL'
  // [SP_SESS_03_04] The operations of the map (PL_SESS phase 3).
  | 'UNKNOWN_OBJECT' | 'BAD_BIND'
  // [SP_SESS_03_04] The help (PL_SESS phase 7).
  | 'BAD_PART'
  // [SP_SESS_03_05] The offers (PL_SESS phase 9).
  | 'OFFER_FORM' | 'UNKNOWN_OFFER'

/** A refusal: the code, its message and hint (each ≤ MESSAGE_MAX). */
export type Refusal = { kind: 'refused'; code: RefusalCode; message: string; hint: string | null }

/**
 * [SP_SESS_01_09] What an operation gave. `boundary`: a stage started or ended (the narrator's input); `warnings`:
 * the lines `warning: <text>` after the first line of the answer.
 */
export type OpOutcome =
  | { kind: 'ok'; view: ViewState; measure?: MeasureState; summary: string; boundary?: boolean; warnings?: string[] }
  | { kind: 'unchanged'; why: string; warnings?: string[] }
  | Refusal

/** An input as the tool takes it: the fields of the call, the generic type check done (tool.ts). */
export type OpInput = Record<string, unknown>

/** [SP_SESS_01_09] A refusal with its message and hint cut to MESSAGE_MAX. */
export function refused(code: RefusalCode, message: string, hint: string | null = null): Refusal {
  return { kind: 'refused', code, message: clipText(message, MESSAGE_MAX), hint: hint === null ? null : clipText(hint, MESSAGE_MAX) }
}

/** [SP_SESS_01_01] [SP_SESS_03_03] A required keeper string: cleaned, not empty, within its limit. */
export function needText(input: OpInput, name: string, max: number, path: string = name): string | Refusal {
  const text = cleanText(input[name] as string)
  if (text === '') return refused('EMPTY', `${path} is empty`)
  const n = charCount(text)
  if (n > max) return refused('TOO_LONG', `${path} has ${n} characters`, `at most ${max} characters`)
  return text
}

/** An optional keeper string: absent, null or empty after cleaning is null; longer than its limit is refused. */
export function maybeText(input: OpInput, name: string, max: number, path: string = name): string | null | Refusal {
  const raw = input[name]
  if (raw === undefined || raw === null) return null
  const text = cleanText(raw as string)
  if (text === '') return null
  const n = charCount(text)
  if (n > max) return refused('TOO_LONG', `${path} has ${n} characters`, `at most ${max} characters`)
  return text
}

export const isRefusal = (v: unknown): v is Refusal => typeof v === 'object' && v !== null && (v as Refusal).kind === 'refused'

/** [SP_SESS_02_03] Progress = round(100 × done / (N − skipped)) over stages; null without stages or when N = skipped. */
export function progressOfStages(stages: readonly { status: StageStatus }[]): number | null {
  const done = stages.filter(s => s.status === 'done').length
  const counted = stages.length - stages.filter(s => s.status === 'skipped').length
  return counted <= 0 ? null : Math.round((100 * done) / counted)
}

/** [SP_SESS_02_03] The progress of the current plan (its stages kept from earlier plans left out). */
export function progressOf(plan: Plan | null): number | null {
  return plan ? progressOfStages(plan.stages.filter(s => !s.earlierPlan)) : null
}

/** `; progress 50%`, or nothing without a progress. */
function progressNote(plan: Plan | null): string {
  const p = progressOf(plan)
  return p === null ? '' : `; progress ${p}%`
}

/** The stages of the current plan (not those kept from earlier plans). */
function currentStages(plan: Plan): Stage[] {
  return plan.stages.filter(s => !s.earlierPlan)
}

/** The ids of the current plan for a hint. */
function stageList(plan: Plan): string {
  const ids = currentStages(plan).map(s => s.id)
  return ids.length === 0 ? 'the current plan has no stages' : `stages: ${ids.join(', ')}`
}

/** [SP_SESS_03_03] A StageRef in the current plan: a number is its position, a string its id; an earlier plan's stage is unknown. */
function findStage(plan: Plan, ref: string | number): Stage | Refusal {
  const current = currentStages(plan)
  const found = typeof ref === 'number' ? current.find(s => s.n === ref) : current.find(s => s.id === ref)
  if (found) return found
  if (typeof ref === 'string' && plan.stages.some(s => s.earlierPlan && s.id === ref)) {
    return refused('UNKNOWN_STAGE', `stage ${ref} belongs to an earlier plan`, `name it in op plan to bring it back; ${stageList(plan)}`)
  }
  return refused('UNKNOWN_STAGE', `no stage ${ref} in the current plan`, stageList(plan))
}

// --- plan ---

/** One stage of a `plan` call, checked; `status` — the state a new stage of the keeper's plan is declared in ([SP_SESS_DEC_46]), null when not given. */
export type StageInput = { id: string; title: string; goal: string | null; status: StageStatus | null }

/**
 * [SP_SESS_03_03] The stages of a `plan` call: 1…`max` (MAX_STAGES for the task's plan, AGENT_STAGES_MAX for a
 * subagent's, [SP_SESS_02_29]), ids by form and unique, titles and goals within their limits.
 */
export function checkStages(input: OpInput, max: number = MAX_STAGES): StageInput[] | Refusal {
  const list = input.stages as OpInput[]
  if (list.length === 0) return refused('BAD_INPUT', 'stages is empty', `stages: a list of 1 to ${max} stages`)
  if (list.length > max) return refused('LIMIT', `${list.length} stages`, `at most ${max} stages in a plan`)
  const out: StageInput[] = []
  const seen = new Set<string>()
  for (let i = 0; i < list.length; i++) {
    const s = list[i]!
    const id = s.id as string
    if (!isStageId(id)) return refused('BAD_ID', `stages[${i}].id "${id}" is not a stage id`, 'a stage id: [a-z0-9][a-z0-9-]*, at most 40 characters')
    if (seen.has(id)) return refused('DUPLICATE_ID', `stage id ${id} appears twice`)
    seen.add(id)
    const title = needText(s, 'title', TITLE_MAX, `stages[${i}].title`)
    if (isRefusal(title)) return title
    const goal = maybeText(s, 'goal', GOAL_MAX, `stages[${i}].goal`)
    if (isRefusal(goal)) return goal
    const status = s.status === undefined || s.status === null ? null : String(s.status)
    if (status !== null && !(STAGE_STATUSES as readonly string[]).includes(status)) {
      return refused('BAD_INPUT', `stages[${i}].status "${status}" is unknown`, `status: ${orList(STAGE_STATUSES)}`)
    }
    out.push({ id, title, goal, status: status as StageStatus | null })
  }
  return out
}

/** [SP_SESS_02_02] `plan`: declare or replace the plan. */
export function opPlan(input: OpInput, s: SessionState, now: Time): OpOutcome {
  const title = needText(input, 'title', TITLE_MAX)
  if (isRefusal(title)) return title
  const goal = maybeText(input, 'goal', GOAL_MAX)
  if (isRefusal(goal)) return goal
  const stages = checkStages(input)
  if (isRefusal(stages)) return stages
  // [SP_SESS_02_02] [SP_SESS_DEC_46] A plan declared with its progress keeps the invariant of one running stage.
  if (stages.filter(st => st.status === 'running').length > 1) return refused('BAD_INPUT', 'at most one stage running', 'give status running to one stage at most')

  const view = s.view
  const old = view.plan
  const keeperPlan = old?.source === 'keeper' ? old : null
  // [SP_SESS_02_02] [C_SESS_DEC_27] [SP_SESS_DEC_33] `new: true` over a plan of any source, or over notes taken
  // without a plan, starts a new task: nothing of the earlier task is kept. With neither it is the first plan as
  // without `new` (the task's time counts from the session's start).
  const fresh = input.new === true && (old !== null || view.notes.length > 0)
  const keptFrom = fresh ? null : keeperPlan
  const running = runningStage(keptFrom)
  if (running && !stages.some(st => st.id === running.id)) {
    return refused('PLAN_DROPS_RUNNING', `the new plan has no stage ${running.id}, which is running`, `keep ${running.id} in the plan, or finish it first`)
  }
  // [SP_SESS_DEC_46] A stage of the keeper's plan keeps its status: only op stage changes it.
  for (const st of stages) {
    const before = keptFrom?.stages.find(x => x.id === st.id)
    if (before && st.status !== null && st.status !== before.status) {
      return refused('BAD_INPUT', `${st.id} keeps its status ${before.status}`, 'change it with op stage')
    }
  }
  const seededRunning = stages.find(st => st.status === 'running' && !keptFrom?.stages.some(x => x.id === st.id))
  if (running && seededRunning) return refused('STAGE_BUSY', `${running.id} is running`, `finish ${running.id} first, or declare ${seededRunning.id} without status running`)
  if (keptFrom && view.task && view.task.title === title && view.task.goal === goal) {
    const now_ = currentStages(keptFrom)
    const same = now_.length === stages.length && now_.every((st, i) => st.id === stages[i]!.id && st.title === stages[i]!.title && st.goal === stages[i]!.goal)
    if (same) return { kind: 'unchanged', why: 'the same task and stages' }
  }

  const rev = view.nextRev++
  const next: Stage[] = []
  const keptStages: Stage[] = []
  const seeded: Stage[] = []
  for (let i = 0; i < stages.length; i++) {
    const st = stages[i]!
    // A stage of the keeper's plan keeps its status, attempts and items; one kept from an earlier plan comes
    // back into the current plan with them (agent's reading of §02_02: dropping it would lose its attempts).
    const before = keptFrom?.stages.find(x => x.id === st.id)
    if (before) {
      const stage = { ...before, n: i + 1, title: st.title, goal: st.goal, earlierPlan: false, rev }
      keptStages.push(stage)
      next.push(stage)
    } else {
      // [SP_SESS_02_02] [SP_SESS_DEC_46] A new stage in the status the call gives: an ended one with an attempt of no
      // length at this moment, a running one with its attempt open, as start opens it.
      const status = st.status ?? 'planned'
      const attempts: Attempt[] = status === 'planned' ? [] : [{ n: 1, startedAt: now, endedAt: status === 'running' ? null : now, status, reason: null }]
      const stage: Stage = { id: st.id, n: i + 1, title: st.title, goal: st.goal, status, attempts, rev, earlierPlan: false, items: [], by: 'keeper' }
      if (status !== 'planned') seeded.push(stage)
      next.push(stage)
    }
  }
  if (keptFrom) {
    // Stages of the earlier plans with attempts stay after the current ones, numbered on.
    for (const before of keptFrom.stages) {
      if (stages.some(st => st.id === before.id) || before.attempts.length === 0) continue
      next.push({ ...before, earlierPlan: true, n: next.length + 1, rev })
    }
  }
  // [SP_SESS_02_02] The narrator's plan, or the earlier task's on `new`, is replaced whole, even with a stage
  // running (the keeper does not know the ids `e1…`; the earlier task ended or was left): its running attempt
  // closes as done, its stages' metrics go to the bucket "" with their records.
  let measure: MeasureState | undefined
  if (old && !keptFrom) {
    const running = runningStage(old)
    const a = running ? lastAttempt(running) : undefined
    if (running && a) {
      a.endedAt = now
      a.status = 'done'
      stampAttempt(s.measure, running)
    }
    dropStages(s.measure, old.stages.map(st => st.id))
    measure = s.measure
  }
  if (fresh) {
    // [C_SESS_DEC_27] The earlier task's notes leave the page; an open stage of it must not open a new one.
    view.notes = []
    view.openStages = []
  }
  // After the replaced plan's metrics went (its ids may come back): the buckets of the seeded attempts.
  for (const stage of seeded) stampAttempt(s.measure, stage)
  if (seeded.length > 0) measure = s.measure
  const seededWords = seeded.length === 0 ? '' : `; status from the input: ${seeded.map(st => `${st.id} ${st.status}`).join(', ')}`
  const boundary = seeded.some(st => st.status === 'running') ? true : undefined
  const renamed = keptFrom !== null && view.task !== null && view.task.title !== title
  view.plan = { rev, source: 'keeper', stages: next, replacedAt: old ? now : null }
  view.task = { title, goal, by: 'keeper', startedAt: fresh ? now : view.task?.startedAt ?? s.measure.startedAt ?? now }
  view.planDraft = null
  if (fresh) {
    const head = seeded.length === 0 ? `${counted(stages.length, 'stage')} planned` : counted(stages.length, 'stage')
    return { kind: 'ok', view, measure, boundary, summary: `plan rev ${rev}: new task, ${head}; the earlier task's stages and notes left the page${seededWords}` }
  }
  // [SP_SESS_02_02] The kept stages are named with their status: «kept» alone read as kept definitions (C_SESS_DEC_27).
  const statuses = keptStages.length === 0 ? '' : ` with their status: ${keptStages.map(st => `${st.id} ${st.status}`).join(', ')}`
  const summary = `plan rev ${rev}: ${counted(stages.length, 'stage')} (${keptStages.length} kept from the earlier plan${statuses})${seededWords}`
  // [SP_SESS_DEC_33] NEW_TASK_HINT: a new title with stages that kept their status is most likely a new task
  // declared without `new`.
  const carried = keptStages.filter(st => st.status !== 'planned').length
  const warnings = renamed && carried > 0
    ? [`the task's title changed, but ${counted(carried, 'stage')} kept their status; if a new task started, call plan again with new: true`]
    : undefined
  return { kind: 'ok', view, measure, summary, warnings, boundary }
}

// --- stage ---

/** The actions of `stage` and the status each leads to. */
export const ACTION_TO: Record<string, StageStatus> = { start: 'running', done: 'done', skip: 'skipped', fail: 'failed', return: 'running' }

/** [SP_SESS_04_01] The actions allowed from a status, for a hint. */
function allowedFrom(status: StageStatus): string {
  switch (status) {
    case 'planned': return 'allowed: start or skip'
    case 'running': return 'allowed: done, skip or fail'
    default: return 'allowed: return with a reason'
  }
}

/** The kind of a transition the pairs of [SP_SESS_04_01] allow. */
export type Move = 'start' | 'skip-planned' | 'end' | 'return'

/**
 * [SP_SESS_04_01] [SP_SESS_04_06] The one table of a stage's transitions, for the keeper's stage and a subagent's
 * alike (rule STRUCT-01): the kind of move `action` makes from `from`, or the refusal — `STAGE_BUSY` when a start
 * or a return meets the plan's running stage `busy`, `BAD_TRANSITION` for any other pair.
 */
export function checkMove(id: string, from: StageStatus, action: string, busy: { id: string } | undefined): Move | Refusal {
  const isBusy = () => refused('STAGE_BUSY', `${busy!.id} is running`, `finish ${busy!.id} first, or use then`)
  if (action === 'start' && from === 'planned') return busy ? isBusy() : 'start'
  if (action === 'skip' && from === 'planned') return 'skip-planned'
  if ((action === 'done' || action === 'skip' || action === 'fail') && from === 'running') return 'end'
  if (action === 'return' && (from === 'done' || from === 'skipped' || from === 'failed')) return busy ? isBusy() : 'return'
  return refused('BAD_TRANSITION', `${id} is ${from}; ${action} is not allowed`, allowedFrom(from))
}

/**
 * [SP_SESS_04_01] One transition of a stage in place: a refusal leaves the stage as it was. `note` goes into the
 * attempt's reason for `skip` and `fail`; `reason` opens attempt n+1 for `return`.
 */
function transition(plan: Plan, stage: Stage, action: string, now: Time, rev: number, note: string | null, reason: string | null): Refusal | null {
  const move = checkMove(stage.id, stage.status, action, runningStage(plan))
  if (isRefusal(move)) return move
  if (move === 'start') {
    stage.attempts.push({ n: 1, startedAt: now, endedAt: null, status: 'running', reason: null })
  } else if (move === 'skip-planned') {
    stage.attempts.push({ n: 1, startedAt: now, endedAt: now, status: 'skipped', reason: note })
  } else if (move === 'end') {
    const a = lastAttempt(stage)
    if (a) {
      a.endedAt = now
      a.status = ACTION_TO[action] as Attempt['status']
      if (action !== 'done' && note !== null) a.reason = note
    }
  } else {
    stage.attempts.push({ n: stage.attempts.length + 1, startedAt: now, endedAt: null, status: 'running', reason })
  }
  stage.status = ACTION_TO[action]!
  stage.rev = rev
  return null
}

/**
 * [SP_SESS_04_01] [SP_SESS_01_07] The metrics of a stage's last attempt after a transition: its bucket made at
 * the start (`start`, `return`, `skip` from planned), its `time` — from start to end by the keeper's marks — set
 * when it ends.
 */
export function stampAttempt(m: MeasureState, stage: Stage): void {
  const a = lastAttempt(stage)
  if (!a) return
  const metric = metricOf(m, stage.id, a.n)
  if (a.endedAt !== null) metric.time = Math.max(0, a.endedAt - a.startedAt)
}

/** `b done`, `c running (attempt 2)`; with `title`, the stage's title in quotes instead of its id (a narrator event). */
function stageWord(stage: Stage, title = false): string {
  const a = lastAttempt(stage)
  const name = title ? `"${stage.title}"` : stage.id
  return stage.status === 'running' && a ? `${name} running (attempt ${a.n})` : `${name} ${stage.status}`
}

/** [SP_SESS_02_02] `stage`: change a stage's status ([SP_SESS_04_01]); `then` starts the next stage in the same call. */
export function opStage(input: OpInput, s: SessionState, now: Time): OpOutcome {
  const action = input.action as string
  if (!Object.hasOwn(ACTION_TO, action)) return refused('BAD_INPUT', `action "${action}" is unknown`, 'action: start, done, skip, fail or return')
  const note = maybeText(input, 'note', NOTE_MAX)
  if (isRefusal(note)) return note
  const reason = maybeText(input, 'reason', NOTE_MAX)
  if (isRefusal(reason)) return reason
  if (action === 'return' && reason === null) return refused('REASON_REQUIRED', 'return needs a reason')
  const thenRef = input.then as string | number | undefined | null
  const hasThen = thenRef !== undefined && thenRef !== null
  if (hasThen && action !== 'done' && action !== 'skip' && action !== 'fail') {
    return refused('BAD_INPUT', `then goes with done, skip or fail, not ${action}`, 'then: a stage to start after done, skip or fail')
  }

  const view = s.view
  const plan = view.plan
  if (!plan) return refused('NO_PLAN', 'no plan is declared', 'declare the plan first: op plan')
  const stage = findStage(plan, input.stage as string | number)
  if (isRefusal(stage)) return stage
  if (ACTION_TO[action] === stage.status) {
    // Nothing of the call applies, `then` and `note` neither (§02_02): the answer says so.
    const skipped = [hasThen ? 'then' : '', note !== null ? 'note' : ''].filter(Boolean)
    return { kind: 'unchanged', why: `${stage.id} is already ${stage.status}${skipped.length ? `; ${skipped.join(' and ')} not applied` : ''}` }
  }

  const failed = transition(plan, stage, action, now, view.nextRev++, note, reason)
  if (failed) return failed
  stampAttempt(s.measure, stage)
  const words = [stageWord(stage)]
  const told = [stageWord(stage, true)]
  // [SP_SESS_02_02] A return's reason is a note of the new attempt too: the feed and the narrator's retelling
  // explain in presentation why the progress fell (C_SESS 3.9; the developer's choice after the phase 11 live run).
  if (action === 'return' && reason !== null) addNote(view, stage.id, lastAttempt(stage)?.n ?? null, reason, now)
  if (note !== null && !(action === 'return' && note === reason)) addNote(view, stage.id, lastAttempt(stage)?.n ?? null, note, now)
  if (hasThen) {
    const next = findStage(plan, thenRef)
    if (isRefusal(next)) return next
    // `then` is a start of its own: a refusal refuses the whole call (the copy is dropped).
    const thenFailed = transition(plan, next, 'start', now, view.nextRev++, null, null)
    if (thenFailed) return thenFailed
    stampAttempt(s.measure, next)
    words.push(stageWord(next))
    told.push(stageWord(next, true))
  }
  // [SP_SESS_02_04] «Події оповідача»: a stage boundary.
  addEvent(view, `stage ${told.join('; ')}`, now)
  return { kind: 'ok', view, measure: s.measure, summary: `${words.join('; ')}${progressNote(plan)}`, boundary: true }
}

// --- item ---

/** [SP_SESS_02_02] `item`: add an item (`text`) or close one (`close`: its id, else the open item of the stage with that text). */
export function opItem(input: OpInput, s: SessionState, now: Time): OpOutcome {
  const hasText = input.text !== undefined && input.text !== null
  const hasClose = input.close !== undefined && input.close !== null
  if (hasText === hasClose) return refused('BAD_INPUT', hasText ? 'give text or close, not both' : 'text or close is missing', 'item: {text, stage?} or {close, stage?}')
  // The input first (§03_03), then the state.
  const key = hasClose ? cleanText(input.close as string) : ''
  if (hasClose && key === '') return refused('EMPTY', 'close is empty')
  const text = hasText ? needText(input, 'text', TITLE_MAX) : ''
  if (isRefusal(text)) return text
  const view = s.view
  const plan = view.plan
  if (!plan) return refused('NO_PLAN', 'no plan is declared', 'declare the plan first: op plan')
  const hasStage = input.stage !== undefined && input.stage !== null

  if (hasClose) {
    // The keeper closes its own items and the task list's, never a subagent's (the mod closes those).
    const own = (st: Stage) => st.items.filter(it => it.by !== 'agent')
    // By id within the given stage, else within the current plan (an earlier plan's stage does not change, §03_03).
    const given = hasStage ? findStage(plan, input.stage as string | number) : undefined
    if (isRefusal(given)) return given
    const byId = (given ? [given] : currentStages(plan)).flatMap(own).find(it => it.id === key)
    if (byId) {
      if (byId.status === 'closed') return { kind: 'unchanged', why: `${byId.id} is already closed` }
      byId.status = 'closed'
      byId.closedAt = now
      return { kind: 'ok', view, summary: `item ${byId.id} closed` }
    }
    const stage = given ?? runningStage(plan)
    if (stage === undefined) return refused('NO_STAGE', 'no stage is running')
    const lower = key.toLowerCase()
    const byText = own(stage).find(it => it.status === 'open' && it.text.toLowerCase() === lower)
    if (!byText) {
      const open = own(stage).filter(it => it.status === 'open').map(it => `${it.id} «${it.text}»`)
      return refused('UNKNOWN_ITEM', `no item ${key} in ${stage.id}`, open.length === 0 ? `${stage.id} has no open items` : `open items: ${open.join(', ')}`)
    }
    byText.status = 'closed'
    byText.closedAt = now
    return { kind: 'ok', view, summary: `item ${byText.id} closed` }
  }

  const stage = hasStage ? findStage(plan, input.stage as string | number) : runningStage(plan)
  if (stage === undefined) return refused('NO_STAGE', 'no stage is running')
  if (isRefusal(stage)) return stage
  const open = stage.items.find(it => it.status === 'open' && it.text === text)
  if (open) return { kind: 'unchanged', why: `the item is already open: ${open.id}` }
  if (stage.items.length >= MAX_ITEMS) return refused('LIMIT', `${stage.id} has ${stage.items.length} items`, `at most ${MAX_ITEMS} items in a stage`)
  const id = `i${view.nextSeq++}`
  stage.items.push({ id, text, status: 'open', by: 'keeper', key: null, at: now, closedAt: null })
  return { kind: 'ok', view, summary: `item ${id} in ${stage.id}` }
}

// --- note ---

/** [SP_SESS_01_06] Adds a note of the keeper (or the narrator's, [SP_SESS_02_04]); the oldest goes past MAX_NOTES. */
export function addNote(view: ViewState, stageId: string | null, attempt: number | null, text: string, now: Time, by: Note['by'] = 'keeper'): Note {
  const note: Note = { id: `n${view.nextSeq++}`, stageId, attempt, text, by, at: now, retold: null, retoldAt: null }
  view.notes.push(note)
  if (view.notes.length > MAX_NOTES) view.notes.splice(0, view.notes.length - MAX_NOTES)
  return note
}

/** [SP_SESS_02_02] `note`: a note to `stage`, to the running stage, or to the plan (`stage: null` or no stage). */
export function opNote(input: OpInput, s: SessionState, now: Time): OpOutcome {
  const text = needText(input, 'text', NOTE_MAX)
  if (isRefusal(text)) return text
  const view = s.view
  const plan = view.plan
  let stage: Stage | undefined
  if (input.stage !== undefined && input.stage !== null) {
    if (!plan) return refused('NO_PLAN', 'no plan is declared', 'declare the plan first: op plan')
    const found = findStage(plan, input.stage as string | number)
    if (isRefusal(found)) return found
    stage = found
  } else if (input.stage === undefined) {
    stage = runningStage(plan)
  }
  const stageId = stage?.id ?? null
  // A subagent's note shares the stage of its node ([SP_SESS_02_29]): only the keeper's and the narrator's count here.
  const last = [...view.notes].reverse().find(n => n.stageId === stageId && n.by !== 'agent')
  if (last && last.text === text) return { kind: 'unchanged', why: `the same as the last note ${stageId === null ? 'on the plan' : `of ${stageId}`}` }
  // A new note is queued for the narrator by having no retelling yet (§02_04).
  const note = addNote(view, stageId, stage ? lastAttempt(stage)?.n ?? null : null, text, now)
  return { kind: 'ok', view, summary: `note ${note.id} ${stageId === null ? 'on the plan' : `on ${stageId}`}` }
}
