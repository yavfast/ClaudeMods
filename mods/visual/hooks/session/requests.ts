// [SP_SESS_02_19] [SP_SESS_02_20] [SP_SESS_02_23] [SP_SESS_04_04] [SP_SESS_DEC_13] [SP_SESS_DEC_15] The page's
// requests: the check of a request (form → level → target, every refusal before the first change of its target),
// the values the mod fixes at the action, the mod's own queue while the main agent's turn runs, the delivery as one
// prompt of frames, the turn that took a request by its marker `req:<id>`, the end of that turn, the release of a
// delivery the host refused or no turn took, a lower level, and the queue on a load of the module. The state changes
// run on the session's chain; a delivery (the prompt, its timer) is a side effect that follows the change that
// stands: a reaction's at once (SessionMemory.outbox), a page request's once its files are written.

import { FREE_TEXT_MAX, MAX_HELD_REQUESTS, MESSAGE_MAX, REQUEST_START_MS, REQUEST_STALE_TURNS, REQUESTS_KEPT, REQUESTS_SHOWN } from './constants'
import { dialogAnswers, type DialogRace, settleDialog } from './dialog'
import { frameText, ID_HEX, markersIn } from './frame'
import type { Labels } from './labels'
import { objectRev } from './map'
import { both, type Changed, MAIN, onTurnEnd, onTurnStart } from './measure'
import type { DeliveryPort, SessionIO } from './port'
import type { SessionMemory } from './state'
import { charCount, clipText } from './text'
import {
  type Level, levelAllows, type PageRequest, REQUEST_KINDS as KINDS, type RequestLog, type SessionState, TARGET_KINDS as TARGETS, type Time, type ViewState,
  lastAttemptOf,
} from './types'

/** [SP_SESS_03_05] The codes of a page request's refusal. */
export type RequestCode = 'BAD_REQUEST' | 'LEVEL' | 'STALE' | 'ALREADY' | 'BUSY' | 'LEVEL_LOWERED' | 'HOST_REFUSED' | 'LOST' | 'ANSWERED_IN_CHAT'


/** [SP_SESS_02_18] A page request event after its event form (session/events.ts): the fields of the table. */
export type RequestEvent = {
  cid: string
  kind: PageRequest['kind']
  target?: unknown
  option?: unknown
  answers?: unknown
  text?: unknown
  script?: string
}

/** The kinds of a request and of its target, as sets for the event's check. */
export const REQUEST_KINDS: ReadonlySet<string> = new Set<string>(KINDS)
const TARGET_KINDS: ReadonlySet<string> = new Set<string>(TARGETS)

/** A request's target as the event gives it, after the form. */
type Target = NonNullable<PageRequest['target']>

const NONE: Changed = { view: false, measure: false }

// --- The request's form and level ([SP_SESS_02_19]) ---

const isInt = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0

/** [SP_SESS_02_19] The target of an event: absent, or `{kind, id, rev}`; undefined when it is no target at all. */
function targetOf(v: unknown): Target | null | undefined {
  if (v === undefined || v === null) return null
  if (typeof v !== 'object' || Array.isArray(v)) return undefined
  const t = v as Record<string, unknown>
  if (!TARGET_KINDS.has(t.kind as string) || typeof t.id !== 'string' || !isInt(t.rev)) return undefined
  return { kind: t.kind as Target['kind'], id: t.id, rev: t.rev }
}

/** [SP_SESS_02_19] A dialog's answers: one element per question, each with non-empty `options` (indices) or a non-empty `text`. */
function answersOf(v: unknown): { options: number[]; text: string | null }[] | null {
  if (!Array.isArray(v) || v.length === 0) return null
  const out: { options: number[]; text: string | null }[] = []
  for (const a of v) {
    if (typeof a !== 'object' || a === null || Array.isArray(a)) return null
    const options = (a as Record<string, unknown>).options ?? []
    const text = (a as Record<string, unknown>).text ?? null
    if (!Array.isArray(options) || !options.every(isInt)) return null
    if (text !== null && (typeof text !== 'string' || text.trim() === '' || charCount(text) > FREE_TEXT_MAX)) return null
    if ((options.length > 0) === (text !== null)) return null
    out.push({ options: options as number[], text: text as string | null })
  }
  return out
}

/**
 * [SP_SESS_02_19] The form of a request by its kind: `option` only in `choice`, `answers` only in `dialog`, `text`
 * only in `message` (non-empty, ≤ FREE_TEXT_MAX); the target a kind needs. Null when the form holds, else why not.
 */
function formError(e: RequestEvent, target: Target | null | undefined): string | null {
  if (target === undefined) return 'target is not {kind, id, rev}'
  const has = (name: 'option' | 'answers' | 'text') => e[name] !== undefined && e[name] !== null
  const only = (name: 'option' | 'answers' | 'text' | null): string | null => {
    for (const other of ['option', 'answers', 'text'] as const) if (other !== name && has(other)) return `${other} is not taken by ${e.kind}`
    return null
  }
  switch (e.kind) {
    case 'choice':
      if (!isInt(e.option)) return 'choice needs option: an index'
      if (target?.kind !== 'offer') return 'choice needs a target offer'
      return only('option')
    case 'dialog':
      if (answersOf(e.answers) === null) return 'dialog needs answers: one per question, options or text'
      if (target?.kind !== 'dialog') return 'dialog needs a target dialog'
      return only('answers')
    case 'accept':
      if (target?.kind !== 'stage') return 'accept needs a target stage'
      return only(null)
    case 'message': {
      if (typeof e.text !== 'string' || e.text.trim() === '') return 'message needs a non-empty text'
      if (charCount(e.text) > FREE_TEXT_MAX) return `text has ${charCount(e.text)} characters (at most ${FREE_TEXT_MAX})`
      if (target !== null && target.kind !== 'object') return 'a message has no target or an object'
      return only('text')
    }
  }
}

/** [SP_SESS_01_19] The lowest level of an action. */
function needOf(kind: PageRequest['kind'], answers: { text: string | null }[] | null): Level {
  if (kind === 'message') return 'full'
  if (kind === 'dialog' && answers?.some(a => a.text !== null)) return 'full'
  return 'choice'
}

// --- The log ([SP_SESS_01_18]) ---

/** A request in a final state: `done`, `dialog`, `rejected` (but `LOST`, which a late marker still takes). */
function isFinal(r: PageRequest): boolean {
  return r.state === 'done' || r.state === 'dialog' || (r.state === 'rejected' && !r.reason?.startsWith('LOST'))
}

/** [SP_SESS_01_18] A request goes into the log; over REQUESTS_KEPT the oldest one in a final state before it leaves. */
function logRequest(log: RequestLog, r: PageRequest): void {
  log.requests.push(r)
  while (log.requests.length > REQUESTS_KEPT) {
    // The new request is still being checked: it never leaves itself.
    const i = log.requests.findIndex(x => x !== r && isFinal(x))
    if (i < 0) break
    log.requests.splice(i, 1)
  }
}

/** A request of the log by id. */
function find(log: RequestLog, id: string): PageRequest | undefined {
  return log.requests.find(r => r.id === id)
}

/**
 * [SP_SESS_02_19] [SP_SESS_04_05] `reject`: the request is `rejected` with `<CODE>: <words>`; a choice whose offer it
 * answered opens that offer again with a new revision (the mark «accepted» stays: [SP_SESS_DEC_15]). True when the
 * view changed.
 */
function reject(view: ViewState, r: PageRequest, code: RequestCode, words: string): boolean {
  r.state = 'rejected'
  r.reason = clipText(`${code}: ${words}`, MESSAGE_MAX)
  if (r.kind !== 'choice' || r.target === null) return false
  const offer = view.offers.find(o => o.id === r.target!.id)
  if (offer === undefined || offer.status !== 'answered' || offer.answer?.requestId !== r.id) return false
  offer.status = 'open'
  offer.answer = null
  offer.rev = view.nextRev++
  return true
}

// --- Delivery ([SP_SESS_02_20]) ---

/** [SP_SESS_02_20] The mod would hold a request: the main agent's turn runs, a delivery waits for its turn, or there is no port yet. */
function wouldHold(s: SessionState, mem: SessionMemory): boolean {
  return mem.mainTurn !== null || s.requests.batch !== null || mem.deliver === null
}

/**
 * [SP_SESS_02_20] `чинна`: the target still carries this very request — a message without a target always; an object
 * that is there with the same revision; an offer answered by this request; the current attempt of a done stage of
 * the plan accepted by this request.
 */
function stillValid(s: SessionState, mem: SessionMemory, r: PageRequest): boolean {
  const t = r.target
  if (t === null) return true
  switch (t.kind) {
    case 'object': {
      const o = mem.maps?.objects.get(t.id)
      return o !== undefined && objectRev(o.object) === t.rev
    }
    case 'offer': {
      const offer = s.view.offers.find(o => o.id === t.id)
      return offer !== undefined && offer.status === 'answered' && offer.answer?.requestId === r.id
    }
    case 'stage': {
      const st = s.view.plan?.stages.find(x => x.id === t.id && !x.earlierPlan)
      const last = st ? lastAttemptOf(st) : undefined
      return st !== undefined && st.status === 'done' && last !== undefined && last.n === r.fixed.stage?.attempt && last.accepted?.requestId === r.id
    }
    case 'dialog':
      return false
  }
}

/** True when two id lists hold the same ids in the same order. */
function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i])
}

/**
 * [SP_SESS_02_20] `flush(held + extra)`: the requests that are still valid go to the host as one prompt of frames,
 * the others are `STALE` «changed before delivery». The delivery itself waits in the memory's outbox for the change
 * to stand. Without a port the requests stay held.
 */
function flushHeld(s: SessionState, mem: SessionMemory, extra: string | null, now: Time): Changed {
  const log = s.requests
  if (mem.deliver === null) {
    if (extra !== null) log.held.push(extra)
    return { view: false, measure: false, requests: extra !== null }
  }
  const ids = extra === null ? log.held : [...log.held, extra]
  log.held = []
  let view = false
  const ok: PageRequest[] = []
  for (const id of ids) {
    const r = find(log, id)
    if (r === undefined || r.state === 'rejected') continue
    if (stillValid(s, mem, r)) ok.push(r)
    else view = reject(s.view, r, 'STALE', 'changed before delivery') || view
  }
  if (ok.length > 0) {
    const text = ok.map(frameText).join('\n\n')
    const sent = ok.map(r => r.id)
    for (const r of ok) r.submittedAt = now
    log.batch = { ids: sent, at: now }
    const port = mem.deliver
    const dir = mem.dir
    // [SP_SESS_02_20] The timer stands only where the mod knows the session is idle ([SP_SESS_01_08] turnSeen).
    const timer = mem.turnSeen && mem.mainTurn === null
    const starts = mem.mainStarts
    if (dir !== null) mem.outbox.push(() => send(port, mem, dir, text, sent, timer, starts))
  }
  return { view, measure: false, requests: ids.length > 0 }
}

/**
 * [SP_SESS_02_20] The delivery: `$.prompt.submit` not awaited by any hook (an earlier promise may never resolve,
 * [SP_SESS_01_04]); a `drop` releases it with HOST_REFUSED; with the timer, no main `turn.start` within
 * REQUEST_START_MS releases it with LOST.
 */
function send(port: DeliveryPort, mem: SessionMemory, dir: string, text: string, sent: string[], timer: boolean, starts: number): void {
  const host = port.host
  if (timer) {
    // A timer the host refused leaves the delivery without it (rule ERR-01): the prompt goes all the same.
    try {
      port.after(REQUEST_START_MS, () => {
        void mem.later(host, dir, (s, m) => m.mainStarts === starts ? release(s, m, sent, 'LOST', `no turn started in ${REQUEST_START_MS / 1000} s`, host.now()) : NONE)
      })
    } catch (err) {
      host.debug(`visual: session view: page requests have no timer: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
  port.submit(text).then(
    res => {
      if (res.drop !== undefined) void mem.later(host, dir, (s, m) => release(s, m, sent, 'HOST_REFUSED', res.drop!, host.now()))
    },
    (err: unknown) => {
      const why = err instanceof Error ? err.message : String(err)
      host.debug(`visual: session view: page requests not delivered: ${why}`)
      void mem.later(host, dir, (s, m) => release(s, m, sent, 'HOST_REFUSED', why, host.now()))
    },
  )
}

/**
 * [SP_SESS_02_20] `release`: a delivery that reached no turn — its requests still `sent` or `queued` are rejected,
 * the delivery is no longer the waiting one, and with no main turn running and no other delivery waiting the held
 * requests go (a late release of an older delivery submits nothing over a newer one).
 */
export function release(s: SessionState, mem: SessionMemory, sent: readonly string[], code: RequestCode, words: string, now: Time): Changed {
  const log = s.requests
  let view = false
  for (const id of sent) {
    const r = find(log, id)
    if (r !== undefined && (r.state === 'sent' || r.state === 'queued')) view = reject(s.view, r, code, words) || view
  }
  if (log.batch !== null && sameIds(log.batch.ids, sent)) log.batch = null
  const out: Changed = { view, measure: false, requests: true }
  return mem.mainTurn === null && log.batch === null ? both(out, flushHeld(s, mem, null, now)) : out
}

/** [SP_SESS_02_20] `enqueue`: sent with the held ones when the session is free, else held. */
function enqueue(s: SessionState, mem: SessionMemory, r: PageRequest, now: Time): void {
  if (!wouldHold(s, mem)) {
    r.state = 'sent'
    flushHeld(s, mem, r.id, now)
  } else {
    r.state = 'queued'
    s.requests.held.push(r.id)
  }
}

// --- The check of a request ([SP_SESS_02_19]) ---

/** [SP_SESS_03_05] The page's answer to a dialog the chat answered first. */
const IN_CHAT = { code: 'ANSWERED_IN_CHAT', words: 'the dialog was answered in the chat' } as const

/** A target found: the values to fix and the change of the target once every check passed. */
type Found = { fixed: PageRequest['fixed']; apply: (r: PageRequest) => void } | { code: RequestCode; words: string }

/** [SP_SESS_02_19] The target of a request, its state and revision, then the values the mod fixes. */
function resolve(s: SessionState, mem: SessionMemory, e: RequestEvent, t: Target, now: Time): Found {
  const view = s.view
  switch (t.kind) {
    case 'offer': {
      const offer = view.offers.find(o => o.id === t.id)
      if (offer === undefined) return { code: 'STALE', words: 'gone' }
      if (offer.status !== 'open') return { code: 'STALE', words: 'closed' }
      if (offer.rev !== t.rev) return { code: 'STALE', words: 'changed' }
      const option = offer.options[e.option as number]
      if (option === undefined) return { code: 'BAD_REQUEST', words: `option ${e.option as number} is not one of ${offer.options.length}` }
      const fixed: PageRequest['fixed'] = { question: offer.question, chosen: [option.label] }
      if (option.about !== null) fixed.about = option.about
      if (option.object !== null) fixed.object = objectFixed(mem, option.object)
      return {
        fixed,
        apply: r => {
          offer.answer = { option: e.option as number, requestId: r.id }
          offer.status = 'answered'
          offer.rev = view.nextRev++
        },
      }
    }
    case 'stage': {
      const st = view.plan?.stages.find(x => x.id === t.id && !x.earlierPlan)
      if (st === undefined) return { code: 'STALE', words: 'gone' }
      if (st.rev !== t.rev) return { code: 'STALE', words: 'changed' }
      const last = lastAttemptOf(st)
      if (st.status !== 'done' || last === undefined || last.status !== 'done') return { code: 'STALE', words: 'changed' }
      if (last.accepted !== null) return { code: 'ALREADY', words: `attempt ${last.n} is already accepted` }
      return {
        fixed: { stage: { id: st.id, n: st.n, title: st.title, attempt: last.n } },
        // [SP_SESS_DEC_15] The mark stands at the action.
        apply: r => {
          last.accepted = { at: now, by: r.source.by === 'mod' ? 'person' : `script:${r.source.name}`, requestId: r.id }
        },
      }
    }
    case 'object': {
      const o = mem.maps?.objects.get(t.id)
      if (o === undefined) return { code: 'STALE', words: 'gone' }
      if (objectRev(o.object) !== t.rev) return { code: 'STALE', words: 'changed' }
      return { fixed: { text: (e.text as string).trim(), object: objectFixed(mem, t.id) }, apply: () => {} }
    }
    case 'dialog': {
      // [SP_SESS_02_22] The race of the dialog in the module's memory decides: the host's answer came first, or the
      // page claims it now. A dialog the page already answered is «closed», not «not answerable» (its race is gone).
      const d = view.dialogs.find(x => x.id === t.id)
      if (d === undefined) return { code: 'STALE', words: 'gone' }
      if (d.status === 'chat') return IN_CHAT
      if (!d.answerable) return { code: 'STALE', words: 'not answerable' }
      if (d.status !== 'open') return { code: 'STALE', words: 'closed' }
      const race = mem.races.get(d.id)
      if (race === undefined) return { code: 'STALE', words: 'not answerable' }
      if (d.rev !== t.rev) return { code: 'STALE', words: 'changed' }
      const answers = dialogAnswers(d, answersOf(e.answers) ?? [])
      if (typeof answers === 'string') return { code: 'BAD_REQUEST', words: answers }
      // The host answered and the dialog's end has not run yet: in the chat, or closed when the host failed.
      if (race.winner === 'host') return race.hostFailed ? { code: 'STALE', words: 'closed' } : IN_CHAT
      // Defensive: a claim, its write and its confirm or withdraw run in one step of the chain, so another request
      // never sees the race claimed by the page.
      if (race.winner === 'page') return { code: 'STALE', words: 'closed' }
      return {
        fixed: { question: d.questions[0]?.question ?? '', answers },
        // [SP_SESS_04_04] [SP_SESS_04_05] The page is first: the dialog ends `page`, the request is `dialog`.
        apply: r => {
          race.claim()
          settleDialog(view, d, 'page', now)
          r.state = 'dialog'
        },
      }
    }
  }
}

/** [SP_SESS_01_18] An object as a frame names it: its name and its binds joined by `, `. */
function objectFixed(mem: SessionMemory, id: string): { name: string; bind: string } {
  const o = mem.maps?.objects.get(id)?.object
  return o === undefined ? { name: id, bind: '' } : { name: o.name, bind: (o.bind ?? []).join(', ') }
}

/** A random request id: ID_HEX hex digits. */
function requestId(random: () => number): string {
  let id = ''
  for (let i = 0; i < ID_HEX; i++) id += Math.floor(random() * 16).toString(16)
  return id
}

/**
 * [SP_SESS_02_19] `accept(e)` over the state (changed in place): a new request in the log, checked by its form, the
 * level and its target, in that order; a refusal is logged and changes no target. A request that passed fixes its
 * values from the mod's state, changes its target (the offer answered, the attempt accepted) and is queued or sent.
 */
export function takeRequest(s: SessionState, mem: SessionMemory, e: RequestEvent, now: Time, random: () => number = Math.random): PageRequest {
  const log = s.requests
  let id = requestId(random)
  while (find(log, id) !== undefined) id = requestId(random)
  const r: PageRequest = {
    id, cid: e.cid, kind: e.kind, level: s.view.level,
    source: e.script !== undefined ? { by: 'script', name: e.script } : { by: 'mod' },
    target: null, fixed: {}, state: 'rejected', reason: null, at: now, submittedAt: null, takenAt: null, doneAt: null, turnId: null, turnsSeen: 0,
  }
  logRequest(log, r)
  const target = targetOf(e.target)
  const bad = formError(e, target)
  if (bad !== null) {
    reject(s.view, r, 'BAD_REQUEST', bad)
    return r
  }
  const need = needOf(e.kind, e.kind === 'dialog' ? answersOf(e.answers) : null)
  if (!levelAllows(s.view.level, need)) {
    reject(s.view, r, 'LEVEL', `the session level is ${s.view.level}; this needs ${need}`)
    return r
  }
  // A message with no target has nothing to look up.
  const found: Found = target ? resolve(s, mem, e, target, now) : { fixed: { text: (e.text as string).trim() }, apply: () => {} }
  if ('code' in found) {
    reject(s.view, r, found.code, found.words)
    return r
  }
  if (e.kind !== 'dialog' && wouldHold(s, mem) && log.held.length >= MAX_HELD_REQUESTS) {
    reject(s.view, r, 'BUSY', `${log.held.length} requests wait already`)
    return r
  }
  // Every check passed: only now the target changes.
  r.target = target ?? null
  r.fixed = found.fixed
  r.reason = null
  found.apply(r)
  // [SP_SESS_02_22] A dialog's answer goes into the dialog's race, never into the queue.
  if (r.kind !== 'dialog') enqueue(s, mem, r, now)
  return r
}

/**
 * [SP_SESS_02_19] [SP_SESS_02_06] A page request as a step of the session's chain: the folder taken at the event
 * (rule CONC-01), the maps read for an object target, the check over a copy of the state, the write of
 * `requests.json` and `view.json`; only a change that stands takes the place of the state and delivers (rule
 * CONC-02). A failure leaves one debug line (rule ERR-01).
 */
export function acceptRequest(io: SessionIO, mem: SessionMemory, e: RequestEvent): Promise<boolean> {
  const taken = io.folder()
  // [SP_SESS_02_22] A dialog's race the request claimed: confirmed once the request is written, else withdrawn.
  let claimed: DialogRace | undefined
  return mem.chain(async () => {
    const folder = await taken
    if (!('dir' in folder)) {
      io.host.debug(`visual: session view: page request not taken: ${folder.reason}`)
      return false
    }
    await mem.ready(io, folder.dir)
    await mem.mapsReady(io, folder.dir)
    const next: SessionState = JSON.parse(JSON.stringify(mem.state))
    mem.outbox.length = 0
    const r = takeRequest(next, mem, e, io.host.now())
    if (r.state === 'dialog' && r.target !== null) claimed = mem.races.get(r.target.id)
    const committed = await mem.commit(io.host, folder.dir, { view: next.view, requests: next.requests })
    if (!committed.ok) {
      mem.outbox.length = 0
      claimed?.withdraw()
      io.host.debug(`visual: session view: page request not taken: ${committed.reason}`)
      return false
    }
    // The claim stands with its write: nothing after the write withdraws it.
    claimed?.confirm(r)
    mem.markDue()
    mem.drainOutbox(io.host)
    if (r.state === 'rejected') io.host.debug(`visual: session view: page request ${r.id} rejected: ${r.reason ?? ''}`)
    return true
  }).catch((err: unknown) => {
    claimed?.withdraw()
    io.host.debug(`visual: session view: page request not taken: ${err instanceof Error ? err.message : String(err)}`)
    return false
  })
}

// --- The main agent's turns ([SP_SESS_02_20]) ---

/**
 * [SP_SESS_02_20] A main `turn.start`: a submitted request whose marker the turn's text holds is `taken` (a `LOST`
 * one too; its offer, opened again and not answered since, is answered by it again); any other submitted one counts
 * the turn and is `LOST` after REQUEST_STALE_TURNS. The markers are read in one pass over the text (rule PERF-01).
 */
export function requestsTurnStart(s: SessionState, mem: SessionMemory, text: string, turnId: string, now: Time): Changed {
  mem.mainStarts += 1
  const log = s.requests
  const marks = markersIn(text)
  let view = false
  let requests = false
  for (const r of log.requests) {
    const submitted = (r.state === 'sent' || r.state === 'queued') && r.submittedAt !== null
    const lost = r.state === 'rejected' && r.reason?.startsWith('LOST') === true
    if (!submitted && !lost) continue
    requests = true
    if (marks.has(r.id)) {
      r.state = 'taken'
      r.takenAt = now
      r.turnId = turnId
      r.reason = null
      if (lost && r.kind === 'choice' && r.target !== null) view = answerAgain(s.view, r) || view
    } else if (submitted) {
      r.turnsSeen += 1
      if (r.turnsSeen >= REQUEST_STALE_TURNS) view = reject(s.view, r, 'LOST', `no turn took it in ${REQUEST_STALE_TURNS} turns`) || view
    }
  }
  if (log.batch !== null && !log.requests.some(r => (r.state === 'sent' || r.state === 'queued') && r.submittedAt !== null)) {
    log.batch = null
    requests = true
  }
  return { view, measure: false, requests }
}

/** [SP_SESS_02_20] A late marker after `LOST`: the offer it opened again, still unanswered, is answered by it again. */
function answerAgain(view: ViewState, r: PageRequest): boolean {
  const offer = view.offers.find(o => o.id === r.target!.id)
  if (offer === undefined || offer.status !== 'open' || offer.answer !== null) return false
  const option = offer.options.findIndex(o => o.label === r.fixed.chosen?.[0])
  if (option < 0) return false
  offer.status = 'answered'
  offer.answer = { option, requestId: r.id }
  offer.rev = view.nextRev++
  return true
}

/**
 * [SP_SESS_02_03] [SP_SESS_02_20] The reaction to an agent's `turn.start`: the measurement, and for the main agent the
 * page requests its text takes (one composition for register.tsx and the tests).
 */
export function turnStarted(s: SessionState, mem: SessionMemory, agent: string, turnId: string, text: string, now: Time): Changed {
  const measured = onTurnStart(s, mem, agent, turnId, now, text)
  return agent === MAIN ? both(measured, requestsTurnStart(s, mem, text, turnId, now)) : measured
}

/**
 * [SP_SESS_02_03] [SP_SESS_02_20] The reaction to an agent's `turn.complete`: the measurement first — it ends the main
 * turn, so a delivery's timer stands only in a known idle — then, for the main agent, the page requests.
 */
export function turnEnded(s: SessionState, mem: SessionMemory, agent: string, turnId: string, durationMs: number, aborted: boolean, now: Time): Changed {
  const measured = onTurnEnd(s, mem, agent, turnId, durationMs, now)
  return agent === MAIN ? both(measured, requestsTurnEnd(s, mem, aborted, now)) : measured
}

/**
 * [SP_SESS_02_20] A main `turn.complete`: taken requests are `done`, no delivery waits any more; a turn the person
 * stopped delivers nothing (the held ones wait), any other delivers the held ones.
 */
export function requestsTurnEnd(s: SessionState, mem: SessionMemory, aborted: boolean, now: Time): Changed {
  const log = s.requests
  let requests = log.batch !== null
  for (const r of log.requests) {
    if (r.state !== 'taken') continue
    r.state = 'done'
    r.doneAt = now
    requests = true
  }
  log.batch = null
  const out: Changed = { view: false, measure: false, requests }
  return aborted || log.held.length === 0 ? out : both(out, flushHeld(s, mem, null, now))
}

/** [SP_SESS_02_06] The load of a session: no delivery waits; the held requests go at once (no timer: turnSeen is false). */
export function requestsLoaded(s: SessionState, mem: SessionMemory, now: Time): Changed {
  const log = s.requests
  const had = log.batch !== null
  log.batch = null
  const out: Changed = { view: false, measure: false, requests: had }
  return log.held.length === 0 ? out : both(out, flushHeld(s, mem, null, now))
}

/**
 * [SP_SESS_02_23] [SP_SESS_02_20] The person sets the level: a lower one rejects each held request whose action needs
 * more (`LEVEL_LOWERED`); a submitted one cannot be withdrawn and arrives with the level of its action.
 */
export function setLevel(s: SessionState, level: Level): Changed {
  const view = s.view
  if (view.level === level) return NONE
  const lower = !levelAllows(level, view.level)
  view.level = level
  let requests = false
  if (lower) {
    const log = s.requests
    log.held = log.held.filter(id => {
      const r = find(log, id)
      if (r === undefined || levelAllows(level, needOf(r.kind, null))) return true
      reject(view, r, 'LEVEL_LOWERED', `the level was lowered to ${level}`)
      requests = true
      return false
    })
  }
  return { view: true, measure: false, requests }
}

// --- The page's view of the requests ([SP_SESS_01_18] RequestView) ---

/** [SP_SESS_01_18] RequestView: a request as the page shows it, with its label in the page's language. */
export type RequestView = {
  id: string
  cid: string
  kind: PageRequest['kind']
  state: PageRequest['state']
  reason: string | null
  label: string
  at: Time
}

/** [SP_SESS_01_18] The last REQUESTS_SHOWN requests, oldest first. */
export function requestViews(log: RequestLog, labels: Labels): RequestView[] {
  return log.requests.slice(-REQUESTS_SHOWN).map(r => ({
    id: r.id, cid: r.cid, kind: r.kind, state: r.state, reason: r.reason, label: requestLabel(r, labels), at: r.at,
  }))
}

/**
 * [SP_SESS_01_18] «Варіант «…»», «Прийнято: етап 3, спроба 2», «Повідомлення». A request refused before the mod fixed
 * its values (a closed offer, a gone stage) has nothing to name: «Варіант», «Прийняття» (live run of PL_SESS phase 11).
 */
function requestLabel(r: PageRequest, labels: Labels): string {
  const words = labels.request
  switch (r.kind) {
    case 'choice': {
      const chosen = r.fixed.chosen?.[0]
      return chosen !== undefined ? words.choice(chosen) : words.choiceAny
    }
    case 'accept': return r.fixed.stage ? words.accept(r.fixed.stage.n, r.fixed.stage.attempt) : words.acceptAny
    case 'message': return r.fixed.object ? words.about(r.fixed.object.name) : words.message
    case 'dialog': return words.dialog
  }
}
