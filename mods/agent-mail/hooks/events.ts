// [SP_MAIL_02_01] What the mod does at each event of the host, over the ports of one operation (`Mail`) and the few
// the events alone need (`EventIO`). register.ts only binds these to `$` (STRUCT-02).

import { idsIn, housekeeping, sweep } from './housekeeping'
import { launchTriage } from './launch'
import { type Mail, type Memory, ownDir } from './memory'
import { turnEnd as newsTurnEnd, newsCheck, personPrompt, startReport } from './news'
import { hostNotice, NOTICE_HEAD } from './notices'
import { type Call, POLICY_FAILED, triageFacts, triageVerdict, type Verdict } from './policy'
import { collect, delivered, heldPrompt, receive, undelivered } from './receive'
import { answered, isOwnSend, isPerson, mainVerdict } from './role'
import { errorText, loadNews, readLetter } from './store'
import { type Answer, DROP_BRIEF, DROP_NOTICE } from './texts'
import { inputOf, runTool } from './tool'
import { claimRun, triageEnd } from './triage'
import type { Path } from './types'

/** The retention sweep runs this long after a session's start (SP_MAIL_02_12). */
export const SWEEP_AFTER_MS = 60_000

/** What the events need from the host beside `Mail`; bound in register.ts. */
export type EventIO = {
  /** The mod's own prompt: true when it entered the conversation. */
  submit(text: string): Promise<boolean>
  /** A deferred action: the only place the mod's own prompt is sent from. A failure of `run` is a debug line. */
  after(ms: number, run: () => Promise<void>): void
  /** No turn runs in this session now, as the host says. */
  idle(): Promise<boolean>
  /** The conversation has rows already: the module was loaded again, the session is not new. */
  resumed(): Promise<boolean>
  /** The person's skills folders and the folders their skills lie in, canonical. */
  skills(): Promise<Path[]>
}

/** What the binding keeps between events beside `Memory`. */
export type EventState = {
  /** The session id the mod last worked for: `/clear` and `/resume` change it with no `session.start`. */
  session: string | null
  /** A deferred check of the delivery queue and the news is planned. */
  idlePlanned: boolean
}

export const newEventState = (): EventState => ({ session: null, idlePlanned: false })

/**
 * The session id changed with no `session.start`: the delivery queue and the carried news were the old session's.
 * The letters it took and the news it carried are returned by the housekeeping, which also records the new session.
 */
async function noteSession(mail: Mail, st: EventState): Promise<void> {
  const { mem, host } = mail
  const now = host.session()
  if (st.session === now) return
  const first = st.session === null
  st.session = now
  if (first || mem.role !== 'main') return
  mem.deliver = []
  mem.carrying = []
  mem.newsTurnUsed = false
  await housekeeping(mail, await host.live())
}

/** After a module reload: the letters this session took and the news it carries come back from the mailbox. */
async function restore(mail: Mail): Promise<void> {
  const { store, mem, host } = mail
  const dir = ownDir(mail)
  const self = host.session()
  const read = await mail.locks.within(dir, self, async () => {
    const letters: { id: string; at: number }[] = []
    for (const id of await idsIn(store, dir, 'letters')) {
      const l = await readLetter(store, dir, id)
      if (l.kind === 'ok' && l.value.state === 'taken' && l.value.takenBy === self) letters.push({ id, at: l.value.stateAt })
    }
    const news = await loadNews(store, dir)
    return { letters, carried: news.items.filter(n => n.state === 'carried' && n.carriedBy?.session === self).map(n => n.id) }
  })
  if (!read.ok) {
    host.debug('agent-mail: start: the mailbox is busy, the delivery queue is not restored')
    return
  }
  const queued = new Set(mem.deliver.map(ref => ref.letter))
  const box = dir.slice(dir.lastIndexOf('/') + 1)
  for (const l of read.value.letters.sort((a, b) => a.at - b.at)) if (!queued.has(l.id)) mem.deliver.push({ box, letter: l.id })
  mem.carrying = [...new Set([...mem.carrying, ...read.value.carried])]
}

/**
 * `session.start`. A triage session claims its launch. A main session records itself and cleans its mailbox, launches
 * a triage for what waits, and shows the person the start report; one that refuses letters only records and cleans.
 * `launch`: the value of the launch variable, whose role the binding has set already.
 */
export async function sessionStarts(mail: Mail, io: EventIO, st: EventState, launch: string): Promise<void> {
  const { mem, host } = mail
  st.session = host.session()
  if (mem.role === 'triage') {
    const live = await host.live()
    const row = live.unreadable ? undefined : live.sessions.find(r => r.session === host.session())
    await claimRun(mail, launch, (await host.inbound()) === 'refuse', row?.pid ?? null)
    return
  }
  const live = await host.live()
  await housekeeping(mail, live)
  const resumed = await io.resumed()
  if (resumed) {
    mem.reported = true
    await restore(mail)
  }
  io.after(SWEEP_AFTER_MS, async () => sweep(mail, await host.live()))
  if (mem.refuses) return
  await launchTriage(mail, mail.own, 'start', live)
  if (!resumed) await startReport(mail)
  // letters and news a reload left with this session go at the first free moment
  if (resumed) planIdle(mail, io, st)
}

/** What the `prompt.submit` hook does with a prompt. */
export type PromptPlan =
  | { kind: 'pass' }
  | { kind: 'drop'; reason: string }
  | { kind: 'context'; context: string[]; settle(entered: boolean): Promise<void> }

const PASS: PromptPlan = { kind: 'pass' }

/** `prompt.submit` of the main conversation. `starts`: the prompt starts a turn (it has no turn id). */
export async function promptComes(mail: Mail, st: EventState, p: { text: string; origin: string; starts: boolean }): Promise<PromptPlan> {
  const { mem, host } = mail
  // [SP_MAIL_02_05] a launch with no work of its own costs nothing (probe H1)
  if (mem.role === 'triage' && mem.run === null && p.starts && isPerson(p.origin)) return { kind: 'drop', reason: DROP_BRIEF }
  // [SP_MAIL_02_10]
  if (p.origin === 'unclassified' && p.text.startsWith(NOTICE_HEAD)) return (await hostNotice(mail, p.text)) === 'drop' ? { kind: 'drop', reason: DROP_NOTICE } : PASS
  if (mem.role !== 'main') return PASS
  await noteSession(mail, st)
  // [SP_MAIL_02_08] a letter the host released after its hold
  if (p.origin === 'peer') {
    const held = await heldPrompt(mail, p.text)
    if (held.kind === 'context') return { kind: 'context', context: [held.context], settle: held.settle }
    return held
  }
  if (!isPerson(p.origin) || !p.starts) return PASS
  mem.turn.person = true
  const delivery = await collect(mail)
  const news = await personPrompt(mail, await host.live())
  if (delivery === null && news === null) return PASS
  return {
    kind: 'context',
    context: [...(delivery === null ? [] : [delivery.text]), ...(news === null ? [] : [news.context])],
    settle: async entered => {
      if (delivery !== null) await (entered ? delivered(mail, delivery.letters) : undelivered(mail, delivery.letters))
      if (news !== null && !entered) await news.dropped()
    },
  }
}

/** `turn.start` of the main conversation. */
export function turnBegins(mail: Mail): void {
  const { mem } = mail
  mem.turn = { running: true, answered: false, person: mem.turn.person }
}

/** One deferred check of the delivery queue and the news per burst of events. */
function planIdle(mail: Mail, io: EventIO, st: EventState): void {
  if (st.idlePlanned) return
  st.idlePlanned = true
  try {
    io.after(0, async () => {
      st.idlePlanned = false
      await idleWork(mail, io)
    })
  } catch (e) {
    st.idlePlanned = false
    mail.host.debug(`agent-mail: idle check not planned: ${errorText(e)}`)
  }
}

/**
 * `session.state` with the status `idle` (plugin-hooks 139): the moment the delivery queue and the news of a turn that
 * just ended are checked. At `turn.complete` the host still says `busy`, so the check planned there finds no free
 * session (run p6b).
 */
export function hostIdles(mail: Mail, io: EventIO, st: EventState, status: string): void {
  // before the mod's `session.start` the role is not known yet
  if (status === 'idle' && st.session !== null && mail.mem.role === 'main') planIdle(mail, io, st)
}

/**
 * A free session: the letters of the delivery queue go to the model as the mod's own prompt (SP_MAIL_02_08, probe
 * H3), and with an empty queue the news are checked (SP_MAIL_02_09). A session with a turn in it does neither: the
 * next result or the end of that turn does.
 */
export async function idleWork(mail: Mail, io: EventIO): Promise<void> {
  const { mem, host } = mail
  if (mem.role !== 'main' || mem.turn.running || !(await io.idle())) return
  const delivery = await collect(mail)
  if (delivery !== null) {
    const entered = await io.submit(delivery.text).catch((e: unknown) => {
      host.debug(`agent-mail: delivery prompt: ${errorText(e)}`)
      return false
    })
    if (entered) {
      await delivered(mail, delivery.letters)
      return
    }
    await undelivered(mail, delivery.letters)
  }
  if (mem.deliver.length > 0) return
  await newsCheck(mail, await host.live(), io.submit)
}

/** `turn.complete` of the main conversation. */
export async function turnEnds(mail: Mail, io: EventIO, st: EventState, e: { reason: string; isAborted?: boolean; answer?: string }): Promise<void> {
  const { mem, host } = mail
  const said = answered(e)
  mem.turn = { running: false, answered: said, person: false }
  if (mem.role === 'triage') {
    await triageEnd(mail)
    return
  }
  await noteSession(mail, st)
  const live = await host.live()
  await housekeeping(mail, live)
  if (mem.refuses) return
  await newsTurnEnd(mail, said)
  planIdle(mail, io, st)
  await launchTriage(mail, mail.own, 'turnEnd', live)
}

/**
 * `tool.check`, after the verdict beneath, for what needs no mailbox: the mod's own live send passes, and a main
 * session gets its own tool without the person's dialog. Null: a triage session, whose call the rights policy judges.
 */
export function lightVerdict(mem: Memory, call: Call, inner: Verdict): Verdict | null {
  if (isOwnSend(mem, call.tool, call.input)) return inner
  return mem.role === 'triage' ? null : mainVerdict(call.tool, inner)
}

/** [SP_MAIL_02_07] `tool.check` of a triage session, its subagents too. */
export const triageChecked = async (mail: Mail, io: EventIO, call: Call, inner: Verdict): Promise<Verdict> =>
  triageVerdict(mail.host, await triageFacts(mail, await io.skills()), call, inner)

/** The verdict when the check itself could not run: a triage session is refused; null lets a main session's call go on as it came. */
export const checkFailed = (mem: Memory): Verdict | null => (mem.role === 'triage' ? POLICY_FAILED : null)

/**
 * `tool.call`, after the call ran: a result of the main agent in a main session is a safe moment, and the letters of
 * the delivery queue go in its context (probe H4). Null when nothing goes, as after a call that was refused.
 */
export async function toolResulted(mail: Mail, call: { tool: string; input: unknown; subagent: boolean; denied: boolean }): Promise<string | null> {
  const { mem, host } = mail
  // a refused call carries no letter: its answer may not reach the model as a result
  if (call.denied || mem.role !== 'main' || call.subagent || mem.deliver.length === 0 || isOwnSend(mem, call.tool, call.input)) return null
  const delivery = await collect(mail)
  if (delivery === null) return null
  // the frames go to the model whatever the marking does: the queue no longer holds these letters
  await delivered(mail, delivery.letters).catch((e: unknown) => host.debug(`agent-mail: delivered letters not marked: ${errorText(e)}`))
  return delivery.text
}

/** `tool.run` of the mail tool. */
export async function toolRuns(mail: Mail, st: EventState, event: unknown, subagent: boolean): Promise<Answer> {
  await noteSession(mail, st)
  return runTool(mail, inputOf(event), subagent)
}

/** `session.receive` of the main conversation: the reason the hook takes the message with, or null to pass it on. */
export async function received(mail: Mail, io: EventIO, st: EventState, text: string): Promise<string | null> {
  const { mem } = mail
  if (mem.role === 'main') await noteSession(mail, st)
  const r = await receive(mail, text)
  if ((r.news || r.deliver) && !mem.turn.running) planIdle(mail, io, st)
  return r.consumed
}
