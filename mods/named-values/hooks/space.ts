// [SP_NVAL_01_01] [SP_NVAL_01_04] [SP_NVAL_02_09] [SP_NVAL_02_10] The spaces on disk: the mod's folder,
// ReadSpace with a snapshot cache by (mtime, size), WriteEntry into a person's file, the session space
// (`space.json` and `values/<name>`), Reserve, Release, StoreCapture, NoteUsed and FlushUsed, and the
// process memory those share. Pure behind the ports SpaceIO and LockIO; register.ts binds them to `$`.

import { type Capture, isName, isSpaceName, refText } from './refs'
import {
  BAD_SUFFIX,
  FILE_MAX,
  FILE_TOO_BIG,
  FILE_UNREADABLE,
  GLOBAL_FILE,
  KEY_MAX,
  MEMORY_FOLDER,
  type NvCode,
  PROJECTS_FOLDER,
  SESSION_FILE,
  SESSIONS_FOLDER,
  SPACE_FILE_TOO_BIG,
  SPACE_SEP,
  MARK,
  OTHER_ROOT,
  TMP_SUFFIX,
  VALUE_MAX,
  VALUES_FOLDER,
  VALUES_MAX,
} from './texts'
import { type Locked, type LockIO, withLock } from './lock'
import { findSkills, type SkillFolder } from './skills'
import { type Param, paramsOf } from './templates'
import { codePoints, cutCodePoints, lineCount, utf8Bytes } from './measure'
import {
  isAgentOwner,
  isNote,
  newSpaceFile,
  type ParsedFile,
  parseSpaceFile,
  type PersonEntry,
  type PersonRecord,
  type SpaceKind,
  writeTable,
} from './toml'

// ---- ports

export interface FileEntry {
  name: string
  kind: 'file' | 'dir' | 'other' // the entry as it stands: a symbolic link is `other`
  size: number // bytes; 0 for a folder
  mtimeMs: number // 0 for a folder
  isLink: boolean // [SP_NVAL_02_15] a symbolic link; `stat` says what it leads to
}

// What the spaces need from the host. Paths are absolute.
export interface SpaceIO {
  read(path: string): Promise<string | undefined> // undefined: missing; rejects on any other failure
  write(path: string, text: string): Promise<void> // a new file is owner-only (mode 600)
  rename(from: string, to: string): Promise<void> // one step, replacing `to`
  stat(path: string): Promise<{ size: number; mtimeMs: number; kind: 'file' | 'dir' | 'other' } | undefined> // what the path leads to; undefined: missing
  list(path: string): Promise<FileEntry[]> // [] when missing
  remove(path: string): Promise<void> // rm -rf; a missing path is no failure
  mkdir(dir: string): Promise<void> // with its parents, mode 700, and the mod's folder 700 ([SP_NVAL_01_01])
  now(): number
  debug(line: string): void
}

// [SP_NVAL_01_10] The process memory: the mod's module memory in the host process, shared by every
// operation of the process; a module reload starts a new one.
export interface SourceEntry {
  source: string // `env:<NAME>` or `command:<argv as JSON>`
  content: string
  hidden: boolean
}

export interface Memory {
  loadedAt: number // when the module loaded: a reservation older than this is abandoned ([SP_NVAL_02_10])
  snaps: Map<string, { mtimeMs: number; size: number; value: unknown }> // ReadSpace's cache by path
  sources: Map<string, SourceEntry> // by RefText ([SP_NVAL_02_02])
  used: Set<string> // RefText ([SP_NVAL_01_10])
  usedAdd: Set<string> // pending additions to space.json.used
  usedRemove: Set<string> // pending removals from it
  // tool_use_id → session id of reservations Release or StoreCapture could not lock or write; an entry goes
  // once that session's space.json no longer holds the reservation (P5, round 15)
  abandoned: Map<string, string>
  // [SP_NVAL_01_10] [SP_NVAL_02_15] the skill folders by the key `<person skills folder>\0<root>`: one search per
  // pair per process; operations that come during it await the same promise
  skills: Map<string, Promise<SkillFolder[]>>
}

export const newMemory = (loadedAt: number): Memory => ({
  loadedAt,
  snaps: new Map(),
  sources: new Map(),
  used: new Set(),
  usedAdd: new Set(),
  usedRemove: new Set(),
  abandoned: new Map(),
  skills: new Map(),
})

// One binding of the spaces: the ports, the mod's folder and the process memory.
// [SP_NVAL_01_06] [SP_NVAL_01_10] What the host gives: the session's scratchpad folder (null: the session has none),
// the working copy a folder is in ($.vcs.detect; null: none), the main conversation's transcript file (null: none
// kept on this machine) and the value of CLAUDE_CONFIG_DIR as it is (null: unset or empty; configFolder decides).
// The operation asks each at most once, when needed.
export interface WorkingCopy {
  readonly vcs: string // `git` for a git repository
  readonly root: string
}
export interface HostInfo {
  scratchpad(): Promise<string | null>
  workingCopy(path: string): Promise<WorkingCopy | null>
  transcriptPath(): Promise<string | null>
  configDir(): Promise<string | null>
}

export interface Store {
  io: SpaceIO
  lock: LockIO
  root: string // absolute: $HOME/.claude/named-values
  home: string // the home folder the mod's folder is under: the person's skills folder defaults to <home>/.claude/skills
  mem: Memory
  host?: HostInfo // absent: no scratchpad, no repository, no transcript, no config folder
}

// ERR-01: a swallowed failure's debug line names its label and this, never a value's content
export const errorText = (err: unknown): string => (err instanceof Error ? err.message : String(err))

// ---- [SP_NVAL_01_01] paths, relative to the mod's folder

// RootKey: every character of the root outside [A-Za-z0-9] becomes `-`, cut to KEY_MAX (form SP_ENV_01_01).
export const rootKey = (root: string): string => root.replace(/[^A-Za-z0-9]/gu, '-').slice(0, KEY_MAX)

export const personFile = (kind: SpaceKind, root: string): string =>
  kind === 'GLOBAL' ? GLOBAL_FILE : `${PROJECTS_FOLDER}/${rootKey(root)}.toml`
export const sessionFolder = (sid: string): string => `${SESSIONS_FOLDER}/${sid}`
export const sessionFile = (sid: string): string => `${sessionFolder(sid)}/${SESSION_FILE}`
export const valueFile = (sid: string, name: string): string => `${sessionFolder(sid)}/${VALUES_FOLDER}/${name}`

const abs = (st: Store, rel: string): string => `${st.root}/${rel}`
const folderOf = (path: string): string => path.slice(0, path.lastIndexOf('/'))

// [SP_NVAL_01] local time with its zone, ISO 8601; with milliseconds for a reservation's `at`, which is
// compared to the module's load time.
export function isoTime(ms: number, withMs = false): string {
  const d = new Date(ms)
  const p = (n: number, w = 2): string => String(n).padStart(w, '0')
  const off = -d.getTimezoneOffset()
  const sign = off >= 0 ? '+' : '-'
  const zone = `${sign}${p(Math.floor(Math.abs(off) / 60))}:${p(Math.abs(off) % 60)}`
  const frac = withMs ? `.${p(d.getMilliseconds(), 3)}` : ''
  return `${localDate(ms)}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}${frac}${zone}`
}

export function localDate(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// A file written beside its path and moved over it in one step ([SP_NVAL_02_09]).
async function writeAtomic(st: Store, rel: string, text: string): Promise<void> {
  const path = abs(st, rel)
  await st.io.mkdir(folderOf(path))
  await st.io.write(path + TMP_SUFFIX, text)
  await st.io.rename(path + TMP_SUFFIX, path)
}

// ---- [SP_NVAL_02_09] ReadSpace of a person's file

export interface Unreadable {
  file: string // relative to the mod's folder
  line: number // 1-based; 0 for the whole file
  reason: string
}

export type PersonSnap = { kind: 'ok'; entries: ReadonlyMap<string, PersonEntry> } | { kind: 'unreadable'; at: Unreadable }

const EMPTY: PersonSnap = { kind: 'ok', entries: new Map() }

export const unreadableReason = (u: Unreadable): string => (u.line > 0 ? `${u.file}:${u.line}: ${u.reason}` : `${u.file}: ${u.reason}`)

export async function readPerson(st: Store, kind: SpaceKind, root: string): Promise<PersonSnap> {
  const rel = personFile(kind, root)
  const path = abs(st, rel)
  const stat = await st.io.stat(path)
  if (!stat) return EMPTY
  if (stat.size > FILE_MAX) return { kind: 'unreadable', at: { file: rel, line: 0, reason: FILE_TOO_BIG } }
  let parsed: ParsedFile
  const hit = st.mem.snaps.get(path)
  if (hit && hit.mtimeMs === stat.mtimeMs && hit.size === stat.size) parsed = hit.value as ParsedFile
  else {
    let text: string | undefined
    try {
      text = await st.io.read(path)
    } catch {
      return { kind: 'unreadable', at: { file: rel, line: 0, reason: FILE_UNREADABLE } }
    }
    if (text === undefined) return EMPTY
    parsed = parseSpaceFile(text, kind)
    st.mem.snaps.set(path, { mtimeMs: stat.mtimeMs, size: stat.size, value: parsed })
  }
  if (parsed.kind === 'error') return { kind: 'unreadable', at: { file: rel, line: parsed.line, reason: parsed.reason } }
  // [SP_NVAL_01_01] a file of another root with the same key is no file for this session
  if (kind === 'PROJECT' && parsed.root !== root) return EMPTY
  return { kind: 'ok', entries: parsed.entries }
}

// WITH lock(person file): the folder of the lock first (S1), then the lock for the step's body ([SP_NVAL_02_09]).
export async function withPersonLock<T>(st: Store, kind: SpaceKind, root: string, waitMs: number, body: () => Promise<T>): Promise<Locked<T>> {
  const path = abs(st, personFile(kind, root))
  await st.io.mkdir(folderOf(path))
  return withLock(st.lock, path, waitMs, body)
}

// ---- [SP_NVAL_02_09] WriteEntry into a person's file: inside the body of a step holding `<file>.lock`

export type EntryWrite = { kind: 'ok' } | { kind: 'refused'; code: NvCode; reason: string }

export async function writePersonEntry(st: Store, kind: SpaceKind, root: string, name: string, rec: PersonRecord | null): Promise<EntryWrite> {
  const rel = personFile(kind, root)
  const text = (await st.io.read(abs(st, rel))) ?? newSpaceFile(kind, root) // read now, not from the cache
  const refuse = (code: NvCode, reason: string): EntryWrite => ({ kind: 'refused', code, reason })
  if (utf8Bytes(text) > FILE_MAX) return refuse('NV_SPACE_UNREADABLE', unreadableReason({ file: rel, line: 0, reason: FILE_TOO_BIG }))
  const w = writeTable(text, kind, name, rec)
  if (w.kind === 'unreadable') return refuse('NV_SPACE_UNREADABLE', unreadableReason({ file: rel, line: w.line, reason: w.reason }))
  // a file of another root with the same key is that root's: never written over ([SP_NVAL_01_01])
  if (kind === 'PROJECT' && w.root !== root) return refuse('NV_SPACE_UNREADABLE', unreadableReason({ file: rel, line: 0, reason: OTHER_ROOT }))
  if (w.kind === 'too-big') return refuse('NV_TOO_BIG', SPACE_FILE_TOO_BIG)
  if (w.text !== text) await writeAtomic(st, rel, w.text)
  return { kind: 'ok' }
}

// ---- [SP_NVAL_01_04] the session space

export interface SessionMeta {
  hidden: boolean
  readonly: boolean
  note: string
  owner: string // <session_id>/<agent>
  origin: 'agent' | 'capture'
  size: number
  lines: number
  truncated: boolean
  params?: Param[] // [SP_NVAL_01_04] a template's; absent: none (a template's rules: SessionProblem in resolve.ts)
  updated: string
}

export interface Reservation {
  owner: string
  tool_use_id: string
  at: string
}

export interface SessionDoc {
  version: 1
  session: string
  values: Record<string, SessionMeta>
  reserved: Record<string, Reservation>
  used: string[] // `PROJECT::name` or `GLOBAL::name` ([SP_NVAL_01_04]); memory holds them as RefText
}

export interface SessionSnap {
  doc: SessionDoc
  bad: boolean // the file is not JSON of this schema: a step with the session lock moves it aside
}

// [SP_NVAL_01_04] `values` and `reserved` are null-prototype objects: any name of the grammar
// (`constructor`, `toString`, `__proto__`) is an own key or absent, never an inherited member (M1, round 15)
const records = <T>(from?: Record<string, unknown>): Record<string, T> => Object.assign(Object.create(null) as Record<string, T>, from)
const USED_MAX = 2 * VALUES_MAX // [SP_NVAL_01_04] entries of space.json.used
const emptyDoc = (sid: string): SessionDoc => ({ version: 1, session: sid, values: records(), reserved: records(), used: [] })

// a plain object, neither null nor an array: one home for the parsers of the mod (STRUCT-01)
export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isInt = (v: unknown, min: number, max: number): boolean => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max

function isMeta(v: unknown): v is SessionMeta {
  if (!isObject(v)) return false
  return (
    typeof v.hidden === 'boolean' &&
    typeof v.readonly === 'boolean' &&
    isNote(v.note) &&
    isAgentOwner(v.owner) &&
    (v.origin === 'agent' || v.origin === 'capture') &&
    isInt(v.size, 0, VALUE_MAX) &&
    isInt(v.lines, 0, Number.MAX_SAFE_INTEGER) &&
    typeof v.truncated === 'boolean' &&
    (v.truncated === false || v.origin === 'capture') &&
    (v.params === undefined || paramsOf(v.params) !== null) &&
    typeof v.updated === 'string'
  )
}

const isReservation = (v: unknown): v is Reservation =>
  isObject(v) && isAgentOwner(v.owner) && typeof v.tool_use_id === 'string' && typeof v.at === 'string'

function isUsedRef(v: unknown): boolean {
  if (typeof v !== 'string') return false
  const sep = v.indexOf(SPACE_SEP)
  const space = v.slice(0, sep)
  return sep > 0 && (space === 'PROJECT' || space === 'GLOBAL') && isName(v.slice(sep + SPACE_SEP.length))
}

// [SP_NVAL_01_04] space.json of this session, or null when it is not JSON of the schema.
export function parseSessionDoc(text: string, sid: string): SessionDoc | null {
  let v: unknown
  try {
    v = JSON.parse(text)
  } catch {
    return null
  }
  if (!isObject(v) || v.version !== 1 || v.session !== sid || !isObject(v.values) || !isObject(v.reserved) || !Array.isArray(v.used)) return null
  const names = Object.keys(v.values)
  if (names.length > VALUES_MAX) return null
  for (const n of names) if (!isName(n) || isSpaceName(n) || !isMeta(v.values[n])) return null
  for (const n of Object.keys(v.reserved)) if (!isName(n) || isSpaceName(n) || !isReservation(v.reserved[n])) return null
  if (!v.used.every(isUsedRef)) return null
  // P7: a `used` past its bound is not a broken file: the newest USED_MAX stay
  const used = (v.used as string[]).slice(-USED_MAX)
  return { version: 1, session: sid, values: records<SessionMeta>(v.values), reserved: records<Reservation>(v.reserved), used }
}

const toRefText = (fileRef: string): string => `${MARK}${fileRef}`
const toFileRef = (ref: string): string => ref.slice(MARK.length)

// ReadSpace of space.json: the cache by (mtime, size); a fresh read adds its `used` to the process memory
// (the restore after a module reload, [SP_NVAL_01_10]), except what memory removes and has not written yet.
export async function readSession(st: Store, sid: string): Promise<SessionSnap> {
  const path = abs(st, sessionFile(sid))
  const stat = await st.io.stat(path)
  if (!stat) return { doc: emptyDoc(sid), bad: false }
  const hit = st.mem.snaps.get(path)
  if (hit && hit.mtimeMs === stat.mtimeMs && hit.size === stat.size) return hit.value as SessionSnap
  const text = await st.io.read(path)
  if (text === undefined) return { doc: emptyDoc(sid), bad: false }
  const doc = parseSessionDoc(text, sid)
  const snap: SessionSnap = doc ? { doc, bad: false } : { doc: emptyDoc(sid), bad: true }
  for (const r of snap.doc.used) {
    const ref = toRefText(r)
    if (!st.mem.usedRemove.has(ref)) st.mem.used.add(ref)
  }
  st.mem.snaps.set(path, { mtimeMs: stat.mtimeMs, size: stat.size, value: snap })
  return snap
}

export async function readContent(st: Store, sid: string, name: string): Promise<string | undefined> {
  return st.io.read(abs(st, valueFile(sid, name)))
}

// [SP_NVAL_02_10] A live reservation: made at or after this module loaded, not abandoned in this process.
export const isLive = (mem: Memory, r: Reservation): boolean => !mem.abandoned.has(r.tool_use_id) && Date.parse(r.at) >= mem.loadedAt

// The body of a step that holds the session lock: it changes `doc` and may write it at a point of its
// own (`commit`), so StoreCapture can order the record and the content file ([SP_NVAL_02_09]).
export interface SessionBody<T> {
  (doc: SessionDoc, commit: () => Promise<void>): Promise<{ result: T; write: boolean; quiet?: boolean }>
}

// [SP_NVAL_02_09] One step under the lock of space.json: read the file now; a file off the schema goes
// aside (`space.json.bad-<time>`) and the space starts empty; abandoned reservations go; pending changes of
// `used` go into the file's `used`; the body runs; the file is written when anything changed, unless the
// body asks for quiet (StoreCapture that lost its reservation writes nothing). The lock is never held
// across a tool run: the step releases it before it returns.
export async function withSession<T>(st: Store, sid: string, waitMs: number, body: SessionBody<T>): Promise<Locked<T>> {
  const rel = sessionFile(sid)
  const path = abs(st, rel)
  await st.io.mkdir(`${folderOf(path)}/${VALUES_FOLDER}`) // the lock folder's parent, before the lock (S1)
  return withLock(st.lock, path, waitMs, async () => {
    const text = await st.io.read(path)
    let doc = text === undefined ? emptyDoc(sid) : parseSessionDoc(text, sid)
    if (doc === null) {
      await st.io.rename(path, `${path}${BAD_SUFFIX}${isoTime(st.io.now()).replace(/:/g, '-')}`)
      doc = emptyDoc(sid)
    }
    const readIds = new Set(Object.values(doc.reserved).map(r => r.tool_use_id))
    let dirty = false
    for (const [name, r] of Object.entries(doc.reserved)) {
      if (!isLive(st.mem, r)) {
        delete doc.reserved[name]
        dirty = true
      }
    }
    const fileUsed = doc.used
    const pending = (): boolean => st.mem.usedAdd.size > 0 || st.mem.usedRemove.size > 0
    let committed = false
    const commit = async (): Promise<void> => {
      // the pending changes as they stand now, onto the `used` read under this lock
      const adds = [...st.mem.usedAdd]
      const removes = [...st.mem.usedRemove]
      const used = new Set(fileUsed.map(toRefText))
      for (const a of adds) used.add(a)
      for (const r of removes) used.delete(r)
      doc.used = [...used].map(toFileRef).slice(-USED_MAX) // P7: past the bound the oldest go
      await writeAtomic(st, rel, `${JSON.stringify(doc)}\n`)
      committed = true
      // only what reached the file stops being pending
      for (const a of adds) st.mem.usedAdd.delete(a)
      for (const r of removes) st.mem.usedRemove.delete(r)
    }
    const out = await body(doc, commit)
    if (!committed && !out.quiet && (out.write || dirty || pending())) await commit()
    // an abandoned mark of this session ends once the file holds its reservation no more (P5, round 15)
    const held = committed ? new Set(Object.values(doc.reserved).map(r => r.tool_use_id)) : readIds
    for (const [id, s] of st.mem.abandoned) if (s === sid && !held.has(id)) st.mem.abandoned.delete(id)
    return out.result
  })
}

// ---- [SP_NVAL_02_08] CheckRights: the rights of a value that exists, one home for `write`, `delete`, `share` and Reserve

export interface Rights {
  hidden: boolean
  readonly: boolean
  owner: string
}

// The first right a change by `caller` breaks, or null. `hidden` is the visibility the change asks for, undefined when
// it keeps the value's; a read-only value takes no change at all, so no flag of it can be loosened.
export function brokenRight(cur: Rights, caller: string, overwrite: boolean, hidden?: boolean): 'NV_READONLY' | 'NV_FOREIGN' | 'NV_LOOSEN' | null {
  if (cur.readonly) return 'NV_READONLY'
  if (cur.owner !== caller && !overwrite) return 'NV_FOREIGN'
  if (cur.hidden && hidden === false) return 'NV_LOOSEN'
  return null
}

// ---- [SP_NVAL_02_10] [SP_NVAL_04_02] Reserve, Release, StoreCapture

export type ReserveResult = { kind: 'reserved' } | { kind: 'refused'; code: NvCode; owner?: string }

export async function reserve(st: Store, sid: string, cap: Capture, owner: string, toolUseId: string, waitMs: number): Promise<ReserveResult> {
  const r = await withSession<ReserveResult>(st, sid, waitMs, async doc => {
    const refused = (code: NvCode, who?: string) => ({ result: { kind: 'refused' as const, code, ...(who ? { owner: who } : {}) }, write: false })
    const held = doc.reserved[cap.name]
    if (held && held.tool_use_id !== toolUseId) return refused('NV_CAPTURE_BUSY')
    const cur = doc.values[cap.name]
    if (cur) {
      const broken = brokenRight(cur, owner, cap.overwrite, cap.show ? false : undefined)
      if (broken !== null) return refused(broken, broken === 'NV_FOREIGN' ? cur.owner : undefined)
    } else {
      const names = new Set([...Object.keys(doc.values), ...Object.keys(doc.reserved)])
      if (!names.has(cap.name) && names.size >= VALUES_MAX) return refused('NV_SPACE_FULL')
    }
    doc.reserved[cap.name] = { owner, tool_use_id: toolUseId, at: isoTime(st.io.now(), true) }
    return { result: { kind: 'reserved' }, write: true }
  })
  return r.kind === 'locked' ? { kind: 'refused', code: 'NV_LOCKED' } : r.value
}

// Release: the reservation of this call goes. Without the lock within `waitMs` (0 in `.catch`, whose budget
// is about a second) it is abandoned in the process memory: live checks of this process skip it and the
// next write of space.json removes it.
export async function release(st: Store, sid: string, name: string, toolUseId: string, waitMs: number): Promise<'released' | 'abandoned'> {
  let r: Locked<null>
  try {
    r = await withSession(st, sid, waitMs, async doc => {
      if (doc.reserved[name]?.tool_use_id !== toolUseId) return { result: null, write: false }
      delete doc.reserved[name]
      return { result: null, write: true }
    })
  } catch (err) {
    // a failed write: abandoned in memory as without the lock, so the name is free in this process (I6)
    st.io.debug(`named-values: Release: ${errorText(err)}`)
    r = { kind: 'locked' }
  }
  if (r.kind === 'locked') {
    st.mem.abandoned.set(toolUseId, sid)
    return 'abandoned'
  }
  return 'released'
}

export type StoreResult =
  | { kind: 'stored'; size: number; lines: number; truncated: boolean; previous: string | null } // previous: the replaced hidden content
  | { kind: 'lost' } // the reservation was removed as abandoned: nothing written
  | { kind: 'locked' } // no lock within `waitMs`: the reservation is abandoned in memory

// [SP_NVAL_02_09] WriteEntry in the session space, inside a withSession body: the content file before the
// record — except a visible value that becomes hidden, whose record goes first, so a broken write never
// leaves hidden content under a visible record.
export async function putSessionValue(
  st: Store,
  sid: string,
  doc: SessionDoc,
  commit: () => Promise<void>,
  name: string,
  meta: SessionMeta,
  content: string,
): Promise<void> {
  const cur = doc.values[name]
  doc.values[name] = meta
  if (cur && !cur.hidden && meta.hidden) {
    await commit()
    await writeAtomic(st, valueFile(sid, name), content)
  } else {
    await writeAtomic(st, valueFile(sid, name), content)
    await commit()
  }
}

// The record first, then the content file: a broken removal leaves a content file without a record, which
// MaskSet masks ([SP_NVAL_02_05]), never a record without its content.
export async function removeSessionValue(st: Store, sid: string, doc: SessionDoc, commit: () => Promise<void>, name: string): Promise<void> {
  delete doc.values[name]
  await commit()
  await st.io.remove(abs(st, valueFile(sid, name)))
}

// StoreCapture: under its own lock, checks the reservation is still this call's, then writes through
// putSessionValue. The count is Reserve's.
export async function storeCapture(
  st: Store,
  sid: string,
  name: string,
  toolUseId: string,
  content: string,
  hidden: boolean,
  owner: string,
  waitMs: number,
): Promise<StoreResult> {
  const body: SessionBody<StoreResult> = async (doc, commit) => {
    if (doc.reserved[name]?.tool_use_id !== toolUseId) return { result: { kind: 'lost' }, write: false, quiet: true }
    const cur = doc.values[name]
    const previous = cur?.hidden ? ((await readContent(st, sid, name)) ?? null) : null
    const text = cutCodePoints(content, VALUE_MAX)
    const truncated = text.length < content.length
    const size = codePoints(text)
    const lines = lineCount(text)
    delete doc.reserved[name]
    const meta: SessionMeta = { hidden, readonly: false, note: cur?.note ?? '', owner, origin: 'capture', size, lines, truncated, updated: isoTime(st.io.now()) }
    await putSessionValue(st, sid, doc, commit, name, meta, text)
    return { result: { kind: 'stored', size, lines, truncated, previous }, write: true }
  }
  let r: Locked<StoreResult>
  try {
    r = await withSession(st, sid, waitMs, body)
  } catch (err) {
    st.mem.abandoned.set(toolUseId, sid) // a failed write: the name is free in this process (I6); the hook withholds the result
    throw err
  }
  if (r.kind === 'locked') {
    st.mem.abandoned.set(toolUseId, sid)
    return { kind: 'locked' }
  }
  return r.value
}

// ---- [SP_NVAL_02_10] NoteUsed and FlushUsed

// NoteUsed: a RefText already in memory does nothing; a new one is a pending addition, written by the next
// write of space.json (FlushUsed of the call hook, or a step that holds the session lock).
export function noteUsed(mem: Memory, space: 'PROJECT' | 'GLOBAL', name: string): void {
  const ref = refText(space, name)
  if (mem.used.has(ref)) return
  mem.used.add(ref)
  mem.usedAdd.add(ref)
  mem.usedRemove.delete(ref)
}

// A removal from `used` ([SP_NVAL_02_05] MaskSet): memory now, the file with the next write.
export function dropUsed(mem: Memory, ref: string): void {
  if (!mem.used.delete(ref)) return
  mem.usedAdd.delete(ref)
  mem.usedRemove.add(ref)
}

// FlushUsed: once per call after Expand, when changes are pending and the call has no capture mark: one
// body under the session lock. A held lock or a failed write leaves them pending; the call goes on.
export async function flushUsed(st: Store, sid: string, waitMs: number): Promise<'none' | 'written' | 'pending'> {
  if (st.mem.usedAdd.size === 0 && st.mem.usedRemove.size === 0) return 'none'
  try {
    const r = await withSession(st, sid, waitMs, async () => ({ result: null, write: false }))
    return r.kind === 'locked' ? 'pending' : 'written'
  } catch (err) {
    st.io.debug(`named-values: FlushUsed: ${errorText(err)}`)
    return 'pending'
  }
}

// ---- one operation's view ([SP_NVAL_01_10] ResolveContext; CONC-01: the session, the root and the
// snapshots are taken once per operation)

export interface Ids {
  session: string
  root: string
  agent: string
  now: number
}

export interface SpacesView {
  person(kind: SpaceKind): Promise<PersonSnap>
  sessionSnap(): Promise<SessionSnap>
  content(name: string): Promise<string | undefined>
}

export interface Operation extends Ids, SpacesView {
  scratchpad(): Promise<string | null> // [SP_NVAL_01_06] once per operation
  gitRoot(): Promise<string | null>
  transcriptsDir(): Promise<string | null> // [SP_NVAL_01_10] the folder of the main conversation's transcript
  memoryDir(): Promise<string | null> // <transcriptsDir>/MEMORY_FOLDER when it is a folder
  skills(): Promise<SkillFolder[]> // [SP_NVAL_02_15] FindSkills: once per pair of folders per process; never rejects
}

// [SP_NVAL_02_15] The person's config folder from CLAUDE_CONFIG_DIR: an absolute path without its trailing slashes;
// a relative value, none or `/` alone gives none, and the skills folder is then <home>/.claude/skills.
export function configFolder(raw: string | null): string | null {
  if (raw === null || !raw.startsWith('/')) return null
  const d = raw.replace(/\/+$/, '')
  return d === '' ? null : d
}

// [SP_NVAL_02_15] The skill folders of the person's skills folder and the project's, through the process memory: the
// promise stands in `skills` with no await between the look and the set (CONC-03); a failure is none, never a rejection.
async function skillsOf(st: Store, root: string): Promise<SkillFolder[]> {
  const config = configFolder(st.host ? await st.host.configDir() : null)
  const person = `${config ?? `${st.home}/.claude`}/skills`
  const key = `${person}\0${root}`
  let p = st.mem.skills.get(key)
  if (!p) {
    p = findSkills(st.io, person, `${root}/.claude/skills`).catch(err => {
      st.io.debug(`named-values: FindSkills: ${errorText(err)}`)
      return []
    })
    st.mem.skills.set(key, p)
  }
  return p
}

export function operation(st: Store, ids: Ids): Operation {
  const persons = new Map<SpaceKind, Promise<PersonSnap>>()
  let session: Promise<SessionSnap> | null = null
  const contents = new Map<string, Promise<string | undefined>>()
  let scratch: Promise<string | null> | null = null
  let git: Promise<string | null> | null = null
  let transcripts: Promise<string | null> | null = null
  let memory: Promise<string | null> | null = null
  let skills: Promise<SkillFolder[]> | null = null
  const transcriptsDir = (): Promise<string | null> =>
    (transcripts ??= st.host ? st.host.transcriptPath().then(p => (p === null || p.lastIndexOf('/') <= 0 ? null : folderOf(p))) : Promise.resolve(null))
  return {
    ...ids,
    scratchpad() {
      return (scratch ??= st.host ? st.host.scratchpad() : Promise.resolve(null))
    },
    // git_root: the git working copy of the project root, not of the shell's folder (plugin-hooks 186)
    gitRoot() {
      return (git ??= st.host ? st.host.workingCopy(ids.root).then(w => (w !== null && w.vcs === 'git' ? w.root : null)) : Promise.resolve(null))
    },
    transcriptsDir,
    memoryDir() {
      return (memory ??= transcriptsDir().then(async t => {
        if (t === null) return null
        const dir = `${t}/${MEMORY_FOLDER}`
        const s = await st.io.stat(dir).catch(err => {
          st.io.debug(`named-values: memory folder: ${errorText(err)}`)
          return undefined
        })
        return s?.kind === 'dir' ? dir : null
      }))
    },
    skills() {
      return (skills ??= skillsOf(st, ids.root))
    },
    person(kind) {
      let p = persons.get(kind)
      if (!p) persons.set(kind, (p = readPerson(st, kind, ids.root)))
      return p
    },
    sessionSnap() {
      return (session ??= readSession(st, ids.session))
    },
    content(name) {
      let p = contents.get(name)
      if (!p) contents.set(name, (p = readContent(st, ids.session, name)))
      return p
    },
  }
}
