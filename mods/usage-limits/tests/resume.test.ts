// [PL_LIM_P3] [SP_LIM_05_01] [SP_LIM_05_02] Continue over a clock the test sets: the turn after the reset, a machine that
// slept through it, before it or a little past it, the fourth in a row, the weekly window; one record — one turn at most.

import { expect, test } from 'claude-code/testing'
import { agentClear, agentStop, type Process, turnEnd, turnStarted } from '../hooks/record'
import { arm, newResumeMemory, type ResumeIO } from '../hooks/resume'
import { sessionStore, type StateIO } from '../hooks/state'
import { HOST_YIELD_MS, RESET_SLACK_MS, RESUME_HEAD, SETTLE_MS } from '../hooks/texts'
import type { SessionState } from '../hooks/types'
import { five, HOUR, MIN, Session, T0, week } from './fixtures'

const RESET = T0 + HOUR
const process: Process = { interactive: false, host: 'h:1', autoContinue: true }

/** A process with one session: the clock moves the timers, the machine's sleep moves the clock alone. */
class Host {
  now = T0
  here = 's'
  process = process
  idle = true
  refusal: string | null = null
  sent: { at: number; text: string }[] = []
  lines: string[] = []
  mem = newResumeMemory()
  session = new Session()
  files = new Map<string, string>()
  private timers = new Set<{ left: number; run: () => void }>()
  private disk: StateIO = {
    read: async p => this.files.get(p) ?? null, write: async (p, t) => void this.files.set(p, t), list: async () => [], remove: async () => undefined,
    now: () => this.now, debug: l => void this.lines.push(l),
  }
  store = sessionStore(this.disk, '/r', 's')
  list: unknown[] = []
  io: ResumeIO = {
    now: () => this.now, session: async () => this.here, idle: async () => this.idle,
    after: (ms, run) => { const t = { left: ms, run }; this.timers.add(t); return () => void this.timers.delete(t) },
    measure: async () => {
      this.session.state = await this.store.state()
      this.session.measure(this.now, ...this.list)
      await this.store.change(() => this.session.state)
    },
    submit: async text => { this.sent.push({ at: this.now, text }); return this.refusal },
    log: l => void this.lines.push(l), debug: l => void this.lines.push(l),
  }

  async begin(state: SessionState): Promise<this> {
    await this.store.change(() => state)
    return this.arm()
  }
  async arm(): Promise<this> {
    await arm(this.io, this.mem, this.store, this.process)
    return this.settle()
  }
  async settle(): Promise<this> {
    for (let i = 0; i < 60; i++) await Promise.resolve()
    return this
  }
  /** Awake for `ms`, in steps of a second. */
  async awake(ms: number): Promise<this> {
    for (let done = 0; done < ms; done += 1000) {
      this.now += 1000
      for (const t of [...this.timers]) {
        t.left -= 1000
        if (t.left <= 0 && this.timers.delete(t)) t.run()
      }
      if (this.timers.size === 0 || [...this.timers].some(t => t.left <= 1000)) await this.settle()
    }
    return this.settle()
  }
  sleep(ms: number): this {
    this.now += ms
    return this
  }
  async record() {
    return (await this.store.state()).record
  }
}

/** The agent stopped softly at 97 % and left a record. */
function stopped(cut = false): SessionState {
  const s = new Session().measure(T0, five(cut ? 100 : 97, RESET))
  s.tell(T0)
  if (!cut) s.state = agentStop(s.state, { done: null, left: 'tests', next: 'run them', agents: [] }, process, T0).state
  return turnEnd(s.state, { reason: cut ? 'error' : 'answer', limits: s.limits, before: s.limits, startedAt: T0, process, now: T0 }).state
}

test('Continue: after the reset the mod’s turn starts once, and its start takes the record off', async () => {
  const h = await new Host().begin(stopped())
  await h.arm() // turn end and `session.state` arm both
  await h.awake(2 * HOUR)
  expect(h.sent.map(s => s.at)).toEqual([RESET + RESET_SLACK_MS])
  expect(h.sent[0]?.text.startsWith(`${RESUME_HEAD}\nLeft: tests\nBegin with: run them\n`)).toBe(true)
  await h.arm() // on its way: no second one
  await h.awake(HOUR)
  expect(h.sent.length).toBe(1)
  const { state } = await h.store.change(s => turnStarted(s, { text: `The usage-limits plugin sent a message:\n${h.sent[0]!.text}`, person: false, sent: 1 }).state)
  expect([state.record, state.streak]).toEqual([null, 1])
  // the next record of the same process goes on too
  const again = agentStop(state, { done: null, left: 'docs', next: 'write', agents: [] }, process, h.now).state
  await h.begin({ ...again, record: { ...again.record!, resetsAt: h.now + HOUR, remindOnly: false } })
  await h.awake(2 * HOUR)
  expect(h.sent.length).toBe(2)
  const cut = await new Host().begin(stopped(true))
  await cut.awake(2 * HOUR)
  expect(cut.sent.map(s => s.at)).toEqual([RESET + HOST_YIELD_MS])
})

test('Continue: a machine that slept an hour past the moment waits for the person, whichever event comes first', async () => {
  const byTimer = await new Host().begin(stopped())
  await byTimer.awake(30 * MIN)
  await byTimer.sleep(91 * MIN).awake(HOUR)
  expect([byTimer.sent.length, (await byTimer.record())?.remindOnly]).toEqual([0, true])
  const byEvent = await new Host().begin(stopped())
  await byEvent.awake(30 * MIN)
  await byEvent.sleep(91 * MIN).arm()
  expect((await byEvent.record())?.remindOnly).toBe(true)
  await byEvent.awake(HOUR)
  expect(byEvent.sent.length).toBe(0)
})

test('Continue: a sleep that ended before the reset, or a few minutes past it, leaves the turn', async () => {
  const before = await new Host().begin(stopped())
  await before.sleep(50 * MIN).awake(HOUR)
  expect(before.sent.map(s => s.at)).toEqual([RESET + RESET_SLACK_MS])
  const after = await new Host().begin(stopped())
  await after.sleep(65 * MIN).arm()
  await after.awake(MIN)
  expect(after.sent.length).toBe(1)
})

test('Continue: no turn for the fourth in a row, for a reminder, for another process, or while a turn runs', async () => {
  const s = stopped()
  const record = s.record!
  for (const state of [{ ...s, streak: 3 }, { ...s, record: { ...record, remindOnly: true } }, { ...s, record: { ...record, host: 'h:2' } }]) {
    const h = await new Host().begin(state)
    await h.awake(2 * HOUR)
    expect(h.sent.length).toBe(0)
  }
  const off = new Host()
  off.process = { ...process, autoContinue: false }
  await off.begin(s)
  await off.awake(2 * HOUR)
  expect(off.sent.length).toBe(0)
  const away = await new Host().begin(s) // `/clear`: the process is in another session when the moment comes
  away.here = 'other'
  await away.awake(2 * HOUR)
  expect([away.sent.length, (await away.record())?.remindOnly]).toEqual([0, false])
  const busy = new Host()
  busy.idle = false
  await busy.begin(s)
  await busy.awake(2 * HOUR)
  expect(busy.sent.length).toBe(0)
})

test('Continue: the 5-hour window reset, the weekly one is on `stop` for three days — only a reminder', async () => {
  const h = await new Host().begin(stopped())
  h.list = [five(1, RESET + 5 * HOUR), week(100, T0 + 72 * HOUR)]
  await h.awake(2 * HOUR)
  expect([h.sent.length, await h.record()]).toMatchObject([0, { resetsAt: T0 + 72 * HOUR, remindOnly: true }])
})

test('Continue: a refusal of the host is final for the record — the person’s prompt reminds', async () => {
  const h = new Host()
  h.refusal = 'dropped by a hook'
  await h.begin(stopped())
  await h.awake(2 * HOUR)
  await h.arm()
  await h.awake(HOUR)
  expect([h.sent.length, (await h.record())?.remindOnly, h.lines.length]).toEqual([1, true, 1])
})

test('Continue: a time that has already come waits SETTLE_MS; a window still on `stop` moves the turn to its own reset', async () => {
  const past = new Host()
  past.now = RESET + 10 * MIN
  await past.begin(stopped())
  await past.awake(MIN)
  expect(past.sent.map(s => s.at)).toEqual([RESET + 10 * MIN + SETTLE_MS])
  const h = await new Host().begin(stopped())
  h.list = [week(100, T0 + 3 * HOUR)]
  await h.awake(4 * HOUR)
  expect(h.sent.map(s => s.at)).toEqual([T0 + 3 * HOUR + RESET_SLACK_MS])
})

test('Continue: a refusal that comes after the record was dropped says nothing to the person', async () => {
  const h = new Host()
  let answer: (why: string) => void = () => undefined
  h.io.submit = () => new Promise(done => { answer = done })
  await h.begin(stopped())
  await h.awake(2 * HOUR)
  await h.store.change(agentClear)
  answer('dropped by a hook')
  await h.settle()
  expect(h.lines.filter(l => !l.startsWith('usage-limits: s: '))).toEqual([])
})

test('Continue: a file another writer left half-written keeps the record; a RESUME on its way in another session holds nothing back', async () => {
  const h = await new Host().begin(stopped())
  h.files.set('/r/sessions/s.json', '{"version": 1, "win')
  h.mem.sending = { session: 'other', seq: 1 }
  await h.arm()
  expect(h.mem.sending).toBeNull()
  await h.awake(2 * HOUR)
  expect(h.sent.length).toBe(1)
  await h.store.change(s => s)
  expect(h.files.get('/r/sessions/s.json')).toContain('"seq": 1')
})
