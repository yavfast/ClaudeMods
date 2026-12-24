// [SP_LIM_02_01] What the mod does at each event of the host, over a port: the order of the measurement, the marks and the
// messages. register.ts binds the port; every step here leaves the event itself to the host.

import { hostContinued, type Process, reminder, turnEnd, turnStarted } from './record'
import { arm, isSending, newResumeMemory, onlyRemind, type ResumeIO, type ResumeMemory, stepLine } from './resume'
import { agentEnded, delivery, type Move, signal, stageMove, withAgents, withoutDelivered, withWeekQuestion } from './stages'
import { claimWeek, errorText, sessionStore, type SessionStore, type StateIO } from './state'
import { carefulLine, HOST_ORIGIN, lastsLine, PERSON_ORIGINS, remindLine, resetLine, RESUME_HEAD, resumedLine, stopLine, SUB_RULE, SUB_STOP } from './texts'
import type { ToolIO } from './tool'
import type { AgentInfo, Limits, SessionState, Time } from './types'
import { measure, NO_LIMITS } from './windows'

/** The host as the events need it. */
export type HostPort = {
  now(): Time
  /** The id of the session the process is in now. */
  session(): Promise<string>
  /** The mod's folder; null without a home folder: the state lives in memory. */
  root(): Promise<string | null>
  files: StateIO
  /** The limit windows of the host's last answer. */
  usage(): Promise<unknown>
  /** Every subagent of the session; null when the list cannot be read. */
  agents(): Promise<{ id: string; name: string | null; description: string; working: boolean }[] | null>
  idle(): Promise<boolean>
  submit(text: string): Promise<string | null>
  after(ms: number, run: () => void): () => void
  /** A few seconds slept by a child process. */
  pause(): Promise<void>
  /** `<token>:<ppid>` of the host's process; null when it cannot be read. */
  identity(): Promise<string | null>
  log(line: string): void
  debug(line: string): void
}

/** The memory of the module: one process, whichever session it is in. */
export type Memory = {
  process: Process
  limits: Limits
  stores: Map<string, SessionStore>
  resume: ResumeMemory
  /** The session of the last event. */
  session: string | null
  /** When the main turn that runs started; null between turns and after a reload within one. */
  startedAt: Time | null
  /** The person's prompts since the last main turn started: one that starts a turn itself, and the texts of those typed over a turn. */
  person: { starts: boolean; typed: string[] }
  /** What to write down about each prompt on its way; its turn may start, and even end, before the host's answer. */
  pending: Pending[]
  /** The last of the steps that read the state, wait for the host and write it back: one at a time (InOrder). */
  busy: { started: Promise<void>; done: Promise<void> } | null
  /** The weekly window this process claimed the question for, until it is delivered. */
  week: Time | null
}

export const newMemory = (autoContinue: boolean): Memory => ({
  process: { interactive: null, host: null, autoContinue }, limits: NO_LIMITS, stores: new Map(), resume: newResumeMemory(), session: null, startedAt: null, person: { starts: false, typed: [] }, pending: [], busy: null, week: null,
})

type Pending = { text: string; store: SessionStore; marks: Mark[] }

/** The longest a step holds the ones after it, from its own start: a hook the host has cut may never settle its promises. */
const BUSY_WAIT_MS = 3_000

/**
 * InOrder (CONC-03): a step after the one before it. Parallel tool results would each read a state that has not been
 * marked yet and tell the agent the same thing; a request just opened would be told of without its subagents.
 */
async function inOrder<T>(mem: Memory, host: HostPort, work: () => Promise<T>): Promise<T> {
  const before = mem.busy
  let begin = (): void => undefined
  let done = (): void => undefined
  const mine = { started: new Promise<void>(resolve => (begin = resolve)), done: new Promise<void>(resolve => (done = resolve)) }
  mem.busy = mine
  try {
    if (before !== null) {
      await before.started
      let cancel = (): void => undefined
      await Promise.race([before.done, new Promise<void>(resolve => (cancel = host.after(BUSY_WAIT_MS, resolve)))])
      cancel()
    }
    begin()
    return await work()
  } finally {
    begin()
    done()
    if (mem.busy === mine) mem.busy = null
  }
}

/** The store of the session the process is in; the first event after `/clear` or `/resume` finds the session changed. */
export async function storeOf(mem: Memory, host: HostPort): Promise<SessionStore> {
  const id = await host.session()
  const root = await host.root()
  let store = mem.stores.get(id)
  if (store === undefined) mem.stores.set(id, (store = sessionStore(host.files, root, id)))
  const from = mem.session
  mem.session = id
  if (from !== null && from !== id) await comeBack(mem, host, store)
  return store
}

/** [SP_LIM_04_02] A session opened again in the same process: what stood in it waits for the person's prompt (C_LIM_DEC_11). */
async function comeBack(mem: Memory, host: HostPort, store: SessionStore): Promise<void> {
  mem.resume.sending = null // the turn it was sent for starts in no session but its own
  const r = (await store.reread()).record
  if (r !== null && !r.remindOnly) await onlyRemind(host, store, r.seq, remindLine('reopened'))
}

function moveLine(m: Move, now: Time): string {
  const w = { ...m.window, percent: m.percent ?? 0 }
  if (m.to === 'stop') return stopLine(w, now)
  if (m.to === 'careful') return carefulLine(w, m.exhaustAt ?? now, now)
  return m.reset ? resetLine(w.kind) : lastsLine(w.kind)
}

const atWork = async (host: HostPort): Promise<(readonly [string, AgentInfo])[]> =>
  ((await host.agents()) ?? []).filter(a => a.working).map(a => [a.id, { name: a.name, description: a.description }] as const)

/** [SP_LIM_02_02] Measure by a list of the host. */
export const measured = (mem: Memory, host: HostPort, store: SessionStore, list: unknown): Promise<void> =>
  inOrder(mem, host, () => measureList(mem, host, store, list))

/** Measure and StageMove; a request it opens gets the subagents at work. Runs inside InOrder. */
async function measureList(mem: Memory, host: HostPort, store: SessionStore, list: unknown): Promise<void> {
  const now = host.now()
  mem.limits = measure(mem.limits, list, now)
  let moves: Move[] = []
  let opened = false
  await store.change(s => {
    const step = stageMove(s, mem.limits, now)
    ;({ moves, opened } = step)
    return step.state
  })
  if (opened) {
    const agents = await atWork(host)
    if (agents.length > 0) await store.change(s => withAgents(s, agents))
  }
  for (const m of moves) host.log(moveLine(m, now))
}

const measureNow = async (mem: Memory, host: HostPort, store: SessionStore): Promise<void> => {
  const list = await host.usage().catch((e: unknown) => host.debug(`usage-limits: usage: ${errorText(e)}`))
  if (list !== undefined) await measureList(mem, host, store, list)
}

/**
 * [SP_LIM_02_01] `session.start`, which comes after a reload of the module too: the windows of the host's last answer, and the
 * subagents at work for a request that stands (SP_LIM_01_04); then the timer.
 */
export async function begins(mem: Memory, host: HostPort): Promise<void> {
  await inOrder(mem, host, async () => {
    const store = await storeOf(mem, host)
    await measureNow(mem, host, store)
    if ((await store.state()).request === null) return
    const agents = await atWork(host)
    if (agents.length > 0) await store.change(s => withAgents(s, agents))
  })
  await armNow(mem, host)
}

export function resumeIO(mem: Memory, host: HostPort): ResumeIO {
  return {
    now: () => host.now(), after: (ms, run) => host.after(ms, run), session: () => host.session(), idle: () => host.idle(),
    measure: () => inOrder(mem, host, async () => measureNow(mem, host, await storeOf(mem, host))),
    submit: text => host.submit(text), log: line => host.log(line), debug: line => host.debug(line),
  }
}

/** The process's identity, read until it is known: a record without it could not go on by itself. */
const identified = async (mem: Memory, host: HostPort): Promise<void> => {
  mem.process.host ??= await host.identity()
}

/** [SP_LIM_02_08] Arm for the session the process is in. */
export async function armNow(mem: Memory, host: HostPort): Promise<void> {
  await identified(mem, host)
  await arm(resumeIO(mem, host), mem.resume, await storeOf(mem, host), mem.process)
}

export async function toolIO(mem: Memory, host: HostPort): Promise<ToolIO> {
  await identified(mem, host)
  return {
    now: () => host.now(), limits: () => mem.limits, process: () => mem.process, pause: () => host.pause(), log: line => host.log(line),
    // the operation has done its work by then, and the turn's end arms anew: a failure is no answer to the agent
    arm: () => armNow(mem, host).catch((e: unknown) => host.debug(`usage-limits: arm: ${errorText(e)}`)),
    working: async () => {
      const list = await host.agents()
      return list === null ? null : new Set(list.filter(a => a.working).map(a => a.id))
    },
  }
}

type Mark = (state: SessionState) => SessionState

/** [SP_LIM_02_04] What the agent is told now, with the week's question when this session is to ask it. */
async function message(mem: Memory, host: HostPort, state: SessionState): Promise<{ text: string; mark: Mark } | null> {
  const d = delivery(state, mem.limits, host.now())
  if (d === null) return null
  if (d.week === null) return d
  const root = await host.root()
  const ask = mem.week === d.week || root === null || (await claimWeek(host.files, root, d.week))
  if (!ask) return d
  mem.week = d.week // a prompt the host drops leaves the question for the next moment
  return { text: withWeekQuestion(d.text), mark: s => { mem.week = null; return d.mark(s) } }
}

/** The result of a main tool call: a safe moment. The text to add to its hidden context. */
export const mainResult = (mem: Memory, host: HostPort): Promise<string | null> =>
  inOrder(mem, host, async () => {
    const store = await storeOf(mem, host)
    const m = await message(mem, host, await store.state())
    if (m === null) return null
    await store.change(m.mark)
    return m.text
  })

/** [SP_LIM_02_05] The result of a subagent's tool call: the signal, once, while the request stands. */
export async function agentResult(mem: Memory, host: HostPort, id: string): Promise<string | null> {
  const store = await storeOf(mem, host)
  if ((await store.state()).request === null) return null
  let signalled = false
  await store.change(s => {
    const step = signal(s, id)
    signalled = step.signalled
    return step.state
  })
  return signalled ? SUB_STOP : null
}

export type Prompt = { origin: string; text: string; starts: boolean }

/** The hidden context to add to a prompt, and what to do with the host's answer to it. */
export type Coming = { context: string[]; answered(taken: boolean): Promise<void> }

/** A prompt of the main conversation, before the host takes it. */
export const promptComes = (mem: Memory, host: HostPort, p: Prompt): Promise<Coming> => inOrder(mem, host, () => composed(mem, host, p))

async function composed(mem: Memory, host: HostPort, p: Prompt): Promise<Coming> {
  const person = PERSON_ORIGINS.has(p.origin)
  const store = await storeOf(mem, host)
  const nothing: Coming = {
    context: [],
    answered: async taken => {
      if (!taken && person && p.starts) mem.person.starts = false
    },
  }
  if (person) {
    if (p.starts) mem.person.starts = true
    else mem.person.typed.push(p.text)
    await store.change(s => {
      const next = p.starts ? withoutDelivered(s) : s.request?.delivered && !s.request.quiet ? { ...s, request: { ...s.request, quiet: true } } : s
      return next.streak === 0 ? next : { ...next, streak: 0 }
    })
  }
  if (!p.starts || p.text.includes(RESUME_HEAD)) return nothing
  if (p.origin === HOST_ORIGIN) await store.change(s => hostContinued(s, host.now()))
  await measureNow(mem, host, store)
  const state = await store.state()
  const marks: Mark[] = []
  const context: string[] = []
  const sending = state.record !== null && isSending(mem.resume, store.id, state.record.seq)
  const remind = person && !sending ? reminder(state, host.now()) : null
  if (remind !== null) {
    context.push(remind.text)
    marks.push(remind.mark)
  }
  // REMIND says itself that the window has reset: what is told after it is judged as if it was read
  const m = await message(mem, host, remind === null ? state : remind.mark(state))
  if (m !== null) {
    context.push(m.text)
    marks.push(m.mark)
  }
  if (marks.length === 0) return nothing
  const pending: Pending = { text: p.text, store, marks }
  mem.pending = [...mem.pending, pending]
  return {
    context,
    answered: async taken => {
      if (taken) await markDelivered(pending)
      else await nothing.answered(false)
      mem.pending = mem.pending.filter(x => x !== pending)
    },
  }
}

/** The marks of a prompt, once: at the start of its turn, or with the host's answer when that comes first. */
async function markDelivered(p: Pending): Promise<void> {
  const marks = p.marks.splice(0)
  if (marks.length > 0) await p.store.change(s => marks.reduce((x, mark) => mark(x), s))
}

/** Whether a turn's text holds a prompt as lines of its own: the host may merge several prompts into one turn. */
const holds = (text: string, prompt: string): boolean => prompt !== '' && `\n${text}\n`.includes(`\n${prompt}\n`)

/** [SP_LIM_02_08] A main turn starts. */
export const turnBegins = (mem: Memory, host: HostPort, text: string): Promise<void> => inOrder(mem, host, () => started(mem, host, text))

async function started(mem: Memory, host: HostPort, text: string): Promise<void> {
  const person = mem.person.starts || mem.person.typed.some(typed => holds(text, typed))
  mem.person = { starts: false, typed: [] }
  mem.startedAt = host.now()
  for (const p of mem.pending) if (holds(text, p.text)) await markDelivered(p)
  const store = await storeOf(mem, host)
  let resumed = false
  const sending = mem.resume.sending
  const sent = sending !== null && sending.session === store.id ? sending.seq : null
  const { state } = await store.change(s => {
    const step = turnStarted(s, { text, person, sent })
    resumed = step.resumed
    return step.state
  })
  if (text.includes(RESUME_HEAD)) mem.resume.sending = null
  if (resumed) host.log(resumedLine(state.streak))
}

/** [SP_LIM_02_07] A main turn ended. */
export async function turnEnds(mem: Memory, host: HostPort, reason: string): Promise<void> {
  await identified(mem, host)
  await inOrder(mem, host, async () => {
    const store = await storeOf(mem, host)
    const { limits: before, startedAt } = mem
    mem.startedAt = null
    await measureNow(mem, host, store)
    const now = host.now()
    let line: string | null = null
    await store.change(s => {
      const step = turnEnd(s, { reason, limits: mem.limits, before, startedAt, process: mem.process, now })
      line = stepLine(s, step, mem.process, now)
      return step.state
    })
    if (line !== null) host.log(line)
  })
  await armNow(mem, host)
}

/** [SP_LIM_02_05] The rule for a new subagent's prompt; null while the session has no window, and for a resumed one. */
export const spawnRule = (mem: Memory, resume: boolean): string | null => (mem.limits.windows.length > 0 && !resume ? SUB_RULE : null)

/** A subagent started or came back: it joins the request that stands. */
export async function agentStarts(mem: Memory, host: HostPort, id: string, info: AgentInfo): Promise<void> {
  const store = await storeOf(mem, host)
  if ((await store.state()).request !== null) await store.change(s => withAgents(s, [[id, info]]))
}

export async function agentEnds(mem: Memory, host: HostPort, id: string): Promise<void> {
  const store = await storeOf(mem, host)
  if ((await store.state()).request !== null) await store.change(s => agentEnded(s, id))
}

