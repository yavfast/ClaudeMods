// [PL_MAIL_P5] [SP_MAIL_05_01] Book: the overview, a thread, one letter. It writes nothing.

import { expect, test } from 'claude-code/testing'
import { book } from '../hooks/book'
import type { Mail } from '../hooks/memory'
import { result } from '../hooks/result'
import { send } from '../hooks/send'
import { fileText, letterFile, requestFile } from '../hooks/store'
import { BOOK_ROWS_MAX, LETTER_MAX, THREAD_VIEW_MAX } from '../hooks/texts'
import { runTool } from '../hooks/tool'
import { claimRun, take } from '../hooks/triage'
import { keyOf } from '../hooks/project'
import { A, B, C, idsOf, runOf, World } from './world'

/** A asked B; B's triage session made a todo of it and wrote back. */
async function exchanged(w: World): Promise<{ a: Mail; b: Mail; id: string; reply: string; run: string }> {
  w.session('sA', A, 'a-main')
  const a = w.mail(A, 'sA')
  const sent = await send(a, { to: B, subject: 'Add a flag', text: 'Please add --dry-run', replyTo: null, needsReply: null })
  w.session('tB', B)
  const t = w.mail(B, 'tB', 'triage')
  const run = runOf(sent.text)
  await claimRun(t, run, false, 7)
  await take(t)
  const answer = await result(t, { request: null, outcome: 'todo', text: 'Will do', todoRef: 'TD_1' })
  w.close('tB')
  w.session('sB', B, 'b-main')
  return { a, b: w.mail(B, 'sB'), id: idsOf(sent.text).letter, reply: /reply ([a-z0-9]+):/.exec(answer.text)?.[1] ?? '', run }
}

test('The overview lists the live projects, the sent letters with their state, the open requests, the launches and the todo paths; nothing is written', async () => {
  const w = new World()
  const { a, b, id, run } = await exchanged(w)
  w.session('sC', C)
  w.disk.files.set(`${B}/.claude/agent-mail.json`, JSON.stringify({ todoPaths: ['todo/'] }))
  const at = w.disk.written.length
  const mine = (await book(a, { thread: null, letter: null })).text
  expect(mine.includes('a — /p/a, 1 session (this project)')).toBe(true)
  expect(mine.includes('c — /p/c, 1 session')).toBe(true)
  expect(mine.includes(`${id} (request, thread ${id}) to b: "Add a flag" — read; request todo, todo TD_1`)).toBe(true)
  expect(mine.includes('b — /p/b')).toBe(true)

  const theirs = (await book(b, { thread: null, letter: null })).text
  expect(theirs.includes(`${id} from a: "Add a flag" — todo, todo TD_1`)).toBe(true)
  expect(theirs.includes(`${run}: working, session tB`)).toBe(true)
  expect(theirs.includes('  todo/')).toBe(true)
  expect(w.disk.written.length).toBe(at)
})

test('A list over BOOK_ROWS_MAX rows ends with the count of the rest', async () => {
  const w = new World()
  w.session('sA', A)
  const a = w.mail(A, 'sA')
  for (let i = 0; i < BOOK_ROWS_MAX + 2; i++) await send(a, { to: B, subject: `S${i}`, text: 'T', replyTo: null, needsReply: null })
  const text = (await book(a, { thread: null, letter: null })).text
  expect(text.includes('… and 2 more')).toBe(true)
  expect(text.includes(`"S${BOOK_ROWS_MAX + 1}"`)).toBe(true)
  expect(text.includes('"S1"')).toBe(false)
})

test('A thread is shown from either side, in order, with the state of its request', async () => {
  const w = new World()
  const { a, b, id, reply } = await exchanged(w)
  for (const m of [a, b]) {
    const text = (await book(m, { thread: id, letter: null })).text
    expect(text.split('\n')[0]).toBe(`thread ${id}: request "Add a flag" from project a — todo, todo TD_1`)
    expect(text.indexOf(`letter ${id} (request, 1 of thread ${id})`) < text.indexOf(`letter ${reply} (reply, 2 of thread ${id})`)).toBe(true)
    expect(text.includes('Please add --dry-run')).toBe(true)
    expect(text.includes('Accepted as a todo of project b.\nWill do')).toBe(true)
  }
  expect(await book(a, { thread: 'zzzzzzzzzzzz', letter: null })).toMatchObject({ ok: false, code: 'NO_LETTER' })
})

test('A thread over THREAD_VIEW_MAX keeps the first letter and the newest whole and cuts the older ones; a letter that is gone is a line', async () => {
  const w = new World()
  const { b, id, reply } = await exchanged(w)
  const first = await w.letter(B, id)
  const request = await w.request(B, id)
  const extra = ['zzzzzzzzzzz1', 'zzzzzzzzzzz2', 'zzzzzzzzzzz3', 'zzzzzzzzzzz4', 'zzzzzzzzzzz5']
  for (const [i, x] of extra.entries()) await w.disk.write(letterFile(w.dir(B), x), fileText({ ...first, id: x, kind: 'reply', seq: i + 2, text: `${i}`.repeat(LETTER_MAX) }))
  const [head, ...rest] = request.thread
  await w.disk.write(requestFile(w.dir(B), id), fileText({ ...request, thread: [head, ...extra.map(letter => ({ box: keyOf(B), letter })), ...rest] }))
  const text = (await book(b, { thread: id, letter: null })).text
  expect(extra.map(x => text.includes(`… letter ${x} is cut`))).toEqual([true, true, false, false, false])
  expect([text.includes('Please add --dry-run'), text.includes('Will do'), text.includes('4'.repeat(LETTER_MAX))]).toEqual([true, true, true])
  expect(text.length < THREAD_VIEW_MAX + 2_000).toBe(true)
  await w.disk.remove(letterFile(w.dir(A), reply))
  expect((await book(b, { thread: id, letter: null })).text.includes(`letter ${reply}: removed`)).toBe(true)
})

test('One letter comes whole from the own mailbox or by the journal of what was sent; an unknown one is NO_LETTER', async () => {
  const w = new World()
  const { a, id, reply } = await exchanged(w)
  const at = w.disk.written.length
  const own = await book(a, { thread: null, letter: reply })
  expect(own.text.endsWith('Accepted as a todo of project b.\nWill do')).toBe(true)
  const sent = await book(a, { thread: id, letter: id })
  expect(sent.text.split('\n')[0]?.startsWith(`letter ${id} (request, 1 of thread ${id}) from project a, session a-main, to project b`)).toBe(true)
  expect(sent.text.endsWith('Please add --dry-run')).toBe(true)
  expect(await book(a, { thread: null, letter: 'zzzzzzzzzzzz' })).toMatchObject({ ok: false, code: 'NO_LETTER' })
  expect(w.disk.written.length).toBe(at)
})

test('A letter id of another form is refused before any file is looked for', async () => {
  const w = new World()
  const { a } = await exchanged(w)
  const read = w.disk.read
  let reads = 0
  w.disk.read = async path => (reads++, read(path))
  expect(await runTool(a, { op: 'book', letter: '../x' }, false)).toMatchObject({ ok: false, code: 'BAD_INPUT' })
  expect(reads).toBe(0)
  expect((await runTool(a, { op: 'book' }, false)).ok).toBe(true)
})
