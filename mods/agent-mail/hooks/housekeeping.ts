// [SP_MAIL_02_12] Housekeeping of the own mailbox at the start of a main session and at the end of each of its turns,
// and the retention sweep of every mailbox of the machine, at most once a day.

import { runAlive, reclaim } from './launch'
import { notify } from './live'
import { type Mail, ownDir } from './memory'
import { letterTo, runTo } from './moves'
import { keyOf } from './project'
import { type Live, sessionAlive, sessionsOf } from './registry'
import {
  appendNews, boxDir, boxFile, ensureBox, errorText, letterFile, listBoxes, listRequests, loadNews, newNews, newsFile, parseBox, parseLetter, parseRun,
  parseNews, readLetter, requestFile, runFile, runLog, sentFile, type StoreIO, writeBox, writeLetter, writeNews, writeRun,
} from './store'
import { BOX_SESSIONS_MAX, isId, KEEP_DAYS, SENT_GRACE_MS, WAIT_KEEP_DAYS } from './texts'
import type { Box, Id, Key, Letter, NewsItem, Request, Run } from './types'

export const idsIn = async (io: StoreIO, dir: string, kind: 'letters' | 'requests' | 'runs'): Promise<Id[]> =>
  (await io.list(`${dir}/${kind}`)).filter(n => n.endsWith('.json') && isId(n.slice(0, -5))).map(n => n.slice(0, -5))

/**
 * Housekeeping(box): the marks of a project that refuses or holds letters by the host's setting as just read, then
 * the five steps. The news it wrote are told to the other live sessions of the project after the lock.
 */
export async function housekeeping(mail: Mail, live: Live): Promise<void> {
  const { store, mem, host } = mail
  if (mem.role !== 'main') return
  const dir = ownDir(mail)
  const self = host.session()
  const own = keyOf(mail.own)
  const setting = await host.inbound()
  const made: NewsItem[] = []
  const done = await mail.locks.within(dir, self, async () => {
    const ensured = await ensureBox(store, mail.root, mail.own)
    if (!ensured.ok) {
      host.debug('agent-mail: housekeeping: the mailbox folder belongs to another project')
      return
    }
    const now = store.now()
    let box: Box = ensured.box
    if (setting !== null) {
      const refuse = setting === 'refuse'
      const hold = setting === 'hold'
      if (refuse && box.refusesBy !== self) box = { ...box, refusesAt: now, refusesBy: self }
      else if (!refuse && box.refusesAt !== null) box = { ...box, refusesAt: null, refusesBy: null }
      if (hold && box.holdsBy !== self) box = { ...box, holdsAt: now, holdsBy: self }
      else if (!hold && box.holdsAt !== null) box = { ...box, holdsAt: null, holdsBy: null }
      mem.refuses = refuse
      mem.holds = hold
    }
    box = { ...box, lastSessionAt: now, sessions: { ...box.sessions, [self]: { name: host.sessionName() ?? box.sessions[self]?.name ?? '', at: now } } }
    await writeBox(store, dir, box)

    // 1. Reclaim: it writes the box and the news itself
    const reclaimed = await reclaim(store, dir, box, live)
    box = reclaimed.box
    if (reclaimed.failed !== null) made.push(reclaimed.failed)
    let news = await loadNews(store, dir)
    let newsChanged = false
    const add = (item: NewsItem): void => {
      news = appendNews(news, item)
      newsChanged = true
      made.push(item)
    }

    // 2. launches nobody holds and nothing runs
    for (const id of await idsIn(store, dir, 'runs')) {
      if (id === box.triageRun) continue
      const read = parseRun(await store.read(runFile(dir, id)))
      if (read.kind !== 'ok') continue
      const run = read.value
      if ((run.state !== 'launched' && run.state !== 'working' && run.state !== 'finishing') || runAlive(run, live, now)) continue
      let ended: Run | null
      if (run.state === 'finishing') ended = runTo(run, 'done', now)
      else if (run.state === 'working') ended = run.results > 0 ? runTo(run, 'done', now) : runTo(run, 'failed', now, 'lost')
      else ended = runTo(run, 'failed', now, 'did not start')
      if (ended === null) continue
      await writeRun(store, dir, ended)
      if (run.state === 'launched') add(newNews(store, 'launchFailed', { run: run.id, text: 'the triage session did not start' }))
    }

    // 3. letters on their way to a session that never took them
    const transit: Id[] = []
    for (const id of box.transit) {
      const read = await readLetter(store, dir, id)
      if (read.kind !== 'ok') continue
      const letter = read.value
      const stuck = (letter.state === 'written' || letter.state === 'sent') && now - letter.stateAt > SENT_GRACE_MS
      const orphan = letter.state === 'taken' && letter.takenBy !== self && (letter.takenBy === null || !sessionAlive(live, letter.takenBy))
      if (stuck || orphan) {
        const next = letterTo(letter, 'waiting', now)
        if (next !== null) {
          await writeLetter(store, dir, next)
          add(newNews(store, 'reply', { letter: { box: own, letter: id } }))
          continue
        }
      }
      if (letter.state === 'written' || letter.state === 'sent' || letter.state === 'taken') transit.push(id)
    }
    const transitChanged = transit.length !== box.transit.length

    // 4. news a session that is gone carried
    // (never the own session's: its registry row may lag behind its id)
    const left = (n: NewsItem): boolean => n.state === 'carried' && (n.carriedBy === null || (n.carriedBy.session !== self && !sessionAlive(live, n.carriedBy.session)))
    if (news.items.some(left)) {
      news = { ...news, items: news.items.map(n => (left(n) ? { ...n, state: 'pending' as const, carriedBy: null } : n)) }
      newsChanged = true
    }

    // 5. the sessions of the project that are still there, the newest BOX_SESSIONS_MAX
    const kept = Object.entries(box.sessions)
      .filter(([s]) => s === self || sessionAlive(live, s))
      .sort((a, b) => b[1].at - a[1].at)
      .slice(0, BOX_SESSIONS_MAX)
    const sessionsChanged = kept.length !== Object.keys(box.sessions).length
    if (transitChanged || sessionsChanged) {
      const sessions = Object.create(null) as Box['sessions']
      for (const [s, v] of kept) sessions[s] = v
      await writeBox(store, dir, { ...box, transit, sessions })
    }
    if (newsChanged) await writeNews(store, dir, news)
  })
  if (!done.ok) {
    host.debug('agent-mail: housekeeping: the mailbox is busy, left for the next turn end')
    return
  }
  for (const item of made) await notify(mail, dir, item, live)
}

// --- retention -----------------------------------------------------------------------------------------------------

const DAY_MS = 86_400_000
export const sweepFile = (root: string): string => `${root}/.sweep`

/** Whether the machine's retention sweep is due: none ran within a day. */
export async function sweepDue(mail: Mail): Promise<boolean> {
  const last = Number((await mail.store.read(sweepFile(mail.root)))?.trim() ?? '')
  return !(Number.isFinite(last) && last > 0 && mail.store.now() - last < DAY_MS)
}

/**
 * The retention sweep, mailbox by mailbox, each under its own lock, one after another. A letter a request that stays
 * still points to is kept, in whatever mailbox it lies: the pointers are read before the first lock.
 */
export async function sweep(mail: Mail, live: Live): Promise<void> {
  const { store, host } = mail
  if (!(await sweepDue(mail))) return
  const now = store.now()
  await store.write(sweepFile(mail.root), `${now}\n`)
  const keep = now - KEEP_DAYS * DAY_MS
  const wait = now - WAIT_KEEP_DAYS * DAY_MS
  // a request a news item nobody was told yet names stays, with its letters
  const goes = (r: Request, abandoned: boolean, untold: ReadonlySet<Id>): boolean =>
    !untold.has(r.id) && ((r.state === 'closed' && r.updatedAt < keep) || (abandoned && r.state === 'new' && r.updatedAt < wait))
  const abandonedBox = (box: Box): boolean => (box.lastSessionAt ?? box.createdAt) < wait && sessionsOf(live, box.path).length === 0
  const boxes = await listBoxes(store, mail.root)
  const pointed = new Set<string>()
  for (const { key, box } of boxes) {
    const dir = boxDir(mail.root, key)
    const read = parseNews(await store.read(newsFile(dir)))
    const items = read.kind === 'ok' ? read.value.items : []
    for (const n of items) if (n.state !== 'told' && n.letter !== null) pointed.add(`${n.letter.box}/${n.letter.letter}`)
    const untold = untoldRequests(items)
    for (const r of await listRequests(store, dir)) {
      if (goes(r, abandonedBox(box), untold)) continue
      for (const ref of r.thread) pointed.add(`${ref.box}/${ref.letter}`)
    }
  }
  for (const { key } of boxes) {
    const dir = boxDir(mail.root, key)
    try {
      const done = await mail.locks.within(dir, host.session(), () => sweepBox(mail, key, dir, pointed, keep, wait, goes, abandonedBox))
      if (!done.ok) host.debug('agent-mail: sweep: a mailbox is busy, left for the next sweep')
    } catch (e) {
      host.debug(`agent-mail: sweep: ${errorText(e)}`)
    }
  }
}

const untoldRequests = (items: readonly NewsItem[]): Set<Id> => {
  const ids = new Set<Id>()
  for (const n of items) if (n.state !== 'told' && n.request !== null) ids.add(n.request)
  return ids
}

async function sweepBox(
  mail: Mail, key: Key, dir: string, pointed: ReadonlySet<string>, keep: number, wait: number,
  goes: (r: Request, abandoned: boolean, untold: ReadonlySet<Id>) => boolean, abandonedBox: (box: Box) => boolean,
): Promise<void> {
  const { store } = mail
  const read = parseBox(await store.read(boxFile(dir)))
  if (read.kind !== 'ok') return
  const box = read.value
  const abandoned = abandonedBox(box)
  const news = await loadNews(store, dir)
  const untold = untoldRequests(news.items)
  let requestsLeft = 0
  for (const r of await listRequests(store, dir)) {
    if (!goes(r, abandoned, untold)) {
      requestsLeft++
      continue
    }
    for (const ref of r.thread) if (ref.box === key && !pointed.has(`${key}/${ref.letter}`)) await store.remove(letterFile(dir, ref.letter))
    await store.remove(requestFile(dir, r.id))
  }
  let lettersLeft = 0
  for (const id of await idsIn(store, dir, 'letters')) {
    const l = parseLetter(await store.read(letterFile(dir, id)))
    if (l.kind === 'ok' && !pointed.has(`${key}/${id}`) && letterGoes(l.value, abandoned, keep, wait)) await store.remove(letterFile(dir, id))
    else lettersLeft++
  }
  for (const id of await idsIn(store, dir, 'runs')) {
    const r = parseRun(await store.read(runFile(dir, id)))
    if (r.kind !== 'ok' || (r.value.state !== 'done' && r.value.state !== 'failed') || (r.value.endedAt ?? r.value.launchedAt) >= keep) continue
    await store.remove(runFile(dir, id))
    await store.remove(runLog(dir, id))
  }
  const items = news.items.filter(n => !(n.state === 'told' && n.at < keep))
  if (items.length !== news.items.length) await writeNews(store, dir, { ...news, items })
  // an empty mailbox of a project with no session goes whole
  if (abandoned && requestsLeft === 0 && lettersLeft === 0 && items.length === 0 && (await idsIn(store, dir, 'runs')).length === 0) {
    for (const path of [newsFile(dir), sentFile(dir), boxFile(dir)]) await store.remove(path)
  }
}

function letterGoes(letter: Letter, abandoned: boolean, keep: number, wait: number): boolean {
  if (letter.state === 'read' || letter.state === 'refused') return letter.stateAt < keep
  return abandoned && letter.at < wait
}
