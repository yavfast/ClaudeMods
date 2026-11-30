// [SP_SESS_01_17] [SP_SESS_02_22] [SP_SESS_04_05] [PL_SESS_P10] The choice dialog on the page: the main agent's
// `AskUserQuestion` becomes a dialog of the view. With a race (the level allows a choice and this session's page server
// runs at the call) the host's dialog and the page's answer race in the module's memory and the first side wins: the
// page's answer is the call's result with a note of where it came from (the host then closes its own dialog), the
// host's answer stays the host's. Without a race the page shows the questions for viewing, and the host's answer
// passes unchanged. A load of the module finds no race: the dialogs still open are closed ([SP_SESS_02_06]).

import { CLOSED_KEPT, DIALOG_OPEN_MARGIN_MS } from './constants'
import { both, type Changed, recountActivity, type TurnMemory } from './measure'
import type { SessionIO } from './port'
import type { SessionMemory } from './state'
import { type Dialog, type Level, levelAllows, type PageRequest, type SessionState, type Time, type ViewState } from './types'

/** One question of a dialog as the view keeps it. */
export type Question = Dialog['questions'][number]

const VIEW: Changed = { view: true, measure: false }

/**
 * [SP_SESS_02_22] PAGE_NOTE: the note the model sees beside each answer the page gave; an answer a section script
 * sent names the script, as its frames do ([SP_SESS_02_21]).
 */
export function pageNote(level: Level, source: PageRequest['source'] = { by: 'mod' }): string {
  const by = source.by === 'script' ? ` by section script ${JSON.stringify(source.name)}` : ''
  return `Answered on the session page${by} (external; level ${level}), not in the chat.`
}

/**
 * [SP_SESS_01_17] The questions of an `AskUserQuestion` call as the dialog keeps them, from the call's input as it
 * is; null when the input has no question in the host's form (the call then passes the part by).
 */
export function questionsOf(v: unknown): Question[] | null {
  if (!Array.isArray(v) || v.length === 0) return null
  const out: Question[] = []
  for (const q of v) {
    if (typeof q !== 'object' || q === null || Array.isArray(q)) return null
    const r = q as Record<string, unknown>
    const options = r.options ?? []
    if (typeof r.question !== 'string' || !Array.isArray(options)) return null
    const kept: Question['options'] = []
    for (const o of options) {
      if (typeof o !== 'object' || o === null || typeof (o as Record<string, unknown>).label !== 'string') return null
      const d = (o as Record<string, unknown>).description
      kept.push({ label: (o as Record<string, unknown>).label as string, description: typeof d === 'string' && d !== '' ? d : null })
    }
    out.push({ question: r.question, header: typeof r.header === 'string' && r.header !== '' ? r.header : null, options: kept, multiSelect: r.multiSelect === true })
  }
  return out
}

/** [SP_SESS_01_17] Dialogs kept: the open ones and at most CLOSED_KEPT newest closed ones. */
function pruneDialogs(view: ViewState): void {
  const closed = view.dialogs.filter(d => d.status !== 'open')
  if (closed.length <= CLOSED_KEPT) return
  const drop = new Set(closed.sort((a, b) => (a.closedAt ?? 0) - (b.closedAt ?? 0)).slice(0, closed.length - CLOSED_KEPT))
  view.dialogs = view.dialogs.filter(d => !drop.has(d))
}

/** [SP_SESS_04_05] The transition of an open dialog to its end, with a new revision; the closed ones kept are pruned. */
export function settleDialog(view: ViewState, d: Dialog, status: 'page' | 'chat' | 'closed', now: Time): void {
  d.status = status
  d.rev = view.nextRev++
  d.closedAt = now
  pruneDialogs(view)
}

/** [SP_SESS_02_22] [SP_SESS_04_05] A new open dialog of the call (the state changed in place); the activity follows. */
export function openDialog(s: SessionState, mem: TurnMemory, toolUseId: string, questions: Question[], answerable: boolean, now: Time): { dialog: Dialog; changed: Changed } {
  const view = s.view
  const dialog: Dialog = { id: `d${view.nextSeq++}`, toolUseId, questions, status: 'open', answerable, rev: view.nextRev++, openedAt: now, closedAt: null }
  view.dialogs.push(dialog)
  pruneDialogs(view)
  // [SP_SESS_02_03] «Активність»: `person` while a dialog is open.
  return { dialog, changed: both(VIEW, recountActivity(s, mem, now)) }
}

/** [SP_SESS_04_05] An open dialog ends `page`, `chat` or `closed`; the activity follows. */
export function endDialog(s: SessionState, mem: TurnMemory, id: string, status: 'page' | 'chat' | 'closed', now: Time): Changed {
  const d = s.view.dialogs.find(x => x.id === id)
  if (d === undefined || d.status !== 'open') return recountActivity(s, mem, now)
  settleDialog(s.view, d, status, now)
  return both(VIEW, recountActivity(s, mem, now))
}

/** [SP_SESS_02_06] On a load of the module no race is left: every dialog still open is closed. True when one was. */
export function closeLostDialogs(view: ViewState, now: Time): boolean {
  const open = view.dialogs.filter(d => d.status === 'open')
  for (const d of open) settleDialog(view, d, 'closed', now)
  return open.length > 0
}

/**
 * [SP_SESS_02_19] The answers of a page request to the dialog's questions, by question text: the labels of the
 * options chosen joined by `, `, or the person's own text. A string is the form's error against the dialog (an answer
 * per question, options among the question's, more than one only for `multiSelect`).
 */
export function dialogAnswers(d: Dialog, answers: readonly { options: number[]; text: string | null }[]): Record<string, string> | string {
  if (answers.length !== d.questions.length) return `${answers.length} answers for ${d.questions.length} questions`
  const out: Record<string, string> = {}
  for (const [i, q] of d.questions.entries()) {
    const a = answers[i]
    if (a === undefined) return `no answer to question ${i + 1}`
    if (a.text !== null) {
      out[q.question] = a.text.trim()
      continue
    }
    if (a.options.length > 1 && !q.multiSelect) return `question ${i + 1} takes one option`
    if (new Set(a.options).size !== a.options.length) return `question ${i + 1}: an option repeats`
    const labels: string[] = []
    for (const k of a.options) {
      const o = q.options[k]
      if (o === undefined) return `question ${i + 1}: option ${k} is not one of ${q.options.length}`
      labels.push(o.label)
    }
    out[q.question] = labels.join(', ')
  }
  return out
}

/** [SP_SESS_02_22] The side that came first: the page's request, or the host's answer (its failure too). */
export type RaceOutcome = { by: 'page'; request: PageRequest } | HostOutcome
type HostOutcome = { by: 'host'; answer: unknown; failed: boolean; error?: unknown }

/**
 * [SP_SESS_02_22] The race of one dialog in the module's memory. It marks itself decided the moment the first side
 * comes: the host's answer (its promise settled) or the page's claim (a request that passed the check, on the
 * session's chain). The claim stands once its request is written (`confirm`); a claim whose write failed is withdrawn,
 * and a host's answer that came meanwhile wins then.
 */
export class DialogRace {
  /** The side that came first; null while both wait. */
  winner: 'host' | 'page' | null = null
  /** The host won with a failure (a refusal, an error, an interrupt): a page's answer then finds the dialog closed. */
  hostFailed = false
  /** Resolves with the winner once it stands. */
  readonly done: Promise<RaceOutcome>
  private finish: (o: RaceOutcome) => void = () => {}
  private confirmed = false
  private hostLate: HostOutcome | null = null

  constructor() {
    this.done = new Promise(resolve => {
      this.finish = resolve
    })
  }

  /** The host's dialog answered (or failed). */
  host(outcome: HostOutcome): void {
    if (this.winner === null) this.win(outcome)
    else if (this.winner === 'page' && !this.confirmed) this.hostLate = outcome
  }

  /** The page's request passed the check: the race is the page's, unless a side came first. */
  claim(): boolean {
    if (this.winner !== null) return false
    this.winner = 'page'
    return true
  }

  /** The page's request is written: the page wins. */
  confirm(r: PageRequest): void {
    if (this.winner !== 'page' || this.confirmed) return
    this.confirmed = true
    this.finish({ by: 'page', request: r })
  }

  /** The page's request was not written: the race waits again, or the host's answer that came meanwhile wins. */
  withdraw(): void {
    if (this.winner !== 'page' || this.confirmed) return
    this.winner = null
    const late = this.hostLate
    this.hostLate = null
    if (late !== null) this.win(late)
  }

  private win(outcome: HostOutcome): void {
    this.winner = 'host'
    this.hostFailed = outcome.failed
    this.finish(outcome)
  }
}

/** [SP_SESS_02_22] The host's answer is a failure: a refusal, an error result, or no answer at all. */
export function failedAnswer(res: unknown): boolean {
  if (typeof res !== 'object' || res === null) return true
  const r = res as Record<string, unknown>
  return typeof r.deny === 'string' || r.isError === true
}

/** [SP_SESS_02_22] The page's answer as the call's result takes it: answers by question text, a note beside each. */
export type PageAnswer = { answers: Record<string, string>; annotations: Record<string, { notes: string }> }

/** [SP_SESS_02_22] The result of the page's request: its fixed answers, PAGE_NOTE of its level and source beside each. */
export function pageAnswer(r: PageRequest): PageAnswer {
  const answers = r.fixed.answers ?? {}
  const note = pageNote(r.level, r.source)
  const annotations: Record<string, { notes: string }> = {}
  for (const q of Object.keys(answers)) annotations[q] = { notes: note }
  return { answers: { ...answers }, annotations }
}

/** [SP_SESS_02_22] The call as the hook gives it: its id, the subagent's id, the questions as the input holds them. */
export type DialogCall<Q> = { toolUseId: string; agentId?: string; questions: Q }

/** [SP_SESS_02_22] The hook's own budget (plugin-hooks 100): what remains of it and whether the host gave up on the hook. */
export type HookGuard = { remainingMs(): number; aborted(): boolean }

/** [SP_SESS_02_22] The call's result with the page's answer, in the form of `AskUserQuestion`'s result. */
export type PageResult<Q> = { result: { questions: Q; answers: Record<string, string>; annotations: Record<string, { notes: string }> } }

/** The dialog the open step wrote: its id, the session folder, its race. */
type Opened = { id: string; dir: string; race: DialogRace | null }

/**
 * [SP_SESS_02_22] The main agent's `AskUserQuestion`: the dialog is written first (on the session's chain), then the
 * host's dialog opens (`host`, which is `next(e)`). A subagent's call passes the part by. The open step waits on the
 * chain within the hook's own budget (plugin-hooks 100): when it has not run DIALOG_OPEN_MARGIN_MS before the budget
 * ends, the host's dialog opens at once and the step writes the dialog later without a race — a page's answer then
 * can never win a call the host no longer waits on. Without a race the host's answer passes as it is; with one the
 * first side wins. The dialog's end is a step of the chain that the call does not wait for; a call the part could not
 * take (no folder, a failure) is the host's dialog alone.
 */
export async function askDialog<T, Q>(io: SessionIO, mem: SessionMemory, call: DialogCall<Q>, host: () => Promise<T>, guard: HookGuard): Promise<T | PageResult<Q>> {
  if (typeof call.agentId === 'string') return host()
  const questions = questionsOf(call.questions)
  if (questions === null) return host()
  let opened: Opened | null = null
  let late = false
  const opening = mem.react(io, (s, m) => {
    const page = io.page()
    const answerable = !late && !guard.aborted() && levelAllows(s.view.level, 'choice') && page.status === 'running' && page.dir === m.dir
    const out = openDialog(s, m, call.toolUseId, questions, answerable, io.host.now())
    const race = answerable ? new DialogRace() : null
    if (race !== null) m.races.set(out.dialog.id, race)
    if (m.dir !== null) opened = { id: out.dialog.id, dir: m.dir, race }
    return out.changed
  })
  const wait = Math.max(0, guard.remainingMs() - DIALOG_OPEN_MARGIN_MS)
  await Promise.race([opening, new Promise<void>(resolve => io.after(wait, resolve))])
  const d = opened as Opened | null
  // Not written in time: the step writes it later without a race (`late`), and its end follows it on the chain.
  if (d === null) late = true
  // The race leaves the memory with the dialog's end, on the chain: a page's answer queued before the end still finds
  // it decided by the host (ANSWERED_IN_CHAT), not gone.
  const end = (status: 'page' | 'chat' | 'closed'): void => {
    const now = io.host.now()
    const run = (o: Opened): void => {
      void mem.later(io.host, o.dir, (s, m) => {
        if (o.race !== null && m.races.get(o.id) === o.race) m.races.delete(o.id)
        return endDialog(s, m, o.id, status, now)
      })
    }
    if (d !== null) run(d)
    else void opening.then(() => { const o = opened as Opened | null; if (o !== null) run(o) })
  }
  const race = d?.race ?? null
  if (race === null) {
    try {
      const res = await host()
      end(failedAnswer(res) ? 'closed' : 'chat')
      return res
    } catch (err) {
      end('closed')
      throw err
    }
  }
  // A `next` that throws at once is a failed host answer like a rejected one.
  Promise.resolve().then(host).then(
    res => race.host({ by: 'host', answer: res, failed: failedAnswer(res) }),
    (err: unknown) => race.host({ by: 'host', answer: undefined, failed: true, error: err }),
  )
  const won = await race.done
  // The page's side ended the dialog with its request ([SP_SESS_02_19]); the end here only recounts the activity.
  if (won.by === 'page') {
    end('page')
    const answer = pageAnswer(won.request)
    return { result: { questions: call.questions, answers: answer.answers, annotations: answer.annotations } }
  }
  end(won.failed ? 'closed' : 'chat')
  if (won.error !== undefined) throw won.error
  return won.answer as T
}
