// [SP_MAIL_02_03] What goes to a live session over the host's channel: the live text of a letter (LiveSend) and the
// service message about mail news (Notify), with the marks of a mailbox that takes no live letters.

import type { Mail } from './memory'
import { type Live, sessionAlive } from './registry'
import { boxFile, errorText, parseBox } from './store'
import { LIVE_SENDS_MAX, liveHead, newsPing, NOTICE_SESSIONS_MAX, REFUSES_TTL_MS } from './texts'
import type { Box, Key, Letter, NewsItem, Time } from './types'

/** The reference mark of named-values, spelled by its code so this file never holds a reference. */
const MARK = '\u203B'

const markValid = (at: Time | null, by: string | null, live: Live, now: Time): boolean =>
  at !== null && (now - at < REFUSES_TTL_MS || (by !== null && sessionAlive(live, by)))

/** [SP_MAIL_02_01] Refuses(box): the project takes no letters between sessions (C_MAIL_DEC_23). */
export const refuses = (box: Box, live: Live, now: Time): boolean => markValid(box.refusesAt, box.refusesBy, live, now)
/** [SP_MAIL_02_01] Holds(box): the project holds every letter between sessions (C_MAIL_DEC_24). */
export const holds = (box: Box, live: Live, now: Time): boolean => markValid(box.holdsAt, box.holdsBy, live, now)

/**
 * [SP_MAIL_01_10] The live text of a letter: LIVE_HEAD, the lines a session without the mod reads, and the text.
 * With `double` every reference mark is doubled, so the expansion named-values makes of the mod's own send gives the
 * letter's text back as it is (SP_MAIL_DEC_17).
 */
export function liveText(letter: Letter, double: boolean): string {
  const text = [
    liveHead(letter.id, letter.thread),
    `From project: ${letter.from.name} (${letter.from.project})`,
    `Subject: ${letter.subject}`,
    `Reply expected: ${letter.needsReply ? 'yes' : 'no'}`,
    `Letter ${letter.seq} of the thread.`,
    '',
    letter.text,
  ].join('\n')
  return double ? text.split(MARK).join(MARK + MARK) : text
}

/** One send of the mod itself: the sends of a process run one after another, each with its text in `sending`. */
function ownSend(mail: Mail, session: string, text: string, letter: { box: Key; letter: string } | null, live: Live): Promise<boolean> {
  const { mem, host } = mail
  const run = mem.sendQueue.then(async () => {
    mem.sending = text
    let taken = false
    try {
      taken = await host.send(session, text)
    } catch (e) {
      host.debug(`agent-mail: live send: ${errorText(e)}`)
    } finally {
      mem.sending = null
    }
    const socket = live.unreadable ? undefined : live.sessions.find(r => r.session === session)?.socket
    if (taken && socket) {
      mem.liveSends.push({ socket, letter, msgId: null, at: mail.store.now() })
      if (mem.liveSends.length > LIVE_SENDS_MAX) mem.liveSends.splice(0, mem.liveSends.length - LIVE_SENDS_MAX)
    }
    return taken
  })
  mem.sendQueue = run.catch(() => undefined)
  return run
}

/** LiveSend: the letter's live text to a session; true when the host took it. The caller moves the letter's state. */
export async function liveSend(mail: Mail, box: Key, letter: Letter, session: string, live: Live): Promise<boolean> {
  return ownSend(mail, session, liveText(letter, await mail.host.namedValues()), { box, letter: letter.id }, live)
}

/**
 * Notify(box): NEWS_PING to the live main sessions of the mailbox's project, the newest NOTICE_SESSIONS_MAX, but this
 * one. A mailbox that refuses letters gets none, and one that holds letters none about a reply. A failure changes
 * nothing: the session learns of the news at the end of its turn or at its next start.
 */
export async function notify(mail: Mail, dir: string, item: Pick<NewsItem, 'id' | 'kind'>, live: Live): Promise<void> {
  const read = parseBox(await mail.store.read(boxFile(dir)))
  if (read.kind !== 'ok' || live.unreadable) return
  const box = read.value
  const now = mail.store.now()
  if (refuses(box, live, now)) return
  if ((item.kind === 'reply' || item.kind === 'threadReply') && holds(box, live, now)) return
  const self = mail.host.session()
  const alive = new Set(live.sessions.map(r => r.session))
  const targets = Object.keys(box.sessions)
    .filter(s => s !== self && alive.has(s))
    .sort((a, b) => (box.sessions[b]?.at ?? 0) - (box.sessions[a]?.at ?? 0))
    .slice(0, NOTICE_SESSIONS_MAX)
  for (const session of targets) await ownSend(mail, session, newsPing(item.id), null, live)
}
