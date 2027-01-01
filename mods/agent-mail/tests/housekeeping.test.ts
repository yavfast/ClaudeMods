// [PL_MAIL_P5] [SP_MAIL_05_01] Housekeeping of the own mailbox and the retention sweep.

import { expect, test } from 'claude-code/testing'
import { housekeeping, sweep, sweepFile } from '../hooks/housekeeping'
import type { Mail } from '../hooks/memory'
import { keyOf } from '../hooks/project'
import { result } from '../hooks/result'
import { send } from '../hooks/send'
import { fileText, letterFile, newNews, newsFile, requestFile, runFile } from '../hooks/store'
import { BOX_SESSIONS_MAX, KEEP_DAYS, SENT_GRACE_MS, WAIT_KEEP_DAYS } from '../hooks/texts'
import { claimRun, take } from '../hooks/triage'
import type { Letter } from '../hooks/types'
import { ROOT } from './disk'
import { A, B, C, idsOf, runOf, World } from './world'

const DAY = 86_400_000

/** A asked B, B's triage answered live to A's session: the reply is `sent` and on its way in A's mailbox. */
async function answered(w: World): Promise<{ a: Mail; t: Mail; request: string; reply: string; run: string }> {
  w.session('sA', A, 'a-main')
  const a = w.mail(A, 'sA')
  const sent = await send(a, { to: B, subject: 'Parser', text: 'Which file?', replyTo: null, needsReply: null })
  w.session('tB', B)
  const t = w.mail(B, 'tB', 'triage')
  const run = runOf(sent.text)
  await claimRun(t, run, false, 7)
  await take(t)
  const answer = await result(t, { request: null, outcome: 'answered', text: 'src/parser.ts', todoRef: null })
  return { a, t, request: idsOf(sent.text).letter, reply: /reply ([a-z0-9]+):/.exec(answer.text)?.[1] ?? '', run }
}

const put = async (w: World, id: string, change: (letter: Letter) => Letter): Promise<void> =>
  void (await w.disk.write(letterFile(w.dir(A), id), fileText(change(await w.letter(A, id)))))

test('A letter nobody took within SENT_GRACE_MS becomes waiting with a reply news: sent, and written by an author that is gone', async () => {
  const w = new World()
  const { a, reply } = await answered(w)
  expect([(await w.letter(A, reply)).state, (await w.box(A)).transit]).toEqual(['sent', [reply]])
  await housekeeping(a, await a.host.live())
  expect([(await w.letter(A, reply)).state, (await w.box(A)).transit]).toEqual(['sent', [reply]])
  w.disk.t += SENT_GRACE_MS + 1
  await housekeeping(a, await a.host.live())
  expect([(await w.letter(A, reply)).state, (await w.box(A)).transit]).toEqual(['waiting', []])
  expect((await w.news(A)).items.map(n => [n.kind, n.state, n.letter])).toEqual([['reply', 'pending', { box: keyOf(A), letter: reply }]])

  const v = new World()
  const second = await answered(v)
  await put(v, second.reply, l => ({ ...l, state: 'written' }))
  v.disk.t += SENT_GRACE_MS + 1
  await housekeeping(second.a, await second.a.host.live())
  expect([(await v.letter(A, second.reply)).state, (await v.news(A)).items.map(n => n.kind)]).toEqual(['waiting', ['reply']])
})

test('A letter taken by a session that is gone waits again; one that left the three states leaves the transit list', async () => {
  const w = new World()
  const { a, reply } = await answered(w)
  await put(w, reply, l => ({ ...l, state: 'taken', takenBy: 'gone' }))
  await housekeeping(a, await a.host.live())
  expect([(await w.letter(A, reply)).state, (await w.box(A)).transit, (await w.news(A)).items.map(n => n.kind)]).toEqual(['waiting', [], ['reply']])

  const v = new World()
  const second = await answered(v)
  await put(v, second.reply, l => ({ ...l, state: 'read' }))
  await housekeeping(second.a, await second.a.host.live())
  expect([(await v.box(A)).transit, (await v.news(A)).items]).toEqual([[], []])
})

test('A finishing launch whose session is gone and that the box no longer names becomes done', async () => {
  const w = new World()
  const { t, run } = await answered(w)
  expect(await take(t)).toMatchObject({ ok: true })
  expect([(await w.run(B, run)).state, (await w.box(B)).triageRun]).toEqual(['finishing', null])
  w.close('tB')
  w.session('sB', B, 'b-main')
  const b = w.mail(B, 'sB')
  await housekeeping(b, await b.host.live())
  expect((await w.run(B, run)).state).toBe('done')
})

test('A launch that never started fails with a news; a working one with no result is lost', async () => {
  const w = new World()
  const { run } = await answered(w)
  const started = await w.run(B, run)
  await w.disk.write(runFile(w.dir(B), 'zzzzzzzzzzz1'), fileText({ ...started, id: 'zzzzzzzzzzz1', state: 'launched', session: null, results: 0 }))
  await w.disk.write(runFile(w.dir(B), 'zzzzzzzzzzz2'), fileText({ ...started, id: 'zzzzzzzzzzz2', state: 'working', session: 'gone', results: 0 }))
  w.disk.t += 10 * 60_000
  w.session('sB', B)
  const b = w.mail(B, 'sB')
  await housekeeping(b, await b.host.live())
  expect([(await w.run(B, 'zzzzzzzzzzz1')).state, (await w.run(B, 'zzzzzzzzzzz1')).failure]).toEqual(['failed', 'did not start'])
  expect([(await w.run(B, 'zzzzzzzzzzz2')).state, (await w.run(B, 'zzzzzzzzzzz2')).failure]).toEqual(['failed', 'lost'])
  expect((await w.news(B)).items.map(n => [n.kind, n.run])).toEqual([['launchFailed', 'zzzzzzzzzzz1']])
  // the launch the box names and whose session lives is not touched
  expect([(await w.run(B, run)).state, (await w.run(B, run)).failure, (await w.run(B, run)).session, (await w.box(B)).triageRun]).toEqual(['working', null, 'tB', run])
})

test('The marks follow the setting, the session is recorded, news of a gone session return, gone sessions leave the box', async () => {
  const w = new World()
  await w.setBox(B, box => {
    const sessions = Object.create(null) as typeof box.sessions
    sessions.gone = { name: 'old', at: 1 }
    return { ...box, sessions, holdsAt: w.disk.t, holdsBy: 'sB' }
  })
  await w.disk.write(newsFile(w.dir(B)), fileText({ dropped: 0, items: [{ ...newNews(w.disk, 'launchFailed', { text: 'x' }), state: 'carried', carriedBy: { session: 'gone', at: 1 } }] }))
  w.session('sB', B, 'b-main')
  const b = w.mail(B, 'sB')
  b.mem.holds = true
  await housekeeping(b, await b.host.live())
  let box = await w.box(B)
  expect([box.holdsAt, box.holdsBy, b.mem.holds, box.lastSessionAt, Object.keys(box.sessions), box.sessions.sB?.name]).toEqual([null, null, false, w.disk.t, ['sB'], 'b-main'])
  expect((await w.news(B)).items.map(n => [n.state, n.carriedBy])).toEqual([['pending', null]])

  w.inbound.set('sB', 'refuse')
  await housekeeping(b, await b.host.live())
  box = await w.box(B)
  expect([box.refusesBy, b.mem.refuses]).toEqual(['sB', true])
  w.inbound.set('sB', 'hold')
  await housekeeping(b, await b.host.live())
  box = await w.box(B)
  expect([box.refusesBy, b.mem.refuses, box.holdsBy, b.mem.holds]).toEqual([null, false, 'sB', true])

  // a triage session does no housekeeping
  const at = w.disk.written.length
  const t = w.mail(B, 'tB', 'triage')
  await housekeeping(t, await t.host.live())
  expect(w.disk.written.length).toBe(at)
})

test('The box keeps the newest BOX_SESSIONS_MAX live sessions', async () => {
  const w = new World()
  for (let i = 0; i < BOX_SESSIONS_MAX + 3; i++) {
    w.session(`s${i}`, B)
    w.disk.t += 1_000
    const m = w.mail(B, `s${i}`)
    await housekeeping(m, await m.host.live())
  }
  const names = Object.keys((await w.box(B)).sessions)
  expect([names.length, names.includes('s0'), names.includes(`s${BOX_SESSIONS_MAX + 2}`)]).toEqual([BOX_SESSIONS_MAX, false, true])
})

test('The retention sweep removes a closed request with its letters after KEEP_DAYS, at most once a day', async () => {
  const w = new World()
  const { a, request, reply } = await answered(w)
  await put(w, reply, l => ({ ...l, state: 'read' }))
  const live = await a.host.live()
  await sweep(a, live)
  expect(await w.disk.read(sweepFile(ROOT))).toBe(`${w.disk.t}\n`)
  expect((await w.request(B, request)).state).toBe('closed')

  // within a day nothing runs, whatever the age
  w.disk.t += KEEP_DAYS * DAY - 60_000
  const at = w.disk.written.length
  w.disk.t += 2 * 60_000
  await w.disk.write(sweepFile(ROOT), `${w.disk.t - 1_000}\n`)
  await sweep(a, live)
  expect(w.disk.written.length).toBe(at + 1)
  expect(await w.disk.read(requestFile(w.dir(B), request))).not.toBe(null)

  w.disk.t += DAY
  await sweep(a, live)
  expect(await w.disk.read(requestFile(w.dir(B), request))).toBe(null)
  expect(await w.disk.read(letterFile(w.dir(B), request))).toBe(null)
  expect(await w.disk.read(letterFile(w.dir(A), reply))).toBe(null)
  // the launch that ended then goes too; a live session's box stays
  expect((await w.box(A)).path).toBe(A)
})

test('The sweep keeps a read letter an open request still points to', async () => {
  const w = new World()
  w.session('sA', A, 'a-main')
  const a = w.mail(A, 'sA')
  const sent = await send(a, { to: B, subject: 'Flag', text: 'Add it', replyTo: null, needsReply: null })
  const id = idsOf(sent.text).letter
  w.session('tB', B)
  const t = w.mail(B, 'tB', 'triage')
  await claimRun(t, runOf(sent.text), false, 7)
  await take(t)
  const answer = await result(t, { request: null, outcome: 'todo', text: 'Later', todoRef: null })
  const reply = /reply ([a-z0-9]+):/.exec(answer.text)?.[1] ?? ''
  await put(w, reply, l => ({ ...l, state: 'read' }))
  w.disk.t += (KEEP_DAYS + 1) * DAY
  await sweep(a, await a.host.live())
  expect((await w.request(B, id)).state).toBe('todo')
  expect((await w.letter(A, reply)).state).toBe('read')
  expect((await w.letter(B, id)).id).toBe(id)
})

test('What the own session took or carries stays its own when its registry row is missing', async () => {
  const w = new World()
  const { a, reply } = await answered(w)
  await put(w, reply, l => ({ ...l, state: 'taken', takenBy: 'sA' }))
  await w.disk.write(newsFile(w.dir(A)), fileText({ dropped: 0, items: [{ ...newNews(w.disk, 'launchFailed', { text: 'x' }), state: 'carried', carriedBy: { session: 'sA', at: 1 } }] }))
  w.close('sA')
  await housekeeping(a, await a.host.live())
  expect([(await w.letter(A, reply)).state, (await w.box(A)).transit, (await w.news(A)).items.map(n => n.state)]).toEqual(['taken', [reply], ['carried']])
})

test('Housekeeping frees a request and the mailbox of a triage session that is gone, and tells the other sessions its news', async () => {
  const w = new World()
  const { a, t, run } = await answered(w)
  const second = await send(a, { to: B, subject: 'Second', text: 'And this?', replyTo: null, needsReply: null })
  const id = idsOf(second.text).letter
  await take(t)
  expect([(await w.request(B, id)).state, (await w.box(B)).triageRun]).toEqual(['triage', run])
  const started = await w.run(B, run)
  await w.disk.write(runFile(w.dir(B), 'zzzzzzzzzzz1'), fileText({ ...started, id: 'zzzzzzzzzzz1', state: 'launched', session: null, results: 0 }))
  w.close('tB')
  w.disk.t += 10 * 60_000
  w.session('sB', B)
  w.session('sB2', B)
  await w.setBox(B, box => ({ ...box, sessions: Object.assign(Object.create(null), box.sessions, { sB2: { name: 'two', at: w.disk.t } }) }))
  const b = w.mail(B, 'sB')
  const at = w.sends.length
  await housekeeping(b, await b.host.live())
  const box = await w.box(B)
  expect([(await w.request(B, id)).state, box.triageRun, Object.keys(box.sessions).sort()]).toEqual(['new', null, ['sB', 'sB2']])
  expect(w.sends.slice(at).map(s => s.to)).toEqual(['sB2'])
})

test('The sweep keeps a closed request a news nobody was told names, and the mail of a project that has a session', async () => {
  const w = new World()
  w.session('sA', A, 'a-main')
  const a = w.mail(A, 'sA')
  const sent = await send(a, { to: B, subject: 'FYI', text: 'We renamed it', replyTo: null, needsReply: null })
  const id = idsOf(sent.text).letter
  w.session('tB', B)
  const t = w.mail(B, 'tB', 'triage')
  const run = runOf(sent.text)
  await claimRun(t, run, false, 7)
  await take(t)
  await result(t, { request: null, outcome: 'noted', text: null, todoRef: null })
  const asked = await send(a, { to: C, subject: 'Waits', text: 'Anyone?', replyTo: null, needsReply: null })
  const waits = idsOf(asked.text).letter
  expect([(await w.request(B, id)).state, (await w.news(B)).items.map(n => `${n.kind}:${n.state}`)]).toEqual(['closed', ['noted:pending']])

  w.disk.t += (WAIT_KEEP_DAYS + 1) * DAY
  await sweep(a, await a.host.live())
  // untold news keep the closed request and its letter; the launch still at work stays; C never had a session, so its
  // new request is past the waiting term
  expect([(await w.request(B, id)).state, (await w.letter(B, id)).id, (await w.run(B, run)).state]).toEqual(['closed', id, 'working'])
  expect(await w.disk.read(requestFile(w.dir(C), waits))).toBe(null)

  // told, the request goes with the next sweep
  const news = await w.news(B)
  await w.disk.write(newsFile(w.dir(B)), fileText({ ...news, items: news.items.map(n => ({ ...n, state: 'told' })) }))
  w.disk.t += DAY + 1
  await sweep(a, await a.host.live())
  expect([await w.disk.read(requestFile(w.dir(B), id)), await w.disk.read(letterFile(w.dir(B), id))]).toEqual([null, null])
})

test('The sweep leaves the waiting mail of a project with a live session and a read letter that is not old yet', async () => {
  const w = new World()
  const { a, reply } = await answered(w)
  const asked = await send(a, { to: C, subject: 'Waits', text: 'Anyone?', replyTo: null, needsReply: null })
  const waits = idsOf(asked.text).letter
  w.session('sC', C)
  w.disk.t += (WAIT_KEEP_DAYS + 1) * DAY
  await put(w, reply, l => ({ ...l, state: 'read', stateAt: w.disk.t - DAY }))
  await sweep(a, await a.host.live())
  expect([(await w.request(C, waits)).state, (await w.letter(C, waits)).id, (await w.letter(A, reply)).state]).toEqual(['new', waits, 'read'])
})
