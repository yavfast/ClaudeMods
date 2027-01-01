// [PL_MAIL_P2] [SP_MAIL_05_02] [SP_MAIL_05_04] The files of a mailbox: the reading rule, a spoiled box.json, the news bound.

import { expect, test } from 'claude-code/testing'
import { keyOf } from '../hooks/project'
import {
  appendNews, appendSent, boxDir, boxFile, emptyNews, ensureBox, fileText, listBoxes, loadNews, loadSent, newBox, newsFile, newsValid, parseBox, parseLetter, readBox,
  readLetter, writeBox, writeLetter, writeNews,
} from '../hooks/store'
import { liveHead, NEWS_MAX, newsPing, parseLiveHead, parseNewsPing, SENT_MAX } from '../hooks/texts'
import type { Letter, NewsItem, SentEntry } from '../hooks/types'
import { FakeDisk, ROOT, T0 } from './disk'

const ID = (n: number): string => n.toString(36).padStart(12, 'a')

const letter = (): Letter => ({
  id: ID(1), kind: 'request', thread: ID(1), threadBox: keyOf('/b'), seq: 1,
  from: { project: '/a', name: 'a', session: 's1', sessionName: null, role: 'main', run: null },
  to: { project: '/b', session: null }, subject: 'S', text: 'T', replyTo: null, forRequest: null, chain: [], chainCut: 0, needsReply: true,
  at: T0, state: 'written', stateAt: T0, takenBy: null, tries: 0,
})

const item = (n: number, state: NewsItem['state']): NewsItem => ({ id: ID(n), kind: 'noted', request: null, letter: null, run: null, text: null, at: T0 + n, state, carriedBy: null })

test('The reading rule: no file, a record, a field outside its enum, another version', async () => {
  const disk = new FakeDisk()
  const dir = boxDir(ROOT, keyOf('/b'))
  expect((await readLetter(disk, dir, ID(1))).kind).toBe('missing')
  await writeLetter(disk, dir, letter())
  expect(await readLetter(disk, dir, ID(1))).toEqual({ kind: 'ok', value: letter() })
  expect(parseLetter(fileText({ ...letter(), state: 'lost' })).kind).toBe('bad')
  expect(parseLetter(fileText({ ...letter(), tries: '0' })).kind).toBe('bad')
  expect(parseLetter(fileText(letter()).replace('"v": 1', '"v": 2')).kind).toBe('bad')
  expect(parseLetter('{oops').kind).toBe('bad')
  // an optional field of Party may be absent; a field another version added is left out
  const { sessionName: _s, run: _r, ...from } = letter().from
  expect(parseLetter(fileText({ ...letter(), from, extra: 1 }))).toEqual({ kind: 'ok', value: letter() })
})

test('A spoiled box.json goes aside and a new one is made with no triage run', async () => {
  const disk = new FakeDisk()
  const dir = boxDir(ROOT, keyOf('/b'))
  await disk.write(boxFile(dir), '{not json')
  const made = await ensureBox(disk, ROOT, '/b')
  expect(made.ok && [made.renewed, made.box.triageRun, made.box.path, made.box.name]).toEqual([true, null, '/b', 'b'])
  expect(disk.files.get(`${boxFile(dir)}.bad-${T0}`)).toBe('{not json')
  expect(parseBox(await disk.read(boxFile(dir))).kind).toBe('ok')
  const again = await ensureBox(disk, ROOT, '/b')
  expect(again.ok && again.renewed).toBe(false)
  expect(disk.debugs.length).toBe(1)
})

test('A folder whose record names another project is nobody\'s mailbox', async () => {
  const disk = new FakeDisk()
  await writeBox(disk, boxDir(ROOT, keyOf('/b')), newBox('/other', T0))
  expect(await ensureBox(disk, ROOT, '/b')).toEqual({ ok: false, reason: 'misplaced' })
  expect(await readBox(disk, ROOT, '/b')).toBe(null)
  expect(await listBoxes(disk, ROOT)).toEqual([])
  await ensureBox(disk, ROOT, '/c/lib')
  expect((await listBoxes(disk, ROOT)).map(b => b.box.path)).toEqual(['/c/lib'])
})

test('News over NEWS_MAX: the oldest told goes first, then the oldest pending, counted in dropped', () => {
  let news = { items: [item(0, 'pending'), item(1, 'told'), ...Array.from({ length: NEWS_MAX - 2 }, (_, i) => item(i + 2, 'pending'))], dropped: 0 }
  news = appendNews(news, item(900, 'pending')) // the 201st
  expect([news.items.length, news.dropped, news.items.some(n => n.id === ID(1)), news.items[0]!.id]).toEqual([NEWS_MAX, 0, false, ID(0)])
  news = appendNews(news, item(901, 'pending'))
  expect([news.items.length, news.dropped, news.items[0]!.id, news.items.at(-1)!.id]).toEqual([NEWS_MAX, 1, ID(2), ID(901)])
  const carried = appendNews({ items: Array.from({ length: NEWS_MAX }, (_, i) => item(i, 'carried')), dropped: 0 }, item(900, 'pending'))
  expect([carried.items.length, carried.dropped, carried.items[0]!.id, carried.items.at(-1)!.id]).toEqual([NEWS_MAX, 1, ID(1), ID(900)])
})

test('NewsValid, an unreadable news.json, the journal bound', async () => {
  expect(newsValid({ ...item(1, 'pending'), kind: 'todo' }, { request: 'todo' })).toBe(true)
  expect(newsValid({ ...item(1, 'pending'), kind: 'todo' }, { request: 'closed' })).toBe(false)
  expect(newsValid({ ...item(1, 'pending'), kind: 'reply' }, { letter: 'waiting' })).toBe(true)
  expect(newsValid({ ...item(1, 'pending'), kind: 'reply' }, {})).toBe(false)
  expect(newsValid(item(1, 'pending'), {})).toBe(true)

  const disk = new FakeDisk()
  const dir = boxDir(ROOT, keyOf('/b'))
  await writeNews(disk, dir, appendNews(emptyNews(), item(1, 'pending')))
  expect((await loadNews(disk, dir)).items.length).toBe(1)
  await disk.write(newsFile(dir), '[]')
  expect(await loadNews(disk, dir)).toEqual(emptyNews())
  expect(disk.files.has(`${newsFile(dir)}.bad-${T0}`)).toBe(true)
  expect(await loadSent(disk, dir)).toEqual({ items: [] })

  const entry = (n: number): SentEntry => ({ letter: ID(n), box: 'k', thread: ID(n), threadBox: 'k', kind: 'request', toProject: '/b', toName: 'b', subject: 'S', at: T0, session: 's' })
  let sent = { items: [] as SentEntry[] }
  for (let n = 0; n <= SENT_MAX; n++) sent = appendSent(sent, entry(n))
  expect([sent.items.length, sent.items[0]!.letter]).toEqual([SENT_MAX, ID(1)])
})

test('The mailbox lies outside every repository: each write goes under the mod\'s root', async () => {
  const disk = new FakeDisk()
  const made = await ensureBox(disk, ROOT, '/work/repo')
  if (!made.ok) throw new Error('no box')
  await writeLetter(disk, made.dir, letter())
  await writeNews(disk, made.dir, appendNews(await loadNews(disk, made.dir), item(1, 'pending')))
  await disk.write(boxFile(made.dir), '{spoiled')
  await ensureBox(disk, ROOT, '/work/repo')
  expect(disk.written.length).toBeGreaterThan(4)
  expect(disk.written.filter(path => !path.startsWith(`${ROOT}/boxes/`))).toEqual([])
})

test('The lines another process parses are read strictly', () => {
  const head = liveHead(ID(1), ID(2))
  expect(head).toBe(`[agent-mail] letter ${ID(1)} thread ${ID(2)}`)
  expect(parseLiveHead(head)).toEqual({ letter: ID(1), thread: ID(2) })
  for (const bad of [`${head} x`, head.replace('thread', 'Thread'), head.slice(0, -1), `${head.slice(0, -1)}A`, ` ${head}`]) expect([bad, parseLiveHead(bad)]).toEqual([bad, null])
  expect(parseNewsPing(newsPing(ID(3)))).toBe(ID(3))
  expect(parseNewsPing(`${newsPing(ID(3))} `)).toBe(null)
})
