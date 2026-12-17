// [SP_NVAL_02_02] [SP_NVAL_01_06] [SP_NVAL_02_08] Resolve: a name to its content and metadata, with
// shadowing SESSION → PROJECT → GLOBAL and RUNTIME for the built-in names; the sources `env` and `command`
// read by a child process, one entry per value in the process memory (`sources`); Lookup for `share`
// (shadowing without resolving: a source is never run); ListValues, the available values by space with
// shadowing (the data of `values op=list` and of SPAWN_LINE); ListConstants, the constants shown with their
// content ([SP_NVAL_02_14]); the built-in constants of the skill folders and of the session's folders
// ([C_NVAL_DEC_21]). Pure behind SourceIO and the spaces' view.

import { isSkillName, refText } from './refs'
import {
  BUILTIN_CONSTANTS,
  BUILTIN_ABSENT,
  BUILTIN_SET,
  BUILTINS,
  CONTENT_MISSING,
  HIDDEN_MIN,
  type NvCode,
  PREVIEW_MAX,
  SKILL_ABSENT,
  SOURCE,
  SOURCE_TIMEOUT_MS,
  type Space,
  VALUE_MAX,
} from './texts'
import { type Memory, noteUsed, type Operation, sessionFile, type SpacesView, type Unreadable, unreadableReason, valueFile, localDate } from './space'
import { type Param, templateRule } from './templates'
import { codePoints, cutCodePoints } from './measure'
import { type Origin, type PersonDef, type PersonEntry } from './toml'
import type { SessionMeta } from './space'

// ---- the port of the sources

export type SourceRun =
  | { kind: 'done'; exitCode: number; stdout: string; truncated: boolean } // truncated: the host cut stdout
  | { kind: 'timeout' }
  | { kind: 'failed' } // the command did not start

// A run the host rejected: a timeout once `timeoutMs` has passed, else a command that did not start.
export const runOutcome = (elapsedMs: number, timeoutMs: number): SourceRun => (elapsedMs >= timeoutMs ? { kind: 'timeout' } : { kind: 'failed' })

// A port may reject: readSource reads a rejection as SOURCE.start, never the error's text (P8, round 15).
export interface SourceIO {
  env(name: string, timeoutMs: number): Promise<SourceRun> // `printenv <NAME>`: the host API reads only literal names
  run(argv: readonly string[], timeoutMs: number): Promise<SourceRun> // no shell
}

// ---- Resolve

export interface Found {
  kind: 'found'
  ref: string // RefText
  content: string
  capture: boolean // origin = capture: opaque ([SP_NVAL_02_03])
  space: Space
  name: string
  hidden: boolean
  readonly: boolean
  owner: string
  note: string
  origin: Origin
  params: Param[] // [SP_NVAL_01_12] non-empty: a command template
}

export type Resolution = Found | { kind: 'missing'; reason?: string } | { kind: 'error'; code: NvCode; ref: string | null; reason: string | null }

export interface ResolveDeps {
  op: Operation
  mem: Memory
  src: SourceIO
  // [SP_NVAL_01_10] the old hidden content of a source the person changed goes to `retired` (Mask, phase 4)
  retire: (content: string, ref: string) => void
}

const PERSON_SPACES = ['PROJECT', 'GLOBAL'] as const
const ORDER = ['SESSION', ...PERSON_SPACES] as const

// [SP_NVAL_01_04] Why a record of space.json is unreadable: its content file is missing, or its parameters break the
// rules of a template ([SP_NVAL_01_12]); null when it reads. A reference to it is refused with NV_SPACE_UNREADABLE.
async function sessionProblem(view: SpacesView & { session: string }, name: string, meta: SessionMeta): Promise<{ reason: string } | { content: string }> {
  const bad = templateRule(meta.params ?? [], meta.note, true, meta.origin === 'capture')
  if (bad !== null) return { reason: `${sessionFile(view.session)}: ${name}: ${bad}` }
  const content = await view.content(name)
  return content === undefined ? { reason: `${valueFile(view.session, name)}: ${CONTENT_MISSING}` } : { content }
}

// [SP_NVAL_01_06] A built-in's content; null: the host or the disk did not give it (no scratchpad, no repository, no
// transcript, no memory folder, no skill folder of a SKILL_PREFIX name); undefined: not a built-in name.
async function builtin(op: Operation, name: string): Promise<string | null | undefined> {
  switch (name) {
    case 'project_root':
      return op.root
    case 'scratchpad':
      return op.scratchpad()
    case 'git_root':
      return op.gitRoot()
    case 'transcripts_dir':
      return op.transcriptsDir()
    case 'memory_dir':
      return op.memoryDir()
    case 'session_id':
      return op.session
    case 'agent_id':
      return op.agent
    case 'date':
      return localDate(op.now)
    default:
      return isSkillName(name) ? ((await op.skills()).find(s => s.name === name)?.folder ?? null) : undefined
  }
}

// [SP_NVAL_02_02] Whether a name with no space leads to RUNTIME: a name of BUILTINS, or a SKILL_PREFIX name a skill
// folder gives (only such a name starts the search of the skill folders). Any other SKILL_PREFIX name goes through
// the spaces like any name.
export async function runtimeOwns(op: Operation, name: string): Promise<boolean> {
  if (BUILTIN_SET.has(name)) return true
  return isSkillName(name) && (await op.skills()).some(s => s.name === name)
}

// [SP_NVAL_01_06] [SP_NVAL_01_08] The reason a built-in the session does not have is refused with (BUILTIN_ABSENT):
// memory_dir without a transcript takes transcripts_dir's; a SKILL_PREFIX name, SKILL_ABSENT; undefined: none.
export async function absentReason(op: Operation, name: string): Promise<string | undefined> {
  if (name === 'memory_dir' && (await op.transcriptsDir()) === null) return BUILTIN_ABSENT.transcripts_dir
  if (isSkillName(name)) return SKILL_ABSENT
  return Object.hasOwn(BUILTIN_ABSENT, name) ? BUILTIN_ABSENT[name] : undefined
}

export const sourceKey = (def: PersonDef): string => ('env' in def ? `env:${def.env}` : 'command' in def ? `command:${JSON.stringify(def.command)}` : '')

// readSource: stdout without one final newline; a failure is a reason, never the command's output.
async function readSource(src: SourceIO, def: { env: string } | { command: string[] }): Promise<{ content: string } | { reason: string }> {
  let run: SourceRun
  try {
    run = 'env' in def ? await src.env(def.env, SOURCE_TIMEOUT_MS) : await src.run(def.command, SOURCE_TIMEOUT_MS)
  } catch {
    return { reason: SOURCE.start }
  }
  if (run.kind === 'timeout') return { reason: SOURCE.timeout }
  if (run.kind === 'failed') return { reason: SOURCE.start }
  if (run.exitCode !== 0) return { reason: 'env' in def ? SOURCE.unset(def.env) : SOURCE.exit(run.exitCode) }
  if (run.truncated) return { reason: SOURCE.tooBig }
  const content = run.stdout.endsWith('\n') ? run.stdout.slice(0, -1) : run.stdout
  if (content === '') return { reason: SOURCE.empty }
  // over VALUE_MAX is a failure, not a cut: a cut secret is another secret
  if (content.length > VALUE_MAX && codePoints(content) > VALUE_MAX) return { reason: SOURCE.tooBig }
  return { content }
}

// The content of a person's value: its `value`, or its source through `sources` (one entry per value; a
// source the person changed is read again and replaces the entry, its old hidden content retired).
async function personContent(d: ResolveDeps, ref: string, e: PersonEntry): Promise<{ content: string } | { reason: string }> {
  if ('content' in e.def) return { content: e.def.content }
  const source = sourceKey(e.def)
  const old = d.mem.sources.get(ref)
  if (old && old.source === source) {
    old.hidden = e.hidden
    return { content: old.content }
  }
  if (old) {
    d.mem.sources.delete(ref)
    if (old.hidden) d.retire(old.content, ref)
  }
  const got = await readSource(d.src, e.def)
  if ('content' in got) d.mem.sources.set(ref, { source, content: got.content, hidden: e.hidden })
  return got
}

const found = (space: Space, name: string, content: string, f: Omit<Found, 'kind' | 'ref' | 'content' | 'space' | 'name'>): Found => ({
  kind: 'found',
  ref: refText(space, name),
  content,
  space,
  name,
  ...f,
})

export async function resolve(d: ResolveDeps, name: string, space: Space | null): Promise<Resolution> {
  const { op } = d
  if (space === 'RUNTIME' || (space === null && (await runtimeOwns(op, name)))) {
    const v = await builtin(op, name)
    const reason = v === null ? await absentReason(op, name) : undefined
    if (v === undefined || v === null) return reason === undefined ? { kind: 'missing' } : { kind: 'missing', reason }
    return found('RUNTIME', name, v, { capture: false, hidden: false, readonly: true, owner: 'person', note: '', origin: 'person', params: [] })
  }
  for (const s of space === null ? ORDER : [space]) {
    const ref = refText(s, name)
    if (s === 'SESSION') {
      const meta = (await op.sessionSnap()).doc.values[name]
      if (!meta) continue
      const got = await sessionProblem(op, name, meta)
      if ('reason' in got) return { kind: 'error', code: 'NV_SPACE_UNREADABLE', ref, reason: got.reason }
      const content = got.content
      if (meta.hidden && codePoints(content) < HIDDEN_MIN) return { kind: 'error', code: 'NV_HIDDEN_SHORT', ref, reason: null }
      return found(s, name, content, {
        capture: meta.origin === 'capture',
        hidden: meta.hidden,
        readonly: meta.readonly,
        owner: meta.owner,
        note: meta.note,
        origin: meta.origin,
        params: meta.params ?? [],
      })
    }
    const snap = await op.person(s)
    if (snap.kind === 'unreadable') return { kind: 'error', code: 'NV_SPACE_UNREADABLE', ref: null, reason: unreadableReason(snap.at) }
    const e = snap.entries.get(name)
    if (!e) continue
    const got = await personContent(d, ref, e)
    if ('reason' in got) return { kind: 'error', code: 'NV_SOURCE_FAILED', ref, reason: got.reason }
    if (e.hidden && codePoints(got.content) < HIDDEN_MIN) return { kind: 'error', code: 'NV_HIDDEN_SHORT', ref, reason: null }
    if (e.hidden) noteUsed(d.mem, s, name) // a pending change of `used`; FlushUsed writes it ([SP_NVAL_02_10])
    return found(s, name, got.content, {
      capture: e.origin === 'capture',
      hidden: e.hidden,
      readonly: e.readonly,
      owner: e.owner,
      note: e.note,
      origin: e.origin,
      params: e.params,
    })
  }
  // a SKILL_PREFIX name no skill folder gives and no space holds ([SP_NVAL_02_02])
  return space === null && isSkillName(name) ? { kind: 'missing', reason: SKILL_ABSENT } : { kind: 'missing' }
}

// ---- [SP_NVAL_02_08] Lookup: Resolve's shadowing without resolving

export type Looked =
  | { kind: 'person'; space: 'PROJECT' | 'GLOBAL'; entry: PersonEntry } // the definition as written
  | { kind: 'session'; meta: SessionMeta; content: string }
  | { kind: 'error'; code: NvCode; reason: string | null }

export async function lookup(view: SpacesView & { session: string }, name: string, space: Space | null): Promise<Looked> {
  if (space === 'RUNTIME') return { kind: 'error', code: 'NV_NOT_FOUND', reason: null }
  for (const s of space === null ? ORDER : [space]) {
    if (s === 'SESSION') {
      const meta = (await view.sessionSnap()).doc.values[name]
      if (!meta) continue
      const got = await sessionProblem(view, name, meta)
      if ('reason' in got) return { kind: 'error', code: 'NV_SPACE_UNREADABLE', reason: got.reason }
      return { kind: 'session', meta, content: got.content }
    }
    const snap = await view.person(s)
    if (snap.kind === 'unreadable') return { kind: 'error', code: 'NV_SPACE_UNREADABLE', reason: unreadableReason(snap.at) }
    const e = snap.entries.get(name)
    if (e) return { kind: 'person', space: s, entry: e }
  }
  return { kind: 'error', code: 'NV_NOT_FOUND', reason: null }
}

// ---- ListValues

export interface ListRow {
  space: Space
  name: string
  hidden: boolean
  readonly: boolean
  size: number | null // null: a source not read (a list never runs one)
  source: 'env' | 'command' | null
  owner: string
  origin: Origin
  note: string
  preview: string | null // a visible person value's first line or a built-in; a session value's — by the list op (phase 5)
  params: Param[] // [SP_NVAL_02_18] a template's: its row names the signature
  shadowedBy: Space | null
}

export interface ListResult {
  rows: ListRow[]
  unreadable: { space: Space; at: Unreadable }[]
}

export const firstLine = (s: string): string => {
  const nl = s.indexOf('\n')
  return cutCodePoints(nl === -1 ? s : s.slice(0, nl), PREVIEW_MAX)
}

// The values the operation's agent can name, by space in the order SESSION, PROJECT, GLOBAL, RUNTIME and by
// name, each with the nearer space that shadows it. Reads no content file and runs no source. `show` is applied
// to a content before its preview is cut: the list op passes MaskText, so a cut never splits hidden content (F1,
// round 19).
export async function listValues(op: Operation, show: (content: string) => string = c => c): Promise<ListResult> {
  const rows: ListRow[] = []
  const unreadable: ListResult['unreadable'] = []
  const seen = new Map<string, Space>()
  const skills = new Set((await op.skills()).map(s => s.name))
  // a name of BUILTINS in a file is RUNTIME's: a value written before its name became built-in ([SP_NVAL_01_06]);
  // so is a name a skill folder gives ([SP_NVAL_02_15])
  const push = (row: Omit<ListRow, 'shadowedBy'>): void => {
    rows.push({ ...row, shadowedBy: BUILTIN_SET.has(row.name) || skills.has(row.name) ? 'RUNTIME' : (seen.get(row.name) ?? null) })
  }
  const session = (await op.sessionSnap()).doc.values
  const names = Object.keys(session).sort()
  for (const n of names) {
    const m = session[n]!
    push({
      space: 'SESSION',
      name: n,
      hidden: m.hidden,
      readonly: m.readonly,
      size: m.size,
      source: null,
      owner: m.owner,
      origin: m.origin,
      note: m.note,
      preview: null,
      params: m.params ?? [],
    })
  }
  for (const n of names) seen.set(n, 'SESSION')
  for (const s of PERSON_SPACES) {
    const snap = await op.person(s)
    if (snap.kind === 'unreadable') {
      unreadable.push({ space: s, at: snap.at })
      continue
    }
    const entries = [...snap.entries.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    for (const e of entries) {
      const content = 'content' in e.def ? e.def.content : null
      push({
        space: s,
        name: e.name,
        hidden: e.hidden,
        readonly: e.readonly,
        size: content === null ? null : codePoints(content),
        source: 'env' in e.def ? 'env' : 'command' in e.def ? 'command' : null,
        owner: e.owner,
        origin: e.origin,
        note: e.note,
        preview: content !== null && !e.hidden ? firstLine(show(content)) : null,
        params: e.params,
      })
    }
    for (const e of entries) if (!seen.has(e.name)) seen.set(e.name, s)
  }
  for (const n of [...BUILTINS, ...skills].sort()) {
    const v = await builtin(op, n)
    if (v === undefined || v === null) continue // a built-in the host did not give is not listed
    rows.push({
      space: 'RUNTIME',
      name: n,
      hidden: false,
      readonly: true,
      size: codePoints(v),
      source: null,
      owner: 'person',
      origin: 'person',
      note: '',
      preview: firstLine(show(v)),
      params: [],
      shadowedBy: null,
    })
  }
  return { rows, unreadable }
}

// ---- [SP_NVAL_02_14] ListConstants

export interface Constant {
  ref: string // RefText
  builtin: boolean
  content: string | null // a visible constant's content through `show`; null: hidden or with a source
  source: 'env' | 'command' | null
  note: string
  shadowedBy: Space | null
  params: Param[] // [SP_NVAL_02_14] non-empty: a command template, of any rights
}

const trimSlash = (s: string): string => s.replace(/\/+$/, '')

// The built-in constants the host gives (a git root equal to the project root is left out), then the skill folders by
// name ([SP_NVAL_DEC_15] D), then the read-only values and the command templates of any rights of `spaces` in the
// order SESSION, PROJECT, GLOBAL and by name. Runs no source and writes nothing; an unreadable session record (its
// content file missing, its parameters off the rules) has no row. A read that throws is the caller's failure branch.
export async function listConstants(
  op: Operation,
  spaces: readonly ('SESSION' | 'PROJECT' | 'GLOBAL')[],
  show: (content: string) => string = c => c,
): Promise<Constant[]> {
  const out: Constant[] = []
  for (const n of BUILTIN_CONSTANTS) {
    const v = await builtin(op, n)
    if (v === undefined || v === null) continue
    if (n === 'git_root' && trimSlash(v) === trimSlash(op.root)) continue
    out.push({ ref: refText('RUNTIME', n), builtin: true, content: show(v), source: null, note: '', shadowedBy: null, params: [] })
  }
  const skills = await op.skills()
  for (const s of skills) out.push({ ref: refText('RUNTIME', s.name), builtin: true, content: show(s.folder), source: null, note: '', shadowedBy: null, params: [] })
  const skillNames = new Set(skills.map(s => s.name))
  const seen = new Map<string, Space>() // the names of the spaces before, for the shadowing
  const shadowOf = (name: string): Space | null => (BUILTIN_SET.has(name) || skillNames.has(name) ? 'RUNTIME' : (seen.get(name) ?? null))
  const session = (await op.sessionSnap()).doc.values
  const sessionNames = Object.keys(session).sort()
  if (spaces.includes('SESSION')) {
    for (const n of sessionNames) {
      const m = session[n]!
      const params = m.params ?? []
      if (!m.readonly && params.length === 0) continue // a template is listed with any rights
      if (templateRule(params, m.note, true, m.origin === 'capture') !== null) continue // an unreadable record has no row
      let content: string | null = null
      if (!m.hidden) {
        const c = await op.content(n)
        if (c === undefined) continue
        content = show(c)
      }
      out.push({ ref: refText('SESSION', n), builtin: false, content, source: null, note: m.note, shadowedBy: shadowOf(n), params })
    }
  }
  for (const n of sessionNames) seen.set(n, 'SESSION')
  for (const s of PERSON_SPACES) {
    const snap = await op.person(s)
    if (snap.kind === 'unreadable') continue // the row of an unreadable space comes from `list`
    const entries = [...snap.entries.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    if (spaces.includes(s)) {
      for (const e of entries) {
        if (!e.readonly && e.params.length === 0) continue // a template is listed with any rights
        // a hidden constant shows `(hidden)` whatever its definition: one rule for CONSTANT_ROW
        const source = e.hidden ? null : 'env' in e.def ? 'env' : 'command' in e.def ? 'command' : null
        const content = !e.hidden && 'content' in e.def ? show(e.def.content) : null
        out.push({ ref: refText(s, e.name), builtin: false, content, source, note: e.note, shadowedBy: shadowOf(e.name), params: e.params })
      }
    }
    for (const e of entries) if (!seen.has(e.name)) seen.set(e.name, s)
  }
  return out
}
