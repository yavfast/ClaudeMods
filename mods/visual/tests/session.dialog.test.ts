// [PL_SESS_P10] The choice dialog on the page: the race of the host's dialog and the page's answer in the module's
// memory — the page first, the chat first (also while the hook's continuation has not run yet), no race, a failed
// call, a page's claim whose write failed — and the load of the module with a dialog still open: the rows of
// [SP_SESS_05_06] (02_19, 02_22) and of [SP_SESS_05_01] (02_06) with a fake host dialog (`next(e)`).
// Keep-Test: complex — the race decides by which side came first across the session's chain, and a claim stands
// only once its request is written; the host's own dialog is real only in a live run (L5).

import { expect, test } from 'claude-code/testing'
import { askDialog, pageNote } from '../hooks/session/dialog'
import { sessionEvent } from '../hooks/session/events'
import { MAIN } from '../hooks/session/measure'
import type { DeliveryPort, PageStatus, SessionIO } from '../hooks/session/port'
import { turnStarted } from '../hooks/session/requests'
import { SessionMemory } from '../hooks/session/state'
import { runOp } from '../hooks/session/tool'
import type { PageRequest } from '../hooks/session/types'
import { openFolder } from '../hooks/store'
import { FakeHost, HOME, ROOT, settle } from './fakehost'

type Json = Record<string, any>

/** The host's dialog, answered when the test says so. */
function hostDialog() {
  let answer: (v: unknown) => void = () => {}
  let fail: (e: unknown) => void = () => {}
  const p = new Promise<unknown>((res, rej) => {
    answer = res
    fail = rej
  })
  return { p, answer, fail, calls: 0 }
}

const QUESTIONS = [
  { question: 'Which store?', header: 'Store', options: [{ label: 'Files', description: 'one JSON per record' }, { label: 'SQLite', description: '' }], multiSelect: false },
  { question: 'Which checks?', header: 'Checks', options: [{ label: 'Types', description: 'tsc' }, { label: 'Tests', description: 'unit' }], multiSelect: true },
]

/** The part over a fake host, with a page server whose status the test sets, as register.tsx binds it. */
function setup(host: FakeHost = new FakeHost()) {
  const sess = new SessionMemory()
  const prepared = new Set<string>()
  const page = { status: 'running' as PageStatus }
  const sio: SessionIO = {
    host, folder: () => openFolder(host, HOME, host.session, prepared), agents: async () => [], clients: () => sess.clients,
    root: async () => ROOT, exists: async path => host.files.has(path), mtime: async path => (host.files.has(path) ? 1 : null),
    page: () => ({ status: page.status, dir: sess.dir, address: null }), redraw: () => undefined,
    // A timer of 0 ms fires after the current work (the open step's deadline when no budget is left); longer ones never.
    after: (ms, fn) => {
      if (ms === 0) void Promise.resolve().then(fn)
    },
  }
  const submits: string[] = []
  const deliver: DeliveryPort = { host, submit: async text => (submits.push(text), {}), after: () => undefined }
  sess.deliver = deliver
  const drain = async () => {
    await settle(60)
    for (let i = 0; i < 4; i++) await sess.chain(async () => {})
    await settle(20)
  }
  const request = async (e: Json) => {
    await sessionEvent(sio, sess, { type: 'sess.request', id: 'session', cid: `c${Math.random().toString(16).slice(2, 10)}`, ...e })
    await drain()
  }
  const level = async (l: string) => {
    await sessionEvent(sio, sess, { type: 'sess.level', id: 'session', level: l })
    await drain()
  }
  /** One `AskUserQuestion` (the main agent's, or a subagent's): the hook's answer and the host's dialog behind it. */
  const ask = (id: string, opts: { agentId?: string; remainingMs?: number } = {}) => {
    const h = hostDialog()
    const guard = { remainingMs: () => opts.remainingMs ?? 10_000, aborted: () => false }
    const out = askDialog(sio, sess, { toolUseId: id, agentId: opts.agentId, questions: QUESTIONS }, () => {
      h.calls += 1
      return h.p
    }, guard) as Promise<Json>
    return { h, out }
  }
  const reqs = (): PageRequest[] => sess.state.requests.requests
  const last = (): PageRequest => reqs()[reqs().length - 1]!
  const dialog = (id: string) => sess.state.view.dialogs.find(d => d.id === id)!
  return { host, sess, sio, page, submits, drain, request, level, ask, reqs, last, dialog }
}

const CHAT_ANSWER = { result: { questions: QUESTIONS, answers: { 'Which store?': 'Files', 'Which checks?': 'Types' } } }

test('the dialog races the page against the chat: the first side wins, a page\'s answer carries its note, a late one is refused [SP_SESS_02_19] [SP_SESS_02_22] [SP_SESS_04_05] [SP_SESS_05_06]', async () => {
  const t = setup()
  const { sess } = t
  await runOp(t.sio, sess, { op: 'note', text: 'start' })
  await t.drain()

  // The page first (L5): the dialog opens answerable, the activity is the person's; the page's answer is the call's
  // result with the answers by question and PAGE_NOTE; the dialog ends `page`, the request `dialog`, nothing delivered.
  const one = t.ask('tu1')
  await t.drain()
  const d1 = t.dialog('d2')
  expect([d1.status, d1.answerable, d1.toolUseId, one.h.calls, sess.state.measure.activity.at(-1)?.kind]).toEqual(['open', true, 'tu1', 1, 'person'])
  await t.request({ kind: 'dialog', target: { kind: 'dialog', id: 'd2', rev: d1.rev }, answers: [{ options: [1] }, { options: [1, 0] }] })
  const won = await one.out
  expect(won).toEqual({
    result: {
      questions: QUESTIONS,
      answers: { 'Which store?': 'SQLite', 'Which checks?': 'Tests, Types' },
      annotations: { 'Which store?': { notes: pageNote('choice') }, 'Which checks?': { notes: pageNote('choice') } },
    },
  })
  expect([t.dialog('d2').status, t.last().state, t.last().fixed.answers, t.submits.length]).toEqual(['page', 'dialog', { 'Which store?': 'SQLite', 'Which checks?': 'Tests, Types' }, 0])
  // The host's dialog answers later: it changes nothing; a second tab's answer is STALE «closed».
  one.h.answer(CHAT_ANSWER)
  await t.drain()
  expect(t.dialog('d2').status).toBe('page')
  await t.request({ kind: 'dialog', target: { kind: 'dialog', id: 'd2', rev: d1.rev }, answers: [{ options: [0] }, { options: [0] }] })
  expect(t.last().reason).toBe('STALE: closed')
  expect(sess.state.measure.activity.at(-1)?.kind).toBe('person')

  // The form against the dialog: an answer per question, one option unless multiSelect; own text needs the level full.
  const two = t.ask('tu2')
  await t.drain()
  const rev2 = t.dialog('d3').rev
  await t.request({ kind: 'dialog', target: { kind: 'dialog', id: 'd3', rev: rev2 }, answers: [{ options: [0] }] })
  expect(t.last().reason).toBe('BAD_REQUEST: 1 answers for 2 questions')
  await t.request({ kind: 'dialog', target: { kind: 'dialog', id: 'd3', rev: rev2 }, answers: [{ options: [0, 1] }, { options: [0] }] })
  expect(t.last().reason).toBe('BAD_REQUEST: question 1 takes one option')
  await t.request({ kind: 'dialog', target: { kind: 'dialog', id: 'd3', rev: rev2 }, answers: [{ text: 'Postgres' }, { options: [0] }] })
  expect(t.last().reason).toBe('LEVEL: the session level is choice; this needs full')
  await t.level('full')
  await t.request({ kind: 'dialog', target: { kind: 'dialog', id: 'd3', rev: rev2 + 1 }, answers: [{ text: 'Postgres' }, { options: [0] }] })
  expect(t.last().reason).toBe('STALE: changed')
  await t.request({ kind: 'dialog', target: { kind: 'dialog', id: 'd3', rev: rev2 }, answers: [{ text: ' Postgres ' }, { options: [0] }] })
  expect((await two.out).result.answers).toEqual({ 'Which store?': 'Postgres', 'Which checks?': 'Types' })
  expect((await two.out).result.annotations['Which store?'].notes).toBe('Answered on the session page (external; level full), not in the chat.')

  // The chat first: the host's answer passes unchanged, the dialog ends `chat`, the page's answer is ANSWERED_IN_CHAT.
  const three = t.ask('tu3')
  await t.drain()
  const rev3 = t.dialog('d4').rev
  three.h.answer(CHAT_ANSWER)
  expect(await three.out).toEqual(CHAT_ANSWER)
  await t.drain()
  expect([t.dialog('d4').status, sess.state.measure.activity.at(-1)?.kind]).toEqual(['chat', 'person'])
  await t.request({ kind: 'dialog', target: { kind: 'dialog', id: 'd4', rev: rev3 }, answers: [{ options: [0] }, { options: [0] }] })
  expect(t.last().reason).toBe('ANSWERED_IN_CHAT: the dialog was answered in the chat')

  // The host answered and the hook's continuation has not run yet (the chain is busy): the page's answer is
  // ANSWERED_IN_CHAT all the same, though the dialog is still open when the check runs.
  const four = t.ask('tu4')
  await t.drain()
  const rev4 = t.dialog('d5').rev
  let open: () => void = () => {}
  const gate = sess.chain(() => new Promise<void>(res => { open = res }))
  const late = sessionEvent(t.sio, sess, { type: 'sess.request', id: 'session', cid: 'late', kind: 'dialog', target: { kind: 'dialog', id: 'd5', rev: rev4 }, answers: [{ options: [0] }, { options: [0] }] })
  four.h.answer(CHAT_ANSWER)
  expect(await four.out).toEqual(CHAT_ANSWER)
  open()
  await gate
  await late
  await t.drain()
  expect([t.reqs().find(r => r.cid === 'late')!.reason, t.dialog('d5').status]).toEqual(['ANSWERED_IN_CHAT: the dialog was answered in the chat', 'chat'])

  // No race: the level presentation (or no running server) — the host's answer passes as it is; a page's answer is
  // STALE «not answerable»; a refusal of the host's dialog ends it `closed`.
  await t.level('presentation')
  const six = t.ask('tu6')
  await t.drain()
  expect(t.dialog('d6').answerable).toBe(false)
  await t.level('choice')
  await t.request({ kind: 'dialog', target: { kind: 'dialog', id: 'd6', rev: t.dialog('d6').rev }, answers: [{ options: [0] }, { options: [0] }] })
  expect(t.last().reason).toBe('STALE: not answerable')
  six.h.answer(CHAT_ANSWER)
  expect(await six.out).toEqual(CHAT_ANSWER)
  await t.drain()
  expect(t.dialog('d6').status).toBe('chat')
  t.page.status = 'stopped'
  const seven = t.ask('tu7')
  await t.drain()
  expect(t.dialog('d7').answerable).toBe(false)
  seven.h.answer({ deny: 'The user declined to answer.' })
  expect(await seven.out).toEqual({ deny: 'The user declined to answer.' })
  await t.drain()
  expect(t.dialog('d7').status).toBe('closed')

  // The host failed first, the dialog's end not run yet: a page's answer finds it closed, not answered in the chat.
  t.page.status = 'running'
  const eight = t.ask('tu8')
  await t.drain()
  const rev8 = t.dialog('d8').rev
  let release: () => void = () => {}
  const held = sess.chain(() => new Promise<void>(res => { release = res }))
  const afterFail = sessionEvent(t.sio, sess, { type: 'sess.request', id: 'session', cid: 'after-fail', kind: 'dialog', target: { kind: 'dialog', id: 'd8', rev: rev8 }, answers: [{ options: [0] }, { options: [0] }] })
  eight.h.answer({ isError: true, result: 'interrupted' })
  expect(await eight.out).toEqual({ isError: true, result: 'interrupted' })
  release()
  await held
  await afterFail
  await t.drain()
  expect([t.reqs().find(r => r.cid === 'after-fail')!.reason, t.dialog('d8').status]).toEqual(['STALE: closed', 'closed'])

  // A section script's answer names the script in the note the model sees.
  expect(pageNote('choice', { by: 'script', name: 'pick' })).toBe('Answered on the session page by section script "pick" (external; level choice), not in the chat.')

  // A subagent's dialog passes the part by: no dialog, the host's answer as it is.
  const before = sess.state.view.dialogs.length
  const sub = t.ask('tu9', { agentId: 'agent-1' })
  sub.h.answer(CHAT_ANSWER)
  expect([await sub.out, sub.h.calls]).toEqual([CHAT_ANSWER, 1])
  await t.drain()
  expect(sess.state.view.dialogs.length).toBe(before)

  // The chain is busy past the hook's own budget: the host's dialog opens at once, the dialog is written later
  // without a race, and a page's answer cannot win it.
  let unblock: () => void = () => {}
  const busy = sess.chain(() => new Promise<void>(res => { unblock = res }))
  const slow = t.ask('tu10', { remainingMs: 1_000 })
  await settle(30)
  expect(sub.h.calls + slow.h.calls).toBe(2)
  unblock()
  await busy
  await t.drain()
  const d10 = sess.state.view.dialogs.find(d => d.toolUseId === 'tu10')!
  expect([d10.status, d10.answerable]).toEqual(['open', false])
  await t.request({ kind: 'dialog', target: { kind: 'dialog', id: d10.id, rev: d10.rev }, answers: [{ options: [0] }, { options: [0] }] })
  expect(t.last().reason).toBe('STALE: not answerable')
  slow.h.answer(CHAT_ANSWER)
  expect(await slow.out).toEqual(CHAT_ANSWER)
  await t.drain()
  expect(sess.state.view.dialogs.find(d => d.toolUseId === 'tu10')!.status).toBe('chat')
})

/** A host whose writes wait for a gate: a page's claim stays unwritten while the host's dialog answers. */
class GateHost extends FakeHost {
  gate: Promise<void> | null = null
  override async write(path: string, text: string): Promise<void> {
    if (this.gate !== null) await this.gate
    return super.write(path, text)
  }
}

test('a page\'s claim stands only once its request is written: a failed write gives the race to the host\'s answer that came meanwhile [SP_SESS_02_22]', async () => {
  const host = new GateHost()
  const t = setup(host)
  const one = t.ask('tu1')
  await t.drain()
  const rev = t.dialog('d1').rev
  let open: () => void = () => {}
  host.gate = new Promise<void>(res => { open = res })
  const claim = sessionEvent(t.sio, t.sess, { type: 'sess.request', id: 'session', cid: 'lost', kind: 'dialog', target: { kind: 'dialog', id: 'd1', rev }, answers: [{ options: [0] }, { options: [0] }] })
  await settle(30)
  // The claim waits for its write; the host's dialog answers meanwhile.
  one.h.answer(CHAT_ANSWER)
  await settle(10)
  host.refuseWrites = t.sess.dir
  host.gate = null
  open()
  await claim
  host.refuseWrites = null
  expect(await one.out).toEqual(CHAT_ANSWER)
  await t.drain()
  expect([t.reqs().some(r => r.cid === 'lost'), t.dialog('d1').status]).toEqual([false, 'chat'])
  // A claim written in time wins over a host's answer that comes during its write.
  const two = t.ask('tu2')
  await t.drain()
  host.gate = new Promise<void>(res => { open = res })
  const won = sessionEvent(t.sio, t.sess, { type: 'sess.request', id: 'session', cid: 'won', kind: 'dialog', target: { kind: 'dialog', id: 'd2', rev: t.dialog('d2').rev }, answers: [{ options: [1] }, { options: [0] }] })
  await settle(30)
  two.h.answer(CHAT_ANSWER)
  await settle(10)
  host.gate = null
  open()
  await won
  expect((await two.out).result.answers).toEqual({ 'Which store?': 'SQLite', 'Which checks?': 'Types' })
  await t.drain()
  expect([t.reqs().find(r => r.cid === 'won')!.state, t.dialog('d2').status]).toEqual(['dialog', 'page'])
})

test('a load of the module leaves no race: an open dialog is closed, a pause is a gap, a running node waits, the batch ends [SP_SESS_02_06] [SP_SESS_05_01]', async () => {
  const t = setup()
  const { host, sess } = t
  // A delivery submitted and not taken (the batch), a main turn running, a dialog open.
  await t.request({ kind: 'message', text: 'later' })
  await t.level('full')
  await t.request({ kind: 'message', text: 'now' })
  expect(sess.state.requests.batch?.ids.length).toBe(1)
  await sess.react(t.sio, (s, m) => turnStarted(s, m, MAIN, 't1', 'working', host.now()))
  t.ask('tu1')
  await t.drain()
  expect([t.dialog('d1').status, sess.state.measure.agents.find(a => a.id === MAIN)?.status]).toEqual(['open', 'running'])
  sess.save(host, sess.dir!, { view: false, measure: true }, true)
  await t.drain()

  host.clock += 5 * 60_000
  const again = setup(host)
  await again.sess.loadFrom(again.sio)
  await again.drain()
  const s = again.sess.state
  expect([s.view.dialogs[0]!.status, s.view.dialogs[0]!.closedAt !== null, s.measure.agents.find(a => a.id === MAIN)?.status, s.measure.activity.at(-1)?.kind, s.requests.batch])
    .toEqual(['closed', true, 'waiting', 'gap', null])
  // The closed dialog is on disk: a later load reads it closed.
  const third = setup(host)
  await third.sess.loadFrom(third.sio)
  expect(third.sess.state.view.dialogs[0]!.status).toBe('closed')
  // A page's answer to it: STALE, nothing races.
  await again.request({ kind: 'dialog', target: { kind: 'dialog', id: 'd1', rev: s.view.dialogs[0]!.rev }, answers: [{ options: [0] }, { options: [0] }] })
  expect(again.last().reason).toBe('STALE: closed')
})
