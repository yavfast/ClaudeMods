// The journal of effect ([SP_CTX_01_19], [SP_CTX_02_31]): what each
// application compressed and which compressed reproducible outputs or archives
// the agent read again. No estimate of what an application freed: the
// telemetry measures that (`Last apply`, [SP_CTX_02_28]). Pure logic behind
// a small port; register.ts binds it to `$` on the journal's own chain.
import type { SessionMessage } from 'claude-code'
import { describeEdit, isReturnEdit, MAX_QUEUE_EDITS, touchedBy, type ApplyReport, type QueuedEdit } from './edits'
import { MAX_QUEUE_BYTES } from './queue'
import { MAX_RESOURCES } from './resources'
import { isCount, jsonObject, trimOldest, type Read } from './store'
import type { AskEntry } from './ask'
import { isCacheEntry, type CacheEntry, type ClockChecks } from './cacheclock'

const ASK_STATUSES: readonly unknown[] = ['answered', 'not_found', 'refused', 'failed']

// [SP_CTX_01_12]
export const MAX_JOURNAL = 1000
// [SP_CTX_02_83] the keys of one reload list
const MAX_RELOAD_ITEMS = MAX_RESOURCES

// [SP_CTX_01_19]
export type JournalEntry =
  // [SP_HELP_01_08] `deferred`: the deferred edits the apply took
  | { kind: 'apply'; at: number; edits: number; archive: string; compressed: string[]; deferred?: number; idle?: true }
  | { kind: 'changed'; at: number; path: string }
  | { kind: 'reread'; at: number; path: string; tool_use_id: string; archive: boolean }
  // [SP_HELP_01_08] a question to the archive, of the agent or of an errand
  | AskEntry
  // [SP_HELP_01_08] the check of a cold verdict by the first request after it
  | CacheEntry
  // [SP_CTX_02_83] a reload list given (its items' keys), and an item the agent opened again
  | { kind: 'reload'; at: number; whole?: 'host' | 'seed'; items: string[] }
  | { kind: 'reopen'; at: number; key: string }

export type Journal = { entries: JournalEntry[] }

export const EMPTY_JOURNAL: Journal = { entries: [] }

function isEntry(raw: unknown): raw is JournalEntry {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return false
  const e = raw as Record<string, unknown>
  if (!isCount(e.at, 0)) return false
  switch (e.kind) {
    case 'apply':
      return (
        isCount(e.edits, 1) &&
        typeof e.archive === 'string' &&
        Array.isArray(e.compressed) &&
        e.compressed.length <= MAX_QUEUE_EDITS &&
        e.compressed.every(p => typeof p === 'string') &&
        (e.deferred === undefined || isCount(e.deferred, 1)) &&
        (e.idle === undefined || e.idle === true)
      )
    case 'changed':
      return typeof e.path === 'string'
    case 'reread':
      return typeof e.path === 'string' && typeof e.tool_use_id === 'string' && typeof e.archive === 'boolean'
    case 'ask':
      return (
        Array.isArray(e.folds) &&
        e.folds.every(f => typeof f === 'string') &&
        isCount(e.parts) &&
        isCount(e.calls) &&
        isCount(e.in) &&
        isCount(e.out) &&
        isCount(e.verified) &&
        isCount(e.rejected) &&
        ASK_STATUSES.includes(e.status) &&
        (e.errand === undefined || typeof e.errand === 'string')
      )
    case 'cache':
      return isCacheEntry(e)
    case 'reload':
      return (e.whole === undefined || e.whole === 'host' || e.whole === 'seed') && Array.isArray(e.items) && e.items.length <= MAX_RELOAD_ITEMS && e.items.every(k => typeof k === 'string')
    case 'reopen':
      return typeof e.key === 'string'
    default:
      return false
  }
}

// [SP_CTX_01_19] Read states as the queue's: a bad entry makes the file
// unreadable, never silently an empty journal.
export function parseJournal(text: string): Read<Journal> {
  const raw = jsonObject(text)
  if (raw.state === 'unreadable') return raw
  const entries = raw.value.entries
  if (!Array.isArray(entries) || entries.length > MAX_JOURNAL) return { state: 'unreadable', reason: 'bad field(s): entries' }
  const bad = entries.findIndex(e => !isEntry(e))
  return bad >= 0 ? { state: 'unreadable', reason: `bad entry ${bad + 1}` } : { state: 'ok', value: { entries } }
}

// [SP_CTX_02_31] Trim: the oldest entries go while there are more than
// MAX_JOURNAL or the file would exceed MAX_QUEUE_BYTES.
export function trimJournal(j: Journal): Journal {
  const entries = trimOldest(j.entries, MAX_JOURNAL, MAX_QUEUE_BYTES, e => ({ entries: e }))
  return entries === j.entries ? j : { entries }
}

function withEntry(j: Journal, e: JournalEntry): Journal {
  return trimJournal({ entries: [...j.entries, e] })
}

// The file_path of each Read call among the pairs `ids` name, in row order.
function readPaths(rows: readonly SessionMessage[], ids: ReadonlySet<string>): string[] {
  const out: string[] = []
  for (const r of rows)
    for (const u of r.toolUses) {
      if (u.tool !== 'Read' || !ids.has(u.tool_use_id)) continue
      const path = (u.input as { file_path?: unknown } | undefined)?.file_path
      if (typeof path === 'string') out.push(path)
    }
  return out
}

// [SP_CTX_02_31] JournalApply's entry: `compressed` holds the distinct
// file_path of every Read call in the pairs the applied summarize and drop
// edits name or the applied collapse spans hold (the first MAX_QUEUE_EDITS).
// None when nothing applied. Pure.
// [SP_HELP_01_08] `deferred`: how many deferred edits the apply took (0: no
// field); `idle`: IdleRun's apply (false: no field)
export function applyEntry(
  at: number,
  report: Pick<ApplyReport, 'applied'>,
  archive: string,
  before: readonly SessionMessage[],
  edits: readonly QueuedEdit[],
  deferred = 0,
  idle = false,
): JournalEntry | undefined {
  const labels = new Set(report.applied)
  // [SP_FOLD_DEC_08] a return of a recall compresses nothing: no record of it
  const applied = edits.filter(e => labels.has(describeEdit(e)) && !isReturnEdit(e))
  if (!applied.length) return undefined
  const ids = new Set<string>()
  for (const e of applied) if (e.op === 'summarize' || e.op === 'drop' || e.op === 'collapse') for (const id of touchedBy(before, e)?.ids ?? []) ids.add(id)
  const compressed = [...new Set(readPaths(before, ids))].slice(0, MAX_QUEUE_EDITS)
  return { kind: 'apply', at, edits: applied.length, archive, compressed, ...(deferred > 0 ? { deferred } : {}), ...(idle ? { idle: true as const } : {}) }
}

// [SP_CTX_02_31] JournalReread: a Read of a path some application compressed
// (and no own write of it since), or of an archive or media file of an
// application (`<archives>/<id>.json`, `<archives>/<id>/…`: the media sit
// beside the archive, in either folder, phase 35). The journal with the
// entry, or undefined: nothing to record. Pure.
export function withReread(j: Journal, path: string, toolUseId: string, now: number): Journal | undefined {
  const applies = j.entries.flatMap((e, k) => (e.kind === 'apply' ? [{ e, k }] : []))
  const archive = applies.some(({ e }) => e.archive !== '' && (path === e.archive || path.startsWith(`${e.archive.replace(/\.json$/, '')}/`)))
  const compressed = applies.some(({ e, k }) => e.compressed.includes(path) && !j.entries.slice(k + 1).some(x => x.kind === 'changed' && x.path === path))
  if (!archive && !compressed) return undefined
  return withEntry(j, { kind: 'reread', at: now, path, tool_use_id: toolUseId, archive })
}

// [SP_CTX_02_31] JournalChanged: a write tool changed a path some application
// compressed; a later read of it reads new content. Pure.
export function withChanged(j: Journal, path: string, now: number): Journal | undefined {
  if (!j.entries.some(e => e.kind === 'apply' && e.compressed.includes(path))) return undefined
  return withEntry(j, { kind: 'changed', at: now, path })
}

// [SP_CTX_01_20] The journal's part of the telemetry.
// [SP_HELP_02_13] `helper`: the sums of the `ask` entries, absent without one;
// `checks`: the `cache` entries, absent without one.
export type HelperSummary = { questions: number; calls: number; in: number; out: number; verified: number; rejected: number }
// [SP_CTX_02_83] `reload`: the lists given, their items and how many the agent opened again; absent without a list
export type ReloadSummary = { lists: number; items: number; reopened: number }
export type JournalSummary = { applications: number; rereads: number; archiveRereads: number; helper?: HelperSummary; checks?: ClockChecks; reload?: ReloadSummary } | { unreadable: string }

export function journalSummary(read: Read<Journal>): JournalSummary {
  if (read.state === 'unreadable') return { unreadable: read.reason }
  const rereads = read.value.entries.filter(e => e.kind === 'reread')
  const asks = read.value.entries.filter((e): e is AskEntry => e.kind === 'ask')
  const sum = (k: 'calls' | 'in' | 'out' | 'verified' | 'rejected') => asks.reduce((n, e) => n + e[k], 0)
  const checks = read.value.entries.filter((e): e is CacheEntry => e.kind === 'cache')
  const lists = read.value.entries.filter(e => e.kind === 'reload')
  return {
    applications: read.value.entries.filter(e => e.kind === 'apply').length,
    rereads: rereads.length,
    archiveRereads: rereads.filter(e => e.kind === 'reread' && e.archive).length,
    ...(asks.length ? { helper: { questions: asks.length, calls: sum('calls'), in: sum('in'), out: sum('out'), verified: sum('verified'), rejected: sum('rejected') } } : {}),
    ...(checks.length ? { checks: { count: checks.length, mismatched: checks.filter(e => e.mismatch === true).length } } : {}),
    ...(lists.length ? { reload: { lists: lists.length, items: lists.reduce((n, e) => n + (e.kind === 'reload' ? e.items.length : 0), 0), reopened: read.value.entries.filter(e => e.kind === 'reopen').length } } : {}),
  }
}

// What the journal needs from the host: a part of the journal's Store
// ([SP_CTX_01_07]); register.ts runs each change on the journal's serial chain.
export type JournalIO = {
  read: () => Promise<Read<Journal>>
  write: (j: Journal) => Promise<void>
}

// [SP_CTX_02_31] One change of the journal: an unreadable journal is never
// overwritten; `change` sees the journal (empty when missing, if `missingOk`)
// and returns the new one or undefined. A failed write loses the entry only.
async function change(io: JournalIO, missingOk: boolean, step: (j: Journal) => Journal | undefined): Promise<void> {
  const read = await io.read()
  if (read.state === 'unreadable' || (read.state === 'missing' && !missingOk)) return
  const next = step(read.value)
  if (next) await io.write(next).catch(() => undefined)
}

// [SP_CTX_02_31] JournalApply, in the background of HandleCompaction.
export function journalApply(io: JournalIO, entry: JournalEntry): Promise<void> {
  return change(io, true, j => withEntry(j, entry))
}

// [SP_CTX_02_31] JournalReread, in the background of the call hook after a Read without error.
export function journalReread(io: JournalIO, path: string, toolUseId: string, now: number): Promise<void> {
  return change(io, false, j => withReread(j, path, toolUseId, now))
}

// [SP_HELP_01_08] JournalAsk, in the background of the helper's call hook.
export function journalAsk(io: JournalIO, entry: AskEntry): Promise<void> {
  return change(io, true, j => withEntry(j, entry))
}

// [SP_HELP_01_08] JournalCache, in the background of the step that checked a cold verdict.
export function journalCache(io: JournalIO, entry: CacheEntry): Promise<void> {
  return change(io, true, j => withEntry(j, entry))
}

// [SP_CTX_02_83] ReloadJournal: a list given, or the items the agent opened again; in the background.
export function journalReload(io: JournalIO, at: number, items: readonly string[], whole?: 'host' | 'seed'): Promise<void> {
  return change(io, true, j => withEntry(j, { kind: 'reload', at, ...(whole ? { whole } : {}), items: items.slice(0, MAX_RELOAD_ITEMS) }))
}

export function journalReopen(io: JournalIO, at: number, keys: readonly string[]): Promise<void> {
  return change(io, true, j => keys.reduce<Journal>((acc, key) => withEntry(acc, { kind: 'reopen', at, key }), j))
}

// [SP_CTX_02_31] JournalChanged, in the background of the call hook after a write tool without error.
export function journalChanged(io: JournalIO, path: string, now: number): Promise<void> {
  return change(io, false, j => withChanged(j, path, now))
}
