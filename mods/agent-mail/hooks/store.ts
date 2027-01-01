// [SP_MAIL_01_09] [SP_MAIL_03_02] The files of a mailbox under `~/.claude/agent-mail/boxes/<Key>/`: one reading rule
// for every reader (a JSON object with the known `v`; a field of another type or outside its enum makes the whole
// record unreadable), whole-file writes, and what happens to a file no reader takes. A caller that reads and then
// writes does so under the mailbox lock (lock.ts); the functions here take no lock themselves.

import { keyOf, shortName } from './project'
import { FILE_VERSION, ID_LEN, isId, NEWS_MAX, NEWS_TEXT_MAX, SENT_MAX } from './texts'
import {
  type Box, type Id, type Key, type Letter, LETTER_KINDS, LETTER_STATES, type LetterState, MOMENTS, type News, NEWS_KINDS, NEWS_STATES, type NewsItem, OUTCOMES,
  type Path, type Read, type Request, REQUEST_STATES, type RequestState, ROLES, type Run, RUN_STATES, type Sent, type SentEntry, type Time,
} from './types'

/** The files as the host gives them; bound in register.ts. */
export type StoreIO = {
  /** The text, or null when there is no file. */
  read(path: string): Promise<string | null>
  /** Replaces the file whole through a temporary file of the same folder and a rename; mode 600, its folders 700. */
  write(path: string, text: string): Promise<void>
  /** The names in a folder; empty when there is none. */
  list(dir: string): Promise<string[]>
  /** An atomic rename: false when `from` is gone. */
  rename(from: string, to: string): Promise<boolean>
  /** Removes a file; nothing happens when there is none. */
  remove(path: string): Promise<unknown>
  /** `n` random characters of `[a-z0-9]`. */
  random(n: number): string
  now(): Time
  debug(line: string): void
}

export const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e))

// --- paths ---------------------------------------------------------------------------------------------------------

export const boxesDir = (root: string): string => `${root}/boxes`
export const boxDir = (root: string, key: Key): string => `${root}/boxes/${key}`
export const boxFile = (dir: string): string => `${dir}/box.json`
export const newsFile = (dir: string): string => `${dir}/news.json`
export const sentFile = (dir: string): string => `${dir}/sent.json`
export const letterFile = (dir: string, id: Id): string => `${dir}/letters/${id}.json`
export const requestFile = (dir: string, id: Id): string => `${dir}/requests/${id}.json`
export const runFile = (dir: string, id: Id): string => `${dir}/runs/${id}.json`
export const runLog = (dir: string, id: Id): string => `${dir}/runs/${id}.log`

// --- the reading rule ----------------------------------------------------------------------------------------------

/** A check of one value: the value in its own form, or `undefined` when it is of another type or outside its enum. */
type Check<T> = (v: unknown) => T | undefined
type Fields = Record<string, unknown>

const isObject = (v: unknown): v is Fields => typeof v === 'object' && v !== null && !Array.isArray(v)

const text: Check<string> = v => (typeof v === 'string' ? v : undefined)
const time: Check<Time> = v => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const count: Check<number> = v => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : undefined)
const flag: Check<boolean> = v => (typeof v === 'boolean' ? v : undefined)
const id: Check<Id> = v => (isId(v) ? v : undefined)
const oneOf = <T extends string>(values: readonly T[]): Check<T> => v => values.find(x => x === v)
/** `null` stands for itself; a field that is absent is not null. */
const orNull = <T>(check: Check<T>): Check<T | null> => v => (v === null ? null : check(v))
/** An optional field whose default is null (SP_MAIL_01_01: `sessionName`, `run`). */
const optional = <T>(check: Check<T>): Check<T | null> => v => (v === undefined || v === null ? null : check(v))

function list<T>(check: Check<T>): Check<T[]> {
  return v => {
    if (!Array.isArray(v)) return undefined
    const out: T[] = []
    for (const item of v) {
      const x = check(item)
      if (x === undefined) return undefined
      out.push(x)
    }
    return out
  }
}

/** A dictionary by a name another process wrote: a null-prototype object (STRUCT-09). */
function dict<T>(check: Check<T>): Check<Record<string, T>> {
  return v => {
    if (!isObject(v)) return undefined
    const out = Object.create(null) as Record<string, T>
    for (const name of Object.keys(v)) {
      const x = check(v[name])
      if (x === undefined) return undefined
      out[name] = x
    }
    return out
  }
}

/** An object with exactly the fields of `shape`; a field another version added is left out. */
function record<T>(shape: { [K in keyof T]: Check<T[K]> }): Check<T> {
  return v => {
    if (!isObject(v)) return undefined
    const out = {} as T
    for (const name of Object.keys(shape) as (keyof T & string)[]) {
      const x = shape[name](v[name])
      if (x === undefined) return undefined
      out[name] = x
    }
    return out
  }
}

const letterRef = record({ box: text, letter: id })
const requestRef = record({ box: text, request: id })
const party = record({ project: text, name: text, session: orNull(text), sessionName: optional(text), role: oneOf(ROLES), run: optional(id) })

const letter: Check<Letter> = record({
  id, kind: oneOf(LETTER_KINDS), thread: id, threadBox: text, seq: count, from: party,
  to: record({ project: text, session: orNull(text) }),
  subject: text, text, replyTo: orNull(letterRef), forRequest: orNull(requestRef),
  chain: list(record({ project: text, name: text, request: id, subject: text })),
  chainCut: count, needsReply: flag, at: time, state: oneOf(LETTER_STATES), stateAt: time, takenBy: orNull(text), tries: count,
})

const request: Check<Request> = record({
  id, from: party, subject: text, forRequest: orNull(requestRef), state: oneOf(REQUEST_STATES), outcome: orNull(oneOf(OUTCOMES)),
  takenBy: orNull(record({ run: id, session: text, at: time })),
  thread: list(letterRef), threadCut: count, todoRef: orNull(text), askedLetter: orNull(letterRef), resultText: orNull(text),
  history: list(record({ at: time, state: oneOf(REQUEST_STATES), by: text })),
  createdAt: time, updatedAt: time,
})

const newsItem: Check<NewsItem> = record({
  id, kind: oneOf(NEWS_KINDS), request: orNull(id), letter: orNull(letterRef), run: orNull(id), text: orNull(text), at: time,
  state: oneOf(NEWS_STATES), carriedBy: orNull(record({ session: text, at: time })),
})
const news: Check<News> = record({ items: list(newsItem), dropped: count })

const run: Check<Run> = record({
  id, state: oneOf(RUN_STATES), launcher: record({ project: text, session: text, moment: oneOf(MOMENTS) }),
  session: orNull(text), pid: orNull(count), launchedAt: time, claimedAt: orNull(time), endedAt: orNull(time), results: count, failure: orNull(text),
})

const box: Check<Box> = record({
  path: text, name: text, createdAt: time, triageRun: orNull(id), refusesAt: orNull(time), refusesBy: orNull(text),
  holdsAt: orNull(time), holdsBy: orNull(text), sessions: dict(record({ name: text, at: time })), transit: list(id),
  lastSessionAt: orNull(time), declarationSeen: orNull(text),
})

const sentEntry: Check<SentEntry> = record({
  letter: id, box: text, thread: id, threadBox: text, kind: oneOf(LETTER_KINDS), toProject: text, toName: text, subject: text, at: time, session: text,
})
const sent: Check<Sent> = record({ items: list(sentEntry) })

/** [SP_MAIL_03_02] The record in a file's text: a JSON object with the known `v` whose every field passes its check. */
function parse<T>(raw: string | null, check: Check<T>): Read<T> {
  if (raw === null) return { kind: 'missing' }
  let v: unknown
  try {
    v = JSON.parse(raw)
  } catch {
    return { kind: 'bad' }
  }
  if (!isObject(v) || v.v !== FILE_VERSION) return { kind: 'bad' }
  const value = check(v)
  return value === undefined ? { kind: 'bad' } : { kind: 'ok', value }
}

export const parseBox = (t: string | null): Read<Box> => parse(t, box)
export const parseLetter = (t: string | null): Read<Letter> => parse(t, letter)
export const parseRequest = (t: string | null): Read<Request> => parse(t, request)
export const parseNews = (t: string | null): Read<News> => parse(t, news)
export const parseRun = (t: string | null): Read<Run> => parse(t, run)
export const parseSent = (t: string | null): Read<Sent> => parse(t, sent)

/** The text of a record's file: `v` first. */
export const fileText = (value: object): string => `${JSON.stringify({ v: FILE_VERSION, ...value }, null, 1)}\n`

// --- records by id -------------------------------------------------------------------------------------------------

export const readLetter = async (io: StoreIO, dir: string, letterId: Id): Promise<Read<Letter>> => parseLetter(await io.read(letterFile(dir, letterId)))
export const readRequest = async (io: StoreIO, dir: string, requestId: Id): Promise<Read<Request>> => parseRequest(await io.read(requestFile(dir, requestId)))
export const readRun = async (io: StoreIO, dir: string, runId: Id): Promise<Read<Run>> => parseRun(await io.read(runFile(dir, runId)))

export const writeLetter = (io: StoreIO, dir: string, value: Letter): Promise<void> => io.write(letterFile(dir, value.id), fileText(value))
export const writeRequest = (io: StoreIO, dir: string, value: Request): Promise<void> => io.write(requestFile(dir, value.id), fileText(value))
export const writeRun = (io: StoreIO, dir: string, value: Run): Promise<void> => io.write(runFile(dir, value.id), fileText(value))
export const writeBox = (io: StoreIO, dir: string, value: Box): Promise<void> => io.write(boxFile(dir), fileText(value))
export const writeNews = (io: StoreIO, dir: string, value: News): Promise<void> => io.write(newsFile(dir), fileText(value))
export const writeSent = (io: StoreIO, dir: string, value: Sent): Promise<void> => io.write(sentFile(dir), fileText(value))

const NEW_ID_TRIES = 8

/** [SP_MAIL_01] A new Id that names no file of `kind` in this mailbox yet. */
export async function newId(io: StoreIO, dir: string, kind: 'letters' | 'requests' | 'runs'): Promise<Id> {
  const taken = new Set(await io.list(`${dir}/${kind}`))
  for (let i = 0; i < NEW_ID_TRIES; i++) {
    const candidate = io.random(ID_LEN)
    if (isId(candidate) && !taken.has(`${candidate}.json`)) return candidate
  }
  throw new Error('no free id')
}

/**
 * The readable requests of a mailbox, oldest first; an unreadable record is left out (SP_MAIL_03_02: the triage passes
 * it by). One read per request file: the retention sweep bounds their number.
 */
export async function listRequests(io: StoreIO, dir: string): Promise<Request[]> {
  const names = (await io.list(`${dir}/requests`)).filter(n => n.endsWith('.json') && isId(n.slice(0, -5)))
  const reads = await Promise.all(names.map(n => readRequest(io, dir, n.slice(0, -5))))
  const out: Request[] = []
  for (const r of reads) if (r.kind === 'ok') out.push(r.value)
  return out.sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1))
}

// --- the box -------------------------------------------------------------------------------------------------------

export const newBox = (project: Path, now: Time): Box => ({
  path: project, name: shortName(project), createdAt: now, triageRun: null, refusesAt: null, refusesBy: null, holdsAt: null, holdsBy: null,
  sessions: Object.create(null) as Box['sessions'], transit: [], lastSessionAt: null, declarationSeen: null,
})

/** Moves a file no reader takes aside, `<name>.bad-<time>`, so the next write starts anew and the old bytes stay. */
async function aside(io: StoreIO, path: string): Promise<void> {
  const moved = await io.rename(path, `${path}.bad-${io.now()}`)
  io.debug(`agent-mail: store: unreadable ${path.slice(path.lastIndexOf('/') + 1)} ${moved ? 'moved aside' : 'not moved'}`)
}

export type Ensured = { ok: true; dir: string; key: Key; box: Box; /** the old `box.json` was unreadable: the caller's Reclaim returns its requests */ renewed: boolean } | { ok: false; reason: 'misplaced' }

/**
 * [SP_MAIL_03_02] EnsureBox: the mailbox of `project` for a write, made when there is none. An unreadable `box.json`
 * goes aside and a new one is written (`triageRun = null`, the rest default). A folder whose record names another
 * project is not this project's mailbox: `misplaced`, and the caller answers STORE_FAILED. Runs under the box lock.
 */
export async function ensureBox(io: StoreIO, root: string, project: Path): Promise<Ensured> {
  const key = keyOf(project)
  const dir = boxDir(root, key)
  const path = boxFile(dir)
  const read = parseBox(await io.read(path))
  if (read.kind === 'ok') return read.value.path === project ? { ok: true, dir, key, box: read.value, renewed: false } : { ok: false, reason: 'misplaced' }
  if (read.kind === 'bad') await aside(io, path)
  const made = newBox(project, io.now())
  await writeBox(io, dir, made)
  return { ok: true, dir, key, box: made, renewed: read.kind === 'bad' }
}

/** The mailbox of `project` for a read: null when there is none, it is unreadable or names another project. */
export async function readBox(io: StoreIO, root: string, project: Path): Promise<{ dir: string; key: Key; box: Box } | null> {
  const key = keyOf(project)
  const dir = boxDir(root, key)
  const read = parseBox(await io.read(boxFile(dir)))
  return read.kind === 'ok' && read.value.path === project ? { dir, key, box: read.value } : null
}

/** The mailboxes on disk, for the address book and ResolveProject; a folder that is not its record's mailbox is left out. */
export async function listBoxes(io: StoreIO, root: string): Promise<{ key: Key; box: Box }[]> {
  const out: { key: Key; box: Box }[] = []
  for (const key of await io.list(boxesDir(root))) {
    const read = parseBox(await io.read(boxFile(boxDir(root, key))))
    if (read.kind === 'ok' && keyOf(read.value.path) === key) out.push({ key, box: read.value })
  }
  return out
}

// --- news ----------------------------------------------------------------------------------------------------------

export const emptyNews = (): News => ({ items: [], dropped: 0 })

/** A new pending news item; the fields its kind does not have stay null. */
export const newNews = (io: StoreIO, kind: NewsItem['kind'], fields: Partial<Pick<NewsItem, 'request' | 'letter' | 'run' | 'text'>>): NewsItem => ({
  id: io.random(ID_LEN), kind, request: fields.request ?? null, letter: fields.letter ?? null, run: fields.run ?? null,
  text: fields.text === undefined || fields.text === null ? null : fields.text.slice(0, NEWS_TEXT_MAX), at: io.now(), state: 'pending', carriedBy: null,
})

/** [SP_MAIL_03_02] The news of a mailbox; an unreadable `news.json` goes aside and the news start empty. Under the box lock. */
export async function loadNews(io: StoreIO, dir: string): Promise<News> {
  const read = parseNews(await io.read(newsFile(dir)))
  if (read.kind === 'ok') return read.value
  if (read.kind === 'bad') await aside(io, newsFile(dir))
  return emptyNews()
}

/**
 * [SP_MAIL_01_04] The news with one more item, within NEWS_MAX: over the bound the oldest `told` go first, then the
 * oldest `pending`, counted in `dropped`. With neither left the oldest item goes, counted too: the bound holds.
 */
export function appendNews(current: News, item: NewsItem): News {
  const items = [...current.items, item]
  let dropped = current.dropped
  while (items.length > NEWS_MAX) {
    // among the items that were there: the new one stays
    const old = items.slice(0, -1)
    let at = old.findIndex(n => n.state === 'told')
    if (at < 0) {
      at = Math.max(0, old.findIndex(n => n.state === 'pending'))
      dropped++
    }
    items.splice(at, 1)
  }
  return { items, dropped }
}

/**
 * [SP_MAIL_01_04] NewsValid: whether a news item still says something true, given the state of its request and of its
 * letter (`undefined`: the record is gone or unreadable).
 */
export function newsValid(item: NewsItem, now: { request?: RequestState; letter?: LetterState }): boolean {
  if (item.kind === 'todo' || item.kind === 'person' || item.kind === 'asked') return now.request === item.kind
  if (item.kind === 'reply') return now.letter === 'waiting'
  return true
}

// --- the journal of what was sent ----------------------------------------------------------------------------------

/** [SP_MAIL_03_02] The journal of a project; an unreadable `sent.json` goes aside and the journal starts empty. Under the box lock. */
export async function loadSent(io: StoreIO, dir: string): Promise<Sent> {
  const read = parseSent(await io.read(sentFile(dir)))
  if (read.kind === 'ok') return read.value
  if (read.kind === 'bad') await aside(io, sentFile(dir))
  return { items: [] }
}

/** [SP_MAIL_01_06] The journal with one more entry: the last SENT_MAX stay. */
export const appendSent = (current: Sent, entry: SentEntry): Sent => ({ items: [...current.items, entry].slice(-SENT_MAX) })
