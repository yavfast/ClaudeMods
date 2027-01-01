// [PL_MAIL_P6] [SP_MAIL_05_01] Role and Hooks: what the mod does at each event of the host.

import { expect, test } from 'claude-code/testing'
import {
  checkFailed, type EventIO, hostIdles, idleWork, lightVerdict, newEventState, promptComes, received, sessionStarts, SWEEP_AFTER_MS, toolResulted, toolRuns, triageChecked,
  turnBegins, turnEnds,
} from '../hooks/events'
import type { Mail } from '../hooks/memory'
import { NOTICE_HEAD } from '../hooks/notices'
import { result } from '../hooks/result'
import { ALLOW_OWN, answered, exeOf, hasNamedValues, inboundOf, isOwnSend, isPerson, mainVerdict, roleOf } from '../hooks/role'
import { send } from '../hooks/send'
import { DENY_FAILED, DENY_SHELL, DESC_MAX, DROP_BRIEF, DROP_HELD, DROP_NOTICE, newsPing, TOOL, TOOL_SPEC } from '../hooks/texts'
import { inputOf } from '../hooks/tool'
import { claimRun, take } from '../hooks/triage'
import { A, B, idsOf, runOf, World } from './world'

/** The events' own ports: the prompts the mod sent, and the deferred actions, run by the test. */
class Host implements EventIO {
  prompts: string[] = []
  planned: { ms: number; run: () => Promise<void> }[] = []
  free = true
  enters = true
  rows = false
  submit = async (text: string): Promise<boolean> => {
    this.prompts.push(text)
    return this.enters
  }
  after = (ms: number, run: () => Promise<void>): void => void this.planned.push({ ms, run })
  idle = async (): Promise<boolean> => this.free
  resumed = async (): Promise<boolean> => this.rows
  skills = async (): Promise<string[]> => ['/home/u/.claude/skills']
  /** Runs the deferred actions planned with no delay. */
  async runNow(): Promise<void> {
    const now = this.planned.filter(p => p.ms === 0)
    this.planned = this.planned.filter(p => p.ms !== 0)
    for (const p of now) await p.run()
  }
}

const envelope = (body: string): string => `<cross-session-message from="uds:/run/cc/sB.sock" from-name="b" from-mode="prompting">\n${body}\n</cross-session-message>`

/** A asked B; the request waits in B's mailbox as `new`, with a launch recorded. */
async function asked(w: World): Promise<{ a: Mail; letter: string; run: string }> {
  w.session('sA', A, 'a-main')
  const a = w.mail(A, 'sA')
  const sent = await send(a, { to: B, subject: 'Add a flag', text: 'Please add --dry-run', replyTo: null, needsReply: null })
  return { a, letter: idsOf(sent.text).letter, run: runOf(sent.text) }
}

/** A asked B, B's triage made a todo of it and is gone: B's mailbox has a pending `todo` news. */
async function todoIn(w: World): Promise<{ a: Mail; letter: string }> {
  const { a, letter, run } = await asked(w)
  w.session('tB', B)
  const t = w.mail(B, 'tB', 'triage')
  await claimRun(t, run, false, 7)
  await take(t)
  await result(t, { request: null, outcome: 'todo', text: 'Will do', todoRef: 'TD_1' })
  w.close('tB')
  return { a, letter }
}

/** A asked B, B's triage took it, and B's main session `sB` replied live to `sA`: the live text in the host's envelope. */
async function replied(w: World): Promise<{ a: Mail; id: string; text: string }> {
  const { a, letter, run } = await asked(w)
  w.session('tB', B)
  const t = w.mail(B, 'tB', 'triage')
  await claimRun(t, run, false, 7)
  await take(t)
  w.session('sB', B, 'b-main')
  const reply = await send(w.mail(B, 'sB'), { to: null, subject: null, text: 'In src/parser.ts', replyTo: letter, needsReply: null })
  return { a, id: idsOf(reply.text).letter, text: envelope(w.sends.at(-1)?.text ?? '') }
}

test('Role: any launch value makes a triage session; the small verdicts', () => {
  expect([roleOf(''), roleOf(null), roleOf(undefined), roleOf('abc'), roleOf('a1b2c3d4e5f6')]).toEqual(['main', 'main', 'main', 'triage', 'triage'])
  expect(mainVerdict(TOOL, { decision: 'ask' })).toEqual({ decision: 'allow', reason: ALLOW_OWN })
  expect(mainVerdict(TOOL, { decision: 'ask', reason: 'the mode asks' }).decision).toBe('allow')
  for (const behind of ['rule', 'setting', 'hook', 'plugin', 'ceiling']) expect(mainVerdict(TOOL, { decision: 'ask', [behind]: 'x' }).decision).toBe('ask')
  expect(mainVerdict(TOOL, { decision: 'deny' }).decision).toBe('deny')
  expect(mainVerdict('Bash', { decision: 'ask' }).decision).toBe('ask')
  expect([isPerson('composer'), isPerson('bridge'), isPerson('sdk'), isPerson('peer'), isPerson('plugin')]).toEqual([true, true, true, false, false])
  expect(answered({ reason: 'answer', isAborted: false, answer: 'ok' })).toBe(true)
  expect([answered({ reason: 'answer', isAborted: false, answer: ' ' }), answered({ reason: 'error', answer: 'x' }), answered({ reason: 'answer', isAborted: true, answer: 'x' })]).toEqual([false, false, false])
})

test('The mod\'s own send passes its hooks, as written and as named-values left it', () => {
  const mem = { sending: 'head\na \u203B\u203Bname b' }
  expect(isOwnSend(mem, 'SendMessage', { to: 'x', message: 'head\na \u203B\u203Bname b' })).toBe(true)
  expect(isOwnSend(mem, 'SendMessage', { to: 'x', message: 'head\na \u203Bname b' })).toBe(true)
  expect(isOwnSend(mem, 'SendMessage', { to: 'x', message: 'another text' })).toBe(false)
  expect(isOwnSend(mem, 'Bash', { command: mem.sending })).toBe(false)
  expect(isOwnSend({ sending: null }, 'SendMessage', { message: 'x' })).toBe(false)
  const w = new World()
  const m = w.mail(B, 'tB', 'triage')
  m.mem.sending = 'x'
  expect(lightVerdict(m.mem, { tool: 'SendMessage', input: { message: 'x' } }, { decision: 'ask' })).toEqual({ decision: 'ask' })
})

test('The tool as registered: its full name, a description within DESC_MAX that names the skill, every limit in the schema', () => {
  expect(`mcp__agent-mail__${TOOL_SPEC.name}`).toBe(TOOL)
  expect(TOOL_SPEC.description.length <= DESC_MAX).toBe(true)
  expect(TOOL_SPEC.description).toContain('agent-mail:letters')
  const p = TOOL_SPEC.inputSchema.properties
  expect([p.to.maxLength, p.subject.maxLength, p.text.maxLength, p.todoRef.maxLength, p.replyTo.maxLength, p.request.maxLength, p.thread.maxLength, p.letter.maxLength])
    .toEqual([1024, 200, 16000, 300, 12, 12, 12, 12])
  expect(Object.keys(p).sort()).toEqual(['letter', 'needsReply', 'op', 'outcome', 'replyTo', 'request', 'subject', 'text', 'thread', 'to', 'todoRef'])
})

test('The start of a main session: it records itself, launches a triage for what waits and reports once', async () => {
  const w = new World()
  await todoIn(w)
  await asked(w)
  const before = w.commands.length
  w.session('sB', B, 'b-main')
  const b = w.mail(B, 'sB')
  const io = new Host()
  const st = newEventState()
  await sessionStarts(b, io, st, '')
  expect(Object.keys((await w.box(B)).sessions)).toEqual(['sB'])
  expect(st.session).toBe('sB')
  // the launch of the send moment is within its grace: the start launches no second one
  expect(w.commands.length).toBe(before)
  expect(w.logs.some(l => l.startsWith('agent-mail: mail of this project — 1 open todo from letters (1 new)'))).toBe(true)
  expect(io.planned.map(p => p.ms)).toEqual([SWEEP_AFTER_MS])
  const lines = w.logs.length
  await sessionStarts(b, io, st, '')
  expect(w.logs.length).toBe(lines)
})

test('The start of a main session launches a triage for a request whose launch died', async () => {
  const w = new World()
  const { run } = await asked(w)
  // the launch of the send moment never claimed its record and is past its grace
  w.disk.t += 10 * 60_000
  w.session('sB', B)
  const b = w.mail(B, 'sB')
  const before = w.commands.length
  await sessionStarts(b, new Host(), newEventState(), '')
  expect(w.commands.length).toBe(before + 1)
  expect((await w.run(B, run)).state).toBe('failed')
  expect(w.logs.some(l => l.includes('triage'))).toBe(true)
})

test('A session of a project that refuses letters only records itself: no launch, no report', async () => {
  const w = new World()
  await todoIn(w)
  await asked(w)
  w.disk.t += 10 * 60_000
  w.session('sB', B)
  w.inbound.set('sB', 'refuse')
  const b = w.mail(B, 'sB')
  const before = w.commands.length
  const logs = w.logs.length
  const io = new Host()
  await sessionStarts(b, io, newEventState(), '')
  expect(b.mem.refuses).toBe(true)
  expect(Object.keys((await w.box(B)).sessions)).toEqual(['sB'])
  expect([w.commands.length, w.logs.length]).toEqual([before, logs])
  // and its turn end does no more than the housekeeping
  await turnEnds(b, io, newEventState(), { reason: 'answer', isAborted: false, answer: 'ok' })
  expect(io.planned.filter(p => p.ms === 0)).toEqual([])
})

test('The start of a triage session claims its launch; a foreign launch value has no work and its prompt is dropped', async () => {
  const w = new World()
  const { run } = await asked(w)
  w.session('tB', B)
  const t = w.mail(B, 'tB', 'triage')
  const st = newEventState()
  await sessionStarts(t, new Host(), st, run)
  expect(t.mem.run).toBe(run)
  expect([(await w.run(B, run)).state, (await w.run(B, run)).pid, (await w.run(B, run)).session]).toEqual(['working', w.rows.find(r => r.session === 'tB')?.pid ?? 0, 'tB'])
  expect(await promptComes(t, st, { text: 'brief', origin: 'sdk', starts: true })).toEqual({ kind: 'pass' })

  w.session('tX', B)
  const x = w.mail(B, 'tX', 'triage')
  await sessionStarts(x, new Host(), newEventState(), 'not-an-id')
  expect(x.mem.run).toBe(null)
  expect(await promptComes(x, newEventState(), { text: 'brief', origin: 'sdk', starts: true })).toEqual({ kind: 'drop', reason: DROP_BRIEF })
  // nothing of the mailbox changed for it
  expect((await w.box(B)).triageRun).toBe(run)
})

test('A triage session in a project that refuses letters marks the mailbox and drops its prompt', async () => {
  const w = new World()
  const { run } = await asked(w)
  w.session('tB', B)
  w.inbound.set('tB', 'refuse')
  const t = w.mail(B, 'tB', 'triage')
  const st = newEventState()
  await sessionStarts(t, new Host(), st, run)
  expect(t.mem.run).toBe(null)
  expect([(await w.box(B)).triageRun, (await w.box(B)).refusesBy]).toEqual([null, 'tB'])
  expect((await w.requests(B)).map(r => r.state)).toEqual(['new'])
  expect((await promptComes(t, st, { text: 'brief', origin: 'sdk', starts: true })).kind).toBe('drop')
})

test('The end of a triage session\'s turn ends its launch', async () => {
  const w = new World()
  const { run } = await asked(w)
  w.session('tB', B)
  const t = w.mail(B, 'tB', 'triage')
  const st = newEventState()
  const io = new Host()
  await sessionStarts(t, io, st, run)
  await take(t)
  await result(t, { request: null, outcome: 'noted', text: null, todoRef: null })
  await turnEnds(t, io, st, { reason: 'answer', isAborted: false, answer: 'done' })
  expect([(await w.run(B, run)).state, (await w.box(B)).triageRun, t.mem.run]).toEqual(['done', null, null])
  expect(io.planned).toEqual([])
})

test('A rights check that cannot run refuses a triage session and lets a main session go on', async () => {
  const w = new World()
  const t = w.mail(B, 'tB', 'triage')
  expect(checkFailed(t.mem)?.reason).toBe(DENY_FAILED)
  expect(checkFailed(w.mail(B, 'sB').mem)).toBe(null)
  expect(lightVerdict(t.mem, { tool: 'Bash', input: { command: 'rm -rf x' } }, { decision: 'allow' })).toBe(null)
  expect((await triageChecked(t, new Host(), { tool: 'Bash', input: { command: 'rm -rf x' } }, { decision: 'ask' })).reason).toBe(DENY_SHELL)
  expect((await triageChecked(t, new Host(), { tool: 'Read', input: { file_path: '/home/u/.claude/skills/x/SKILL.md' } }, { decision: 'ask' })).decision).toBe('ask')
  w.folders.add('/home/u/.claude/skills/x')
  expect((await triageChecked(t, new Host(), { tool: 'Read', input: { file_path: '/home/u/.claude/skills/x/SKILL.md' } }, { decision: 'ask' })).decision).toBe('allow')
  expect(lightVerdict(w.mail(B, 'sB').mem, { tool: TOOL, input: { op: 'book' } }, { decision: 'ask' })?.decision).toBe('allow')
})

test('A live letter to an idle session goes to the model as the mod\'s own prompt', async () => {
  const w = new World()
  const { a, id, text } = await replied(w)
  const io = new Host()
  const st = newEventState()
  expect(await received(a, io, st, text)).toBe('agent-mail: a mail letter')
  expect(io.prompts).toEqual([])
  await io.runNow()
  expect(io.prompts.length).toBe(1)
  expect(io.prompts[0]?.startsWith('[agent-mail] A letter from an agent of another project.')).toBe(true)
  expect((await w.letter(A, id)).state).toBe('read')
  expect(a.mem.deliver).toEqual([])
  // an ordinary message of the host passes
  expect(await received(a, io, st, envelope('hello'))).toBe(null)
})

test('A prompt the host dropped leaves the letter in the queue; a busy session waits for a result', async () => {
  const w = new World()
  const { a, id, text } = await replied(w)
  const io = new Host()
  const st = newEventState()
  io.enters = false
  await received(a, io, st, text)
  await io.runNow()
  expect([(await w.letter(A, id)).state, (await w.letter(A, id)).tries, a.mem.deliver.length]).toEqual(['taken', 1, 1])
  // the host says a turn runs: nothing is sent
  io.free = false
  io.enters = true
  await idleWork(a, io)
  expect(io.prompts.length).toBe(1)
  // a subagent's result carries no letter, the main agent's does
  turnBegins(a)
  expect(await toolResulted(a, { tool: 'Read', input: {}, subagent: true, denied: false })).toBe(null)
  // nor does the answer of a call that was refused
  expect(await toolResulted(a, { tool: 'Read', input: {}, subagent: false, denied: true })).toBe(null)
  expect(a.mem.deliver.length).toBe(1)
  const context = await toolResulted(a, { tool: 'Read', input: {}, subagent: false, denied: false })
  expect(context?.includes('In src/parser.ts')).toBe(true)
  expect((await w.letter(A, id)).state).toBe('read')
  expect(await toolResulted(a, { tool: 'Read', input: {}, subagent: false, denied: false })).toBe(null)
})

test('A letter that came during a turn goes with nothing planned; the end of the turn sends what is left', async () => {
  const w = new World()
  const { a, id, text } = await replied(w)
  const io = new Host()
  const st = newEventState()
  turnBegins(a)
  await received(a, io, st, text)
  expect(io.planned).toEqual([])
  await turnEnds(a, io, st, { reason: 'answer', isAborted: false, answer: 'ok' })
  expect(a.mem.turn.running).toBe(false)
  await io.runNow()
  expect(io.prompts.length).toBe(1)
  expect((await w.letter(A, id)).state).toBe('read')
})

test('The person\'s prompt carries the letters of the queue and the news; a dropped prompt returns both', async () => {
  const w = new World()
  await todoIn(w)
  w.session('sB', B, 'b-main')
  const b = w.mail(B, 'sB')
  const st = newEventState()
  const io = new Host()
  expect(await promptComes(b, st, { text: 'hi', origin: 'composer', starts: false })).toEqual({ kind: 'pass' })
  expect(await promptComes(b, st, { text: 'hi', origin: 'plugin', starts: true })).toEqual({ kind: 'pass' })
  const plan = await promptComes(b, st, { text: 'hi', origin: 'composer', starts: true })
  if (plan.kind !== 'context') throw new Error(plan.kind)
  expect(plan.context.length).toBe(1)
  expect(plan.context[0]?.startsWith('[agent-mail] Mail news of this project:')).toBe(true)
  expect((await w.news(B)).items.map(n => n.state)).toEqual(['carried'])
  await plan.settle(false)
  expect((await w.news(B)).items.map(n => n.state)).toEqual(['pending'])
  const again = await promptComes(b, st, { text: 'hi', origin: 'sdk', starts: true })
  if (again.kind !== 'context') throw new Error(again.kind)
  await again.settle(true)
  turnBegins(b)
  await turnEnds(b, io, st, { reason: 'answer', isAborted: false, answer: 'There is a todo.' })
  expect((await w.news(B)).items.map(n => n.state)).toEqual(['told'])
  // nothing is left: the deferred check sends no prompt
  await io.runNow()
  expect(io.prompts).toEqual([])
})

test('A news ping to a free session starts one news turn; a turn with no answer returns the news', async () => {
  const w = new World()
  await todoIn(w)
  w.session('sB', B, 'b-main')
  const b = w.mail(B, 'sB')
  const st = newEventState()
  const io = new Host()
  const news = (await w.news(B)).items[0]
  expect(await received(b, io, st, envelope(newsPing(news?.id ?? '')))).toBe('agent-mail: mail news')
  await received(b, io, st, envelope(newsPing(news?.id ?? '')))
  expect(io.planned.length).toBe(1)
  await io.runNow()
  expect(io.prompts.length).toBe(1)
  expect(io.prompts[0]).toContain('Add a flag')
  turnBegins(b)
  await turnEnds(b, io, st, { reason: 'error', answer: '' })
  expect((await w.news(B)).items.map(n => n.state)).toEqual(['pending'])
  // one news turn between two prompts of the person
  await io.runNow()
  expect(io.prompts.length).toBe(1)
})

test('A host notice about a mail letter is dropped; another notice and another origin pass', async () => {
  const w = new World()
  const { a, letter, run } = await asked(w)
  w.session('tB', B)
  const t = w.mail(B, 'tB', 'triage')
  await claimRun(t, run, false, 7)
  await take(t)
  w.session('sB', B, 'b-main')
  const b = w.mail(B, 'sB')
  const reply = await send(b, { to: null, subject: null, text: 'In src/parser.ts', replyTo: letter, needsReply: null })
  const st = newEventState()
  const held = `${NOTICE_HEAD} Your message to another session was held by that session (recipient: uds:/run/cc/sA.sock; msg_id: m1). NOT delivered.`
  expect(await promptComes(b, st, { text: held, origin: 'unclassified', starts: true })).toEqual({ kind: 'drop', reason: DROP_NOTICE })
  // [SP_MAIL_02_08] the letter the host released after its hold: its prompt carries the frame's service part, and entering makes it read
  const text = envelope(w.sends.at(-1)?.text ?? '')
  const stA = newEventState()
  const plan = await promptComes(a, stA, { text, origin: 'peer', starts: true })
  if (plan.kind !== 'context') throw new Error(plan.kind)
  expect(plan.context[0]).toContain(TOOL)
  await plan.settle(true)
  expect((await w.letter(A, idsOf(reply.text).letter)).state).toBe('read')
  expect(await promptComes(a, stA, { text, origin: 'peer', starts: true })).toEqual({ kind: 'drop', reason: DROP_HELD })
  expect(await promptComes(b, st, { text: `${NOTICE_HEAD} something new`, origin: 'unclassified', starts: true })).toEqual({ kind: 'pass' })
  expect(await promptComes(b, st, { text: `${NOTICE_HEAD} Your message`, origin: 'composer', starts: false })).toEqual({ kind: 'pass' })
})

test('After a module reload the session takes back the letters it took and the news it carries, and reports nothing', async () => {
  const w = new World()
  const { a, id, text } = await replied(w)
  const st = newEventState()
  await received(a, new Host(), st, text)
  // a new load of the module: the memory is empty, the conversation has rows
  const fresh = w.mail(A, 'sA')
  const io = new Host()
  io.rows = true
  const logs = w.logs.length
  await sessionStarts(fresh, io, newEventState(), '')
  expect(fresh.mem.deliver.map(r => r.letter)).toEqual([id])
  expect(w.logs.length).toBe(logs)
  await io.runNow()
  expect(io.prompts.length).toBe(1)
  expect((await w.letter(A, id)).state).toBe('read')

  // a mailbox with something to report and news the session carries
  const w2 = new World()
  await todoIn(w2)
  w2.session('sB', B, 'b-main')
  const b = w2.mail(B, 'sB')
  const plan = await promptComes(b, newEventState(), { text: 'hi', origin: 'composer', starts: true })
  if (plan.kind !== 'context') throw new Error(plan.kind)
  await plan.settle(true)
  const carried = (await w2.news(B)).items.map(n => n.id)
  const again = w2.mail(B, 'sB')
  const io2 = new Host()
  io2.rows = true
  const logs2 = w2.logs.length
  await sessionStarts(again, io2, newEventState(), '')
  expect(again.mem.carrying).toEqual(carried)
  expect([again.mem.reported, w2.logs.length]).toEqual([true, logs2])
  // the turn that carried them ends with an answer in the new load: they are told
  turnBegins(again)
  await turnEnds(again, io2, newEventState(), { reason: 'answer', isAborted: false, answer: 'ok' })
  expect((await w2.news(B)).items.map(n => n.state)).toEqual(['told'])
})

test('At the end of a turn the host is still busy: a letter of the queue goes when it says idle', async () => {
  const w = new World()
  const { a, id, text } = await replied(w)
  const io = new Host()
  const st = newEventState()
  turnBegins(a)
  await received(a, io, st, text)
  io.free = false
  await turnEnds(a, io, st, { reason: 'answer', isAborted: false, answer: 'ok' })
  await io.runNow()
  expect([io.prompts.length, (await w.letter(A, id)).state, a.mem.deliver.length]).toEqual([0, 'taken', 1])
  // `session.state` idle
  io.free = true
  hostIdles(a, io, st, 'busy')
  hostIdles(a, io, newEventState(), 'idle')
  expect(io.planned.filter(p => p.ms === 0)).toEqual([])
  hostIdles(a, io, st, 'idle')
  hostIdles(a, io, st, 'idle')
  expect(io.planned.filter(p => p.ms === 0).length).toBe(1)
  await io.runNow()
  expect([io.prompts.length, (await w.letter(A, id)).state]).toEqual([1, 'read'])
  // a later burst plans again; a triage session plans nothing
  hostIdles(a, io, st, 'idle')
  expect(io.planned.filter(p => p.ms === 0).length).toBe(1)
  const none = new Host()
  hostIdles(w.mail(B, 'tB', 'triage'), none, { session: 'tB', idlePlanned: false }, 'idle')
  expect(none.planned).toEqual([])
})

test('A deferred check that could not be planned does not block the next one', async () => {
  const w = new World()
  w.session('sA', A)
  const a = w.mail(A, 'sA')
  const io = new Host()
  const st = { session: 'sA', idlePlanned: false }
  const after = io.after
  io.after = () => {
    throw new Error('no clock')
  }
  hostIdles(a, io, st, 'idle')
  expect(st.idlePlanned).toBe(false)
  io.after = after
  hostIdles(a, io, st, 'idle')
  expect(io.planned.length).toBe(1)
})

test('The person\'s prompt carries a letter of the queue; a dropped prompt returns it', async () => {
  const w = new World()
  const { a, id, text } = await replied(w)
  const io = new Host()
  const st = newEventState()
  io.free = false
  await received(a, io, st, text)
  await io.runNow()
  expect(io.prompts).toEqual([])
  const plan = await promptComes(a, st, { text: 'hi', origin: 'composer', starts: true })
  if (plan.kind !== 'context') throw new Error(plan.kind)
  expect(plan.context[0]).toContain('In src/parser.ts')
  expect(a.mem.deliver).toEqual([])
  await plan.settle(false)
  expect([(await w.letter(A, id)).state, (await w.letter(A, id)).tries, a.mem.deliver.length]).toEqual(['taken', 1, 1])
  const again = await promptComes(a, st, { text: 'hi', origin: 'composer', starts: true })
  if (again.kind !== 'context') throw new Error(again.kind)
  await again.settle(true)
  expect([(await w.letter(A, id)).state, a.mem.deliver.length]).toEqual(['read', 0])
  expect(w.logs.some(l => l.includes('the agent read a letter'))).toBe(true)
})

test('The end of a main session\'s turn cleans the mailbox and launches a triage for what waits', async () => {
  const w = new World()
  const { run } = await asked(w)
  w.disk.t += 10 * 60_000
  w.session('sB', B, 'b-main')
  const b = w.mail(B, 'sB')
  const before = w.commands.length
  turnBegins(b)
  await turnEnds(b, new Host(), newEventState(), { reason: 'answer', isAborted: false, answer: 'ok' })
  expect(Object.keys((await w.box(B)).sessions)).toEqual(['sB'])
  expect((await w.run(B, run)).state).toBe('failed')
  expect(w.commands.length).toBe(before + 1)
})

test('What the binding reads of the host: the inbound setting, the plugin list, the host executable', () => {
  expect([inboundOf('accept'), inboundOf('hold'), inboundOf('refuse')]).toEqual(['accept', 'hold', 'refuse'])
  expect([inboundOf(undefined), inboundOf(null), inboundOf('')]).toEqual(['accept', 'accept', 'accept'])
  expect([inboundOf('later'), inboundOf(1)]).toEqual([null, null])
  expect([hasNamedValues([{ name: 'named-values' }]), hasNamedValues([{ name: 'visual' }]), hasNamedValues([]), hasNamedValues(undefined), hasNamedValues('x')]).toEqual([true, false, false, true, true])
  expect(exeOf(0, '/opt/claude/bin/claude\n')).toBe('/opt/claude/bin/claude')
  expect([exeOf(1, '/opt/claude'), exeOf(0, 'claude'), exeOf(0, '/opt/claude (deleted)\n'), exeOf(0, '')]).toEqual([null, null, null, null])
})

test('A session whose id changed with no start drops the old queue and records itself', async () => {
  const w = new World()
  const { id, text } = await replied(w)
  const st = newEventState()
  const io = new Host()
  const old = w.mail(A, 'sA')
  await sessionStarts(old, io, st, '')
  await received(old, io, st, text)
  expect(old.mem.deliver.length).toBe(1)
  // `/clear`: the same process and memory, another session id
  w.close('sA')
  w.session('sA2', A, 'a-main')
  const next = { ...w.mail(A, 'sA2'), mem: old.mem, locks: old.locks }
  const answer = await toolRuns(next, st, { tool: TOOL, tool_use_id: 'tu1', op: 'book' }, false)
  expect(answer.ok).toBe(true)
  expect([st.session, next.mem.deliver.length]).toEqual(['sA2', 0])
  expect(Object.keys((await w.box(A)).sessions).includes('sA2')).toBe(true)
  // the letter the old session took waits as news
  expect((await w.letter(A, id)).state).toBe('waiting')
})

test('The tool: the input is the tool\'s fields of the event, and a subagent is refused', async () => {
  const w = new World()
  w.session('sA', A)
  const a = w.mail(A, 'sA')
  expect({ ...inputOf({ tool: TOOL, tool_use_id: 'tu1', agentId: 'a1', op: 'book', thread: 'x', other: 1 }) }).toEqual({ op: 'book', thread: 'x' })
  const st = newEventState()
  const refused = await toolRuns(a, st, { tool: TOOL, op: 'book', agentId: 'a1' }, true)
  expect(refused.ok ? '' : refused.code).toBe('MAIL_MAIN_ONLY')
  const bad = await toolRuns(a, st, { tool: TOOL, op: 'book', subject: 'x' }, false)
  expect(bad.ok ? '' : bad.code).toBe('BAD_INPUT')
})
