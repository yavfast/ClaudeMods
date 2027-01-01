// [PL_MAIL_P3] [SP_MAIL_05_01] Result and WriteReply, the input of the tool, and the tables of state transitions.

import { expect, test } from 'claude-code/testing'
import { LETTER_MOVES, letterTo, REQUEST_MOVES, requestTo, RUN_MOVES, runTo } from '../hooks/moves'
import { result } from '../hooks/result'
import { send } from '../hooks/send'
import { requestFile } from '../hooks/store'
import { LETTER_MAX, SUBJECT_MAX } from '../hooks/texts'
import { parseInput, runTool } from '../hooks/tool'
import { claimRun, take } from '../hooks/triage'
import { LETTER_STATES, REQUEST_STATES, RUN_STATES } from '../hooks/types'
import { T0 } from './disk'
import { A, B, C, idsOf, runOf, World } from './world'

const noBook = async () => ({ ok: true as const, text: 'book' })

/** A's main session asked B; B's triage session holds the request. */
async function held(w: World) {
  w.session('sA', A, 'a-main')
  const a = w.mail(A, 'sA')
  const sent = await send(a, { to: B, subject: 'Parser', text: 'Which file?', replyTo: null, needsReply: null })
  const id = idsOf(sent.text).letter
  const run = runOf(sent.text)
  w.session('tB', B)
  const t = w.mail(B, 'tB', 'triage')
  await claimRun(t, run, false, 7)
  await take(t)
  return { a, t, id, run }
}

test('A triage session answers: the request is closed, the sender gets the letter live, the launch counts a result', async () => {
  const w = new World()
  const { t, id, run } = await held(w)
  const answer = await result(t, { request: null, outcome: 'answered', text: 'src/parser.ts', todoRef: null })
  const reply = /reply ([a-z0-9]+): (.*)$/.exec(answer.text.split('\n')[1] ?? '')
  expect(answer.text.split('\n')[0]).toBe(`request ${id}: closed (answered)`)
  expect(reply?.[2]).toBe('delivered to session a-main')
  const request = await w.request(B, id)
  expect([request.state, request.outcome, request.takenBy, request.resultText]).toEqual(['closed', 'answered', null, 'src/parser.ts'])
  const letter = await w.letter(A, reply?.[1] ?? '')
  expect([letter.state, letter.text, letter.replyTo?.letter, letter.from.role, letter.from.run, letter.to.session]).toEqual(['sent', 'src/parser.ts', id, 'triage', run, 'sA'])
  expect([(await w.run(B, run)).results, t.mem.held]).toEqual([1, null])
  expect((await w.news(B)).items).toEqual([])
  expect(await result(t, { request: null, outcome: 'noted', text: null, todoRef: null })).toMatchObject({ ok: false, code: 'NO_REQUEST' })
})

test('A todo with no declared paths is the mail record: the state, the news and the letter to the sender', async () => {
  const w = new World()
  const { t, id } = await held(w)
  const answer = await result(t, { request: null, outcome: 'todo', text: 'Will add the flag', todoRef: null })
  expect(answer.text.split('\n')[0]).toBe(`request ${id}: todo`)
  expect([(await w.request(B, id)).state, (await w.request(B, id)).todoRef]).toEqual(['todo', null])
  expect((await w.news(B)).items.map(n => [n.kind, n.request])).toEqual([['todo', id]])
  expect(w.sends.at(-1)?.text.endsWith('Accepted as a todo of project b.\nWill add the flag')).toBe(true)

  // the main agent of the project closes it at the person's word: the sender hears, the todo news goes
  w.session('sB', B)
  const b = w.mail(B, 'sB')
  expect(await result(b, { request: id, outcome: 'answered', text: 'x', todoRef: null })).toMatchObject({ ok: false, code: 'BAD_STATE' })
  const closed = await result(b, { request: id, outcome: 'done', text: 'The flag is there', todoRef: null })
  expect(closed.text.split('\n')[0]).toBe(`request ${id}: closed (done)`)
  expect((await w.news(B)).items).toEqual([])
  expect(w.sends.at(-1)?.text.endsWith('The flag is there')).toBe(true)
})

test('Asked needs a letter sent for the request; person leaves a news item and no letter', async () => {
  const w = new World()
  const { t, id } = await held(w)
  expect(await result(t, { request: null, outcome: 'asked', text: null, todoRef: null })).toMatchObject({ ok: false, code: 'NO_ASKED_LETTER' })
  expect(t.mem.held).toBe(id)
  const sends = w.sends.length
  const answer = await result(t, { request: null, outcome: 'person', text: 'Delete the module?', todoRef: null })
  expect(answer.text.split('\n')).toEqual([`request ${id}: person`, 'no letter to the sender'])
  expect((await w.news(B)).items.map(n => [n.kind, n.request])).toEqual([['person', id]])
  expect(w.sends.length).toBe(sends)
})

test('The main agent records no result for a request that is new, absent or unreadable', async () => {
  const w = new World()
  w.session('sA', A)
  const sent = await send(w.mail(A, 'sA'), { to: B, subject: 'S', text: 'T', replyTo: null, needsReply: null })
  const id = idsOf(sent.text).letter
  w.session('sB', B)
  const b = w.mail(B, 'sB')
  const before = w.disk.written.length
  expect(await result(b, { request: id, outcome: 'answered', text: 'x', todoRef: null })).toMatchObject({ ok: false, code: 'BAD_STATE' })
  expect(await result(b, { request: 'zzzzzzzzzzzz', outcome: 'answered', text: 'x', todoRef: null })).toMatchObject({ ok: false, code: 'NO_REQUEST' })
  await w.disk.write(requestFile(w.dir(B), id), '{oops')
  expect(await result(b, { request: id, outcome: 'answered', text: 'x', todoRef: null })).toMatchObject({ ok: false, code: 'STORE_FAILED' })
  expect(w.disk.written.length).toBe(before + 1)
  expect(await w.disk.read(requestFile(w.dir(B), id))).toBe('{oops')
})

test('WriteReply: the answer to a request a triage session wrote joins its own request, asked to new', async () => {
  const w = new World()
  const { t, id } = await held(w)
  const asked = await send(t, { to: C, subject: 'API', text: 'Which version?', replyTo: null, needsReply: null })
  const q = idsOf(asked.text).letter
  await result(t, { request: null, outcome: 'asked', text: null, todoRef: null })
  expect((await w.news(B)).items.map(n => n.kind)).toEqual(['asked'])
  w.close('tB')
  w.session('tC', C)
  const c = w.mail(C, 'tC', 'triage')
  await claimRun(c, runOf(asked.text), false, 9)
  await take(c)
  const commands = w.commands.length
  const answer = await result(c, { request: null, outcome: 'answered', text: 'Version 2', todoRef: null })
  expect((answer.text.split('\n')[1] ?? '').includes(`attached to request ${id}; triage launched`)).toBe(true)
  const back = await w.request(B, id)
  expect([back.state, back.thread.length]).toEqual(['new', 3])
  expect((await w.request(C, q)).state).toBe('closed')
  expect(w.commands[commands]?.[4]).toBe(B)
  // the second triage of B reads the whole thread: the question, its own letter to C and the answer
  w.session('t2', B)
  const t2 = w.mail(B, 't2', 'triage')
  await claimRun(t2, (await w.box(B)).triageRun ?? '', false, 8)
  const view = (await take(t2)).text
  expect(['Which file?', 'Which version?', 'Version 2'].every(x => view.includes(x))).toBe(true)
})

test('A triage answers a project that holds letters: the letter waits, though the sender is live', async () => {
  const w = new World()
  const { t } = await held(w)
  await w.setBox(A, b => ({ ...b, holdsAt: T0, holdsBy: 'sA' }))
  const answer = await result(t, { request: null, outcome: 'answered', text: 'x', todoRef: null })
  expect((answer.text.split('\n')[1] ?? '').endsWith('waiting in the mailbox of a: the project holds letters')).toBe(true)
  expect((await w.news(A)).items.map(n => n.kind)).toEqual(['reply'])
  expect(w.sends).toEqual([])
})

test('The tool checks its input before anything is written', async () => {
  const w = new World()
  w.session('sA', A)
  const a = w.mail(A, 'sA')
  const call = (input: unknown, subagent = false) => runTool(a, input, subagent, noBook)
  expect(await call({ op: 'send', to: B, subject: 'S', text: 'x'.repeat(LETTER_MAX + 1) })).toMatchObject({ ok: false, code: 'TOO_LONG' })
  expect(await call({ op: 'send', to: B, subject: 's'.repeat(SUBJECT_MAX + 1), text: 'T' })).toMatchObject({ ok: false, code: 'TOO_LONG' })
  expect(await call({ op: 'send', to: B, subject: 'two\nlines', text: 'T' })).toMatchObject({ ok: false, code: 'BAD_INPUT' })
  expect(await call({ op: 'send', to: B, text: 'T' })).toMatchObject({ ok: false, code: 'BAD_INPUT' })
  expect(await call({ op: 'send', replyTo: '../x', text: 'T' })).toMatchObject({ ok: false, code: 'BAD_INPUT' })
  expect(await call({ op: 'send', to: B, subject: 'S', text: 'T', outcome: 'done' })).toMatchObject({ ok: false, code: 'BAD_INPUT' })
  expect(await call({ op: 'take', text: 'x' })).toMatchObject({ ok: false, code: 'BAD_INPUT' })
  expect(await call({ op: 'result', outcome: 'done', text: 'x' })).toMatchObject({ ok: false, code: 'BAD_INPUT' })
  expect(await call({ op: 'result', request: 'aaaaaaaaaaaa', outcome: 'answered' })).toMatchObject({ ok: false, code: 'BAD_INPUT' })
  expect(await call({ op: 'result', request: 'aaaaaaaaaaaa', outcome: 'done', text: 'x', todoRef: 'a' })).toMatchObject({ ok: false, code: 'BAD_INPUT' })
  expect(await call({ op: 'book', letter: '../x' })).toMatchObject({ ok: false, code: 'BAD_INPUT' })
  expect(await call({ op: 'erase' })).toMatchObject({ ok: false, code: 'BAD_INPUT' })
  expect(await call({ op: 'send', to: B, subject: 'S', text: 'T' }, true)).toMatchObject({ ok: false, code: 'MAIL_MAIN_ONLY' })
  expect(w.disk.written).toEqual([])
  expect(await call({ op: 'take' })).toMatchObject({ ok: false, code: 'TRIAGE_ONLY' })
  expect(w.disk.written).toEqual([])
  expect((await call({ op: 'book', thread: null })).text).toBe('book')
  expect((await call({ op: 'send', to: B, subject: 'S', text: 'T', replyTo: null, needsReply: false })).ok).toBe(true)
  // a reply ignores the subject it is given; a triage session need not name the request it holds
  expect(parseInput({ op: 'send', replyTo: 'aaaaaaaaaaaa', subject: 'x\ny', text: 'T' }, 'main')).toMatchObject({ ok: true, op: { input: { subject: null } } })
  expect(parseInput({ op: 'result', outcome: 'noted' }, 'triage').ok).toBe(true)
})

test('A failed write of a mailbox file is STORE_FAILED, never a success', async () => {
  const w = new World()
  w.session('sA', A)
  const a = w.mail(A, 'sA')
  a.store = { ...w.disk, read: w.disk.read, list: w.disk.list, rename: w.disk.rename, random: w.disk.random, now: w.disk.now, debug: w.disk.debug, write: async () => { throw new Error('disk full') } }
  expect(await runTool(a, { op: 'send', to: B, subject: 'S', text: 'T' }, false, noBook)).toMatchObject({ ok: false, code: 'STORE_FAILED' })
  expect(w.commands).toEqual([])
})

test('The tables of transitions: a final state has no move, and no move leaves the table', () => {
  expect(LETTER_MOVES.read).toEqual([])
  expect(LETTER_MOVES.refused).toEqual([])
  expect(Object.keys(LETTER_MOVES).sort()).toEqual([...LETTER_STATES].sort())
  expect(Object.keys(REQUEST_MOVES).sort()).toEqual([...REQUEST_STATES].sort())
  expect(Object.keys(RUN_MOVES).sort()).toEqual([...RUN_STATES].sort())
  // [SP_MAIL_04_01]–[SP_MAIL_04_03] as the tables of the specification read
  expect(LETTER_MOVES).toEqual({
    written: ['sent', 'taken', 'waiting', 'refused', 'read'], sent: ['taken', 'refused', 'waiting', 'read'], taken: ['read', 'waiting'],
    waiting: ['refused', 'read'], read: [], refused: [],
  })
  expect(REQUEST_MOVES).toEqual({
    new: ['triage'], triage: ['new', 'closed', 'todo', 'person', 'asked'], asked: ['new', 'closed', 'todo'], person: ['closed', 'todo'], todo: ['closed'], closed: ['new'],
  })
  expect(RUN_MOVES).toEqual({ launched: ['working', 'failed'], working: ['finishing', 'done', 'failed'], finishing: ['done'], done: [], failed: [] })
})

test('A state changes only by a move of its table', async () => {
  const w = new World()
  const { id, run } = await held(w)
  const letter = await w.letter(B, id)
  for (const from of LETTER_STATES) {
    for (const to of LETTER_STATES) {
      const moved = letterTo({ ...letter, state: from }, to, T0 + 5)
      expect(moved === null ? null : [moved.state, moved.stateAt]).toEqual(LETTER_MOVES[from].includes(to) ? [to, T0 + 5] : null)
    }
  }
  const request = await w.request(B, id)
  for (const from of REQUEST_STATES) {
    for (const to of REQUEST_STATES) {
      const moved = requestTo({ ...request, state: from, outcome: 'noted' }, to, 'mod', T0 + 5)
      expect(moved === null).toBe(!REQUEST_MOVES[from].includes(to))
      if (moved !== null) expect([moved.takenBy === null, moved.outcome]).toEqual([to !== 'triage', to === 'closed' ? 'noted' : null])
    }
  }
  const record = await w.run(B, run)
  expect(runTo({ ...record, state: 'done' }, 'working', T0)).toBe(null)
  expect(runTo(record, 'failed', T0 + 5, 'lost')).toMatchObject({ state: 'failed', failure: 'lost', endedAt: T0 + 5 })
})

test('A wrong outcome leaves the request in the hands of its triage session', async () => {
  const w = new World()
  const { t, id } = await held(w)
  expect(await result(t, { request: null, outcome: 'done', text: 'x', todoRef: null })).toMatchObject({ ok: false, code: 'BAD_STATE' })
  expect(t.mem.held).toBe(id)
  expect((await result(t, { request: null, outcome: 'noted', text: null, todoRef: null })).ok).toBe(true)
  expect((await w.request(B, id)).state).toBe('closed')
})

test('Asked after the answer already came: the request is new again and the same session takes it', async () => {
  const w = new World()
  const { t, id } = await held(w)
  const asked = await send(t, { to: C, subject: 'API', text: 'Which version?', replyTo: null, needsReply: null })
  w.session('sC', C)
  const answer = await send(w.mail(C, 'sC'), { to: null, subject: null, text: 'Version 2', replyTo: idsOf(asked.text).letter, needsReply: null })
  expect(answer.text.split('\n')[1]).toBe(`attached to request ${id}; it is part of the thread the project's triage reads`)
  const recorded = await result(t, { request: null, outcome: 'asked', text: null, todoRef: null })
  expect(recorded.text).toBe(`request ${id}: new\nthe answer to your letter is in the thread already: take the request again`)
  const back = await w.request(B, id)
  expect([back.state, back.askedLetter, (await w.news(B)).items.length]).toEqual(['new', null, 0])
  expect((await take(t)).text.includes('Version 2')).toBe(true)
  // a second asked needs a new letter
  expect(await result(t, { request: null, outcome: 'asked', text: null, todoRef: null })).toMatchObject({ ok: false, code: 'NO_ASKED_LETTER' })
})

test('Asked after an answer that replies to a later letter of the asked thread is new as well', async () => {
  const w = new World()
  const { t, id } = await held(w)
  const asked = await send(t, { to: C, subject: 'API', text: 'Which version?', replyTo: null, needsReply: null })
  const q = idsOf(asked.text).letter
  w.session('sB', B)
  await send(w.mail(B, 'sB'), { to: null, subject: null, text: 'Also for v3?', replyTo: q, needsReply: null })
  w.session('tC', C)
  const c = w.mail(C, 'tC', 'triage')
  await claimRun(c, runOf(asked.text), false, 9)
  await take(c)
  await result(c, { request: null, outcome: 'answered', text: 'Version 2', todoRef: null })
  expect((await result(t, { request: null, outcome: 'asked', text: null, todoRef: null })).text.startsWith(`request ${id}: new`)).toBe(true)
})

test('WriteReply follows the request, not its newest letter: a main follow-up in the thread does not take the answer away', async () => {
  const w = new World()
  const { t, id } = await held(w)
  const asked = await send(t, { to: C, subject: 'API', text: 'Which version?', replyTo: null, needsReply: null })
  const q = idsOf(asked.text).letter
  await result(t, { request: null, outcome: 'asked', text: null, todoRef: null })
  w.close('tB')
  w.session('sB', B)
  await send(w.mail(B, 'sB'), { to: null, subject: null, text: 'Also for v3?', replyTo: q, needsReply: null })
  w.session('tC', C)
  const c = w.mail(C, 'tC', 'triage')
  await claimRun(c, runOf(asked.text), false, 9)
  await take(c)
  const answer = await result(c, { request: null, outcome: 'answered', text: 'Version 2', todoRef: null })
  expect((answer.text.split('\n')[1] ?? '').includes(`attached to request ${id}; triage launched`)).toBe(true)
  expect((await w.request(B, id)).state).toBe('new')
  expect(w.sends.filter(s => s.to === 'sB')).toEqual([])
})
