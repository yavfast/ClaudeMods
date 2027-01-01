// [SP_MAIL_02_11] Book: the address book. It shows the model whom it can write to, what became of its letters and what
// waits in its project. It writes nothing and takes no lock: a record that is gone or unreadable is a line, never a
// failure of the whole operation.

import { type Mail, ownDir } from './memory'
import { keyOf, shortName } from './project'
import { boxDir, listRequests, parseRun, parseSent, readLetter, readRequest, runFile, sentFile } from './store'
import { type Answer, BOOK_ROWS_MAX, chars, done, fail, isId, THREAD_HEAD, THREAD_VIEW_MAX, TOOL } from './texts'
import type { Id, Key, Letter, Path, Request, Run, SentEntry } from './types'

export type BookInput = { thread: Id | null; letter: Id | null }

const when = (t: number): string => new Date(t).toISOString().slice(0, 16).replace('T', ' ')

/** One list of the overview within BOOK_ROWS_MAX rows, with the line that counts the rest. */
function listed(title: string, rows: readonly string[], none: string, total = rows.length): string[] {
  const out = [`${title}:`]
  if (rows.length === 0) out.push(`  ${none}`)
  for (const row of rows.slice(0, BOOK_ROWS_MAX)) out.push(`  ${row}`)
  if (total > BOOK_ROWS_MAX) out.push(`  … and ${total - BOOK_ROWS_MAX} more`)
  return out
}

async function journal(mail: Mail): Promise<SentEntry[]> {
  const read = parseSent(await mail.store.read(sentFile(ownDir(mail))))
  return read.kind === 'ok' ? read.value.items : []
}

const requestLine = (r: Request): string => `${r.state}${r.outcome ? ` (${r.outcome})` : ''}${r.todoRef ? `, todo ${r.todoRef}` : ''}`

function letterHead(l: Letter): string {
  const who = l.from.role === 'triage' ? 'its triage session' : `session ${l.from.sessionName ?? l.from.session ?? 'unknown'}`
  return `letter ${l.id} (${l.kind}, ${l.seq} of thread ${l.thread}) from project ${l.from.name}, ${who}, to project ${shortName(l.to.project)}; ${when(l.at)}; state ${l.state}; reply expected: ${l.needsReply ? 'yes' : 'no'}; subject: ${l.subject}`
}

/** One letter whole. Found in the own mailbox, then by the journal of what this project sent. */
async function oneLetter(mail: Mail, id: Id): Promise<Answer> {
  const { store } = mail
  let read = await readLetter(store, ownDir(mail), id)
  if (read.kind === 'missing') {
    const entry = (await journal(mail)).find(e => e.letter === id)
    if (entry === undefined) return fail('NO_LETTER', `no letter ${id} in this project's mailbox or among the letters it sent`)
    read = await readLetter(store, boxDir(mail.root, entry.box), id)
    if (read.kind === 'missing') return done(`letter ${id}: removed (the retention term of the recipient's mailbox)`)
  }
  if (read.kind !== 'ok') return done(`letter ${id}: unreadable`)
  return done([letterHead(read.value), '', read.value.text].join('\n'))
}

/** The letters of a thread in the order of its request, within THREAD_VIEW_MAX. */
async function oneThread(mail: Mail, id: Id): Promise<Answer> {
  const { store } = mail
  let box: Key = keyOf(mail.own)
  let read = await readRequest(store, ownDir(mail), id)
  if (read.kind === 'missing') {
    const entry = (await journal(mail)).find(e => e.thread === id)
    if (entry === undefined) return fail('NO_LETTER', `no thread ${id} in this project's mailbox or among the letters it sent`)
    box = entry.threadBox
    read = await readRequest(store, boxDir(mail.root, box), id)
    if (read.kind === 'missing') return done(`thread ${id}: removed (the retention term of the recipient's mailbox)`)
  }
  if (read.kind !== 'ok') return done(`thread ${id}: its request record is unreadable`)
  const r = read.value
  const lines = [`thread ${r.id}: request "${r.subject}" from project ${r.from.name} — ${requestLine(r)}`]
  if (r.threadCut > 0) lines.push(`… the ${r.threadCut} oldest letters of the thread are not kept`)
  const letters = []
  for (const ref of r.thread) letters.push({ ref, read: await readLetter(store, boxDir(mail.root, ref.box), ref.letter) })
  // [SP_MAIL_01_11] the first letter and the newest stay whole; older ones over the bound are cut, then skipped
  const shape = new Map<number, 'whole' | 'cut'>()
  let size = 0
  for (const i of [0, ...letters.map((_, n) => n).slice(1).reverse()]) {
    const l = letters[i]?.read
    if (l === undefined || l.kind !== 'ok') continue
    const head = chars(letterHead(l.value))
    const whole = head + chars(l.value.text) + 2
    if (i === 0 || size + whole <= THREAD_VIEW_MAX) {
      shape.set(i, 'whole')
      size += whole
    } else if (size + head + THREAD_HEAD <= THREAD_VIEW_MAX) {
      shape.set(i, 'cut')
      size += head + THREAD_HEAD
    }
  }
  const skipped: Id[] = []
  letters.forEach(({ ref, read: l }, i) => {
    if (l.kind !== 'ok') lines.push('', `letter ${ref.letter}: ${l.kind === 'missing' ? 'removed' : 'unreadable'}`)
    else if (shape.get(i) === 'whole') lines.push('', letterHead(l.value), l.value.text)
    else if (shape.get(i) === 'cut')
      lines.push('', letterHead(l.value), `${[...l.value.text].slice(0, THREAD_HEAD).join('')}…`, `… letter ${l.value.id} is cut; the whole: ${TOOL} with {"op":"book","letter":"${l.value.id}"}`)
    else skipped.push(l.value.id)
  })
  if (skipped.length > 0) lines.push('', `… ${skipped.length} letters skipped (read one with {"op":"book","letter":"<id>"}): ${skipped.join(', ')}`)
  return done(lines.join('\n'))
}

async function overview(mail: Mail): Promise<Answer> {
  const { store, host } = mail
  const dir = ownDir(mail)
  const live = await host.live()
  const sent = await journal(mail)
  const requests = await listRequests(store, dir)

  const counts = new Map<Path, { name: string; n: number }>()
  if (!live.unreadable) for (const row of live.sessions) counts.set(row.project, { name: shortName(row.project), n: (counts.get(row.project)?.n ?? 0) + 1 })
  const liveRows = [...counts].map(([path, v]) => `${v.name} — ${path}, ${v.n} ${v.n === 1 ? 'session' : 'sessions'}${path === mail.own ? ' (this project)' : ''}`)

  const known = new Map<Path, string>()
  for (const e of sent) known.set(e.toProject, e.toName)
  for (const r of requests) known.set(r.from.project, r.from.name)
  const knownRows = [...known].map(([path, name]) => `${name} — ${path}`)

  const sentRows: string[] = []
  for (const e of sent.slice(-BOOK_ROWS_MAX).reverse()) {
    const l = await readLetter(store, boxDir(mail.root, e.box), e.letter)
    let state = l.kind === 'ok' ? l.value.state : l.kind === 'missing' ? 'removed' : 'unreadable'
    if (e.kind === 'request') {
      const r = await readRequest(store, boxDir(mail.root, e.threadBox), e.thread)
      state += `; request ${r.kind === 'ok' ? requestLine(r.value) : r.kind === 'missing' ? 'removed' : 'unreadable'}`
    }
    sentRows.push(`${e.letter} (${e.kind}, thread ${e.thread}) to ${e.toName}: "${e.subject}" — ${state}`)
  }

  const open = requests.filter(r => r.state !== 'closed').reverse()
  const openRows = open.map(r => `${r.id} from ${r.from.name}: "${r.subject}" — ${requestLine(r)}`)

  const runs: Run[] = []
  for (const name of await store.list(`${dir}/runs`)) {
    if (!name.endsWith('.json') || !isId(name.slice(0, -5))) continue
    const r = parseRun(await store.read(runFile(dir, name.slice(0, -5))))
    if (r.kind === 'ok') runs.push(r.value)
  }
  runs.sort((a, b) => b.launchedAt - a.launchedAt)
  const runRows = runs.map(r => `${r.id}: ${r.state}${r.failure ? ` (${r.failure})` : ''}, session ${r.session ?? 'not started'}, ${when(r.launchedAt)}, results ${r.results}`)

  const declared = await mail.declaration(mail.own)
  const paths = declared.bad !== null ? [`the declaration is unreadable: ${declared.bad.why}`] : declared.patterns

  return done(
    [
      ...listed('Projects with live sessions (write to one by its name or path)', liveRows, live.unreadable ? "the host's list of sessions cannot be read" : 'none'),
      ...listed('Projects this project exchanged letters with', knownRows, 'none'),
      ...listed('Letters this project sent, newest first', sentRows, 'none', sent.length),
      ...listed("Requests in this project's mailbox that are not closed, newest first", openRows, 'none'),
      ...listed("Triage launches of this project, newest first (\"claude --resume <session>\" opens a launch's conversation)", runRows, 'none'),
      ...listed('Todo paths this project declared for its triage session (.claude/agent-mail.json)', paths, 'none: a todo from a letter stays in the mail list'),
      `A thread: ${TOOL} with {"op":"book","thread":"<id>"}; one letter whole: {"op":"book","letter":"<id>"}.`,
    ].join('\n'),
  )
}

/** [SP_MAIL_02_11] Book: with `letter` one letter, else with `thread` a thread, else the overview. */
export async function book(mail: Mail, input: BookInput): Promise<Answer> {
  if (input.letter !== null) return oneLetter(mail, input.letter)
  if (input.thread !== null) return oneThread(mail, input.thread)
  return overview(mail)
}
