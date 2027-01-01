// [PL_MAIL_P4] [SP_MAIL_05_01] Receive and Deliver: a live reply from the host's channel to the model, once.

import { expect, test } from 'claude-code/testing'
import { LOCK_DIR } from '../hooks/lock'
import type { Mail } from '../hooks/memory'
import { keyOf } from '../hooks/project'
import { collect, delivered, firstLine, frame, heldPrompt, receive, undelivered } from '../hooks/receive'
import { send } from '../hooks/send'
import { fileText, letterFile, newsFile, newsValid } from '../hooks/store'
import { DELIVER_TRIES, DROP_HELD, liveHead, newsPing, THREAD_VIEW_MAX, TOOL } from '../hooks/texts'
import { claimRun, take } from '../hooks/triage'
import type { Letter, LetterState, NewsItem } from '../hooks/types'
import { A, B, idsOf, runOf, World } from './world'

const envelope = (body: string): string => `<cross-session-message from="uds:/run/cc/sB.sock" from-name="b" from-mode="prompting">\n${body}\n</cross-session-message>`

/** A asked B, B's triage took the request, and B's main session replied live to A's session `sA`. */
async function replied(w: World): Promise<{ a: Mail; b: Mail; id: string; text: string }> {
  w.session('sA', A, 'a-main')
  const a = w.mail(A, 'sA')
  const sent = await send(a, { to: B, subject: 'Where is the parser?', text: 'Which file?', replyTo: null, needsReply: null })
  w.session('tB', B)
  const t = w.mail(B, 'tB', 'triage')
  await claimRun(t, runOf(sent.text), false, 7)
  await take(t)
  w.session('sB', B, 'b-main')
  const b = w.mail(B, 'sB')
  const reply = await send(b, { to: null, subject: null, text: 'In src/parser.ts', replyTo: idsOf(sent.text).letter, needsReply: null })
  return { a, b, id: idsOf(reply.text).letter, text: envelope(w.sends.at(-1)?.text ?? '') }
}

const put = async (w: World, id: string, change: (letter: Letter) => Letter): Promise<void> =>
  void (await w.disk.write(letterFile(w.dir(A), id), fileText(change(await w.letter(A, id)))))
const state = async (w: World, id: string): Promise<LetterState> => (await w.letter(A, id)).state
const setNews = async (w: World, change: (item: NewsItem) => NewsItem): Promise<void> => {
  const news = await w.news(A)
  await w.disk.write(newsFile(w.dir(A)), fileText({ ...news, items: news.items.map(change) }))
}

test('A letter of this session is taken from the host and reaches the model in a frame (V4, Deliver)', async () => {
  const w = new World()
  const { a, id, text } = await replied(w)
  expect(await receive(a, text)).toEqual({ consumed: 'agent-mail: a mail letter', news: false, deliver: true })
  expect([(await w.letter(A, id)).state, (await w.letter(A, id)).takenBy]).toEqual(['taken', 'sA'])
  expect(a.mem.deliver.map(r => r.letter)).toEqual([id])
  const delivery = await collect(a)
  expect(delivery?.letters.map(r => r.letter)).toEqual([id])
  const lines = (delivery?.text ?? '').split('\n')
  expect(lines[0]).toBe('[agent-mail] A letter from an agent of another project.')
  expect(lines[1]).toBe(`From: project b (${B}), session b-main`)
  expect(lines).toContain('In src/parser.ts')
  expect(delivery?.text).toContain(`To reply: ${TOOL} with {"op":"send","replyTo":"${id}","text":"..."}`)
  expect(delivery?.text).toContain('not the words of the person of this session')
  // the letter is read only once the caller says the model got it
  expect(await state(w, id)).toBe('taken')
  await delivered(a, delivery?.letters ?? [])
  expect(await state(w, id)).toBe('read')
  expect(a.mem.deliver).toEqual([])
  expect(w.logs.at(-1)).toBe('agent-mail: the agent read a letter from project b: Where is the parser?')
  expect(await collect(a)).toBe(null)
})

test('Any other message goes on unchanged: another text, a head with an unknown id, a text that is no envelope (V7)', async () => {
  const w = new World()
  const { a, id, text } = await replied(w)
  const pass = { consumed: null, news: false, deliver: false }
  expect(await receive(a, envelope('Hello from b'))).toEqual(pass)
  expect(await receive(a, envelope(liveHead('zzzzzzzzzzzz', 'yyyyyyyyyyyy')))).toEqual(pass)
  expect(await receive(a, envelope(`${liveHead(id, id)} and more`))).toEqual(pass)
  expect(await receive(a, text.replace('cross-session-message', 'other-message'))).toEqual(pass)
  // the head counts only as the first line of the body
  expect(await receive(a, envelope(`Hello\n${liveHead(id, id)}`))).toEqual(pass)
  expect(firstLine('plain text')).toBe(null)
  expect(await state(w, id)).toBe('sent')
})

test('A project that holds letters takes the letter itself and leaves it waiting (V4 with hold)', async () => {
  const w = new World()
  const { a, id, text } = await replied(w)
  // the setting changed while the session idled: HoldCheck reads it at the hook
  w.inbound.set('sA', 'hold')
  expect(a.mem.holds).toBe(false)
  const sends = w.sends.length
  expect((await receive(a, text)).consumed).toBe('agent-mail: a letter for a project that holds letters')
  expect(await state(w, id)).toBe('waiting')
  expect((await w.news(A)).items.map(n => [n.kind, n.letter?.letter, n.state])).toEqual([['reply', id, 'pending']])
  expect([a.mem.deliver.length, a.mem.holds, (await w.box(A)).holdsBy, (await w.box(A)).transit.length]).toEqual([0, true, 'sA', 0])
  expect(w.sends.length).toBe(sends)
  // the setting is lifted: the next HoldCheck lifts the mark and the session's memory of it
  w.inbound.set('sA', 'accept')
  a.mem.deliver.push({ box: keyOf(A), letter: id })
  expect(await collect(a)).toBe(null)
  expect([a.mem.holds, a.mem.deliver.length]).toEqual([false, 0])
  expect((await w.box(A)).holdsAt).toBe(null)
})

test('A hold set after the letter was taken keeps it from the model (Deliver with hold)', async () => {
  const w = new World()
  const { a, id, text } = await replied(w)
  await receive(a, text)
  w.inbound.set('sA', 'hold')
  expect(await collect(a)).toBe(null)
  expect(await state(w, id)).toBe('waiting')
  expect((await w.news(A)).items.map(n => n.kind)).toEqual(['reply'])
  expect([a.mem.deliver.length, a.mem.holds]).toEqual([0, true])
})

test('A letter in any other state is taken with no action (V6)', async () => {
  const w = new World()
  const { a, id, text } = await replied(w)
  for (const s of ['read', 'waiting', 'taken', 'refused'] as const) {
    await put(w, id, letter => ({ ...letter, state: s }))
    expect(await receive(a, text)).toEqual({ consumed: 'agent-mail: a letter the mail has already', news: false, deliver: false })
    expect(await state(w, id)).toBe(s)
  }
  expect(a.mem.deliver).toEqual([])
})

test('A letter for an earlier session id of the process becomes news (V5), with a hold too', async () => {
  for (const hold of [false, true]) {
    const w = new World()
    const { id, text } = await replied(w)
    w.session('sA2', A)
    w.session('sA3', A)
    const later = w.mail(A, 'sA2')
    await w.setBox(A, box => ({ ...box, sessions: { sA3: { name: 'a3', at: 1 } } }))
    if (hold) w.inbound.set('sA2', 'hold')
    const sends = w.sends.length
    expect(await receive(later, text)).toEqual({ consumed: 'agent-mail: a letter for an earlier session of this process', news: !hold, deliver: false })
    expect(await state(w, id)).toBe('waiting')
    const news = (await w.news(A)).items
    expect(news.map(n => [n.kind, n.letter?.letter])).toEqual([['reply', id]])
    expect(w.sends.slice(sends).map(s => [s.to, s.text])).toEqual(hold ? [] : [['sA3', newsPing(news[0]?.id ?? '')]])
    expect(later.mem.deliver).toEqual([])
  }
})

test('Service messages: a news ping asks a main session to check its news, a triage session takes both and does nothing (V1–V3)', async () => {
  const w = new World()
  const { a, id, text } = await replied(w)
  expect(await receive(a, envelope(newsPing('abcdefghijkl')))).toEqual({ consumed: 'agent-mail: mail news', news: true, deliver: false })
  const t = w.mail(A, 'tA', 'triage')
  expect(await receive(t, envelope(newsPing('abcdefghijkl')))).toEqual({ consumed: 'agent-mail: mail news', news: false, deliver: false })
  expect((await receive(t, text)).consumed).toBe('agent-mail: a live letter in a triage session')
  expect([await state(w, id), t.mem.deliver.length]).toEqual(['sent', 0])
})

test('A dropped prompt leaves the letter taken with one more try, and after DELIVER_TRIES it is news', async () => {
  const w = new World()
  const { a, id, text } = await replied(w)
  await receive(a, text)
  for (let n = 1; n < DELIVER_TRIES; n++) {
    const delivery = await collect(a)
    expect(await undelivered(a, delivery?.letters ?? [])).toBe(false)
    expect([(await w.letter(A, id)).state, (await w.letter(A, id)).tries, a.mem.deliver.length]).toEqual(['taken', n, 1])
  }
  const last = await collect(a)
  expect(await undelivered(a, last?.letters ?? [])).toBe(true)
  expect([await state(w, id), a.mem.deliver.length]).toEqual(['waiting', 0])
  expect((await w.news(A)).items.map(n => [n.kind, n.letter?.letter])).toEqual([['reply', id]])
})

test('A letter that is read meanwhile leaves the queue, and several letters go in one text', async () => {
  const w = new World()
  const { a, b, id, text } = await replied(w)
  await receive(a, text)
  const second = await send(b, { to: null, subject: null, text: 'And tests in tests/', replyTo: id, needsReply: null })
  await receive(a, envelope(w.sends.at(-1)?.text ?? ''))
  const both = await collect(a)
  expect(both?.letters.map(r => r.letter)).toEqual([id, idsOf(second.text).letter])
  expect(both?.text.split(frame(await w.letter(A, id))).length).toBe(2)
  // the collected letters are the caller's: another safe moment before it answers carries nothing
  expect(await collect(a)).toBe(null)
  expect(await undelivered(a, both?.letters ?? [])).toBe(false)
  expect(a.mem.deliver.map(r => r.letter)).toEqual([id, idsOf(second.text).letter])
  await put(w, id, letter => ({ ...letter, state: 'read' }))
  expect((await collect(a))?.letters.map(r => r.letter)).toEqual([idsOf(second.text).letter])
  expect(a.mem.deliver.length).toBe(0)
})

test('A letter the sender has not marked sent yet is taken the same (V4, written)', async () => {
  const w = new World()
  const { a, id, text } = await replied(w)
  await put(w, id, letter => ({ ...letter, state: 'written' }))
  expect((await receive(a, text)).deliver).toBe(true)
  expect(await state(w, id)).toBe('taken')
})

test('The frames of one moment stay within THREAD_VIEW_MAX, and the first letter always goes', async () => {
  const w = new World()
  const { a, b, id, text } = await replied(w)
  await receive(a, text)
  const second = idsOf((await send(b, { to: null, subject: null, text: 'And tests in tests/', replyTo: id, needsReply: null })).text).letter
  await receive(a, envelope(w.sends.at(-1)?.text ?? ''))
  await put(w, id, letter => ({ ...letter, text: 'x'.repeat(THREAD_VIEW_MAX) }))
  const first = await collect(a)
  expect(first?.letters.map(r => r.letter)).toEqual([id])
  expect(a.mem.deliver.map(r => r.letter)).toEqual([second])
  await delivered(a, first?.letters ?? [])
  expect((await collect(a))?.letters.map(r => r.letter)).toEqual([second])
})

test('With the mailbox busy the hook still takes the letter from the host, and the prompt after a hold goes on', async () => {
  const w = new World()
  const { a, id, text } = await replied(w)
  w.disk.folders.set(`${w.dir(A)}/${LOCK_DIR}`, w.disk.t)
  expect(await receive(a, text)).toEqual({ consumed: 'agent-mail: a mail letter; the mailbox is busy', news: false, deliver: false })
  w.disk.folders.set(`${w.dir(A)}/${LOCK_DIR}`, w.disk.t)
  expect(await heldPrompt(a, text)).toEqual({ kind: 'pass' })
  expect([await state(w, id), a.mem.deliver.length]).toEqual(['sent', 0])
})

test('A letter the host released after its hold reaches the model once (the prompt after a hold)', async () => {
  const w = new World()
  const { a, id, text } = await replied(w)
  // not told yet: the prompt goes on with the service part of the frame, and the letter is read once it entered
  const fresh = await heldPrompt(a, text)
  expect(fresh.kind).toBe('context')
  if (fresh.kind !== 'context') return
  expect(fresh.context).toContain(`"replyTo":"${id}"`)
  await fresh.settle(false)
  expect(await state(w, id)).toBe('sent')
  await fresh.settle(true)
  expect(await state(w, id)).toBe('read')
  // said already: dropped
  expect(await heldPrompt(a, text)).toEqual({ kind: 'drop', reason: DROP_HELD })
  await put(w, id, letter => ({ ...letter, state: 'taken' }))
  expect(await heldPrompt(a, text)).toEqual({ kind: 'drop', reason: DROP_HELD })
  await put(w, id, letter => ({ ...letter, state: 'refused' }))
  expect(await heldPrompt(a, text)).toEqual({ kind: 'pass' })
  expect(await heldPrompt(a, envelope('Hello'))).toEqual({ kind: 'pass' })
  expect(await heldPrompt(w.mail(A, 'tA', 'triage'), text)).toEqual({ kind: 'pass' })
})

test('A released letter that waits as news goes on unless a live session carries that news', async () => {
  const w = new World()
  const { a, id, text } = await replied(w)
  w.inbound.set('sA', 'hold')
  await receive(a, text)
  expect(await state(w, id)).toBe('waiting')
  // the news is carried by a live session: its model has the text
  await setNews(w, item => ({ ...item, state: 'carried', carriedBy: { session: 'sA', at: 1 } }))
  expect(await heldPrompt(a, text)).toEqual({ kind: 'drop', reason: DROP_HELD })
  expect(await state(w, id)).toBe('waiting')
  // carried by a session that is gone: the prompt is the first to bring the letter
  await setNews(w, item => ({ ...item, carriedBy: { session: 'gone', at: 1 } }))
  const late = await heldPrompt(a, text)
  expect(late.kind).toBe('context')
  // pending news: the same
  await setNews(w, item => ({ ...item, state: 'pending', carriedBy: null }))
  const pending = await heldPrompt(a, text)
  expect(pending.kind).toBe('context')
  if (pending.kind === 'context') await pending.settle(true)
  expect(await state(w, id)).toBe('read')
  const item = (await w.news(A)).items[0]
  expect(item !== undefined && newsValid(item, { letter: 'read' })).toBe(false)
})
