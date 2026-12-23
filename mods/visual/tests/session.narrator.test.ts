// [PL_SESS_P4] [SP_SESS_02_04] The narrator over the session's state: when it is called (the page open, its gap,
// the deferred check, the backoff after failures, unanswered work until a new event), what its answer does
// (a plan from events replaced by the keeper's, its notes and folder names, retellings), and what changed during
// a call it answers (events and a newer draft stay, a switch of session drops the answer).

import { expect, test } from 'claude-code/testing'
import { ACTION_MAX, FIRST_PROMPT_MAX, NARRATOR_HISTORY, NARRATOR_MAX_TOKENS, NARRATOR_MIN_MS, NOTE_MAX } from '../hooks/session/constants'
import { both, MAIN, onRequest, onSpawn, onTool, onToolResult, onTurnEnd, onTurnStart } from '../hooks/session/measure'
import { checkAsked, checkNarrator, onMainCall, setClients, turnRequest } from '../hooks/session/narrator'
import { turnStarted } from '../hooks/session/requests'
import { onPath } from '../hooks/session/focus'
import type { NarratorPort, SessionIO } from '../hooks/session/port'
import { SessionMemory } from '../hooks/session/state'
import { runOp } from '../hooks/session/tool'
import { openFolder } from '../hooks/store'
import { FakeHost, HOME, NO_PAGE, ROOT } from './fakehost'

/** A reply of the fake model: a text, a refusal, a throw, or a call held until `release`. */
type Reply = { text: string } | { failed: string } | { throws: string } | { hold: true }

/** The narrator's port over a fake host: the prompts it got, the replies it gives in order, its timers. */
class FakeNarrator implements NarratorPort {
  readonly prompts: string[] = []
  /** The `maxTokens` of each call. */
  readonly limits: number[] = []
  readonly replies: Reply[] = []
  private timers: { at: number; fn: () => void }[] = []
  private held: ((r: { text: string } | { failed: string }) => void) | null = null
  constructor(readonly host: FakeHost) {}

  async complete(prompt: string, _timeoutMs: number, maxTokens: number): Promise<{ text: string } | { failed: string }> {
    this.prompts.push(prompt)
    this.limits.push(maxTokens)
    const r = this.replies.shift()
    if (!r) throw new Error('no reply scripted')
    if ('throws' in r) throw new Error(r.throws)
    if ('hold' in r) return new Promise(resolve => (this.held = resolve))
    return r
  }

  /** Answers the call held in flight. */
  release(r: { text: string } | { failed: string }): void {
    const resolve = this.held
    this.held = null
    if (!resolve) throw new Error('no call in flight')
    resolve(r)
  }

  after(ms: number, fn: () => void): void {
    this.timers.push({ at: this.host.clock + ms, fn })
  }

  /** The input of the n-th call. */
  input(n: number): Record<string, unknown> {
    const p = this.prompts[n]!
    return JSON.parse(p.slice(p.indexOf('Input:\n') + 7)) as Record<string, unknown>
  }

  /** Moves the clock to `t`, firing the timers due by then in order. */
  advance(t: number): void {
    this.host.clock = t
    for (;;) {
      this.timers.sort((a, b) => a.at - b.at)
      const due = this.timers[0]
      if (!due || due.at > t) return
      this.timers.shift()
      due.fn()
    }
  }
}

function setup() {
  const host = new FakeHost()
  const mem = new SessionMemory()
  const prepared = new Set<string>()
  const io: SessionIO = {
    host, folder: () => openFolder(host, HOME, host.session, prepared), agents: async () => [], clients: () => mem.clients,
    root: async () => ROOT, exists: async () => true, ...NO_PAGE,
  }
  const port = new FakeNarrator(host)
  // A call ends in two steps of the chain with the reply between them: a few empty steps let it land.
  const settle = async () => {
    for (let i = 0; i < 6; i++) await mem.chain(async () => {})
  }
  const check = async () => {
    await checkNarrator(port, mem)
    await settle()
  }
  return { host, mem, io, port, settle, check }
}

const answer = (o: unknown): { text: string } => ({ text: JSON.stringify(o) })

test('the narrator runs only with the page open, keeps its gap with one deferred check, backs off after failures, and does not ask unanswered work again until a new event', async () => {
  const { host, mem, io, port, settle, check } = setup()
  const t0 = host.clock
  await runOp(io, mem, { op: 'note', text: 'Read the configuration of the build' })
  const first = mem.state.view.notes[0]!.id
  // No page: no call, no deferred check.
  await check()
  expect(port.prompts.length).toBe(0)

  // The page's first connection is a check point: the note is retold.
  port.replies.push(answer({ retold: [{ id: first, text: 'The build settings were read.' }], plan: null }))
  setClients(port, mem, 1)
  await settle()
  expect(port.prompts.length).toBe(1)
  expect(port.limits[0]).toBe(NARRATOR_MAX_TOKENS)
  expect(mem.state.view.notes[0]!.retold).toBe('The build settings were read.')

  // A note 5 s after the call: not yet — the deferred check calls at lastCallAt + NARRATOR_MIN_MS, without a new event.
  host.clock = t0 + 5_000
  await runOp(io, mem, { op: 'note', text: 'Found the cause of the failure' })
  const second = mem.state.view.notes[1]!.id
  await check()
  expect(port.prompts.length).toBe(1)

  // Three failures in a row: a refusal, a throw, an answer not of the schema. The state stays; the gaps grow 20, 40, 80 s.
  port.replies.push({ failed: 'api-error' }, { throws: 'socket hang up' }, { text: 'Sure! Here is the retelling.' })
  for (const [at, calls] of [[t0 + NARRATOR_MIN_MS, 2], [t0 + 2 * NARRATOR_MIN_MS, 3], [t0 + 4 * NARRATOR_MIN_MS, 4]] as const) {
    port.advance(at - 1)
    await settle()
    expect(port.prompts.length).toBe(calls - 1)
    port.advance(at)
    await settle()
    expect(port.prompts.length).toBe(calls)
    expect((port.input(calls - 1).notes as { id: string }[]).map(n => n.id)).toEqual([second])
  }
  expect(mem.narrator.failures).toBe(3)
  expect(mem.state.view.notes[1]!.retold).toBeNull()

  // Three main-agent calls with no plan: a plan is wanted too. The next call comes 80 s after the last one.
  for (const t of [1, 2, 3]) await mem.react(io, s => onTool(s, MAIN, 'Read', {}, t0 + 4 * NARRATOR_MIN_MS + t))
  port.replies.push(answer({ retold: [{ id: second, text: 'The cause of the failure is found.' }], plan: null }))
  port.advance(t0 + 8 * NARRATOR_MIN_MS)
  await settle()
  expect(port.prompts.length).toBe(5)
  expect(port.input(4).askPlan).toBe(true)
  expect(mem.narrator.failures).toBe(0)
  expect(mem.state.view.narration.unanswered.plan).toBe(true)

  // The plan it did not give is not asked again at the next check...
  port.advance(t0 + 9 * NARRATOR_MIN_MS)
  await check()
  expect(port.prompts.length).toBe(5)
  // ...until a new event.
  await mem.react(io, s => onSpawn(s, 'sub1', { subagentType: 'Explore', description: 'Find the failing test' }, host.clock))
  expect(mem.state.view.narration.unanswered.plan).toBe(false)
  port.replies.push(answer({ retold: [], plan: null }))
  await check()
  expect(port.prompts.length).toBe(6)
  expect(port.input(5).events).toEqual(['agent started (Explore: Find the failing test)'])
  expect(mem.state.view.narration.events).toEqual([])
})

test('a long turn without a keeper\'s plan: an event of actions every NARRATOR_ACTIVITY_CALLS calls and its check, the told events as history with their age, a launch\'s check point; bare labels and a keeper\'s plan give none (session 4sharedFlutter) [SP_SESS_05_01] [SP_SESS_02_04] [SP_SESS_DEC_44]', async () => {
  const { host, mem, io, port, settle, check } = setup()
  setClients(port, mem, 1)
  await settle()
  const t0 = host.clock
  const call = async (at: number, description: string | null) => {
    await mem.react(io, (s, m) => both(onTool(s, MAIN, 'Bash', description === null ? {} : { description }, at), onMainCall(s, m, MAIN, at)))
    await checkAsked(port, mem)
    await settle()
  }
  const texts = ['Read the ticket', 'Build the debug APK', null, 'Run unit tests', 'Build the debug APK', 'Install on the device', 'Edit A', 'Edit B', 'Edit C', 'Edit D', 'Edit E', 'Edit F', 'Edit G', 'Edit H', 'Run unit tests']
  port.replies.push(answer({ retold: [], plan: { title: 'Ticket', goal: null, stages: [{ title: 'Read' }, { title: 'Build' }, { title: 'Review' }], current: 2 } }))
  for (let i = 0; i < texts.length - 1; i++) await call(t0 + i, texts[i]!)
  expect(port.prompts.length).toBe(0)
  await call(t0 + 14, texts[14]!)
  const actions = 'actions: Edit B; Edit C; Edit D; Edit E; Edit F; Edit G; Edit H; Run unit tests'
  expect([port.prompts.length, port.input(0).events, port.input(0).history]).toEqual([1, [actions], []])
  expect([mem.state.view.narration.activityAt, mem.state.view.narration.events, mem.state.view.narration.told]).toEqual([t0 + 14, [], [{ at: t0 + 14, text: actions }]])

  // A launch three minutes later is a check point; the history carries the told events with their age, at most NARRATOR_HISTORY.
  port.advance(t0 + 14 + 3 * 60_000)
  await settle()
  const older = Array.from({ length: NARRATOR_HISTORY - 1 }, (_, i) => ({ at: t0 - 60_000 * (20 - i), text: `old ${i}` }))
  mem.state.view.narration.told = [...older, ...mem.state.view.narration.told!]
  await mem.react(io, s => onSpawn(s, 'sub1', { subagentType: 'general-purpose', description: 'Pre-commit review round 1' }, host.clock))
  port.replies.push(answer({ retold: [], plan: null }))
  await check()
  expect(port.prompts.length).toBe(2)
  expect(port.input(1).events).toEqual(['agent started (general-purpose: Pre-commit review round 1)'])
  const history = port.input(1).history as { minAgo: number; text: string }[]
  expect([history.length, history[0], history[NARRATOR_HISTORY - 1]]).toEqual([NARRATOR_HISTORY, { minAgo: 23, text: 'old 0' }, { minAgo: 3, text: actions }])
  const told = mem.state.view.narration.told!
  expect([told.length, told[0]!.text, told[NARRATOR_HISTORY - 1]!.text]).toEqual([NARRATOR_HISTORY, 'old 1', 'agent started (general-purpose: Pre-commit review round 1)'])

  // Bare labels alone: no event, the moment moves; with a keeper's plan: no event at all.
  const t1 = host.clock
  for (let i = 1; i <= 15; i++) await call(t1 + i, null)
  expect([mem.state.view.narration.events, mem.state.view.narration.activityAt, port.prompts.length]).toEqual([[], t1 + 15, 2])
  await runOp(io, mem, { op: 'plan', title: 'Ticket', stages: [{ id: 'read', title: 'Read' }] })
  for (let i = 16; i <= 31; i++) await call(t1 + i, `Step ${i}`)
  expect([mem.state.view.narration.events, mem.state.view.narration.activityAt]).toEqual([[], t1 + 15])

  // Long descriptions (ACTION_MAX each): the oldest texts leave the event, the newest stay within NOTE_MAX.
  const long = setup()
  const longTexts = Array.from({ length: 15 }, (_, i) => `Step ${String(i).padStart(2, '0')} `.padEnd(ACTION_MAX, 'x'))
  for (let i = 0; i < longTexts.length; i++) {
    await long.mem.react(long.io, (s, m) => both(onTool(s, MAIN, 'Bash', { description: longTexts[i]! }, t0 + i), onMainCall(s, m, MAIN, t0 + i)))
  }
  const event = long.mem.state.view.narration.events[0]!.text
  expect([event, event.length <= NOTE_MAX]).toEqual([`actions: ${longTexts.slice(12).join('; ')}`, true])
})

test('a command prompt gives the narrator its line with the description of the host\'s list, without the markup; other text and a later turn stay as they were (session 4sharedFlutter) [SP_SESS_05_01] [SP_SESS_02_04] [SP_SESS_DEC_47]', async () => {
  const { host, mem, io } = setup()
  const timers: (() => void)[] = []
  const clock = { host, after: (_ms: number, fn: () => void) => void timers.push(fn) }
  const about = 'Concept-driven pipeline: concept -&gt; spec -&gt; verify'
  let calls = 0
  const list = async () => {
    calls++
    return [{ name: 'survey', description: 'Survey the project' }, { name: 'dev-flow', description: ` ${about} ` }]
  }
  const markup = '<command-message>dev-flow</command-message>\n<command-name>/dev-flow</command-name>\n<command-args>do https://x\nand more</command-args>'
  const request = await turnRequest(clock, list, markup)
  expect(request).toBe(`/dev-flow do https://x\nand more — command: ${about}`)
  await mem.react(io, (s, m) => turnStarted(s, m, MAIN, 't1', markup, host.clock, request))
  await mem.react(io, (s, m) => turnStarted(s, m, MAIN, 't2', '<command-name>/survey</command-name>', host.clock, '/survey'))
  expect(mem.state.view.narration.firstPrompt).toBe(`/dev-flow do https://x and more — command: ${about}`)

  // No entry, a failed list, no answer in COMMAND_LIST_MS: the line alone; the two failures leave a debug line each.
  expect(await turnRequest(clock, async () => [], markup)).toBe('/dev-flow do https://x\nand more')
  expect(await turnRequest(clock, async () => { throw new Error('list down') }, markup)).toBe('/dev-flow do https://x\nand more')
  const waiting = turnRequest(clock, () => new Promise(() => undefined), '<command-name>/dev-flow</command-name>')
  for (const fn of timers) fn()
  expect(await waiting).toBe('/dev-flow')
  expect(host.debugs.filter(d => d.includes('command list'))).toEqual([
    'visual: session view: command list failed: list down',
    'visual: session view: no command list in 500 ms; the request goes without a description',
  ])

  // Not the markup (a plain prompt, a name with a space, no name): the text as it is, with no list call.
  calls = 0
  for (const text of ['Fix /dev-flow do', '<command-name>/dev flow</command-name>', '<command-message>x</command-message> <command-name></command-name>']) {
    expect(await turnRequest(clock, list, text)).toBe(text)
  }
  expect(calls).toBe(0)

  // Long arguments stay whole; the cut from the end takes the description.
  const args = 'a'.repeat(980)
  const long = setup()
  const longRequest = await turnRequest(clock, list, `<command-name>/dev-flow</command-name> <command-args>${args}</command-args>`)
  await long.mem.react(long.io, (s, m) => turnStarted(s, m, MAIN, 't1', 'x', long.host.clock, longRequest))
  const first = long.mem.state.view.narration.firstPrompt!
  expect([first.startsWith(`/dev-flow ${args} — com`), [...first].length, first.endsWith('…')]).toEqual([true, FIRST_PROMPT_MAX, true])
})

test('a plan from events with the narrator\'s notes and folder names; the keeper\'s first plan replaces it whole', async () => {
  const { host, mem, io, port, check } = setup()
  setClients(port, mem, 1)
  const t0 = host.clock
  await mem.react(io, (s, m) => onTurnStart(s, m, MAIN, 'turn1', t0, 'Fix the login bug in the web app'))
  for (const [t, file] of [[1, 'docs/login.md'], [2, 'src/login.ts'], [3, 'src/session.ts']] as const) {
    await mem.react(io, (s, m) => onTool(s, MAIN, 'Read', {}, t0 + t), false)
    await mem.react(io, (s, m) => onPath(s, m.maps, MAIN, 'Read', { file_path: `${ROOT}/${file}` }, true, t0 + t), false, true)
  }
  await mem.react(io, (s, m) => onTurnEnd(s, m, MAIN, 'turn1', 4_000, t0 + 4_000), true)
  expect(mem.state.view.narration.events.map(e => e.text)).toEqual(['files this turn: docs/ read 1; src/ read 2'])

  port.replies.push(answer({
    retold: [],
    plan: { title: 'Fix the login', goal: null, stages: [{ title: 'Find the cause' }, { title: 'Fix it' }, { title: 'Check it' }], current: 2 },
    notes: [{ stage: 2, text: 'The fix is in progress.' }, { stage: 9, text: 'Docs were read.' }],
    groups: [{ path: 'docs', name: 'Documentation' }, { path: 'src', name: 'Source code' }, { path: 'nowhere', name: 'Ignored' }],
  }))
  await check()
  const input = port.input(0)
  expect([input.askPlan, input.keeperSilent, input.request]).toEqual([true, true, 'Fix the login bug in the web app'])
  expect(input.groups).toEqual(['docs', 'src'])

  const v = mem.state.view
  expect(v.plan!.source).toBe('events')
  expect(v.plan!.stages.map(s => [s.id, s.status, s.attempts.length, s.by])).toEqual([
    ['e1', 'done', 0, 'narrator'], ['e2', 'running', 1, 'narrator'], ['e3', 'planned', 0, 'narrator'],
  ])
  expect([v.task!.title, v.task!.by]).toEqual(['Fix the login', 'narrator'])
  expect(v.notes.map(n => [n.by, n.stageId, n.attempt, n.text])).toEqual([
    ['narrator', 'e2', 1, 'The fix is in progress.'], ['narrator', null, null, 'Docs were read.'],
  ])
  expect(v.narration.groups).toEqual({ docs: 'Documentation', src: 'Source code' })

  // The main agent's request in e2, then the keeper's first plan: no PLAN_DROPS_RUNNING, e… gone, their metrics in "".
  const usage = { input: 10, output: 20, cacheRead: 300, cacheWrite: 40 }
  await mem.react(io, s => onRequest(s, MAIN, usage, t0 + 5_000))
  expect(mem.state.measure.stages.e2![0]!.mainUsage).toEqual(usage)
  const out = await runOp(io, mem, { op: 'plan', title: 'Login fix', stages: [{ id: 'e2', title: 'Reproduce' }, { id: 'fix', title: 'Fix' }] })
  expect(out.refused).toBe(false)
  // [C_SESS_03_01] The notes from events go with the narrator's plan; the answer says so.
  expect(out.text.split('\n')[0]).toBe('session_view: plan ok — plan rev 2: 2 stages (0 kept from the earlier plan); 2 notes from events left the page')
  expect(mem.state.view.notes).toEqual([])
  const after = mem.state
  expect(after.view.plan!.source).toBe('keeper')
  expect(after.view.plan!.stages.map(s => [s.id, s.status, s.attempts.length])).toEqual([['e2', 'planned', 0], ['fix', 'planned', 0]])
  expect(after.measure.stages.e2).toBeUndefined()
  expect(after.measure.stages['']![0]!.mainUsage).toEqual(usage)
  expect(after.view.task!.by).toBe('keeper')
})

test('an answer lands on the state as it is then: events and a newer plan draft from during the call stay, unanswered work is not recorded, and a switch of session drops the answer', async () => {
  const { host, mem, io, port, settle, check } = setup()
  setClients(port, mem, 1)
  const t0 = host.clock
  const draft = (plan: string, at: number) => mem.react(io, s => onToolResult(s, MAIN, 'ExitPlanMode', {}, { result: { plan } }, at))
  await runOp(io, mem, { op: 'note', text: 'Read the configuration of the build' })
  const note = mem.state.view.notes[0]!.id
  await draft('1. Read 2. Fix', t0)
  await mem.react(io, s => onSpawn(s, 'sub1', { subagentType: 'Explore', description: 'Find the failing test' }, t0))

  // The call is in flight with the first draft, the note and the first event.
  port.replies.push({ hold: true })
  await check()
  expect(port.prompts.length).toBe(1)
  expect([port.input(0).planDraft, port.input(0).askPlan, port.input(0).events]).toEqual([
    '1. Read 2. Fix', true, ['agent started (Explore: Find the failing test)'],
  ])
  // During the call: a newer approved draft and a new event.
  await draft('1. Read 2. Fix 3. Check', t0 + 1_000)
  await mem.react(io, s => onSpawn(s, 'sub2', { subagentType: 'Plan', description: 'Plan the fix' }, t0 + 1_000))

  // The answer gives a plan and leaves the note without a retelling.
  port.release(answer({ retold: [], plan: { title: 'Fix the build', goal: null, stages: [{ title: 'Read' }, { title: 'Fix' }], current: 1 } }))
  await settle()
  const v = mem.state.view
  expect(v.plan!.source).toBe('planmode')
  expect(v.planDraft!.text).toBe('1. Read 2. Fix 3. Check')
  expect(v.narration.events.map(e => e.text)).toEqual(['agent started (Plan: Plan the fix)'])
  expect(v.narration.unanswered).toEqual({ plan: false, notes: [], groups: [] })
  expect(mem.narrator.inFlight).toBe(false)

  // The deferred check after NARRATOR_MIN_MS sends the newer draft and the note again.
  port.replies.push({ hold: true })
  port.advance(t0 + NARRATOR_MIN_MS)
  await settle()
  expect(port.prompts.length).toBe(2)
  expect([port.input(1).planDraft, (port.input(1).notes as { id: string }[]).map(n => n.id)]).toEqual(['1. Read 2. Fix 3. Check', [note]])
  // A still newer draft during this call, and an answer without a plan: the plan stays wanted, not unanswered.
  await draft('1. Read 2. Fix 3. Check 4. Ship', t0 + NARRATOR_MIN_MS + 1_000)
  port.release(answer({ retold: [], plan: null }))
  await settle()
  expect([mem.state.view.narration.unanswered.plan, mem.state.view.planDraft!.text]).toEqual([false, '1. Read 2. Fix 3. Check 4. Ship'])
  expect(mem.state.view.narration.unanswered.notes).toEqual([note])

  // The next deferred check sends it; a switch of session while that call is in flight drops the answer.
  port.replies.push({ hold: true })
  port.advance(t0 + 2 * NARRATOR_MIN_MS)
  await settle()
  expect(port.prompts.length).toBe(3)
  expect([port.input(2).planDraft, port.input(2).notes]).toEqual(['1. Read 2. Fix 3. Check 4. Ship', []])
  host.session = 'sess2'
  await mem.loadFrom(io)
  port.release(answer({ retold: [{ id: note, text: 'The build settings were read.' }], plan: { title: 'Other', goal: null, stages: [{ title: 'One' }], current: null } }))
  await settle()
  expect([mem.state.view.plan, mem.state.view.notes.length, mem.narrator.inFlight]).toEqual([null, 0, false])
})
