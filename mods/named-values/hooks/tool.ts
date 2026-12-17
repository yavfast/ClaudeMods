// [SP_NVAL_02_08] The tool `values`: list, read, write, delete, share and guide, with the rights (owner and
// `overwrite`, tightening only, read-only), the limits and the answers of §02_08. Its answer passes Mask in
// OnToolCall ([SP_NVAL_02_04]): a hidden value never shows. Pure behind the spaces, the sources and the
// masking memory; register.ts binds the call to `$`.

import { type MaskMemory, maskText, type Pair, retire } from './mask'
import { isName, isReserved, isSkillName, refText } from './refs'
import { type Constant, firstLine, listValues, lookup, type ListRow, resolve, type ResolveDeps, runtimeOwns, type SourceIO } from './resolve'
import {
  errorText,
  flushUsed,
  type Ids,
  noteUsed,
  operation,
  type Operation,
  putSessionValue,
  readContent,
  readPerson,
  removeSessionValue,
  type SessionMeta,
  type Store,
  unreadableReason,
  valueFile,
  withPersonLock,
  withSession,
  writePersonEntry,
  isoTime,
} from './space'
import {
  BAD_FIELD,
  BAD_LINES,
  CONSTANT_HIDDEN,
  CONSTANT_SHOW_MAX,
  constantSource,
  constantValue,
  CONTENT_MISSING,
  deleted,
  GUIDE_FAILED,
  GUIDE_TOPICS,
  guideFile,
  type GuideTopic,
  HIDDEN_MIN,
  keptParams,
  LIST_MAX,
  listTail,
  LOCK_WAIT_MS,
  NEED,
  NO_MATCH,
  NO_VALUES,
  noteTail,
  orList,
  type NvCode,
  type Op,
  OPS,
  PAST_END,
  READ_MAX,
  readCut,
  SAME_SPACE,
  SEARCH_MAX,
  searchMore,
  shadowedTail,
  shared,
  SHARE_SPACES,
  SKILL_ABSENT,
  type Space,
  SPACE_SET,
  SPACES,
  TEMPLATE_HIDDEN,
  TEMPLATE_RULE,
  TEMPLATE_RUNS,
  templateRuns,
  TOML,
  VALUE_MAX,
  VALUES_FAILED,
  VALUES_MAX,
  valuesError,
  written,
  WRITTEN_BY,
} from './texts'
import { codePoints, cutCodePoints, lineCount } from './measure'
import { type Param, paramsOf, shownContent, signature, templateHelp, templateRule } from './templates'
import { isNote, type Origin, type PersonDef, type SpaceKind } from './toml'

export interface ToolDeps {
  st: Store
  src: SourceIO
  mm: MaskMemory
  ids: Ids // the session, the root, the agent and the clock of this call (CONC-01)
  // the masking set of the call ([SP_NVAL_02_05]): `read` and `list` mask a content before they cut, split or
  // quote it, so no reshaping splits hidden content that Mask of the answer would then miss (F1, round 19)
  pairs(): Promise<readonly Pair[]>
  // [SP_NVAL_01_11] a document of the mod's skill, read through the binding on every call
  guide(topic: GuideTopic): Promise<string>
}

export interface ToolAnswer {
  ok: boolean
  text: string
}

// A refusal on its way out: thrown inside a step, turned into VALUES_ERROR at the top.
class Refused {
  constructor(
    readonly code: NvCode,
    readonly detail: string | null = null,
  ) {}
}

const refuse = (code: NvCode, detail: string | null = null): never => {
  throw new Refused(code, detail)
}

// A failure the op answers itself, as the call's error (GUIDE_FAILED): its debug line is already written.
class Failed {
  constructor(readonly text: string) {}
}

// ---- the input: the model's arguments, read by known keys only (STRUCT-09)

interface Flags {
  hidden?: boolean
  readonly?: boolean
}

function str(a: Record<string, unknown>, key: string): string | undefined {
  const v = a[key]
  if (v === undefined) return undefined
  if (typeof v !== 'string') refuse('NV_BAD_OP', BAD_FIELD(key, 'a string'))
  return v as string
}

function bool(a: Record<string, unknown>, key: string): boolean | undefined {
  const v = a[key]
  if (v === undefined) return undefined
  if (typeof v !== 'boolean') refuse('NV_BAD_OP', BAD_FIELD(key, 'true or false'))
  return v as boolean
}

function spaceOf(a: Record<string, unknown>): Space | null {
  const v = str(a, 'space')
  if (v === undefined) return null
  if (!SPACE_SET.has(v)) refuse('NV_BAD_OP', BAD_FIELD('space', SPACES.join(', ')))
  return v as Space
}

// A name of the grammar, or NV_BAD_NAME naming what was sent, cut to NAME_SHOWN characters.
const NAME_SHOWN = 64
function nameOf(a: Record<string, unknown>): string {
  const name = str(a, 'name')
  if (name === undefined) return refuse('NV_BAD_OP', NEED('name'))
  if (!isName(name)) refuse('NV_BAD_NAME', name.length > NAME_SHOWN ? `${cutCodePoints(name, NAME_SHOWN)}…` : name)
  return name
}

// CheckName: a name agents may write — the space names, the built-in names and the SKILL_PREFIX names are reserved
// ([SP_NVAL_01_05], [SP_NVAL_01_06]).
function checkName(a: Record<string, unknown>): string {
  const name = nameOf(a)
  if (isReserved(name)) refuse('NV_RESERVED', name)
  return name
}

function noteOf(a: Record<string, unknown>): string | undefined {
  const note = str(a, 'note')
  if (note !== undefined && !isNote(note)) refuse('NV_BAD_OP', TOML.note)
  return note
}

const flagsOf = (a: Record<string, unknown>): Flags => ({ hidden: bool(a, 'hidden'), readonly: bool(a, 'readonly') })

// [SP_NVAL_02_08] `params` of a write: absent — undefined (a new value has none, an existing one keeps its own);
// a field of another form — NV_BAD_PARAMS
function paramsArg(a: Record<string, unknown>): Param[] | undefined {
  if (a.params === undefined) return undefined
  return paramsOf(a.params) ?? refuse('NV_BAD_PARAMS', TEMPLATE_RULE.shape)
}

// ---- the rights of a write ([SP_NVAL_02_08] WriteRules), the same for both kinds of space

interface Current {
  hidden: boolean
  readonly: boolean
  note: string
  owner: string
  params?: readonly Param[] // a session record without the field has none
}

interface Target {
  hidden: boolean
  readonly: boolean
  note: string
  params: Param[]
}

function writeRules(
  cur: Current | undefined,
  count: number,
  flags: Flags,
  note: string | undefined,
  overwrite: boolean,
  caller: string,
  params: Param[] | undefined,
): Target {
  if (cur) {
    if (cur.readonly) refuse('NV_READONLY')
    if (cur.owner !== caller && !overwrite) refuse('NV_FOREIGN', WRITTEN_BY(cur.owner))
    if ((cur.hidden && flags.hidden === false) || (cur.readonly && flags.readonly === false)) refuse('NV_LOOSEN')
    return { hidden: flags.hidden ?? cur.hidden, readonly: flags.readonly ?? cur.readonly, note: note ?? cur.note, params: params ?? [...(cur.params ?? [])] }
  }
  if (count >= VALUES_MAX) refuse('NV_SPACE_FULL')
  return { hidden: flags.hidden ?? false, readonly: flags.readonly ?? false, note: note ?? '', params: params ?? [] }
}

// [SP_NVAL_01_12] The rules of a template, before the write: NV_BAD_PARAMS with the first rule broken.
// `origin`: a write's is the agent's; a share keeps the value's, so a capture with parameters never reaches a file
function checkTemplate(t: Target, def: PersonDef, origin: Origin): void {
  const bad = templateRule(t.params, t.note, 'content' in def, origin === 'capture')
  if (bad !== null) refuse('NV_BAD_PARAMS', bad)
}

function deleteRules(cur: Current, overwrite: boolean, caller: string): void {
  if (cur.readonly) refuse('NV_READONLY')
  if (cur.owner !== caller && !overwrite) refuse('NV_FOREIGN', WRITTEN_BY(cur.owner))
}

function checkContent(def: PersonDef, hidden: boolean, person: boolean): void {
  if (!('content' in def)) return // a source is checked by Resolve, like a person's source ([SP_NVAL_02_02])
  if (hidden && codePoints(def.content) < HIDDEN_MIN) refuse('NV_HIDDEN_SHORT')
  if (person && def.content.includes('\u0000')) refuse('NV_BAD_OP', TOML.valueNul) // [SP_NVAL_01_03]
}

const caller = (ids: Ids): string => `${ids.session}/${ids.agent}`

// The locked step's answer: NV_LOCKED when the lock did not come within LOCK_WAIT_MS.
function unlocked<T>(r: { kind: 'ok'; value: T } | { kind: 'locked' }): T {
  if (r.kind === 'locked') return refuse('NV_LOCKED')
  return r.value
}

// ---- WriteRules + WriteEntry of a person's file, inside the body of a step holding its lock

interface PersonWrite {
  hidden: boolean
  previous: string | null // the replaced hidden content, when known
  params: readonly Param[] // the parameters the value has after the write
}

async function writePerson(
  d: ToolDeps,
  kind: SpaceKind,
  name: string,
  def: PersonDef,
  note: string | undefined,
  flags: Flags,
  overwrite: boolean,
  origin: Origin,
  params: Param[] | undefined,
): Promise<PersonWrite> {
  const snap = await readPerson(d.st, kind, d.ids.root)
  if (snap.kind === 'unreadable') refuse('NV_SPACE_UNREADABLE', unreadableReason(snap.at))
  const entries = snap.kind === 'ok' ? snap.entries : new Map()
  const cur = entries.get(name)
  const t = writeRules(cur, entries.size, flags, note, overwrite, caller(d.ids), params)
  checkContent(def, t.hidden, true)
  checkTemplate(t, def, origin)
  const rec = { def, note: t.note, hidden: t.hidden, readonly: t.readonly, owner: caller(d.ids), origin, updated: isoTime(d.ids.now), params: t.params }
  const w = await writePersonEntry(d.st, kind, d.ids.root, name, rec)
  if (w.kind === 'refused') refuse(w.code, w.reason)
  return { hidden: t.hidden, previous: cur?.hidden ? personContent(d, kind, name, cur.def) : null, params: t.params }
}

// What the process knows of a person value's content without running its source.
function personContent(d: ToolDeps, kind: SpaceKind, name: string, def: PersonDef): string | null {
  if ('content' in def) return def.content
  return d.st.mem.sources.get(refText(kind, name))?.content ?? null
}

function retireIfChanged(d: ToolDeps, previous: string | null, now: string | null, ref: string): void {
  if (previous !== null && previous !== now) retire(d.mm, previous, ref) // [SP_NVAL_01_10] old hidden content at once
}

// ---- list

function ownerShort(owner: string, session: string): string {
  if (owner === 'person') return owner
  if (owner.startsWith(`${session}/`)) return owner.slice(session.length + 1)
  const slash = owner.indexOf('/')
  return slash > SESSION_SHOWN ? `${owner.slice(0, SESSION_SHOWN)}…${owner.slice(slash)}` : owner
}
const SESSION_SHOWN = 8

async function listRow(op: Operation, r: ListRow, show: (c: string) => string): Promise<string> {
  // [SP_NVAL_02_18] a template names its signature in place of its name
  const head = r.params.length > 0 ? `${refText(r.space, r.name)}(${signature(r.params)})` : refText(r.space, r.name)
  const parts = [`${head}  ${r.hidden ? 'hidden' : 'visible'} ${r.readonly ? 'RO' : 'RW'}`]
  parts.push(r.size !== null ? `${r.size} chars` : `${r.source} source`)
  parts.push(`${ownerShort(r.owner, op.session)}${r.origin === 'capture' ? ' (capture)' : ''}`)
  let preview = r.preview
  if (r.space === 'SESSION' && !r.hidden) {
    const c = await op.content(r.name)
    preview = c === undefined ? null : firstLine(show(c))
  }
  if (preview !== null && !r.hidden) parts.push(JSON.stringify(preview))
  return parts.join('  ') + noteTail(r.note) + shadowedTail(r.shadowedBy)
}

// [SP_NVAL_01_08] CONSTANT_ROW: a visible constant's content as a JSON string cut to CONSTANT_SHOW_MAX characters
// (CARD_MORE after the quotes counts the rest), `(hidden)`, or `(<source> source)` (a list runs no source); the
// start list adds the note and the shadowing, the subagent line does not.
export function constantRow(c: Constant, withNote: boolean): string {
  let body: string
  if (c.content !== null) body = constantValue(shownContent(c.content))
  else body = c.source !== null ? constantSource(c.source) : CONSTANT_HIDDEN
  return withNote ? c.ref + body + noteTail(c.note) + shadowedTail(c.shadowedBy) : c.ref + body
}

// The lines of `list` for `spaces`, in the order SESSION, PROJECT, GLOBAL, RUNTIME: a space's unreadable line,
// then its rows whose names start with `prefix`; at most `max` lines are built, the rest only counted. StartList
// takes the lines of PROJECT and GLOBAL in the same form, without the read-only values and the templates
// (`withConstants` false: they stand among its constants, [SP_NVAL_02_12]).
export async function listLines(
  op: Operation,
  show: (c: string) => string,
  spaces: readonly Space[],
  prefix: string,
  max: number,
  withConstants = true,
): Promise<{ lines: string[]; more: number }> {
  const all = await listValues(op, show)
  const lines: string[] = []
  let more = 0
  const add = async (make: () => Promise<string> | string): Promise<void> => {
    if (lines.length < max) lines.push(await make())
    else more++
  }
  for (const s of SPACES) {
    if (!spaces.includes(s)) continue
    const bad = all.unreadable.find(u => u.space === s)
    if (bad) await add(() => `${s} unreadable: ${unreadableReason(bad.at)}`)
    for (const r of all.rows) {
      if (r.space === s && r.name.startsWith(prefix) && (withConstants || (!r.readonly && r.params.length === 0))) await add(() => listRow(op, r, show))
    }
  }
  return { lines, more }
}

async function list(d: ToolDeps, a: Record<string, unknown>): Promise<string> {
  const space = spaceOf(a)
  const op = operation(d.st, d.ids)
  const pairs = await d.pairs()
  const { lines, more } = await listLines(op, c => maskText(c, pairs), space === null ? SPACES : [space], str(a, 'prefix') ?? '', LIST_MAX)
  if (more > 0) lines.push(listTail(more))
  return lines.length > 0 ? lines.join('\n') : NO_VALUES
}

// ---- read

const RANGE = /^([1-9][0-9]*)-([1-9][0-9]*)$/u

function splitLines(content: string): string[] {
  const all = content.split('\n')
  if (content.endsWith('\n')) all.pop()
  return all
}

// What `read` shows: the content, null for a hidden template's body, and the help of a template ([SP_NVAL_02_18]).
interface ReadOf {
  content: string | null
  help: string[] | null
}

const helpOf = (ref: string, params: readonly Param[], note: string): string[] | null => (params.length > 0 ? templateHelp(ref, params, note) : null)

async function readContentOf(d: ToolDeps, op: Operation, name: string, space: Space | null): Promise<ReadOf> {
  const rd: ResolveDeps = { op, mem: d.st.mem, src: d.src, retire: (c, r) => retire(d.mm, c, r) }
  if (space === 'RUNTIME' || (space === null && (await runtimeOwns(op, name)))) {
    const r = await resolve(rd, name, 'RUNTIME')
    if (r.kind !== 'found') return refuse('NV_NOT_FOUND', r.kind === 'missing' ? (r.reason ?? null) : null)
    return { content: r.content, help: null }
  }
  const l = await lookup(op, name, space)
  // a SKILL_PREFIX name no skill folder gives and no space holds: the reason names it ([SP_NVAL_02_08])
  if (l.kind === 'error') return refuse(l.code, l.code === 'NV_NOT_FOUND' && space === null && isSkillName(name) ? SKILL_ABSENT : l.reason)
  if (l.kind === 'session') {
    const help = helpOf(refText('SESSION', name), l.meta.params ?? [], l.meta.note)
    if (l.meta.hidden && help === null) refuse('NV_HIDDEN_READ')
    return { content: l.meta.hidden ? null : l.content, help } // a hidden template: its help, not its body
  }
  const help = helpOf(refText(l.space, name), l.entry.params, l.entry.note)
  if (l.entry.hidden) return help === null ? refuse('NV_HIDDEN_READ') : { content: null, help }
  if ('content' in l.entry.def) return { content: l.entry.def.content, help }
  const r = await resolve(rd, name, l.space) // a visible source: read through `sources`
  if (r.kind === 'error') return refuse(r.code, r.reason)
  if (r.kind !== 'found') return refuse('NV_NOT_FOUND')
  return { content: r.content, help: null }
}

async function read(d: ToolDeps, a: Record<string, unknown>): Promise<string> {
  const name = nameOf(a)
  if (SPACE_SET.has(name)) refuse('NV_RESERVED', name) // a built-in name is readable
  const space = spaceOf(a)
  const range = str(a, 'lines')
  const search = str(a, 'search')
  let from = 1
  let to = Number.MAX_SAFE_INTEGER
  if (range !== undefined) {
    const m = RANGE.exec(range)
    if (!m || Number(m[2]) < Number(m[1])) refuse('NV_BAD_OP', BAD_LINES)
    from = Number(m![1])
    to = Number(m![2])
  }
  const got = await readContentOf(d, operation(d.st, d.ids), name, space)
  if (got.content === null) return [...(got.help ?? []), templateRuns(TEMPLATE_HIDDEN)].join('\n') // a hidden template
  // masked as a whole first: lines, search and the cut see RefText, never a piece of hidden content (F1, round 19)
  const content = maskText(got.content, await d.pairs())
  const size = codePoints(content)
  let text: string
  if (range === undefined && search === undefined) text = content
  else {
    const all = splitLines(content)
    if (from > all.length) refuse('NV_BAD_OP', PAST_END(all.length))
    const shown: string[] = []
    let more = 0
    for (let i = from - 1; i < Math.min(to, all.length); i++) {
      const line = all[i]!
      if (search !== undefined && !line.includes(search)) continue
      if (search !== undefined && shown.length >= SEARCH_MAX) more++
      else shown.push(`${i + 1}\t${line}`)
    }
    if (search !== undefined && shown.length === 0) return got.help === null ? NO_MATCH : [...got.help, TEMPLATE_RUNS, NO_MATCH].join('\n')
    text = shown.join('\n') + (more > 0 ? `\n${searchMore(more)}` : '')
  }
  if (text.length > READ_MAX && codePoints(text) > READ_MAX) text = `${cutCodePoints(text, READ_MAX)}\n${readCut(size, lineCount(content))}`
  // [SP_NVAL_02_18] a template: its help, then `runs:` and the answer on its body
  return got.help === null ? text : [...got.help, TEMPLATE_RUNS, text].join('\n')
}

// ---- write

async function write(d: ToolDeps, a: Record<string, unknown>): Promise<string> {
  const name = checkName(a)
  const space = spaceOf(a) ?? 'SESSION'
  if (space === 'RUNTIME') refuse('NV_READONLY')
  const value = str(a, 'value')
  if (value === undefined) return refuse('NV_BAD_OP', NEED('value'))
  if (value.length > VALUE_MAX && codePoints(value) > VALUE_MAX) refuse('NV_TOO_BIG')
  const note = noteOf(a)
  const flags = flagsOf(a)
  const params = paramsArg(a)
  const overwrite = bool(a, 'overwrite') ?? false
  const ref = refText(space, name)
  if (space !== 'SESSION') {
    const kind = space as SpaceKind
    const w = unlocked(
      await withPersonLock(d.st, kind, d.ids.root, LOCK_WAIT_MS, () => writePerson(d, kind, name, { content: value }, note, flags, overwrite, 'agent', params)),
    )
    retireIfChanged(d, w.previous, value, ref)
    return writtenAnswer(ref, w.hidden, value, params, w.params)
  }
  const r = unlocked(
    await withSession(d.st, d.ids.session, LOCK_WAIT_MS, async (doc, commit) => {
      if (doc.reserved[name]) refuse('NV_CAPTURE_BUSY') // a live reservation: withSession removed the others
      const cur = doc.values[name]
      const count = new Set([...Object.keys(doc.values), ...Object.keys(doc.reserved)]).size
      const t = writeRules(cur, count, flags, note, overwrite, caller(d.ids), params)
      checkContent({ content: value }, t.hidden, false)
      checkTemplate(t, { content: value }, 'agent')
      const previous = cur?.hidden ? ((await readContent(d.st, d.ids.session, name)) ?? null) : null
      const meta: SessionMeta = {
        hidden: t.hidden,
        readonly: t.readonly,
        note: t.note,
        owner: caller(d.ids),
        origin: 'agent',
        size: codePoints(value),
        lines: lineCount(value),
        truncated: false,
        ...(t.params.length > 0 ? { params: t.params } : {}), // [SP_NVAL_01_04] a template's; none — no field
        updated: isoTime(d.ids.now),
      }
      await putSessionValue(d.st, d.ids.session, doc, commit, name, meta, value)
      return { result: { hidden: t.hidden, previous, params: t.params }, write: true }
    }),
  )
  retireIfChanged(d, r.previous, value, ref)
  return writtenAnswer(ref, r.hidden, value, params, r.params)
}

// [SP_NVAL_02_08] STRUCT-07: a write with no `params` that kept a template's parameters names them on a second line
function writtenAnswer(ref: string, hidden: boolean, value: string, given: Param[] | undefined, kept: readonly Param[]): string {
  const head = written(ref, hidden, codePoints(value))
  return given === undefined && kept.length > 0 ? `${head}\n${keptParams(signature(kept))}` : head
}

// ---- delete

async function remove(d: ToolDeps, a: Record<string, unknown>): Promise<string> {
  const name = checkName(a)
  const space = spaceOf(a)
  if (space === 'RUNTIME') refuse('NV_READONLY') // before any lock
  const overwrite = bool(a, 'overwrite') ?? false
  if (space === null || space === 'SESSION') {
    const r = unlocked(
      await withSession(d.st, d.ids.session, LOCK_WAIT_MS, async (doc, commit) => {
        if (doc.reserved[name]) refuse('NV_CAPTURE_BUSY')
        const cur = doc.values[name]
        if (!cur) {
          if (space === 'SESSION') refuse('NV_NOT_FOUND')
          return { result: null, write: false }
        }
        deleteRules(cur, overwrite, caller(d.ids))
        const previous = cur.hidden ? ((await readContent(d.st, d.ids.session, name)) ?? null) : null
        await removeSessionValue(d.st, d.ids.session, doc, commit, name)
        return { result: { previous }, write: true }
      }),
    )
    if (r !== null) {
      retireIfChanged(d, r.previous, null, refText('SESSION', name))
      return deleted(refText('SESSION', name))
    }
  }
  const kind = space === null ? await personSpaceOf(d, name) : (space as SpaceKind)
  const previous = unlocked(
    await withPersonLock(d.st, kind, d.ids.root, LOCK_WAIT_MS, async () => {
      const snap = await readPerson(d.st, kind, d.ids.root)
      if (snap.kind === 'unreadable') return refuse('NV_SPACE_UNREADABLE', unreadableReason(snap.at))
      const cur = snap.entries.get(name)
      if (!cur) return refuse('NV_NOT_FOUND')
      deleteRules(cur, overwrite, caller(d.ids))
      const w = await writePersonEntry(d.st, kind, d.ids.root, name, null)
      if (w.kind === 'refused') refuse(w.code, w.reason)
      return cur.hidden ? personContent(d, kind, name, cur.def) : null
    }),
  )
  retireIfChanged(d, previous, null, refText(kind, name))
  return deleted(refText(kind, name))
}

// The person's space the name resolves to by shadowing (PROJECT before GLOBAL), from snapshots read now.
async function personSpaceOf(d: ToolDeps, name: string): Promise<SpaceKind> {
  const op = operation(d.st, d.ids)
  for (const s of SHARE_SPACES) {
    const snap = await op.person(s)
    if (snap.kind === 'unreadable') return refuse('NV_SPACE_UNREADABLE', unreadableReason(snap.at))
    if (snap.entries.has(name)) return s
  }
  return refuse('NV_NOT_FOUND')
}

// ---- share

const ORDER: Readonly<Record<SpaceKind, number>> = { PROJECT: 0, GLOBAL: 1 }

async function share(d: ToolDeps, a: Record<string, unknown>): Promise<string> {
  const name = checkName(a) // NV_RESERVED for the built-in names too: they are not shared
  const space = spaceOf(a)
  if (space === 'RUNTIME') refuse('NV_NOT_FOUND')
  const toRaw = str(a, 'to')
  if (toRaw === undefined) return refuse('NV_BAD_OP', NEED('to'))
  if (toRaw !== 'PROJECT' && toRaw !== 'GLOBAL') refuse('NV_BAD_OP', BAD_FIELD('to', SHARE_SPACES.join(' or ')))
  const to = toRaw as SpaceKind
  if (space === to) refuse('NV_BAD_OP', SAME_SPACE)
  const move = bool(a, 'move') ?? false
  const note = noteOf(a)
  const flags = flagsOf(a)
  const overwrite = bool(a, 'overwrite') ?? false
  const me = caller(d.ids)
  const toRef = refText(to, name)

  if (space === null || space === 'SESSION') {
    // the session lock first: a reservation cannot appear between the check and the move ([SP_NVAL_02_08] Lookup)
    const done = unlocked(
      await withSession(d.st, d.ids.session, LOCK_WAIT_MS, async (doc, commit) => {
        if (doc.reserved[name]) refuse('NV_CAPTURE_BUSY') // the name is being captured: nothing goes to `to`
        const meta = doc.values[name]
        if (!meta) {
          if (space === 'SESSION') refuse('NV_NOT_FOUND')
          return { result: false, write: false }
        }
        const content = await readContent(d.st, d.ids.session, name)
        if (content === undefined) refuse('NV_SPACE_UNREADABLE', `${valueFile(d.ids.session, name)}: ${CONTENT_MISSING}`)
        if (move) deleteRules(meta, overwrite, me) // checked before the copy: a refused move copies nothing
        const target: Flags = { hidden: meta.hidden || flags.hidden === true, readonly: meta.readonly || flags.readonly === true }
        const origin: Origin = meta.origin === 'capture' ? 'capture' : 'agent' // I7: opacity goes with the value
        const w = unlocked(
          await withPersonLock(d.st, to, d.ids.root, LOCK_WAIT_MS, () =>
            writePerson(d, to, name, { content: content! }, note ?? meta.note, target, overwrite, origin, [...(meta.params ?? [])]),
          ),
        )
        retireIfChanged(d, w.previous, content!, toRef) // the hidden content `to` held before (S3, round 19)
        if (target.hidden) noteUsed(d.st.mem, to, name) // under the held session lock: written with this step
        if (move) await removeSessionValue(d.st, d.ids.session, doc, commit, name)
        return { result: true, write: true }
      }),
    )
    if (done) return shared(move, refText('SESSION', name), toRef)
  }

  const from = space === null ? await personSpaceOf(d, name) : (space as SpaceKind)
  if (from === to) refuse('NV_BAD_OP', SAME_SPACE) // before the locks
  const [first, second] = ORDER[from] < ORDER[to] ? [from, to] : [to, from]
  const hidden = unlocked(
    await withPersonLock(d.st, first, d.ids.root, LOCK_WAIT_MS, async () =>
      unlocked(
        await withPersonLock(d.st, second, d.ids.root, LOCK_WAIT_MS, async () => {
          const snap = await readPerson(d.st, from, d.ids.root)
          if (snap.kind === 'unreadable') return refuse('NV_SPACE_UNREADABLE', unreadableReason(snap.at))
          const src = snap.entries.get(name) // the definition as written: a source is never run
          if (!src) return refuse('NV_NOT_FOUND')
          if (move) deleteRules(src, overwrite, me)
          const target: Flags = { hidden: src.hidden || flags.hidden === true, readonly: src.readonly || flags.readonly === true }
          const origin: Origin = src.origin === 'capture' ? 'capture' : 'agent'
          const w = await writePerson(d, to, name, src.def, note ?? src.note, target, overwrite, origin, src.params) // a template goes with its parameters
          retireIfChanged(d, w.previous, 'content' in src.def ? src.def.content : null, toRef)
          if (move) {
            const w = await writePersonEntry(d.st, from, d.ids.root, name, null)
            if (w.kind === 'refused') refuse(w.code, w.reason)
          }
          return target.hidden === true
        }),
      ),
    ),
  )
  // after the person locks, with its own session lock: the copy of a moved hidden value the session resolved
  // stays masked after a module reload; a held lock leaves the change pending, the answer is a success
  if (move && hidden && d.st.mem.used.has(refText(from, name))) {
    noteUsed(d.st.mem, to, name)
    await flushUsed(d.st, d.ids.session, LOCK_WAIT_MS)
  }
  return shared(move, refText(from, name), toRef)
}

// ---- guide

// [SP_NVAL_02_08] One document of the mod's skill, whole ([SP_NVAL_DEC_11]); like every answer of the tool it
// passes Mask in OnToolCall. A failed read is GUIDE_FAILED, with a debug line naming the file (ERR-01).
async function guide(d: ToolDeps, a: Record<string, unknown>): Promise<string> {
  const topic = str(a, 'topic')
  if (topic === undefined) return refuse('NV_BAD_OP', NEED('topic'))
  if (!(GUIDE_TOPICS as readonly string[]).includes(topic)) refuse('NV_BAD_OP', BAD_FIELD('topic', orList(GUIDE_TOPICS)))
  const t = topic as GuideTopic
  try {
    return await d.guide(t)
  } catch (err) {
    d.st.io.debug(`named-values: values guide: ${guideFile(t)}: ${errorText(err)}`)
    throw new Failed(GUIDE_FAILED(t))
  }
}

// ---- the call

const RUN: Readonly<Record<Op, (d: ToolDeps, a: Record<string, unknown>) => Promise<string>>> = { list, read, write, delete: remove, share, guide }

// [SP_NVAL_02_08] One call of `values`: `args` are the tool's arguments in a null-prototype object. A refusal
// is VALUES_ERROR; a port's failure is VALUES_FAILED with a debug line (ERR-01), never a value's content.
export async function runValues(deps: ToolDeps, args: Record<string, unknown>): Promise<ToolAnswer> {
  let pairs: Promise<readonly Pair[]> | null = null
  const d: ToolDeps = { ...deps, pairs: () => (pairs ??= deps.pairs()) } // one masking set per call
  const op = args.op
  if (typeof op !== 'string' || !(OPS as readonly string[]).includes(op)) {
    return { ok: false, text: valuesError(typeof op === 'string' ? op.slice(0, 20) : 'values', 'NV_BAD_OP', BAD_FIELD('op', OPS.join(', '))) }
  }
  try {
    return { ok: true, text: await RUN[op as Op](d, args) }
  } catch (err) {
    if (err instanceof Refused) return { ok: false, text: valuesError(op, err.code, err.detail) }
    if (err instanceof Failed) return { ok: false, text: err.text }
    d.st.io.debug(`named-values: values ${op}: ${errorText(err)}`)
    return { ok: false, text: VALUES_FAILED(op) }
  }
}
