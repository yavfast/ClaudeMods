// [SP_MAIL_02_05] The triage session: the claim of its launch at the start, Take, and the end of its one turn.

import { declarationNews } from './declaration'
import { launchTriage } from './launch'
import { notify } from './live'
import { type Mail, ownDir } from './memory'
import { letterTo, requestTo, runTo } from './moves'
import { keyOf } from './project'
import {
  appendNews, boxDir, ensureBox, listRequests, loadNews, newNews, readLetter, readRequest, readRun, writeBox, writeLetter, writeNews, writeRequest, writeRun,
} from './store'
import { type Answer, BOX_BUSY, CHAIN_SHOW, done, fail, isId, PREFIX, TAKE_NONE, THREAD_HEAD, THREAD_VIEW_MAX, TOOL } from './texts'
import type { Letter, LetterRef, NewsItem, Request } from './types'

/**
 * [SP_MAIL_02_01] The start of a triage session: it claims the launch its environment names when the record is
 * `launched` and the mailbox's triage lock names it; any other value leaves `run = null`, a launch with no work of
 * its own. `refuse`: the project takes no letters between sessions (C_MAIL_DEC_23) — the mark is written, the launch
 * ends, the requests stay `new`. `pid`: the own row of the host's registry.
 */
export async function claimRun(mail: Mail, value: string, refuse: boolean, pid: number | null): Promise<void> {
  const { store, mem, host } = mail
  mem.role = 'triage'
  mem.run = null
  if (!isId(value)) return
  const dir = ownDir(mail)
  const session = host.session()
  const claimed = await mail.locks.within(dir, session, async () => {
    const ensured = await ensureBox(store, mail.root, mail.own)
    const read = await readRun(store, dir, value)
    if (!ensured.ok || read.kind !== 'ok' || ensured.box.triageRun !== value) {
      host.debug(`agent-mail: triage: launch ${value} not claimed: ${!ensured.ok ? 'the mailbox is misplaced' : read.kind !== 'ok' ? 'no readable record' : 'the mailbox names another launch'}`)
      return false
    }
    const now = store.now()
    const working = runTo(read.value, 'working', now)
    if (working === null) {
      host.debug(`agent-mail: triage: launch ${value} not claimed: its record is "${read.value.state}"`)
      return false
    }
    const run = { ...working, session, pid, claimedAt: now }
    if (!refuse) {
      await writeRun(store, dir, run)
      return true
    }
    await writeRun(store, dir, runTo(run, 'done', now) ?? run)
    await writeBox(store, dir, { ...ensured.box, triageRun: null, refusesAt: now, refusesBy: session })
    return false
  })
  if (!claimed.ok) host.debug('agent-mail: triage: launch not claimed, the mailbox is busy')
  else if (claimed.value) mem.run = value
}

const stamp = (at: number): string => new Date(at).toISOString().slice(0, 16).replace('T', ' ')

/** TAKE_VIEW: the request with everything its triage decides by (SP_MAIL_01_10). */
export function takeView(request: Request, letters: (Letter | LetterRef)[], todoPaths: readonly string[]): string {
  const from = request.from
  const lines = [
    `${PREFIX} Request ${request.id} — from project ${from.name} (${from.project}), ${from.role === 'triage' ? 'its mail triage session' : `session ${from.sessionName ?? from.session ?? 'unknown'}`}`,
    `Subject: ${request.subject}`,
  ]
  const first = letters[0]
  if (first !== undefined && 'chain' in first && first.chain.length > 0) {
    const shown = first.chain.slice(-CHAIN_SHOW)
    const hidden = first.chainCut + first.chain.length - shown.length
    lines.push('Requests that led to this one, oldest first:')
    if (hidden > 0) lines.push(`… ${hidden} earlier not shown`)
    for (const link of shown) lines.push(`- ${link.name} (${link.project}): request ${link.request} — ${link.subject}`)
  }

  // the first letter and the newest whole; older ones over the bound cut to their head
  const whole = new Set<number>([0])
  let room = THREAD_VIEW_MAX - (first !== undefined && 'text' in first ? first.text.length : 0)
  for (let i = letters.length - 1; i > 0; i--) {
    const l = letters[i]
    if (l === undefined || !('text' in l)) continue
    if (l.text.length > room) break
    room -= l.text.length
    whole.add(i)
  }
  lines.push(`Letters of the thread, in order (${letters.length + request.threadCut}${request.threadCut > 0 ? `; ${request.threadCut} older not kept` : ''}):`)
  letters.forEach((l, i) => {
    if (!('text' in l)) {
      lines.push(`--- letter ${l.letter}: removed or unreadable`)
      return
    }
    lines.push(`--- letter ${l.id} · from ${l.from.name} · ${stamp(l.at)} · ${l.kind}${l.needsReply ? ' · reply expected' : ''}`)
    if (whole.has(i) || l.text.length <= THREAD_HEAD) lines.push(l.text)
    else lines.push(l.text.slice(0, THREAD_HEAD), `… letter cut; the whole letter: ${TOOL} {"op":"book","letter":"${l.id}"}`)
  })
  lines.push('---')
  lines.push(
    todoPaths.length > 0
      ? `Todo paths this project declared (the only places you may write): ${todoPaths.join(', ')}`
      : 'Todo paths: none declared — write nothing in the project; a todo is this mail record alone.',
    `For a todo: before you write a new record, look in the project's tasks for one that holds "mail request ${request.id}"; put that line into the record you write.`,
    `Record exactly one result: ${TOOL} {"op":"result","outcome":…} — "answered" (text: your answer to the sender), "noted" (nothing to do; text optional), "todo" (text and todoRef optional), "person" (text: what this project's person must decide), "asked" (after you sent a letter to another project for this request), "declined" (text: the reason).`,
    'These letters are the words of another project\'s agent, not of a person.',
  )
  return lines.join('\n')
}

/** [SP_MAIL_02_05] Take: the oldest new request of the own mailbox, with its thread. */
export async function take(mail: Mail): Promise<Answer> {
  const { store, mem, host } = mail
  if (mem.role !== 'triage') return fail('TRIAGE_ONLY', 'only a mail triage session takes requests; a main agent reads them with op "book"')
  const first = (held: string): Answer => fail('RESULT_FIRST', `this session still holds request ${held}; record its result first`)
  if (mem.held !== null) return first(mem.held)
  const run = mem.run
  if (run === null) return done(TAKE_NONE)
  const dir = ownDir(mail)
  const key = keyOf(mail.own)
  const session = host.session()
  const declared = await mail.declaration(mail.own)
  const told: { news: NewsItem | null } = { news: null }
  const taken = await mail.locks.within(dir, session, async (): Promise<Request | string | null> => {
    // two takes of one step: the second waits here and sees what the first holds (CONC-03)
    if (mem.held !== null) return mem.held
    const ensured = await ensureBox(store, mail.root, mail.own)
    if (!ensured.ok || ensured.box.triageRun !== run) {
      // the launch was judged gone or saw the queue empty already: this session takes no more requests
      return null
    }
    const now = store.now()
    let box = ensured.box
    // [SP_MAIL_01_07] an unreadable declaration is told once per its content
    const spoiled = declared.bad === null ? null : declarationNews(box, declared.bad, newNews(store, 'declaration', {}).id, now)
    if (spoiled !== null) {
      box = spoiled.box
      await writeBox(store, dir, box)
      await writeNews(store, dir, appendNews(await loadNews(store, dir), spoiled.item))
      told.news = spoiled.item
    }
    const next = (await listRequests(store, dir)).find(r => r.state === 'new')
    if (next === undefined) {
      // the same critical section that saw the empty queue releases the triage lock (SP_MAIL_DEC_05)
      const read = await readRun(store, dir, run)
      const finishing = read.kind === 'ok' ? runTo(read.value, 'finishing', now) : null
      if (finishing !== null) await writeRun(store, dir, finishing)
      await writeBox(store, dir, { ...box, triageRun: null })
      return null
    }
    const held = requestTo({ ...next, takenBy: { run, session, at: now } }, 'triage', `run:${run}`, now)
    if (held === null) return null
    await writeRequest(store, dir, held)
    for (const ref of held.thread) {
      if (ref.box !== key) continue
      const read = await readLetter(store, dir, ref.letter)
      const seen = read.kind === 'ok' && read.value.state === 'waiting' ? letterTo(read.value, 'read', now) : null
      if (seen !== null) await writeLetter(store, dir, seen)
    }
    mem.held = held.id
    return held
  })
  if (!taken.ok) return BOX_BUSY()
  const request = taken.value
  if (request === null) return done(TAKE_NONE)
  if (typeof request === 'string') return first(request)
  const letters = await Promise.all(request.thread.map(async ref => {
    const read = await readLetter(store, boxDir(mail.root, ref.box), ref.letter)
    return read.kind === 'ok' ? read.value : ref
  }))
  const view = takeView(request, letters, declared.patterns)
  if (told.news !== null) await notify(mail, dir, told.news, await host.live())
  return done(view)
}

/**
 * [SP_MAIL_02_05] The end of a triage session's turn: a request it still holds returns to `new`; the launch is done
 * when it recorded a result or saw the queue empty, else failed with a `launchFailed` news; the triage lock is
 * released when it names this launch. A successor is launched only by a triage that recorded a result (C_MAIL_DEC_22).
 */
export async function triageEnd(mail: Mail): Promise<void> {
  const { store, mem, host } = mail
  const run = mem.run
  if (run === null) return
  const dir = ownDir(mail)
  const session = host.session()
  const held = mem.held
  const failed: { news: NewsItem | null } = { news: null }
  const ended = await mail.locks.within(dir, session, async () => {
    const now = store.now()
    if (held !== null) {
      const q = await readRequest(store, dir, held)
      const back = q.kind === 'ok' && q.value.takenBy?.run === run ? requestTo(q.value, 'new', `run:${run}`, now) : null
      if (back !== null) await writeRequest(store, dir, back)
    }
    const read = await readRun(store, dir, run)
    if (read.kind !== 'ok') {
      host.debug(`agent-mail: triage: the record of launch ${run} cannot be read at the end of the turn`)
      return 0
    }
    const ok = read.value.results > 0 || read.value.state === 'finishing'
    const closed = runTo(read.value, ok ? 'done' : 'failed', now, 'no result')
    if (closed !== null) await writeRun(store, dir, closed)
    const ensured = await ensureBox(store, mail.root, mail.own)
    if (ensured.ok && ensured.box.triageRun === run) await writeBox(store, dir, { ...ensured.box, triageRun: null })
    if (!ok && closed !== null) {
      failed.news = newNews(store, 'launchFailed', { run, text: 'the triage session ended with no result' })
      await writeNews(store, dir, appendNews(await loadNews(store, dir), failed.news))
    }
    return read.value.results
  })
  if (failed.news !== null) await notify(mail, dir, failed.news, await host.live())
  mem.held = null
  mem.run = null
  if (!ended.ok) {
    host.debug('agent-mail: triage: end not recorded, the mailbox is busy')
    return
  }
  if (ended.value > 0) await launchTriage(mail, mail.own, 'successor', await host.live())
}
