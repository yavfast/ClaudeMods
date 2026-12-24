// [SP_LIM_02_08] The continuation after the reset: Arm keeps one timer for the record that stands, Continue starts the
// mod's turn. The timer goes in short steps, so a machine that slept shows as a late one (SP_LIM_DEC_04).

import { farReason, type Process, type RecordStep } from './record'
import {
  FAR_MS, HOST_YIELD_MS, type Reason, refusedLine, remindLine, RESET_SLACK_MS, resumeText, savedLine, savedRemindLine, SETTLE_MS,
  SLEEP_MAX_MS, STREAK_MAX, TICK_MS,
} from './texts'
import { errorText, type SessionStore } from './state'
import type { SessionState, StopRecord, Time } from './types'

export type ResumeIO = {
  now(): Time
  /** One call after `ms`; the function it returns takes it off. */
  after(ms: number, run: () => void): () => void
  /** The id of the session the process is in now. */
  session(): Promise<string>
  /** No turn runs and the session waits for a prompt. */
  idle(): Promise<boolean>
  /** Measure by the host's usage, with StageMove, into the session's store. */
  measure(): Promise<void>
  /** Sends the mod's prompt; null once taken, else the host's reason. May stay pending when the host merges prompts. */
  submit(text: string): Promise<string | null>
  /** A line for the person. */
  log(line: string): void
  debug(line: string): void
}

type Timer = { session: string; seq: number; /** the record's own moment */ base: Time; due: Time; cancel(): void }

/** The module's memory of one process. */
export type ResumeMemory = {
  timer: Timer | null
  /** RESUME is on its way: the record's number, until the turn starts or the host refuses. */
  sending: { session: string; seq: number } | null
  /** The last Arm asked for: an older one that was waiting gives way. */
  armed: number
}
export const newResumeMemory = (): ResumeMemory => ({ timer: null, sending: null, armed: 0 })

/** What keeps the mod from starting a turn for the record; null when nothing does. `why` is null when the record keeps no reason. */
export function blocked(state: SessionState, process: Process, now: Time): { why: Reason | null } | null {
  const r = state.record
  if (r === null) return { why: null }
  if (r.resetsAt === null) return { why: 'unknown' }
  if (process.host === null || r.host === null) return { why: 'unidentified' }
  if (r.host !== process.host) return { why: 'reopened' }
  if (r.remindOnly) return { why: r.resetsAt - now > FAR_MS ? 'far' : null }
  if (!process.autoContinue) return { why: 'off' }
  if (state.streak >= STREAK_MAX) return { why: 'streak' }
  return null
}

/** RESUME for this record is on its way: no second one, and no REMIND beside it. */
export const isSending = (mem: ResumeMemory, session: string, seq: number): boolean =>
  mem.sending !== null && mem.sending.session === session && mem.sending.seq === seq

const baseOf = (r: StopRecord): Time => (r.resetsAt ?? 0) + (r.cut ? HOST_YIELD_MS : RESET_SLACK_MS)

/** The moment the mod's turn is due. */
export const dueOf = (r: StopRecord, now: Time): Time => Math.max(baseOf(r), now + SETTLE_MS)

/** [SP_LIM_02_10] The person's line of a new record: when the work goes on, or why it only gets a reminder. */
export function recordLine(state: SessionState, reason: Reason | null, process: Process, now: Time): string {
  const held = blocked(state, process, now)
  if (state.record !== null && held === null) return savedLine(dueOf(state.record, now), now)
  return savedRemindLine(reason ?? held?.why ?? null)
}

/** [SP_LIM_02_10] The person's line of a step that made a record or turned the one that stands into a reminder; null for neither. */
export function stepLine(before: SessionState, step: RecordStep, process: Process, now: Time): string | null {
  const r = step.state.record
  if (r === null) return null
  if (before.record?.seq !== r.seq || before.record.host !== r.host) return recordLine(step.state, step.reason, process, now)
  return r.remindOnly && !before.record.remindOnly ? remindLine(step.reason ?? 'unknown') : null
}

function drop(mem: ResumeMemory): void {
  mem.timer?.cancel()
  mem.timer = null
}

/** The record stops being the mod's to continue; the person hears of it only when it still stands, in its own session. */
export async function onlyRemind(
  io: Pick<ResumeIO, 'session' | 'log' | 'debug'>, store: SessionStore, seq: number, line: string, resetsAt?: Time | null,
): Promise<void> {
  let stands = false
  await store.change(s => {
    stands = s.record?.seq === seq
    if (s.record === null || !stands) return s
    return { ...s, record: { ...s.record, remindOnly: true, ...(resetsAt === undefined ? {} : { resetsAt }) } }
  })
  if (stands && (await io.session()) === store.id) io.log(line)
  else io.debug(`usage-limits: ${store.id}: record ${seq}: ${line}`)
}

/** [SP_LIM_02_08] Arm: one timer in place of the last one, while the record that stands is the mod's to continue. */
export async function arm(io: ResumeIO, mem: ResumeMemory, store: SessionStore, process: Process): Promise<void> {
  if ((await io.session()) !== store.id) return
  const asked = ++mem.armed
  const state = await store.state()
  if (asked !== mem.armed) return
  const now = io.now()
  const r = state.record
  const last = mem.timer
  if (mem.sending !== null && mem.sending.session !== store.id) mem.sending = null // its turn will not start here
  if (r === null || blocked(state, process, now) !== null || isSending(mem, store.id, r.seq)) return drop(mem)
  // An event that came before the late timer would hide the sleep: the timer it replaces shows it.
  const slept = last !== null && last.session === store.id && last.seq === r.seq && last.base === baseOf(r) && now - last.due > SLEEP_MAX_MS
  drop(mem)
  if (slept) return onlyRemind(io, store, r.seq, remindLine('slept'))
  const timer: Timer = { session: store.id, seq: r.seq, base: baseOf(r), due: dueOf(r, now), cancel: () => undefined }
  const step = (): void => {
    const at = io.now()
    timer.cancel = io.after(Math.max(0, Math.min(timer.due - at, TICK_MS)), () => {
      if (mem.timer !== timer) return
      if (io.now() < timer.due) return step()
      goOn(io, mem, store, process, timer).catch((e: unknown) => io.debug(`usage-limits: continue: ${errorText(e)}`))
    })
  }
  mem.timer = timer
  step()
}

/** [SP_LIM_02_08] Continue, steps 1–5: the timer has come to its moment. */
async function goOn(io: ResumeIO, mem: ResumeMemory, store: SessionStore, process: Process, timer: Timer): Promise<void> {
  mem.timer = null
  /** The record is still the one the timer was set for, in the session the process is in. */
  const same = async (read: () => Promise<SessionState>): Promise<SessionState | null> => {
    const here = await io.session()
    const s = await read() // the last wait: what follows a look sees the state as it is
    return here === store.id && s.record?.seq === timer.seq && blocked(s, process, io.now()) === null ? s : null
  }
  if ((await same(() => store.reread())) === null) return
  if (io.now() - timer.due > SLEEP_MAX_MS) return onlyRemind(io, store, timer.seq, remindLine('slept'))
  if (!(await io.idle())) return
  await io.measure().catch((e: unknown) => io.debug(`usage-limits: continue: measure: ${errorText(e)}`)) // the last known windows then
  const state = await same(() => store.state())
  if (state === null) return
  const now = io.now()
  const stopped = state.windows.filter(w => w.stage === 'stop' && (w.resetsAt === null || w.resetsAt > now))
  if (stopped.length > 0) {
    if (stopped.some(w => w.resetsAt === null)) return onlyRemind(io, store, timer.seq, remindLine('unknown'))
    const latest = Math.max(...stopped.map(w => w.resetsAt ?? 0))
    const far = farReason(latest, now)
    if (far !== null) return onlyRemind(io, store, timer.seq, remindLine(far), latest)
    await store.change(s => (s.record?.seq === timer.seq ? { ...s, record: { ...s.record, resetsAt: latest } } : s))
    return arm(io, mem, store, process)
  }
  // Another event may have come while the host answered; after this look only the mod's own memory is read.
  if (!(await io.idle())) return
  const last = await same(() => store.state())
  if (last === null || mem.timer !== null || isSending(mem, store.id, timer.seq)) return
  const sending = { session: store.id, seq: timer.seq }
  mem.sending = sending
  const refused = await io.submit(resumeText(last.record!)).catch(errorText)
  if (refused === null || mem.sending !== sending) return
  mem.sending = null
  // a refusal that repeats at each idle would send for ever: the person's prompt reminds instead
  await onlyRemind(io, store, timer.seq, refusedLine(refused))
}
