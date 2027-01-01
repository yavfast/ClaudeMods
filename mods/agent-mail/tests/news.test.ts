// [PL_MAIL_P5] [SP_MAIL_05_01] News: the start report, the news with the person's prompt, the mod's own news turn and
// the end of a turn that carried news.

import { expect, test } from 'claude-code/testing'
import type { Mail } from '../hooks/memory'
import { keyOf } from '../hooks/project'
import { newsCheck, personPrompt, startReport, turnEnd } from '../hooks/news'
import { result } from '../hooks/result'
import { send } from '../hooks/send'
import { fileText, newNews, newsFile } from '../hooks/store'
import { holdLine, NEWS_CONTEXT_MAX, NEWS_LETTER_MAX, TOOL } from '../hooks/texts'
import { claimRun, take } from '../hooks/triage'
import type { NewsItem } from '../hooks/types'
import { A, B, idsOf, runOf, World } from './world'

/** A asked B and B's triage session made a todo of it: B's mailbox has a pending `todo` news. */
async function todoIn(w: World, subject = 'Add a flag'): Promise<{ a: Mail; t: Mail; id: string }> {
  if (!w.rows.some(r => r.session === 'sA')) w.session('sA', A, 'a-main')
  const a = w.mail(A, 'sA')
  const sent = await send(a, { to: B, subject, text: 'Please add --dry-run', replyTo: null, needsReply: null })
  const id = idsOf(sent.text).letter
  w.close('tB')
  w.session('tB', B)
  const t = w.mail(B, 'tB', 'triage')
  await claimRun(t, runOf(sent.text), false, 7)
  await take(t)
  await result(t, { request: null, outcome: 'todo', text: 'Will do', todoRef: 'TD_1' })
  w.close('tB')
  return { a, t, id }
}

const main = (w: World, id = 'sB'): Mail => {
  w.session(id, B, `${id}-name`)
  return w.mail(B, id)
}
const live = (m: Mail) => m.host.live()
const states = async (w: World, project = B): Promise<string[]> => (await w.news(project)).items.map(n => `${n.kind}:${n.state}`)
const addNews = async (w: World, project: string, items: NewsItem[]): Promise<void> => {
  const news = await w.news(project)
  await w.disk.write(newsFile(w.dir(project)), fileText({ ...news, items: [...news.items, ...items] }))
}

test('A free session takes pending news into one turn of the mod; an answered turn makes them told', async () => {
  const w = new World()
  const { id } = await todoIn(w)
  const b = main(w)
  const prompts: string[] = []
  await newsCheck(b, await live(b), async text => (prompts.push(text), true))
  expect(prompts.length).toBe(1)
  expect(prompts[0]?.includes(`- a new todo from a letter: request ${id} "Add a flag" from project a, todo TD_1`)).toBe(true)
  expect(prompts[0]?.includes('Tell the person what came')).toBe(true)
  expect(prompts[0]?.includes(TOOL)).toBe(true)
  expect([await states(w), b.mem.newsTurnUsed, b.mem.carrying.length]).toEqual([['todo:carried'], true, 1])
  expect((await w.news(B)).items[0]?.carriedBy?.session).toBe('sB')

  // a second news before the person speaks starts no turn: it rides with the person's next prompt
  await todoIn(w, 'Second')
  await turnEnd(b, true)
  expect(await states(w)).toEqual(['todo:told', 'todo:pending'])
  await newsCheck(b, await live(b), async text => (prompts.push(text), true))
  expect(prompts.length).toBe(1)
  const prompt = await personPrompt(b, await live(b))
  expect(prompt?.context.includes('"Second"')).toBe(true)
  expect(prompt?.context.includes('Tell the person what came')).toBe(false)
  expect([await states(w), b.mem.newsTurnUsed]).toEqual([['todo:told', 'todo:carried'], false])
})

test('News return to pending after a turn with no answer of the model and after a dropped prompt', async () => {
  const w = new World()
  await todoIn(w)
  const b = main(w)
  await personPrompt(b, await live(b))
  expect(await states(w)).toEqual(['todo:carried'])
  await turnEnd(b, false)
  expect([await states(w), b.mem.carrying]).toEqual([['todo:pending'], []])

  await newsCheck(b, await live(b), async () => false)
  expect([await states(w), b.mem.carrying]).toEqual([['todo:pending'], []])
  const prompt = await personPrompt(b, await live(b))
  await prompt?.dropped()
  expect([await states(w), b.mem.carrying]).toEqual([['todo:pending'], []])
})

test('A busy session and a triage session start no news turn', async () => {
  const w = new World()
  const { t } = await todoIn(w)
  const b = main(w)
  b.mem.turn.running = true
  let n = 0
  await newsCheck(b, await live(b), async () => (n++, true))
  await newsCheck(t, await live(t), async () => (n++, true))
  expect([n, await states(w)]).toEqual([0, ['todo:pending']])
})

test('A news item that is no longer true is removed and goes into no list', async () => {
  const w = new World()
  const { id } = await todoIn(w)
  const b = main(w)
  await result(b, { request: id, outcome: 'done', text: 'Done', todoRef: null })
  await addNews(w, B, [{ ...newNews(w.disk, 'todo', { request: id }) }])
  expect(await personPrompt(b, await live(b))).toBe(null)
  expect((await w.news(B)).items).toEqual([])
  expect(await startReport(b)).toEqual([])
})

test('The list holds what fits NEWS_CONTEXT_MAX and counts the rest, which stays pending', async () => {
  const w = new World()
  await w.setBox(B, box => box)
  await addNews(w, B, Array.from({ length: 30 }, (_, i) => newNews(w.disk, 'launchFailed', { run: null, text: `${i} `.padEnd(480, 'x') })))
  const b = main(w)
  const prompt = await personPrompt(b, await live(b))
  const carried = (await w.news(B)).items.filter(n => n.state === 'carried').length
  expect(carried > 1 && carried < 30).toBe(true)
  expect(prompt?.context.includes(`… ${30 - carried} more news items`)).toBe(true)
  expect((prompt?.context.length ?? 0) < NEWS_CONTEXT_MAX + 1_000).toBe(true)
  expect((await w.news(B)).items.filter(n => n.state === 'pending').length).toBe(30 - carried)
})

/** B replied to A's session after it closed: A's mailbox has a waiting letter and a pending `reply` news. */
async function orphanReply(w: World, text: string): Promise<{ letter: string }> {
  w.session('sA', A, 'a-main')
  const a = w.mail(A, 'sA')
  const sent = await send(a, { to: B, subject: 'Parser', text: 'Which file?', replyTo: null, needsReply: null })
  w.session('tB', B)
  const t = w.mail(B, 'tB', 'triage')
  await claimRun(t, runOf(sent.text), false, 7)
  await take(t)
  w.close('sA')
  const answer = await result(t, { request: null, outcome: 'answered', text, todoRef: null })
  return { letter: /reply ([a-z0-9]+):/.exec(answer.text)?.[1] ?? '' }
}

test('A reply for a session that is gone rides with the news; told, its letter is read', async () => {
  const w = new World()
  const { letter } = await orphanReply(w, 'In src/parser.ts')
  expect([await states(w, A), (await w.letter(A, letter)).state]).toEqual([['reply:pending'], 'waiting'])
  w.session('sA2', A)
  const a = w.mail(A, 'sA2')
  const report = await startReport(a)
  expect(report.some(l => l.includes('replies for sessions that are gone'))).toBe(true)
  expect(await startReport(a)).toEqual([])
  const prompt = await personPrompt(a, await live(a))
  expect(prompt?.context.includes(`letter ${letter} from project b`)).toBe(true)
  expect(prompt?.context.includes('| In src/parser.ts')).toBe(true)
  await turnEnd(a, true)
  expect([await states(w, A), (await w.letter(A, letter)).state]).toEqual([['reply:told'], 'read'])
})

test('A long letter in the news is cut, and the line names the letter for the book', async () => {
  const w = new World()
  const { letter } = await orphanReply(w, 'y'.repeat(NEWS_LETTER_MAX + 500))
  w.session('sA2', A)
  const a = w.mail(A, 'sA2')
  const prompt = await personPrompt(a, await live(a))
  expect(prompt?.context.includes(`… the letter is cut; the whole: ${TOOL} with {"op":"book","letter":"${letter}"}`)).toBe(true)
  expect(prompt?.context.includes('y'.repeat(NEWS_LETTER_MAX + 1))).toBe(false)
  expect(prompt?.context.includes('y'.repeat(NEWS_LETTER_MAX))).toBe(true)
})

test('A session of a project that holds letters tells no reply news: the prompt has the todo, the report their count', async () => {
  const w = new World()
  const { id } = await todoIn(w)
  const own = keyOf(B)
  await addNews(w, B, [newNews(w.disk, 'reply', { letter: { box: own, letter: id } }), newNews(w.disk, 'threadReply', { request: id, letter: { box: own, letter: id } })])
  // the reply news names a letter that waits
  const l = await w.letter(B, id)
  await w.disk.write(`${w.dir(B)}/letters/${id}.json`, fileText({ ...l, state: 'waiting' }))
  const b = main(w)
  w.inbound.set('sB', 'hold')
  const report = await startReport(b)
  expect(report.includes(holdLine(2))).toBe(true)
  expect(report.some(l2 => l2.includes('open todos from letters'))).toBe(true)
  expect(report.some(l2 => l2.includes('replies'))).toBe(true)
  expect(report.some(l2 => l2.includes('replies for sessions') || l2.includes('replies of senders'))).toBe(false)
  const prompt = await personPrompt(b, await live(b))
  expect(prompt?.context.includes('a new todo from a letter')).toBe(true)
  expect(prompt?.context.includes('replied')).toBe(false)
  expect([await states(w), b.mem.holds, (await w.box(B)).holdsBy]).toEqual([['todo:carried', 'reply:pending', 'threadReply:pending'], true, 'sB'])

  // the setting is lifted: the held news go the ordinary way
  await turnEnd(b, true)
  w.inbound.set('sB', 'accept')
  const next = await personPrompt(b, await live(b))
  expect(next?.context.includes('the sender replied in the thread')).toBe(true)
  expect([await states(w), b.mem.holds, (await w.box(B)).holdsBy]).toEqual([['todo:told', 'reply:carried', 'threadReply:carried'], false, null])
})

test('The start report shows the open todos with the new ones marked, once; another session sees who took the news', async () => {
  const w = new World()
  const { id } = await todoIn(w)
  const b = main(w)
  const report = await startReport(b)
  expect(report[0]).toBe("agent-mail: mail of this project — 1 open todo from letters (1 new), 0 requests wait for you, 0 for another project's reply")
  expect(report.includes(`agent-mail:   "Add a flag" from a — request ${id}, TD_1 (new)`)).toBe(true)
  expect(w.logs.slice(-report.length)).toEqual(report)
  expect(b.mem.reported).toBe(true)

  await personPrompt(b, await live(b))
  const c = main(w, 'sB2')
  const before = w.logs.length
  let n = 0
  await newsCheck(c, await live(c), async () => (n++, true))
  await newsCheck(c, await live(c), async () => (n++, true))
  expect([n, w.logs.slice(before)]).toEqual([0, ['agent-mail: the mail news of this project went to session sB']])
})

test('A session of a project that refuses letters gets no news, no news turn and no report', async () => {
  const w = new World()
  await todoIn(w)
  const b = main(w)
  b.mem.refuses = true
  let n = 0
  await newsCheck(b, await live(b), async () => (n++, true))
  expect([await personPrompt(b, await live(b)), n, await startReport(b), await states(w)]).toEqual([null, 0, [], ['todo:pending']])
})

test('Two news checks at once start one turn', async () => {
  const w = new World()
  await todoIn(w)
  const b = main(w)
  let n = 0
  const l = await live(b)
  await Promise.all([newsCheck(b, l, async () => (n++, true)), newsCheck(b, l, async () => (n++, true))])
  expect([n, await states(w)]).toEqual([1, ['todo:carried']])
})
