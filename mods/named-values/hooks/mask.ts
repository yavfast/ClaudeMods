// [SP_NVAL_02_05] [SP_NVAL_01_10] [SP_NVAL_DEC_03] [SP_NVAL_DEC_09] Masking: the masking set of a session
// (the hidden values of its space, the person's hidden values written as `value = …`, the person's hidden
// values with a source in `used`, the content files without a record, `retired`), built once per call; Mask
// of a call's result and MaskText of one text. Pure behind the spaces' ports and the process memory of
// masking (MaskMemory).

import { isName, refText } from './refs'
import { resolve, type ResolveDeps, sourceKey, type SourceIO } from './resolve'
import { dropUsed, type FileEntry, type Operation, sessionFolder, type SessionMeta, type Store } from './space'
import { codePoints } from './measure'
import { type PersonEntry } from './toml'
import {
  ERROR_NO_TEXT,
  FAILED_RETRY_MS,
  HIDDEN_MIN,
  MARK,
  NOTES_HEAD,
  RESULT_AS_TEXT,
  RETIRED_CHARS_MAX,
  RETIRED_MAX,
  type Space,
  SPACE_SEP,
  SPACE_SET,
  TMP_SUFFIX,
  VALUES_FOLDER,
} from './texts'

// (content, RefText): every occurrence of the content becomes the RefText
export type Pair = readonly [content: string, ref: string]

interface RetiredEntry {
  ref: string
  size: number // code points of the content
}

// The process memory of masking ([SP_NVAL_01_10]): it lives while the mod's module stays loaded.
export interface MaskMemory {
  retired: Map<string, RetiredEntry> // content → its newest RefText; the order of the map is the order of eviction
  retiredChars: number
  // the session's last build: RefText → content of its hidden values, and the masking set it gave (the card of a
  // `values` call masks with that set, [SP_NVAL_02_11])
  prev: { session: string; pairs: Map<string, string>; masked: readonly Pair[] } | null
  files: Map<string, { mtimeMs: number; bytes: number; text: string }> // the content files of the last listing, by path
  chain: Promise<unknown> // the builds of this memory run one after another (F1, round 17)
  // RefText → the person's entry whose source failed in a build, and when: no build runs it again while the
  // file holds that very entry (a changed file is parsed anew, its entries are new objects) and FAILED_RETRY_MS
  // has not passed (N1, round 18; S2, round 19)
  failed: Map<string, { entry: PersonEntry; at: number }>
}

export const newMaskMemory = (): MaskMemory => ({
  retired: new Map(),
  retiredChars: 0,
  prev: null,
  files: new Map(),
  chain: Promise.resolve(),
  failed: new Map(),
})

// [SP_NVAL_DEC_09] The old content of a hidden value goes to `retired`: one entry per content with the newest
// RefText, which also becomes the newest to evict; past RETIRED_MAX entries or RETIRED_CHARS_MAX characters
// the oldest leave. Content under HIDDEN_MIN is never masked, so it never enters.
export function retire(mm: MaskMemory, content: string, ref: string): void {
  const had = mm.retired.get(content)
  if (had) {
    mm.retired.delete(content)
    mm.retired.set(content, { ref, size: had.size })
    return
  }
  const size = codePoints(content)
  if (size < HIDDEN_MIN) return
  mm.retired.set(content, { ref, size })
  mm.retiredChars += size
  for (const [c, e] of mm.retired) {
    if (mm.retired.size <= RETIRED_MAX && mm.retiredChars <= RETIRED_CHARS_MAX) break
    mm.retired.delete(c)
    mm.retiredChars -= e.size
  }
}

function forget(mm: MaskMemory, content: string): void {
  const e = mm.retired.get(content)
  if (!e) return
  mm.retired.delete(content)
  mm.retiredChars -= e.size
}

function parseRef(ref: string): { space: Space; name: string } | null {
  if (!ref.startsWith(MARK)) return null
  const sep = ref.indexOf(SPACE_SEP)
  const space = ref.slice(MARK.length, sep)
  const name = ref.slice(sep + SPACE_SEP.length)
  return sep > 0 && SPACE_SET.has(space) && isName(name) ? { space: space as Space, name } : null
}

export interface MaskDeps {
  st: Store
  op: Operation // the call's view: the session, the root and the snapshots, once per call (CONC-01)
  src: SourceIO
  mm: MaskMemory
}

// A content file through the cache by the listing's (mtime, bytes).
async function fileText(d: MaskDeps, path: string, f: FileEntry): Promise<string | undefined> {
  const hit = d.mm.files.get(path)
  if (hit && hit.mtimeMs === f.mtimeMs && hit.bytes === f.size) return hit.text
  const text = await d.st.io.read(path)
  if (text === undefined) {
    d.mm.files.delete(path)
    return undefined
  }
  d.mm.files.set(path, { mtimeMs: f.mtimeMs, bytes: f.size, text })
  return text
}

const longEnough = (c: string): boolean => c.length >= 2 * HIDDEN_MIN || (c.length >= HIDDEN_MIN && codePoints(c) >= HIDDEN_MIN)

// [SP_NVAL_02_05] MaskSet: the pairs of the session, the longer content first. It also keeps the process
// memory: `used` loses a reference whose readable snapshot no longer holds it hidden; what the session's last
// build had and this one has not (or has with other content) retires, unless the value is now visible with
// that content; a retired entry whose value is now visible with that very content goes; a `sources` entry of a
// value the readable snapshot no longer gives a source goes. The builds of one memory run one after another:
// each compares with the last finished build, so overlapping calls lose no content (F1, round 17). A wait in
// that queue counts against the hook's own budget, so the one step that may run a source — the person values
// of `used` — runs before the build joins it, in the call's own `$` wait, which the budget does not count;
// a source that failed is not run again by a build until the person's file changes or FAILED_RETRY_MS
// has passed (N1, round 18; S2, round 19).
export async function maskSet(d: MaskDeps): Promise<Pair[]> {
  const people = await personPairs(d)
  const run = d.mm.chain.then(
    () => build(d, people),
    () => build(d, people),
  )
  d.mm.chain = run.catch(() => undefined)
  return run
}

// The person's hidden values with their content (RefText → content): every one written as `value = …` in a
// readable file, used by the session or not, and those of `used` (a source runs only for a value the session
// used). `used` loses a reference whose readable snapshot no longer holds it hidden; an unreadable file and a
// failed source keep the reference, without a pair.
async function personPairs(d: MaskDeps): Promise<Map<string, string>> {
  const { st, op, mm } = d
  const out = new Map<string, string>()
  const rd: ResolveDeps = { op, mem: st.mem, src: d.src, retire: (c, r) => retire(mm, c, r) }
  await op.sessionSnap() // a fresh read of space.json brings its `used` back after a module reload ([SP_NVAL_01_10])
  for (const ref of [...st.mem.used]) {
    const at = parseRef(ref)
    if (!at || (at.space !== 'PROJECT' && at.space !== 'GLOBAL')) continue
    const snap = await op.person(at.space)
    if (snap.kind === 'unreadable') continue // kept: masked again once the file reads
    const e = snap.entries.get(at.name)
    if (!e || !e.hidden) {
      dropUsed(st.mem, ref)
      continue
    }
    const cached = st.mem.sources.get(ref)
    const f = mm.failed.get(ref)
    if (!('content' in e.def) && !(cached && cached.source === sourceKey(e.def)) && f?.entry === e && op.now - f.at < FAILED_RETRY_MS) continue
    const r = await resolve(rd, at.name, at.space)
    if (r.kind === 'found') {
      out.set(ref, r.content)
      mm.failed.delete(ref)
    } else if (r.kind === 'error' && r.code === 'NV_SOURCE_FAILED') mm.failed.set(ref, { entry: e, at: op.now })
  }
  for (const ref of [...mm.failed.keys()]) if (!st.mem.used.has(ref)) mm.failed.delete(ref)
  // [SP_NVAL_DEC_03] no source to run: masked before the session uses the value (live run of phase 7: such
  // content reached the model through a read and a background report before any reference resolved it)
  for (const space of ['PROJECT', 'GLOBAL'] as const) {
    const snap = await op.person(space)
    if (snap.kind === 'unreadable') continue
    for (const [name, e] of snap.entries) if (e.hidden && 'content' in e.def) out.set(refText(space, name), e.def.content)
  }
  return out
}

async function build(d: MaskDeps, people: ReadonlyMap<string, string>): Promise<Pair[]> {
  const { st, op, mm } = d
  const current = new Map<string, string>() // RefText → content: this build's values, compared with the last build
  const leftovers: Pair[] = [] // values/<name>.tmp: masked, never compared
  const values = (await op.sessionSnap()).doc.values
  const dir = `${st.root}/${sessionFolder(op.session)}/${VALUES_FOLDER}`
  const visibleFiles = new Map<string, FileEntry>() // name → the listing of a visible record's content file
  const listed = new Set<string>()
  for (const f of await st.io.list(dir)) {
    if (f.kind !== 'file') continue
    const tmp = f.name.endsWith(TMP_SUFFIX)
    const name = tmp ? f.name.slice(0, -TMP_SUFFIX.length) : f.name
    if (!isName(name)) continue
    const path = `${dir}/${f.name}`
    listed.add(path)
    const meta: SessionMeta | undefined = tmp ? undefined : values[name]
    if (meta && !meta.hidden) {
      visibleFiles.set(name, f)
      continue
    }
    const text = await fileText(d, path, f)
    if (text === undefined) continue
    if (tmp) leftovers.push([text, refText('SESSION', name)])
    else current.set(refText('SESSION', name), text) // a hidden record, or a file without one
  }
  for (const p of mm.files.keys()) if (!listed.has(p)) mm.files.delete(p) // another session's files too (F4)

  for (const [ref, content] of people) current.set(ref, content)
  // [SP_NVAL_01_10] `sources` keeps entries of values the readable snapshots still give a source (F3, round 17)
  for (const ref of [...st.mem.sources.keys()]) {
    const at = parseRef(ref)
    if (!at || (at.space !== 'PROJECT' && at.space !== 'GLOBAL')) {
      st.mem.sources.delete(ref)
      continue
    }
    const snap = await op.person(at.space)
    if (snap.kind === 'unreadable') continue
    const e = snap.entries.get(at.name)
    if (!e || 'content' in e.def) st.mem.sources.delete(ref)
  }

  // the value of `ref` is visible now with this content
  const visibleWith = async (ref: string, content: string, size: number): Promise<boolean> => {
    const at = parseRef(ref)
    if (!at) return false
    if (at.space === 'SESSION') {
      const m = values[at.name]
      const f = visibleFiles.get(at.name)
      if (!m || m.hidden || m.size !== size || f === undefined) return false
      return (await fileText(d, `${dir}/${at.name}`, f)) === content
    }
    if (at.space !== 'PROJECT' && at.space !== 'GLOBAL') return false
    const snap = await op.person(at.space)
    const e = snap.kind === 'ok' ? snap.entries.get(at.name) : undefined
    if (!e || e.hidden) return false
    if ('content' in e.def) return e.def.content === content
    const s = st.mem.sources.get(ref) // a source not read since: unknown, so the content stays masked
    return s !== undefined && s.source === sourceKey(e.def) && s.content === content
  }

  if (mm.prev && mm.prev.session === op.session) {
    for (const [ref, content] of mm.prev.pairs) {
      if (current.get(ref) === content) continue
      const size = codePoints(content)
      if (size < HIDDEN_MIN || (await visibleWith(ref, content, size))) continue
      retire(mm, content, ref)
    }
  }
  for (const [content, e] of [...mm.retired]) if (await visibleWith(e.ref, content, e.size)) forget(mm, content)

  const byContent = new Map<string, string>()
  for (const [ref, c] of current) if (!byContent.has(c)) byContent.set(c, ref)
  for (const [c, ref] of leftovers) if (!byContent.has(c)) byContent.set(c, ref)
  for (const [c, e] of mm.retired) if (!byContent.has(c)) byContent.set(c, e.ref)
  const pairs: Pair[] = []
  for (const [c, ref] of byContent) if (longEnough(c)) pairs.push([c, ref])
  pairs.sort((a, b) => b[0].length - a[0].length)
  mm.prev = { session: op.session, pairs: current, masked: pairs }
  return pairs
}

// [SP_NVAL_02_11] The set the card of a `values` call masks with: the last build of this session, without a read;
// another session's build or none gives none.
export const lastPairs = (mm: MaskMemory, session: string): readonly Pair[] =>
  mm.prev !== null && mm.prev.session === session ? mm.prev.masked : []

// ---- Mask and MaskText

// MaskText: every occurrence of each content, the longer first, becomes its RefText (native split/join, PERF-01).
export function maskText(text: string, pairs: readonly Pair[]): string {
  let out = text
  for (const [c, ref] of pairs) if (out.includes(c)) out = out.split(c).join(ref)
  return out
}

const isPlain = (v: object): boolean => {
  const p = Object.getPrototypeOf(v)
  return p === Object.prototype || p === null
}

// Every string of a value, deep, copy on write: an untouched value is the same object.
function maskDeep(v: unknown, pairs: readonly Pair[]): unknown {
  if (typeof v === 'string') return maskText(v, pairs)
  if (Array.isArray(v)) {
    let out: unknown[] | null = null
    for (let i = 0; i < v.length; i++) {
      const y = maskDeep(v[i], pairs)
      if (y !== v[i]) (out ??= v.slice())[i] = y
    }
    return out ?? v
  }
  if (v !== null && typeof v === 'object' && isPlain(v)) {
    const o = v as Record<string, unknown>
    let out: Record<string, unknown> | null = null
    for (const k of Object.keys(o)) {
      const y = maskDeep(o[k], pairs)
      if (y !== o[k]) (out ??= { ...o })[k] = y
    }
    return out ?? v
  }
  return v
}

// What a `tool.call` hook gets from `next` and returns (the host's ToolCallResult, loosely).
export interface CallResult {
  deny?: string
  result?: unknown
  text?: string
  context?: readonly string[]
  isError?: true
  ref?: number
  isReadOnly?: true
}

// A result as text: a string as it is, else its JSON ('' for none).
export const textOf = (v: unknown): string => (typeof v === 'string' ? v : v === undefined ? '' : (JSON.stringify(v) ?? ''))

// [SP_NVAL_02_05] DenyText: the head, then the notes of the hooks below, each on its own line after NOTES_HEAD.
const denyText = (head: string, notes: readonly string[] | undefined): string =>
  notes === undefined || notes.length === 0 ? head : [head, NOTES_HEAD, ...notes].join('\n')

// [SP_NVAL_02_05] [SP_NVAL_DEC_24] Mask: the same object when nothing is masked. A result without error whose
// notes (`context`, attached by the hooks below) hold nothing keeps its shape, so the tool's output schema still
// holds, and its notes as they came. The host takes no answer that changes or leaves out an entry of `context` its
// next gave (live probe ctx-keep-probe c1), so a masked note, and an error the mod masked (a hook's own `{ result }`
// reads as an answer), come back as `{ deny }`: the masked text, then every note, masked; `{ deny }` has no
// `context`, so the notes ride in its text.
export function mask(r: CallResult, pairs: readonly Pair[]): CallResult {
  if (pairs.length === 0) return r
  if (r.deny !== undefined) {
    const t = maskText(r.deny, pairs)
    return t === r.deny ? r : { deny: t }
  }
  const context = r.context === undefined ? undefined : (maskDeep(r.context, pairs) as readonly string[])
  if (r.isError) {
    const text = r.text ?? ''
    const t = maskText(text, pairs)
    if (t === text && context === r.context) return r
    return { deny: denyText(t !== '' ? t : ERROR_NO_TEXT, context) }
  }
  const result = maskDeep(r.result, pairs)
  if (result === r.result && context === r.context) return r
  if (context === r.context) return context === undefined ? { result } : { result, context }
  // the JSON is masked as text too: MaskDeep leaves an object that is not plain as it is
  const text = maskText(r.text !== undefined ? r.text : textOf(result), pairs)
  return { deny: denyText(`${RESULT_AS_TEXT}\n${text}`, context) }
}
