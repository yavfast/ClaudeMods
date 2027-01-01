// [PL_MAIL_P3] [SP_MAIL_05_01] [SP_MAIL_05_02] [SP_MAIL_05_04] Send, Route, Attach, LiveSend: where a letter goes.

import { expect, test } from 'claude-code/testing'
import { liveText } from '../hooks/live'
import { withPointer } from '../hooks/moves'
import { keyOf } from '../hooks/project'
import { result } from '../hooks/result'
import { send } from '../hooks/send'
import { boxFile, fileText, letterFile, parseSent, requestFile, sentFile } from '../hooks/store'
import { CHAIN_KEEP, THREAD_KEEP } from '../hooks/texts'
import { claimRun, take } from '../hooks/triage'
import type { Request } from '../hooks/types'
import { T0 } from './disk'
import { A, B, C, idsOf, runOf, World } from './world'

const MARK = '\u203B'
const ask = { to: B, subject: 'Where is the parser?', text: 'Which file holds the parser?', replyTo: null, needsReply: null }

/** A sends a request to B, B's triage session takes it. */
async function taken(w: World) {
  w.session('sA', A, 'a-main')
  const a = w.mail(A, 'sA')
  const sent = await send(a, ask)
  const id = idsOf(sent.text).letter
  w.session('tB', B)
  const t = w.mail(B, 'tB', 'triage')
  await claimRun(t, runOf(sent.text), false, 7)
  await take(t)
  return { a, t, id }
}

test('A request letter is written, journaled and sent to the triage, never to a live session', async () => {
  const w = new World()
  w.session('sA', A)
  w.session('sB', B)
  const answer = await send(w.mail(A, 'sA'), ask)
  expect(answer.ok).toBe(true)
  const { letter, thread } = idsOf(answer.text)
  expect(thread).toBe(letter)
  expect(answer.text.split('\n')[1]).toBe(`triage launched (run ${runOf(answer.text)})`)
  expect((await w.letter(B, letter)).state).toBe('waiting')
  const request = await w.request(B, letter)
  expect([request.state, request.thread.length, request.from.project]).toEqual(['new', 1, A])
  const sent = parseSent(await w.disk.read(sentFile(w.dir(A))))
  expect(sent.kind === 'ok' && sent.value.items.map(e => [e.letter, e.toProject, e.kind])).toEqual([[letter, B, 'request']])
  expect((await w.run(B, runOf(answer.text))).state).toBe('launched')
  expect((await w.box(B)).triageRun).toBe(runOf(answer.text))
  // the letter and the request were on disk before the process was started, and no live send was made
  expect(w.sends).toEqual([])
  expect(w.events.length).toBe(1)
  const filesBefore = Number(/files=(\d+)/.exec(w.events[0] ?? '')?.[1])
  expect(w.disk.written.slice(0, filesBefore).some(p => p.endsWith(`letters/${letter}.json`))).toBe(true)
  expect(w.disk.written.slice(0, filesBefore).some(p => p.endsWith(`requests/${letter}.json`))).toBe(true)
  expect(w.commands[0]?.slice(4, 7)).toEqual([B, '/bin/claude', runOf(answer.text)])
})

test('A second request while the triage runs starts no second launch', async () => {
  const w = new World()
  w.session('sA', A)
  const a = w.mail(A, 'sA')
  await send(a, ask)
  const second = await send(a, ask)
  expect(second.text.split('\n')[1]).toBe('triage already running')
  expect(w.commands.length).toBe(1)
})

test('A request to the own project, to a file and to a misplaced mailbox is refused with nothing written', async () => {
  const w = new World()
  w.session('sA', A)
  const a = w.mail(A, 'sA')
  expect(await send(a, { ...ask, to: A })).toMatchObject({ ok: false, code: 'SAME_PROJECT' })
  expect(await send(a, { ...ask, to: '/p/b/file.txt' })).toMatchObject({ ok: false, code: 'NO_PROJECT' })
  await w.disk.write(boxFile(w.dir(B)), fileText({ ...(await w.setBox(C, b => b), await w.box(C)) }))
  const before = w.disk.written.length
  expect(await send(a, ask)).toMatchObject({ ok: false, code: 'STORE_FAILED' })
  expect(w.disk.written.length).toBe(before)
  expect(w.commands).toEqual([])
})

test('A project that refuses letters gets the letter and the request, and no launch', async () => {
  const w = new World()
  w.session('sA', A)
  await w.setBox(B, b => ({ ...b, refusesAt: T0, refusesBy: 'gone' }))
  const answer = await send(w.mail(A, 'sA'), ask)
  expect(answer.text.split('\n')[1]).toBe('waiting: refuses')
  expect((await w.request(B, idsOf(answer.text).letter)).state).toBe('new')
  expect(w.commands).toEqual([])
})

test('A reply to the one who started the thread goes live to a live session (R4) and into the news otherwise (R5)', async () => {
  const w = new World()
  const { id } = await taken(w)
  w.session('sB', B)
  const b = w.mail(B, 'sB')
  const live = await send(b, { to: null, subject: null, text: 'In src/parser.ts', replyTo: id, needsReply: null })
  expect(live.text.split('\n')[1]).toBe('delivered to session a-main')
  const first = idsOf(live.text)
  expect(first.thread).toBe(id)
  expect([(await w.letter(A, first.letter)).state, (await w.letter(A, first.letter)).to.session]).toEqual(['sent', 'sA'])
  expect((await w.box(A)).transit).toEqual([first.letter])
  expect(w.sends.map(s => s.to)).toEqual(['sA'])
  expect((w.sends[0]?.text ?? '').split('\n')[0]).toBe(`[agent-mail] letter ${first.letter} thread ${id}`)
  expect((await w.request(B, id)).thread.map(r => r.letter)).toEqual([id, first.letter])

  w.close('sA')
  const waits = await send(b, { to: null, subject: null, text: 'And tests in tests/', replyTo: id, needsReply: null })
  expect(waits.text.split('\n')[1]).toBe('waiting in the mailbox of a')
  const second = idsOf(waits.text).letter
  expect((await w.letter(A, second)).state).toBe('waiting')
  expect((await w.news(A)).items.map(n => [n.kind, n.letter?.letter])).toEqual([['reply', second]])
  expect(w.sends.length).toBe(1)
})

test('A reply to a project that refuses or holds letters waits in its mailbox though its session is live', async () => {
  for (const mark of ['refuses', 'holds'] as const) {
    const w = new World()
    const { id } = await taken(w)
    // the mark is older than its time, and the session that set it is live: it stands
    await w.setBox(A, b => (mark === 'holds' ? { ...b, holdsAt: 1, holdsBy: 'sA' } : { ...b, refusesAt: 1, refusesBy: 'sA' }))
    w.session('sB', B)
    const answer = await send(w.mail(B, 'sB'), { to: null, subject: null, text: 'x', replyTo: id, needsReply: null })
    expect(answer.text.split('\n')[1]).toBe(`waiting in the mailbox of a: the project ${mark} letters`)
    expect((await w.letter(A, idsOf(answer.text).letter)).state).toBe('waiting')
    expect((await w.news(A)).items.map(n => n.kind)).toEqual(['reply'])
    expect(w.sends).toEqual([])
  }
})

test('A session whose host takes no message leaves the reply waiting with a news item', async () => {
  const w = new World()
  const { id } = await taken(w)
  w.deaf.add('sA')
  w.session('sB', B)
  const answer = await send(w.mail(B, 'sB'), { to: null, subject: null, text: 'x', replyTo: id, needsReply: null })
  expect(answer.text.split('\n')[1]).toBe('waiting in the mailbox of a')
  expect((await w.letter(A, idsOf(answer.text).letter)).state).toBe('waiting')
  expect((await w.box(A)).transit).toEqual([])
  expect((await w.news(A)).items.map(n => n.kind)).toEqual(['reply'])
})

test('The live text doubles the reference mark only for a session with named-values', async () => {
  for (const has of [true, false]) {
    const w = new World()
    w.namedValues = has
    const { id } = await taken(w)
    w.session('sB', B)
    await send(w.mail(B, 'sB'), { to: null, subject: null, text: `see ${MARK}root and ${MARK}${MARK}`, replyTo: id, needsReply: null })
    const text = w.sends[0]?.text ?? ''
    expect(text.endsWith(has ? `see ${MARK}${MARK}root and ${MARK}${MARK}${MARK}${MARK}` : `see ${MARK}root and ${MARK}${MARK}`)).toBe(true)
  }
  const w = new World()
  const { a, id } = await taken(w)
  expect(a.mem.sending).toBe(null)
  expect(liveText(await w.letter(B, id), false).split('\n').slice(1, 5)).toEqual([`From project: a (${A})`, 'Subject: Where is the parser?', 'Reply expected: yes', 'Letter 1 of the thread.'])
})

test('A triage session asks a third project for its request; the answer returns the request to new (R1)', async () => {
  const w = new World()
  const { t, id } = await taken(w)
  expect(await send(t, { to: null, subject: null, text: 'x', replyTo: id, needsReply: null })).toMatchObject({ ok: false, code: 'TRIAGE_SCOPE' })
  const asked = await send(t, { to: C, subject: 'Parser API', text: 'Which version?', replyTo: null, needsReply: null })
  const q = idsOf(asked.text).letter
  const letter = await w.letter(C, q)
  expect(letter.forRequest).toEqual({ box: keyOf(B), request: id })
  expect(letter.chain).toEqual([{ project: B, name: 'b', request: id, subject: 'Where is the parser?' }])
  expect((await w.request(B, id)).thread.map(r => r.letter)).toEqual([id, q])
  expect(t.mem.askedFor.get(id)).toEqual({ box: keyOf(C), letter: q })
  expect((await result(t, { request: null, outcome: 'asked', text: null, todoRef: null })).ok).toBe(true)
  expect((await w.request(B, id)).askedLetter).toEqual({ box: keyOf(C), letter: q })

  // the main session of C answers the letter of B's triage session: the reply joins the request in B
  w.close('tB')
  w.session('sC', C)
  const commands = w.commands.length
  const answer = await send(w.mail(C, 'sC'), { to: null, subject: null, text: 'Version 2', replyTo: q, needsReply: null })
  const line = answer.text.split('\n')[1] ?? ''
  expect(line.startsWith(`attached to request ${id}; triage launched (run `)).toBe(true)
  const back = await w.request(B, id)
  expect([back.state, back.askedLetter, back.thread.length]).toEqual(['new', null, 3])
  expect((await w.letter(B, idsOf(answer.text).letter)).state).toBe('waiting')
  expect(w.commands.length).toBe(commands + 1)
  expect(w.commands[commands]?.[4]).toBe(B)
  expect(w.sends).toEqual([])
})

test('A triage session that holds nothing writes no letter', async () => {
  const w = new World()
  w.session('tB', B)
  expect(await send(w.mail(B, 'tB', 'triage'), { ...ask, to: C })).toMatchObject({ ok: false, code: 'TRIAGE_SCOPE' })
  expect(w.disk.written).toEqual([])
})

test('A letter after the own request joins it (R3): a closed request is new again, a todo makes a news item', async () => {
  const w = new World()
  const { a, t, id } = await taken(w)
  await result(t, { request: null, outcome: 'noted', text: null, todoRef: null })
  w.close('tB')
  expect((await w.request(B, id)).state).toBe('closed')
  const commands = w.commands.length
  const more = await send(a, { to: null, subject: 'ignored', text: 'One more thing', replyTo: id, needsReply: null })
  expect((more.text.split('\n')[1] ?? '').startsWith(`attached to request ${id}; triage launched`)).toBe(true)
  const reopened = await w.request(B, id)
  expect([reopened.state, reopened.outcome, reopened.thread.length]).toEqual(['new', null, 2])
  expect((await w.letter(B, idsOf(more.text).letter)).subject).toBe('Where is the parser?')
  expect(w.commands.length).toBe(commands + 1)

  // the same for a todo: the state stays, the project's agent hears of it; a project that holds letters gets no ping
  w.session('t2', B)
  const t2 = w.mail(B, 't2', 'triage')
  await claimRun(t2, (await w.box(B)).triageRun ?? '', false, 8)
  await take(t2)
  await result(t2, { request: null, outcome: 'todo', text: null, todoRef: null })
  w.session('sB', B)
  await w.setBox(B, b => ({ ...b, sessions: { sB: { name: 'b-main', at: T0 } } }))
  const sends = w.sends.length
  const third = await send(a, { to: null, subject: null, text: 'And this', replyTo: id, needsReply: null })
  expect(third.text.split('\n')[1]).toBe(`attached to request ${id}; the project's agent will hear of it`)
  expect((await w.request(B, id)).state).toBe('todo')
  const item = (await w.news(B)).items.find(n => n.kind === 'threadReply')
  expect(item?.request).toBe(id)
  expect(w.sends.slice(sends).map(s => [s.to, s.text])).toEqual([['sB', `[agent-mail] news ${item?.id}`]])
  await w.setBox(B, b => ({ ...b, holdsAt: w.disk.t, holdsBy: 'sB' }))
  const fourth = await send(a, { to: null, subject: null, text: 'And that', replyTo: id, needsReply: null })
  expect(fourth.text.split('\n')[1]).toBe(`attached to request ${id}; the project holds letters`)
  expect(w.sends.length).toBe(sends + 1)
})

test('A reply in the thread to a live main session goes live and leaves the request as it is (R2)', async () => {
  const w = new World()
  const { a, t, id } = await taken(w)
  await result(t, { request: null, outcome: 'person', text: 'The person decides', todoRef: null })
  w.session('sB', B, 'b-main')
  const closed = await result(w.mail(B, 'sB'), { request: id, outcome: 'answered', text: 'It is src/parser.ts', todoRef: null })
  const replyId = /reply ([a-z0-9]+):/.exec(closed.text)?.[1] ?? ''
  expect((await w.letter(A, replyId)).from.session).toBe('sB')
  const sends = w.sends.length
  const thanks = await send(a, { to: null, subject: null, text: 'Thanks', replyTo: replyId, needsReply: null })
  expect(thanks.text.split('\n')[1]).toBe('delivered to session b-main')
  expect(w.sends.slice(sends).map(s => s.to)).toEqual(['sB'])
  const request = await w.request(B, id)
  expect([request.state, request.outcome, request.thread.at(-1)?.letter]).toEqual(['closed', 'answered', idsOf(thanks.text).letter])
})

test('A reply to a letter that is gone, or into a thread that is gone, is NO_LETTER', async () => {
  const w = new World()
  const { id } = await taken(w)
  w.session('sB', B)
  const b = w.mail(B, 'sB')
  expect(await send(b, { to: null, subject: null, text: 'x', replyTo: 'zzzzzzzzzzzz', needsReply: null })).toMatchObject({ ok: false, code: 'NO_LETTER' })
  w.disk.files.delete(requestFile(w.dir(B), id))
  expect(await send(b, { to: null, subject: null, text: 'x', replyTo: id, needsReply: null })).toMatchObject({ ok: false, code: 'NO_LETTER' })
  expect(await send(b, { to: C, subject: null, text: 'x', replyTo: id, needsReply: null })).toMatchObject({ ok: false, code: 'BAD_INPUT' })
})

test('The chain keeps its last CHAIN_KEEP links and the thread its first pointer and the newest', async () => {
  const w = new World()
  const { t, id } = await taken(w)
  const first = await w.letter(B, id)
  const chain = Array.from({ length: CHAIN_KEEP }, (_, i) => ({ project: A, name: 'a', request: id, subject: `s${i}` }))
  await w.disk.write(`${w.dir(B)}/letters/${id}.json`, fileText({ ...first, chain }))
  const asked = await send(t, { to: C, subject: 'S', text: 'T', replyTo: null, needsReply: null })
  const letter = await w.letter(C, idsOf(asked.text).letter)
  expect([letter.chain.length, letter.chainCut, letter.chain[0]?.subject, letter.chain.at(-1)?.project]).toEqual([CHAIN_KEEP, 1, 's1', B])

  let request: Request = await w.request(B, id)
  for (let i = request.thread.length; i <= THREAD_KEEP; i++) request = withPointer(request, { box: 'k', letter: `l${i}` }, T0)
  expect([request.thread.length, request.threadCut, request.thread[0]?.letter, request.thread.at(-1)?.letter]).toEqual([THREAD_KEEP, 1, id, `l${THREAD_KEEP}`])
})

test('A reply that goes live adds its pointer to the request as it is under the lock (R2)', async () => {
  const w = new World()
  const { a, t, id } = await taken(w)
  await result(t, { request: null, outcome: 'person', text: 'The person decides', todoRef: null })
  w.session('sB', B, 'b-main')
  const closed = await result(w.mail(B, 'sB'), { request: id, outcome: 'answered', text: 'It is src/parser.ts', todoRef: null })
  const replyId = /reply ([a-z0-9]+):/.exec(closed.text)?.[1] ?? ''
  // another session changes the request between the sender's read and its lock
  const path = requestFile(w.dir(B), id)
  const read = w.disk.read
  let reads = 0
  w.disk.read = async p => {
    const text = await read(p)
    if (p === path && reads++ === 0 && text !== null) w.disk.files.set(path, text.replace('It is src/parser.ts', 'changed meanwhile'))
    return text
  }
  const thanks = await send(a, { to: null, subject: null, text: 'Thanks', replyTo: replyId, needsReply: null })
  expect(thanks.text.split('\n')[1]).toBe('delivered to session b-main')
  const request = await w.request(B, id)
  expect([request.resultText, request.thread.at(-1)?.letter]).toEqual(['changed meanwhile', idsOf(thanks.text).letter])
})

test('A follow-up to a letter of a live triage session joins the request and is never sent to that session', async () => {
  const w = new World()
  const { a, t, id } = await taken(w)
  const closed = await result(t, { request: null, outcome: 'answered', text: 'It is src/parser.ts', todoRef: null })
  const replyId = /reply ([a-z0-9]+):/.exec(closed.text)?.[1] ?? ''
  // written before sent: the letter file is on disk when the live send starts
  const sent = w.events.find(e => e.startsWith('send sA ')) ?? ''
  const files = Number(/files=(\d+)/.exec(sent)?.[1] ?? -1)
  expect(w.disk.written.slice(0, files).includes(letterFile(w.dir(A), replyId))).toBe(true)
  const sends = w.sends.length
  const more = await send(a, { to: null, subject: null, text: 'And the lexer?', replyTo: replyId, needsReply: null })
  expect((more.text.split('\n')[1] ?? '').startsWith(`attached to request ${id}; `)).toBe(true)
  expect(w.sends.slice(sends)).toEqual([])
  expect((await w.request(B, id)).state).toBe('new')
})
