// [SP_MAIL_02_03] Send: a letter is written into the mailbox of the project it is addressed to and then goes on by its
// kind. A request letter goes to the triage and never to a live session; a reply goes by Route: to the session that
// asked, to the request it belongs to, or into the mail news. The order of one send: the write under the lock, the
// lock released, then the live send or the launch (SP_MAIL_01_09).

import { launchLine, launchTriage } from './launch'
import { holds, liveSend, notify, refuses } from './live'
import { type Mail, ownDir } from './memory'
import { letterTo, requestTo, withPointer } from './moves'
import { keyOf, resolveProject, shortName } from './project'
import { type Live, sessionAlive } from './registry'
import {
  appendNews, appendSent, boxDir, ensureBox, errorText, listBoxes, loadNews, loadSent, newId, newNews, parseSent, readLetter, readRequest, sentFile,
  writeBox, writeLetter, writeNews, writeRequest, writeSent,
} from './store'
import { type Answer, BOOK_ROWS_MAX, BOX_BUSY, CHAIN_KEEP, done, fail, NAME_MAX, PERSON_PREFIX } from './texts'
import type { ChainLink, Id, Key, Letter, LetterRef, NewsItem, Party, Path, Request, RequestRef, SentEntry } from './types'

export type SendInput = { to: string | null; subject: string | null; text: string; replyTo: Id | null; needsReply: boolean | null }

/** The author of what this session writes now. */
export function self(mail: Mail): Party {
  const { mem, host } = mail
  return {
    project: mail.own, name: shortName(mail.own).slice(0, NAME_MAX), session: host.session(), sessionName: host.sessionName()?.slice(0, NAME_MAX) ?? null,
    role: mem.role, run: mem.role === 'triage' ? mem.run : null,
  }
}

/** The projects a short name may mean (SP_MAIL_02_03 ResolveProject). */
async function knownProjects(mail: Mail, live: Live): Promise<Path[]> {
  const out = new Set<Path>()
  if (!live.unreadable) for (const row of live.sessions) out.add(row.project)
  for (const { box } of await listBoxes(mail.store, mail.root)) out.add(box.path)
  const sent = parseSent(await mail.store.read(sentFile(ownDir(mail))))
  if (sent.kind === 'ok') for (const entry of sent.value.items) out.add(entry.toProject)
  return [...out]
}

const resolve = (mail: Mail, to: string, live: Live) => resolveProject({ folder: mail.host.folder, known: () => knownProjects(mail, live) }, to, mail.own)

/** The journal of what this project sent, and for a triage session the pointer in the request it holds. */
async function journal(mail: Mail, entry: SentEntry, held: { request: Id; ref: LetterRef } | null): Promise<void> {
  const { store } = mail
  const dir = ownDir(mail)
  const wrote = await mail.locks.within(dir, entry.session, async () => {
    const ensured = await ensureBox(store, mail.root, mail.own)
    if (!ensured.ok) throw new Error('the own mailbox folder belongs to another project')
    await writeSent(store, dir, appendSent(await loadSent(store, dir), entry))
    if (held === null) return
    const q = await readRequest(store, dir, held.request)
    if (q.kind === 'ok') await writeRequest(store, dir, withPointer(q.value, held.ref, store.now()))
  }).catch((e: unknown) => ({ ok: false as const, reason: errorText(e) }))
  // without the entry the letter still arrives; its author cannot name it in a follow-up (SP_MAIL_03_02)
  if (!wrote.ok) mail.host.debug(`agent-mail: send: journal not written: ${wrote.reason}`)
}

// --- a request letter ----------------------------------------------------------------------------------------------

async function sendRequest(mail: Mail, input: SendInput, live: Live): Promise<Answer> {
  const { store, mem } = mail
  const resolved = await resolve(mail, input.to ?? '', live)
  if (!resolved.ok) {
    if (resolved.code === 'NO_PROJECT') return fail('NO_PROJECT', `"${input.to ?? ''}" names no folder and no known project; name the folder's path`)
    const shown = resolved.candidates.slice(0, BOOK_ROWS_MAX)
    return fail('AMBIGUOUS', `several projects have this short name; repeat with a path: ${shown.join(', ')}${resolved.candidates.length > shown.length ? ', …' : ''}`)
  }
  const target = resolved.project
  if (target === mail.own) return fail('SAME_PROJECT', 'a request letter goes to another project')
  const held = mem.role === 'triage' ? mem.held : null
  if (mem.role === 'triage' && held === null) return fail('TRIAGE_SCOPE', 'a triage session writes to another project only for the request it holds; take a request first')

  // a triage session asks for the request it holds: the letter names it and the chain of requests that led to it
  let forRequest: Letter['forRequest'] = null
  let chain: ChainLink[] = []
  let chainCut = 0
  if (held !== null) {
    const q = await readRequest(store, ownDir(mail), held)
    if (q.kind !== 'ok') return fail('STORE_FAILED', `the record of request ${held} cannot be read`)
    const first = q.value.thread[0] ? await readLetter(store, boxDir(mail.root, q.value.thread[0].box), q.value.thread[0].letter) : null
    const before = first !== null && first.kind === 'ok' ? first.value : null
    const links = [...(before?.chain ?? []), { project: mail.own, name: shortName(mail.own), request: held, subject: q.value.subject }]
    chain = links.slice(-CHAIN_KEEP)
    chainCut = (before?.chainCut ?? 0) + (links.length - chain.length)
    forRequest = { box: keyOf(mail.own), request: held }
  }

  const from = self(mail)
  const key = keyOf(target)
  const dir = boxDir(mail.root, key)
  const wrote = await mail.locks.within(dir, from.session ?? '', async () => {
    const ensured = await ensureBox(store, mail.root, target)
    if (!ensured.ok) return null
    const now = store.now()
    const id = await newId(store, dir, 'letters')
    const subject = input.subject ?? ''
    const letter: Letter = {
      id, kind: 'request', thread: id, threadBox: key, seq: 1, from, to: { project: target, session: null }, subject, text: input.text, replyTo: null,
      forRequest, chain, chainCut, needsReply: input.needsReply ?? true, at: now, state: 'waiting', stateAt: now, takenBy: null, tries: 0,
    }
    const request: Request = {
      id, from, subject, forRequest, state: 'new', outcome: null, takenBy: null, thread: [{ box: key, letter: id }], threadCut: 0, todoRef: null,
      askedLetter: null, resultText: null, history: [{ at: now, state: 'new', by: `session:${from.session ?? ''}` }], createdAt: now, updatedAt: now,
    }
    await writeLetter(store, dir, letter)
    await writeRequest(store, dir, request)
    return letter
  })
  if (!wrote.ok) return BOX_BUSY()
  const letter = wrote.value
  if (letter === null) return fail('STORE_FAILED', 'the mailbox folder of that project holds the record of another project; nothing was written')

  const ref = { box: key, letter: letter.id }
  await journal(mail, sentEntry(letter, key, from), held === null ? null : { request: held, ref })
  if (held !== null) mem.askedFor.set(held, ref)
  const launch = await launchTriage(mail, target, 'send', live)
  mail.host.log(`${PERSON_PREFIX} letter to project ${shortName(target)}, "${letter.subject}" — ${launchLine(launch)}`)
  return done(`letter ${letter.id} thread ${letter.id}\n${launchLine(launch)}`)
}

const sentEntry = (letter: Letter, box: Key, from: Party): SentEntry => ({
  letter: letter.id, box, thread: letter.thread, threadBox: letter.threadBox, kind: letter.kind, toProject: letter.to.project, toName: shortName(letter.to.project),
  subject: letter.subject, at: letter.at, session: from.session ?? '',
})

// --- a reply ---------------------------------------------------------------------------------------------------------

/** What the write of a reply under the lock of its mailbox decided (SP_MAIL_02_03 Route, Attach). */
type Routed =
  | { how: 'live'; letter: Letter; session: string }
  | { how: 'attached'; letter: Letter; request: Id; launch: boolean; news: NewsItem | null }
  | { how: 'news'; letter: Letter; news: NewsItem }

export type Replied = { ok: true; letter: Letter; status: string } | { ok: false; answer: Answer }

/**
 * Writes a reply to `orig` and sends it on. `mine`: `orig` lies in the own mailbox (a letter addressed to this
 * project), so the reply goes to its author; otherwise `orig` is a letter this project sent and the reply follows it
 * to the same project. Send and Result (WriteReply) both end here. `asker`: the request of another project's triage
 * this reply answers (R1); Send reads it from the letter, WriteReply from the request it closes (`r.forRequest`).
 */
export async function reply(
  mail: Mail, orig: Letter, origBox: Key, mine: boolean, text: string, needsReply: boolean, live: Live, asker?: RequestRef | null,
): Promise<Replied> {
  const { store } = mail
  const target = mine ? orig.from.project : orig.to.project
  const key = keyOf(target)
  const dir = boxDir(mail.root, key)
  const threadDir = boxDir(mail.root, orig.threadBox)
  const threadRequest = await readRequest(store, threadDir, orig.thread)
  if (threadRequest.kind !== 'ok') return { ok: false, answer: fail('NO_LETTER', `the thread of letter ${orig.id} is gone; check the id with op "book"`) }
  const from = self(mail)
  const candidate = mine ? (orig.from.role === 'main' ? orig.from.session : null) : orig.to.session
  const marks = { holds: false, refuses: false }

  const wrote = await mail.locks.within(dir, from.session ?? '', async (): Promise<Routed | null> => {
    const ensured = await ensureBox(store, mail.root, target)
    if (!ensured.ok) return null
    const now = store.now()
    marks.refuses = refuses(ensured.box, live, now)
    marks.holds = holds(ensured.box, live, now)
    const session = candidate !== null && !marks.refuses && !marks.holds && sessionAlive(live, candidate) ? candidate : null
    const inBox = orig.threadBox === key
    const forRequest = asker !== undefined ? asker : mine && orig.from.role === 'triage' ? orig.forRequest : null
    const asked = forRequest !== null && forRequest.box === key ? forRequest.request : null
    const id = await newId(store, dir, 'letters')
    const goesLive = asked === null && session !== null
    const letter: Letter = {
      id, kind: 'reply', thread: orig.thread, threadBox: orig.threadBox, seq: threadRequest.value.thread.length + threadRequest.value.threadCut + 1, from,
      to: { project: target, session: goesLive ? session : null }, subject: orig.subject, text, replyTo: { box: origBox, letter: orig.id }, forRequest: null,
      chain: [], chainCut: 0, needsReply, at: now, state: goesLive ? 'written' : 'waiting', stateAt: now, takenBy: null, tries: 0,
    }
    await writeLetter(store, dir, letter)
    const ref = { box: key, letter: id }

    // R1, R3: the reply joins a request of this mailbox
    const joins = asked ?? (inBox && session === null ? orig.thread : null)
    if (joins !== null) {
      const q = await readRequest(store, dir, joins)
      if (q.kind === 'ok') {
        let next = withPointer(q.value, ref, now)
        let launch = false
        let news: NewsItem | null = null
        const reopens = next.state === 'closed' || (next.state === 'asked' && asked !== null)
        if (reopens) {
          next = requestTo(next, 'new', `session:${from.session ?? ''}`, now) ?? next
          launch = next.state === 'new'
        } else if (next.state === 'todo' || next.state === 'person') {
          news = newNews(store, 'threadReply', { request: next.id, letter: ref })
          await writeNews(store, dir, appendNews(await loadNews(store, dir), news))
        }
        await writeRequest(store, dir, next)
        return { how: 'attached', letter, request: next.id, launch, news }
      }
      mail.host.debug(`agent-mail: send: request ${joins} to join cannot be read, the reply becomes news`)
    }
    if (goesLive && session !== null) {
      // R2, R4
      await writeBox(store, dir, { ...ensured.box, transit: [...ensured.box.transit, id] })
      // the request as it is now: another session may have changed it since the read before the lock (SP_MAIL_01_09)
      const fresh = inBox ? await readRequest(store, dir, orig.thread) : null
      if (fresh !== null && fresh.kind === 'ok') await writeRequest(store, dir, withPointer(fresh.value, ref, now))
      return { how: 'live', letter, session }
    }
    // R5, and a request to join that cannot be read
    const news = newNews(store, 'reply', { letter: ref })
    await writeNews(store, dir, appendNews(await loadNews(store, dir), news))
    return { how: 'news', letter, news }
  })
  if (!wrote.ok) return { ok: false, answer: BOX_BUSY() }
  const routed = wrote.value
  if (routed === null) return { ok: false, answer: fail('STORE_FAILED', 'the mailbox folder of that project holds the record of another project; nothing was written') }
  const letter = routed.letter
  const ref = { box: key, letter: letter.id }

  // the request of the thread lies elsewhere (a reply to the one who started the thread): its pointer, then the journal
  if (orig.threadBox !== key) {
    const pointed = await mail.locks.within(threadDir, from.session ?? '', async () => {
      const q = await readRequest(store, threadDir, orig.thread)
      if (q.kind === 'ok') await writeRequest(store, threadDir, withPointer(q.value, ref, store.now()))
    })
    if (!pointed.ok) mail.host.debug('agent-mail: send: thread pointer not written, the mailbox is busy')
  }
  await journal(mail, sentEntry(letter, key, from), null)

  const name = shortName(target)
  const waits = `waiting in the mailbox of ${name}${marks.holds ? ': the project holds letters' : marks.refuses ? ': the project refuses letters' : ''}`
  if (routed.how === 'attached') {
    let tail = "it is part of the thread the project's triage reads"
    if (routed.launch) tail = launchLine(await launchTriage(mail, target, 'send', live))
    else if (routed.news !== null) {
      tail = marks.holds ? 'the project holds letters' : "the project's agent will hear of it"
      await notify(mail, dir, routed.news, live)
    }
    return { ok: true, letter, status: `attached to request ${routed.request}; ${tail}` }
  }
  if (routed.how === 'news') {
    await notify(mail, dir, routed.news, live)
    return { ok: true, letter, status: waits }
  }
  const taken = await liveSend(mail, key, letter, routed.session, live)
  const told: { news: NewsItem | null } = { news: null }
  const moved = await mail.locks.within(dir, from.session ?? '', async () => {
    const now = store.now()
    const read = await readLetter(store, dir, letter.id)
    if (read.kind !== 'ok' || read.value.state !== 'written') return
    // the recipient's receive hook may have taken the letter before the sender learns of the delivery
    const next = letterTo(read.value, taken ? 'sent' : 'waiting', now)
    if (next === null) return
    await writeLetter(store, dir, next)
    if (taken) return
    const ensured = await ensureBox(store, mail.root, target)
    if (ensured.ok) await writeBox(store, dir, { ...ensured.box, transit: ensured.box.transit.filter(x => x !== letter.id) })
    told.news = newNews(store, 'reply', { letter: ref })
    await writeNews(store, dir, appendNews(await loadNews(store, dir), told.news))
  })
  if (!moved.ok) mail.host.debug('agent-mail: send: letter state not moved, the mailbox is busy')
  if (told.news !== null) await notify(mail, dir, told.news, live)
  if (!taken) return { ok: true, letter, status: waits }
  const row = live.unreadable ? undefined : live.sessions.find(r => r.session === routed.session)
  return { ok: true, letter, status: `delivered to session ${row?.name ?? routed.session}` }
}

/** FindLetter: the own mailbox first (a letter addressed to this project), then the journal of what this project sent. */
async function findLetter(mail: Mail, id: Id): Promise<{ letter: Letter; box: Key; mine: boolean } | null> {
  const { store } = mail
  const own = await readLetter(store, ownDir(mail), id)
  if (own.kind === 'ok') return { letter: own.value, box: keyOf(mail.own), mine: true }
  const sent = parseSent(await store.read(sentFile(ownDir(mail))))
  const entry = sent.kind === 'ok' ? sent.value.items.find(e => e.letter === id) : undefined
  if (entry === undefined) return null
  const theirs = await readLetter(store, boxDir(mail.root, entry.box), id)
  return theirs.kind === 'ok' ? { letter: theirs.value, box: entry.box, mine: false } : null
}

async function sendReply(mail: Mail, input: SendInput, replyTo: Id, live: Live): Promise<Answer> {
  if (mail.mem.role === 'triage') {
    return fail('TRIAGE_SCOPE', 'a triage session answers the sender with op "result"; to another project it writes only a request letter for the request it holds')
  }
  const found = await findLetter(mail, replyTo)
  if (found === null) return fail('NO_LETTER', `letter ${replyTo} is neither in this project's mailbox nor in its journal of sent letters; check the id with op "book"`)
  const target = found.mine ? found.letter.from.project : found.letter.to.project
  if (input.to !== null) {
    const named = await resolve(mail, input.to, live)
    if (!named.ok || named.project !== target) return fail('BAD_INPUT', `to: a reply goes to the project of the letter it answers, ${target}; leave "to" out`)
  }
  const replied = await reply(mail, found.letter, found.box, found.mine, input.text, input.needsReply ?? false, live)
  if (!replied.ok) return replied.answer
  mail.host.log(`${PERSON_PREFIX} reply to project ${shortName(target)}, "${replied.letter.subject}" — ${replied.status}`)
  return done(`letter ${replied.letter.id} thread ${replied.letter.thread}\n${replied.status}`)
}

/** [SP_MAIL_02_03] Send. The input is checked already (tool.ts). */
export async function send(mail: Mail, input: SendInput): Promise<Answer> {
  const live = await mail.host.live()
  return input.replyTo === null ? sendRequest(mail, input, live) : sendReply(mail, input, input.replyTo, live)
}
