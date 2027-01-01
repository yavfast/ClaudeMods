// [SP_MAIL_02_10] Host notices: the host tells the sender's model what became of a live message with a prompt of its
// own. The mod matches the notice with its record of the live send, takes the prompt away from the model and moves
// the letter's state; a notice about a message the mod did not send goes on unchanged.

import { notify, replyCarried, shelve } from './live'
import type { LiveSendEntry, Mail } from './memory'
import { letterTo } from './moves'
import { boxDir, loadNews, readLetter, writeLetter } from './store'
import { NOTICE_MATCH_MS, PERSON_PREFIX } from './texts'
import type { NewsItem } from './types'

export const NOTICE_HEAD = '[Cross-session delivery notice]'
const WAS = 'Your message to another session was '

export type NoticeKind = 'refused' | 'held' | 'approved' | 'expired' | 'unknown'
export type Notice = { socket: string; msgId: string | null; kind: NoticeKind }

/** The host's words after WAS, by kind (probes q1 and h5, CLI 2.1.358). Any other text is a notice not recognised. */
const WORDS: readonly (readonly [string, NoticeKind])[] = [
  ['refused', 'refused'],
  ['denied by the recipient user', 'refused'],
  ['held by that session', 'held'],
  ['approved and released to that session', 'approved'],
  ['not approved before expiry', 'expired'],
]

/** [SP_MAIL_03_03] A host notice read from a prompt's text; null for another opening or a text with no recipient socket. */
export function parseNotice(text: string): Notice | null {
  if (!text.startsWith(NOTICE_HEAD)) return null
  const socket = /recipient: uds:([^;)\s]+)/.exec(text)?.[1]
  if (socket === undefined) return null
  const at = text.indexOf(WAS)
  const rest = at < 0 ? '' : text.slice(at + WAS.length)
  const kind = WORDS.find(([words]) => rest.startsWith(words))?.[1] ?? 'unknown'
  return { socket, msgId: /msg_id: ([^;)\s]+)/.exec(text)?.[1] ?? null, kind }
}

/**
 * The record a notice is about: the one with its message id, else the oldest record of that socket that has no
 * message id yet, which then takes the id. The caller removed the records too old to match.
 */
function match(sends: LiveSendEntry[], notice: Notice): LiveSendEntry | null {
  if (notice.msgId !== null) {
    const known = sends.find(entry => entry.msgId === notice.msgId)
    if (known !== undefined) return known
  }
  const oldest = sends.find(entry => entry.socket === notice.socket && entry.msgId === null)
  if (oldest === undefined) return null
  oldest.msgId = notice.msgId
  return oldest
}

/**
 * What the `prompt.submit` hook answers to a prompt of origin `unclassified`: `drop` (the hook's reason is DROP_NOTICE) for a notice
 * about the mod's own live send, `pass` for anything else.
 */
export async function hostNotice(mail: Mail, text: string): Promise<'drop' | 'pass'> {
  const { store, host, mem } = mail
  const notice = parseNotice(text)
  if (notice === null) return 'pass'
  const now = store.now()
  // a record with no message id lives NOTICE_MATCH_MS from its send
  mem.liveSends = mem.liveSends.filter(entry => entry.msgId !== null || now - entry.at <= NOTICE_MATCH_MS)
  const entry = match(mem.liveSends, notice)
  if (entry === null) return 'pass'
  // a hold and a notice not recognised close nothing: the record stays, the letter stays `sent`
  if (notice.kind === 'held' || notice.kind === 'unknown') return 'drop'
  mem.liveSends = mem.liveSends.filter(other => other !== entry)
  if (entry.letter === null || notice.kind === 'approved') return 'drop'
  const dir = boxDir(mail.root, entry.letter.box)
  const id = entry.letter.letter
  const live = await host.live()
  const told: { news: NewsItem | null; line: string | null } = { news: null, line: null }
  const worked = await mail.locks.within(dir, host.session(), async () => {
    const read = await readLetter(store, dir, id)
    if (read.kind !== 'ok') return
    const letter = read.value
    if (notice.kind === 'expired') {
      if (letter.state === 'sent') told.news = await shelve(mail, dir, letter)
      return
    }
    // refused
    // the recipient's model reads the letter already
    if (letter.state === 'waiting' && replyCarried(await loadNews(store, dir), id, live)) return
    const next = letterTo(letter, 'refused', store.now())
    if (next === null) return
    await writeLetter(store, dir, next)
    told.line = `${PERSON_PREFIX} the letter to project ${letter.to.project} was refused there: ${letter.subject}`
  })
  if (!worked.ok) host.debug('agent-mail: host notice: letter state not moved, the mailbox is busy')
  if (told.news !== null) await notify(mail, dir, told.news, live)
  if (told.line !== null) host.log(told.line)
  return 'drop'
}
