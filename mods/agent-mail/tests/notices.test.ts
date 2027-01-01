// [PL_MAIL_P4] [SP_MAIL_05_01] HostNotice: the host's notice about a live letter never reaches the sender's model.

import { expect, test } from 'claude-code/testing'
import { liveSend } from '../hooks/live'
import type { Mail } from '../hooks/memory'
import { hostNotice, NOTICE_HEAD, parseNotice } from '../hooks/notices'
import { keyOf } from '../hooks/project'
import { receive } from '../hooks/receive'
import { send } from '../hooks/send'
import { fileText, letterFile, newsFile, newsValid } from '../hooks/store'
import { LIVE_SENDS_MAX, newsPing, NOTICE_MATCH_MS } from '../hooks/texts'
import { claimRun, take } from '../hooks/triage'
import { A, B, idsOf, runOf, World } from './world'

const SOCK = '/run/cc/sA.sock'
const notice = (words: string, msg: string, socket = SOCK): string =>
  `${NOTICE_HEAD} Your message to another session was ${words} (recipient: uds:${socket}; msg_id: ${msg}). Not delivered to that session's Claude.`

/** B's main session sent one live reply to A's session `sA`. */
async function replied(w: World): Promise<{ a: Mail; b: Mail; ask: string; id: string }> {
  w.session('sA', A, 'a-main')
  const a = w.mail(A, 'sA')
  const sent = await send(a, { to: B, subject: 'Where is the parser?', text: 'Which file?', replyTo: null, needsReply: null })
  w.session('tB', B)
  const t = w.mail(B, 'tB', 'triage')
  await claimRun(t, runOf(sent.text), false, 7)
  await take(t)
  w.session('sB', B, 'b-main')
  const b = w.mail(B, 'sB')
  const ask = idsOf(sent.text).letter
  const reply = await send(b, { to: null, subject: null, text: 'In src/parser.ts', replyTo: ask, needsReply: null })
  return { a, b, ask, id: idsOf(reply.text).letter }
}

test('The notice is read by its words, its recipient socket and its message id', () => {
  expect(parseNotice(notice('refused', 'm1'))).toEqual({ socket: SOCK, msgId: 'm1', kind: 'refused' })
  expect(parseNotice(notice('denied by the recipient user', 'm1'))?.kind).toBe('refused')
  expect(parseNotice(notice('held by that session', 'm1'))?.kind).toBe('held')
  expect(parseNotice(notice('approved and released to that session', 'm1'))?.kind).toBe('approved')
  expect(parseNotice(notice('not approved before expiry', 'm1'))?.kind).toBe('expired')
  expect(parseNotice(notice('lost on the way', 'm1'))?.kind).toBe('unknown')
  expect(parseNotice(`${NOTICE_HEAD} Your message to another session was refused.`)).toBe(null)
  expect(parseNotice(`Note: ${notice('refused', 'm1')}`)).toBe(null)
})

test('A refusal of a live letter is taken from the model and the letter is refused; a second notice finds no record', async () => {
  const w = new World()
  const { b, id } = await replied(w)
  expect(b.mem.liveSends.map(e => [e.socket, e.letter?.letter, e.msgId])).toEqual([[SOCK, id, null]])
  expect(await hostNotice(b, notice('refused', 'm1'))).toBe('drop')
  expect((await w.letter(A, id)).state).toBe('refused')
  expect(b.mem.liveSends).toEqual([])
  expect(w.logs.at(-1)).toBe(`agent-mail: the letter to project ${A} was refused there: Where is the parser?`)
  expect(await hostNotice(b, notice('refused', 'm1'))).toBe('pass')
})

test('A notice about a message the mod did not send goes on unchanged', async () => {
  const w = new World()
  const { b, id } = await replied(w)
  expect(await hostNotice(b, notice('refused', 'm1', '/run/cc/other.sock'))).toBe('pass')
  expect(await hostNotice(b, 'Some other prompt')).toBe('pass')
  expect([(await w.letter(A, id)).state, b.mem.liveSends.length]).toEqual(['sent', 1])
})

test('Two letters to one session: the first notice takes the oldest record, a later one with its id the same record', async () => {
  const w = new World()
  const { b, ask, id } = await replied(w)
  const second = idsOf((await send(b, { to: null, subject: null, text: 'And tests', replyTo: ask, needsReply: null })).text).letter
  expect(await hostNotice(b, notice('held by that session', 'm1'))).toBe('drop')
  expect(b.mem.liveSends.map(e => [e.letter?.letter, e.msgId])).toEqual([[id, 'm1'], [second, null]])
  expect([(await w.letter(A, id)).state, (await w.letter(A, second)).state]).toEqual(['sent', 'sent'])
  await w.setBox(A, box => ({ ...box, sessions: { sA: { name: 'a-main', at: 1 } } }))
  expect(await hostNotice(b, notice('not approved before expiry', 'm1'))).toBe('drop')
  expect([(await w.letter(A, id)).state, (await w.letter(A, second)).state]).toEqual(['waiting', 'sent'])
  const news = (await w.news(A)).items
  expect(news.map(n => [n.kind, n.letter?.letter])).toEqual([['reply', id]])
  // the recipient project's live session hears of the news
  expect([w.sends.at(-1)?.to, w.sends.at(-1)?.text]).toEqual(['sA', newsPing(news[0]?.id ?? '')])
  // the ping is a live send of the mod too, with no letter behind it
  expect(b.mem.liveSends.map(e => e.letter?.letter)).toEqual([second, undefined])
  // an expiry of a letter that is no longer `sent` moves nothing
  await w.disk.write(letterFile(w.dir(A), second), fileText({ ...(await w.letter(A, second)), state: 'read' }))
  expect(await hostNotice(b, notice('not approved before expiry', 'm2'))).toBe('drop')
  expect([(await w.letter(A, second)).state, (await w.news(A)).items.length, b.mem.liveSends.length]).toEqual(['read', 1, 1])
})

test('A hold and a notice not recognised are taken from the model and close nothing', async () => {
  const w = new World()
  const { b, id } = await replied(w)
  expect(await hostNotice(b, notice('lost on the way', 'm1'))).toBe('drop')
  expect(await hostNotice(b, notice('held by that session', 'm1'))).toBe('drop')
  expect([(await w.letter(A, id)).state, b.mem.liveSends.length]).toEqual(['sent', 1])
})

test('A record with a message id outlives NOTICE_MATCH_MS, one without it does not', async () => {
  const w = new World()
  const { b, id } = await replied(w)
  await hostNotice(b, notice('held by that session', 'm1'))
  w.disk.t += NOTICE_MATCH_MS + 1
  expect(await hostNotice(b, notice('approved and released to that session', 'm1'))).toBe('drop')
  expect([(await w.letter(A, id)).state, b.mem.liveSends.length]).toEqual(['sent', 0])

  const v = new World()
  const other = await replied(v)
  v.disk.t += NOTICE_MATCH_MS + 1
  expect(await hostNotice(other.b, notice('refused', 'm2'))).toBe('pass')
  expect([(await v.letter(A, other.id)).state, other.b.mem.liveSends.length]).toEqual(['sent', 0])
})

test('A letter the recipient\'s person denied is refused while it waits as news, unless a live session carries that news', async () => {
  for (const by of [null, 'sA', 'gone']) {
    const carried = by === 'sA'
    const w = new World()
    const { a, b, id } = await replied(w)
    // the recipient's mod shelved the letter: its project holds letters
    w.inbound.set('sA', 'hold')
    await receive(a, `<cross-session-message from="uds:x" from-name="b" from-mode="bypass">\n${w.sends.at(-1)?.text ?? ''}\n</cross-session-message>`)
    expect((await w.letter(A, id)).state).toBe('waiting')
    if (by !== null) {
      const news = await w.news(A)
      await w.disk.write(newsFile(w.dir(A)), fileText({ ...news, items: news.items.map(n => ({ ...n, state: 'carried', carriedBy: { session: by, at: 1 } })) }))
    }
    expect(await hostNotice(b, notice('denied by the recipient user', 'm1'))).toBe('drop')
    expect((await w.letter(A, id)).state).toBe(carried ? 'waiting' : 'refused')
    expect(b.mem.liveSends).toEqual([])
    const item = (await w.news(A)).items[0]
    expect(item !== undefined && newsValid(item, { letter: (await w.letter(A, id)).state })).toBe(carried)
  }
})

test('The records of live sends are bounded: the oldest leaves', async () => {
  const w = new World()
  const { b, id } = await replied(w)
  const letter = await w.letter(A, id)
  const live = await b.host.live()
  for (let n = 0; n < LIVE_SENDS_MAX; n++) await liveSend(b, keyOf(A), { ...letter, id: `x${String(n).padStart(11, '0')}` }, 'sA', live)
  expect(b.mem.liveSends.length).toBe(LIVE_SENDS_MAX)
  expect(b.mem.liveSends.some(e => e.letter?.letter === id)).toBe(false)
})
