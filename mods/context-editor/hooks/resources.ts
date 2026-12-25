// Reload after compression ([C_CTX_07], docs/context_editor.reload.sp.md):
// the register of the resources the agent named ([SP_CTX_01_34]), how it
// names, removes and lists them ([SP_CTX_02_78]), the hint in the answer of
// context_edit ([SP_CTX_02_80]), the reload list of an apply report
// ([SP_CTX_02_81]), of the host's own compaction and of a handoff
// ([SP_CTX_02_82]), and what the journal of effect learns ([SP_CTX_02_83]).
// A skill is no entry of the register: its record is the host row record
// with its name ([SP_CTX_DEC_51]). Whether a resource's text stands in the
// context is derived from the rows, never stored. Pure logic behind a Store;
// register.ts binds it to `$` on the `resources` chain.
import type { SessionMessage } from 'claude-code'
import { nameOf, type HostRowRecord } from './hostrows'
import { commandOf, digest, isReplacementText, modText, oneLine, OWN_TOOLS, WRITE_TOOLS, READ_TOOL, resultsOf, SKILL_TOOL } from './rows'
import { isCount, jsonObject, type Read, type Renew, type Update } from './store'

// [SP_CTX_01_12]
export const MAX_RESOURCES = 40
export const RESOURCES_PER_CALL = 10
export const RESOURCE_HOW_MAX = 300
export const RESOURCE_PATH_MAX = 1024
export const RESOURCE_TOOL_MAX = 200
// a tool_use id or an alias in a name's `call`
export const RESOURCE_CALL_MAX = 200
export const RELOAD_MAX = 8
export const HINT_READS_MAX = 6
export const HINT_READ_MIN = 1000
// how long a path may be in a text of the mod ([SP_CTX_02_80] Bounds)
const PATH_SHOWN = 80
const LIST_CALL = `${OWN_TOOLS}context_list {"resources":true}`
export const HINT_HEAD = 'Resources in the rows these edits take.'
export const NAME_EXAMPLE = `${OWN_TOOLS}context_tag {"tags":[{"op":"resource","add":{"call":"<cN>"}}]}`
// the mod's archive folders: a read of an archive is no resource
const ARCHIVE_PART = '/.claude/context-editor/'
// [SP_CTX_02_80] a file the agent writes is working material, not a resource
const FILE_WRITERS: readonly string[] = [...WRITE_TOOLS, 'MultiEdit']

// ---- [SP_CTX_01_34] ResourceRegister

// `to` of a part that goes to the end of the file (a Read with `offset` alone)
export const TO_END = Number.MAX_SAFE_INTEGER
export type Lines = { from: number; to: number }

export type ResourceEntry =
  | { id: string; kind: 'file'; path: string; lines?: Lines; at: number }
  | { id: string; kind: 'call'; tool: string; digest: string; how: string; at: number }
  | { id: string; kind: 'other'; how: string; at: number }

type Draft = ResourceEntry extends infer E ? (E extends ResourceEntry ? Omit<E, 'id' | 'at'> : never) : never

export type Listed = { key: string; at: number }
export type SkillSeen = { name: string; chars: number }
export type WholePending = { at: number; skills: SkillSeen[] }
export type ResourceRegister = { entries: ResourceEntry[]; next: number; listed: Listed[]; whole?: WholePending }

export const emptyResources = (): ResourceRegister => ({ entries: [], next: 1, listed: [] })

const RESOURCE_ID = /^r[1-9]\d*$/
const oneLined = (v: unknown, max: number): v is string => typeof v === 'string' && v !== '' && v.length <= max && !/[\r\n]/.test(v)

function isLines(v: unknown): v is Lines {
  if (typeof v !== 'object' || v === null) return false
  const l = v as Record<string, unknown>
  return isCount(l.from, 1) && isCount(l.to, 1) && l.from <= l.to
}

function isEntry(v: unknown): v is ResourceEntry {
  if (typeof v !== 'object' || v === null) return false
  const e = v as Record<string, unknown>
  if (typeof e.id !== 'string' || !RESOURCE_ID.test(e.id) || !isCount(e.at)) return false
  if (e.kind === 'file') return oneLined(e.path, RESOURCE_PATH_MAX) && e.path === normalPath(e.path) && (e.lines === undefined || isLines(e.lines))
  if (e.kind === 'call') return oneLined(e.tool, RESOURCE_TOOL_MAX) && oneLined(e.digest, 64) && oneLined(e.how, RESOURCE_HOW_MAX)
  return e.kind === 'other' && oneLined(e.how, RESOURCE_HOW_MAX)
}

const isSkillSeen = (v: unknown): v is SkillSeen =>
  typeof v === 'object' && v !== null && oneLined((v as SkillSeen).name, 200) && isCount((v as SkillSeen).chars)

// [SP_CTX_01_34] What tells two entries apart: a file by its path and part, a
// call by its tool and input, anything else by the agent's words.
export function keyOf(e: Draft | ResourceEntry): string {
  if (e.kind === 'file') return `file:${e.path}${e.lines ? `#${e.lines.from}-${e.lines.to}` : ''}`
  return e.kind === 'call' ? `call:${e.tool}:${e.digest}` : `other:${e.how}`
}

// [SP_CTX_01_34] Read states as the other storage files: a bad entry or a
// broken invariant makes the file unreadable, never silently empty.
export function parseResources(text: string): Read<ResourceRegister> {
  const raw = jsonObject(text)
  if (raw.state === 'unreadable') return raw
  const bad = (field: string): Read<ResourceRegister> => ({ state: 'unreadable', reason: `bad field(s): ${field}` })
  const { entries, next, listed, whole, ...rest } = raw.value
  if (Object.keys(rest).length) return bad(Object.keys(rest).join(', '))
  if (!Array.isArray(entries) || entries.length > MAX_RESOURCES || !entries.every(isEntry)) return bad('entries')
  if (!isCount(next, 1)) return bad('next')
  const ids = entries.map(e => Number(e.id.slice(1)))
  if (new Set(ids).size !== ids.length || ids.some(n => n >= next)) return bad('id')
  if (new Set(entries.map(keyOf)).size !== entries.length) return bad('entries (two of one key)')
  const isListed = (v: unknown) => typeof v === 'object' && v !== null && oneLined((v as Listed).key, 400) && isCount((v as Listed).at)
  if (!Array.isArray(listed) || listed.length > MAX_RESOURCES || !listed.every(isListed)) return bad('listed')
  if (whole !== undefined) {
    const w = whole as Partial<WholePending> | null
    if (typeof w !== 'object' || w === null || !isCount(w.at) || !Array.isArray(w.skills) || w.skills.length > MAX_RESOURCES || !w.skills.every(isSkillSeen)) return bad('whole')
  }
  return { state: 'ok', value: { entries, next, listed: listed as Listed[], ...(whole !== undefined ? { whole: whole as WholePending } : {}) } }
}

// ---- [SP_CTX_03_05] The rules of a resource's name

// [SP_CTX_03_05] Normal: a relative path from the project root, `.` and `..`
// resolved; the one function for a Read's input and the agent's name, so one
// file has one key.
export function normalPath(path: string, root?: string): string {
  const full = path.startsWith('/') || !root ? path : `${root}/${path}`
  const out: string[] = []
  for (const part of full.split('/')) {
    if (part === '' || part === '.') continue
    if (part === '..') out.pop()
    else out.push(part)
  }
  return `${full.startsWith('/') ? '/' : ''}${out.join('/')}`
}

// [SP_CTX_03_05] RangeOf: the part of the file a Read's input names; none: the
// whole file.
export function rangeOf(input: unknown): Lines | undefined {
  const { offset, limit } = (input ?? {}) as { offset?: unknown; limit?: unknown }
  const from = isCount(offset, 1) ? offset : 1
  if (isCount(limit, 1)) return { from, to: from + limit - 1 }
  return isCount(offset, 2) ? { from, to: TO_END } : undefined
}

// a read of `outer` (none: the whole file) gives every line of `inner` (none: the whole file)
const covers = (outer: Lines | undefined, inner: Lines | undefined): boolean => !outer || (!!inner && outer.from <= inner.from && outer.to >= inner.to)

// A canonical record of a call's input: the keys of every object in order.
function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`
  if (typeof v !== 'object' || v === null) return JSON.stringify(v) ?? 'null'
  const o = v as Record<string, unknown>
  return `{${Object.keys(o)
    .sort()
    .map(k => `${JSON.stringify(k)}:${canonical(o[k])}`)
    .join(',')}}`
}

// [SP_CTX_01_34] Digest: tells a repeat of the same call.
export const digestOf = (input: unknown): string => digest(canonical(input))

// The agent's name of a resource, checked ([SP_CTX_02_78] Input).
export type ResourceName = { call: string; how?: string } | { path: string; lines?: Lines } | { other: string }

export const RESOURCE_FORM = (why: string) => `RESOURCE_FORM: ${why}; a resource is {"call":"<tool_use_id or cN>","how"?:"…"}, {"path":"…","lines"?:"<a>-<b>"} or {"other":"<what it is and how to open it again>"}`
export const RESOURCE_NO_CALL = (ref: string) => `RESOURCE_NO_CALL: no call ${ref} in the conversation; name the resource by its path or in words`
export const RESOURCE_IS_SKILL = 'RESOURCE_IS_SKILL: the mod records skills itself; nothing to name'
export const RESOURCE_OWN_CALL = "RESOURCE_OWN_CALL: a call of the mod's own tool is no resource"
export const RESOURCE_UNKNOWN = (id: string) => `RESOURCE_UNKNOWN: no resource ${id}; ${LIST_CALL} names them`
export const RESOURCES_FULL = `RESOURCES_FULL: the register holds ${MAX_RESOURCES} resources; remove one you no longer need`
export const RESOURCES_UNREADABLE = 'RESOURCES_UNREADABLE: the register cannot be read nor moved aside; nothing was written'

const LINES = /^([1-9]\d{0,8})-([1-9]\d{0,8})$/

// [SP_CTX_03_05] The form of a name: exactly one of call, path, other; `how`
// only with call, `lines` only with path; texts within their limits, never
// cut silently.
export function checkName(raw: unknown): ResourceName | { error: string } {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { error: RESOURCE_FORM('not an object') }
  const r = raw as Record<string, unknown>
  const forms = ['call', 'path', 'other'].filter(k => r[k] !== undefined)
  if (forms.length !== 1) return { error: RESOURCE_FORM('give exactly one of "call", "path", "other"') }
  const form = forms[0]!
  const allowed = form === 'call' ? ['call', 'how'] : form === 'path' ? ['path', 'lines'] : ['other']
  const extra = Object.keys(r).find(k => !allowed.includes(k))
  if (extra !== undefined) return { error: RESOURCE_FORM(`"${oneLine(extra, 40)}" does not go with "${form}"`) }
  const text = (field: string, max: number): string | { error: string } => {
    const v = r[field]
    if (typeof v !== 'string') return { error: RESOURCE_FORM(`"${field}" must be a string`) }
    // [PERF-01] no adjacent quantifiers over the agent's text
    const flat = v
      .split(/[\r\n]+/)
      .map(part => part.trim())
      .filter(Boolean)
      .join(' ')
    if (!flat) return { error: RESOURCE_FORM(`"${field}" is empty`) }
    return flat.length > max ? { error: RESOURCE_FORM(`"${field}" is longer than ${max} chars`) } : flat
  }
  if (form === 'call') {
    const call = text('call', RESOURCE_CALL_MAX)
    if (typeof call !== 'string') return call
    if (r.how === undefined) return { call }
    const how = text('how', RESOURCE_HOW_MAX)
    return typeof how === 'string' ? { call, how } : how
  }
  if (form === 'other') {
    const other = text('other', RESOURCE_HOW_MAX)
    return typeof other === 'string' ? { other } : other
  }
  // a path is one line as written: a line break is never turned into a space of a file's name
  if (typeof r.path === 'string' && /[\r\n]/.test(r.path)) return { error: RESOURCE_FORM('"path" holds a line break') }
  const path = text('path', RESOURCE_PATH_MAX)
  if (typeof path !== 'string') return path
  if (r.lines === undefined) return { path }
  const m = typeof r.lines === 'string' ? LINES.exec(r.lines.trim()) : null
  const lines = m ? { from: Number(m[1]), to: Number(m[2]) } : undefined
  return lines && lines.from <= lines.to ? { path, lines } : { error: RESOURCE_FORM('"lines" must be "<a>-<b>" with 1 ≤ a ≤ b') }
}

// ---- pairs of the rows

// What tells whether a call gives an entry's text: its tool, for a Read the
// normalized path and the part, for another call the digest of its input
// (computed once, when first asked: PERF-03).
export type Probe = { tool: string; input: unknown; path?: string; lines?: Lines; digest?: string }
export type Pair = Probe & { id: string; chars: number; real: boolean; row: number }

export function probeOf(tool: string, input: unknown, root?: string): Probe {
  const raw = (input as { file_path?: unknown } | null | undefined)?.file_path
  if (tool !== READ_TOOL || typeof raw !== 'string' || raw === '') return { tool, input }
  const lines = rangeOf(input)
  return { tool, input, path: normalPath(raw, root), ...(lines ? { lines } : {}) }
}

const digestIn = (p: Probe): string => (p.digest ??= digestOf(p.input))

// The call pairs of `rows`, in row order. Real ([SP_CTX_02_80]): the result is
// there, is no error and no replacement text of the mod.
export function pairsOf(rows: readonly SessionMessage[], root?: string): Pair[] {
  const results = new Map<string, { text: string; isError: boolean }>()
  for (const r of rows) for (const t of resultsOf(r)) results.set(t.tool_use_id, t)
  const out: Pair[] = []
  rows.forEach((r, row) => {
    for (const u of r.toolUses) {
      const res = results.get(u.tool_use_id)
      out.push({ ...probeOf(u.tool, u.input, root), id: u.tool_use_id, chars: res?.text.length ?? 0, real: !!res && !res.isError && !isReplacementText(res.text), row })
    }
  })
  return out
}

// [SP_CTX_02_81] Matches: the call gives text of the entry. A file named
// whole is held by any read of it; a named part by a read that covers it.
export function matches(e: Draft | ResourceEntry, p: Probe): boolean {
  if (e.kind === 'file') return p.path === e.path && (!e.lines || covers(p.lines, e.lines))
  return e.kind === 'call' && p.tool === e.tool && digestIn(p) === e.digest
}

// [SP_CTX_02_81] InContext: the newest real pair that matches, or undefined.
export function inContext(e: ResourceEntry, pairs: readonly Pair[]): Pair | undefined {
  for (let k = pairs.length - 1; k >= 0; k--) if (pairs[k]!.real && matches(e, pairs[k]!)) return pairs[k]
  return undefined
}

// ---- [SP_CTX_02_78] NameResource

const shown = (path: string, root?: string): string => {
  const rel = root && path.startsWith(`${root}/`) ? path.slice(root.length + 1) : path
  return rel.length <= PATH_SHOWN ? rel : `…${rel.slice(rel.length - PATH_SHOWN + 1)}`
}

const linesText = (l?: Lines): string => (l ? ` lines ${l.from}–${l.to === TO_END ? 'end' : l.to}` : '')

// [SP_CTX_01_35] Label: what a text of the mod calls the entry.
export function labelOf(e: Draft | ResourceEntry, root?: string): string {
  if (e.kind === 'file') return `file ${shown(e.path, root)}${linesText(e.lines)}`
  return e.kind === 'call' ? `call ${e.tool}` : `other`
}

// [SP_CTX_02_81] CallOf: the ready call that opens the entry again, one line.
export function callOf(e: Draft | ResourceEntry): string {
  if (e.kind !== 'file') return e.how
  const part = e.lines ? { offset: e.lines.from, ...(e.lines.to === TO_END ? {} : { limit: e.lines.to - e.lines.from + 1 }) } : {}
  return `${READ_TOOL} ${JSON.stringify({ file_path: e.path, ...part })}`
}

// How a name's `call` resolves on the rows of the call: a tool_use id or an alias.
export type CallRef = (ref: string) => string | undefined

// [SP_CTX_02_78] The entry a name gives, without its id, or its error.
export function draftOf(name: ResourceName, pairs: readonly Pair[], root: string | undefined, ref: CallRef): Draft | { error: string } {
  if ('other' in name) return { kind: 'other', how: name.other }
  const tooLong = (path: string) => path.length > RESOURCE_PATH_MAX || /[\r\n]/.test(path)
  if ('path' in name) {
    // the limit holds for the path as the register keeps it, with the root before a relative one
    const path = normalPath(name.path, root)
    if (!path) return { error: RESOURCE_FORM('"path" names no file') }
    if (tooLong(path)) return { error: RESOURCE_FORM(`the path with the project root before it is longer than ${RESOURCE_PATH_MAX} chars`) }
    return { kind: 'file', path, ...(name.lines ? { lines: name.lines } : {}) }
  }
  const id = ref(name.call) ?? name.call
  const pair = pairs.find(p => p.id === id)
  if (!pair) return { error: RESOURCE_NO_CALL(oneLine(name.call, 60)) }
  if (pair.tool === SKILL_TOOL) return { error: RESOURCE_IS_SKILL }
  if (pair.tool.startsWith(OWN_TOOLS)) return { error: RESOURCE_OWN_CALL }
  const path = pair.path
  if (path !== undefined) {
    if (tooLong(path)) return { error: RESOURCE_FORM(`the path of that call is longer than ${RESOURCE_PATH_MAX} chars or holds a line break`) }
    return { kind: 'file', path, ...(pair.lines ? { lines: pair.lines } : {}) }
  }
  if (pair.tool.length > RESOURCE_TOOL_MAX) return { error: RESOURCE_FORM('the tool name of that call is too long') }
  return { kind: 'call', tool: pair.tool, digest: digestOf(pair.input), how: name.how ?? oneLine(`${pair.tool} ${canonical(pair.input)}`, RESOURCE_HOW_MAX) }
}

// [SP_CTX_02_78] The register with the entry, and the answer's line.
export function withResource(reg: ResourceRegister, draft: Draft, now: number, root?: string): { reg?: ResourceRegister; line: string } {
  const key = keyOf(draft)
  const same = reg.entries.find(e => keyOf(e) === key)
  if (same) return { line: `resource ${same.id}: already named (${labelOf(same, root)})` }
  if (reg.entries.length >= MAX_RESOURCES) return { line: RESOURCES_FULL }
  const entry = { ...draft, id: `r${reg.next}`, at: now } as ResourceEntry
  return { reg: { ...reg, entries: [...reg.entries, entry], next: reg.next + 1 }, line: `resource ${entry.id}: ${labelOf(entry, root)}` }
}

// [SP_CTX_02_78] The register without the entry and its `listed` item; undefined: no such entry.
export function withoutResource(reg: ResourceRegister, id: string): ResourceRegister | undefined {
  if (!reg.entries.some(e => e.id === id)) return undefined
  return { ...reg, entries: reg.entries.filter(e => e.id !== id), listed: reg.listed.filter(l => l.key !== id) }
}

// What the tools need of one call: its rows, the project root and the alias
// resolver; `renew` is the register's Renew port on the `resources` chain.
export type NameIO = { renew: Renew<ResourceRegister>; pairs: () => readonly Pair[]; root?: string; ref: CallRef; now: () => number }

// [SP_CTX_02_78] AddResource: one line of the answer; `ok` false for an error.
export async function addResource(io: NameIO, raw: unknown): Promise<{ ok: boolean; line: string }> {
  const name = checkName(raw)
  if ('error' in name) return { ok: false, line: name.error }
  const draft = draftOf(name, io.pairs(), io.root, io.ref)
  if ('error' in draft) return { ok: false, line: draft.error }
  let line: string | undefined
  try {
    await io.renew(reg => {
      const out = withResource(reg, draft, io.now(), io.root)
      line = out.line
      return out.reg
    })
  } catch {
    line = undefined
  }
  // the change never ran: the file is unreadable and could not be moved aside
  if (line === undefined) return { ok: false, line: RESOURCES_UNREADABLE }
  return { ok: line !== RESOURCES_FULL, line }
}

// [SP_CTX_02_78] RemoveResource.
export async function removeResource(renew: Renew<ResourceRegister>, id: unknown): Promise<{ ok: boolean; line: string }> {
  if (typeof id !== 'string' || !RESOURCE_ID.test(id)) return { ok: false, line: RESOURCE_FORM('"remove" takes the id of a resource, "r<N>"') }
  let found: boolean | undefined
  try {
    await renew(reg => {
      const next = withoutResource(reg, id)
      found = next !== undefined
      return next
    })
  } catch {
    found = undefined
  }
  if (found === undefined) return { ok: false, line: RESOURCES_UNREADABLE }
  return found ? { ok: true, line: `removed ${id}` } : { ok: false, line: RESOURCE_UNKNOWN(id) }
}

// [SP_CTX_02_78] [SP_CTX_03_05] The field `resources` of a context_edit call:
// a line per item; a bad list is one error of the whole field.
export async function nameResources(io: NameIO, raw: unknown): Promise<string[]> {
  if (raw === undefined) return []
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > RESOURCES_PER_CALL) return [RESOURCE_FORM(`"resources" must be a list of 1..${RESOURCES_PER_CALL} resources`)]
  const lines: string[] = []
  for (const item of raw) lines.push((await addResource(io, item)).line)
  return lines
}

// [SP_CTX_02_78] A request of context_tag with "op": "resource".
export function isResourceRequest(raw: unknown): boolean {
  return typeof raw === 'object' && raw !== null && (raw as { op?: unknown }).op === 'resource'
}

// [SP_CTX_02_78] The answer's line of one `resource` request: exactly one of
// `add` (a ResourceName) and `remove` (an id).
export async function tagResource(io: NameIO, raw: unknown): Promise<string> {
  const { op: _op, add, remove, ...rest } = raw as Record<string, unknown>
  const extra = Object.keys(rest)[0]
  if (extra !== undefined) return RESOURCE_FORM(`"${oneLine(extra, 40)}" does not go with "op": "resource"`)
  if ((add === undefined) === (remove === undefined)) return RESOURCE_FORM('"op": "resource" takes exactly one of "add" and "remove"')
  return (add !== undefined ? await addResource(io, add) : await removeResource(io.renew, remove)).line
}

// ---- skills of the host row records

// [SP_CTX_01_35] The name a skill's record opens it by: its `name`, or for a
// record older than the field the folder on the first line of its text.
export function skillName(r: Pick<HostRowRecord, 'id' | 'name' | 'text'>): string {
  return r.name ?? nameOf([], r.text) ?? r.id
}

// The skills of the records, each once with the size of its newest record.
export function skillsOf(records: readonly HostRowRecord[]): SkillSeen[] {
  const seen = new Map<string, number>()
  for (const r of records) if (r.kind === 'skill') seen.set(skillName(r), r.chars)
  return [...seen].map(([name, chars]) => ({ name, chars }))
}

const skillCall = (name: string): string => `${SKILL_TOOL} ${JSON.stringify({ skill: name })}`

// ---- [SP_CTX_01_35] [SP_CTX_02_81] ReloadList

export type ReloadItem = { key: string; kind: 'skill' | 'file' | 'call' | 'other'; label: string; chars?: number; call: string }
export type ReloadData = { items: ReloadItem[]; more: number; keys: string[] }

const heaviest = (a: ReloadItem, b: ReloadItem): number => (b.chars ?? 0) - (a.chars ?? 0)

const cutList = (items: ReloadItem[]): ReloadData | undefined =>
  items.length ? { items: items.slice(0, RELOAD_MAX), more: Math.max(0, items.length - RELOAD_MAX), keys: items.map(i => i.key).slice(0, MAX_RESOURCES) } : undefined

const entryItem = (e: ResourceEntry, root?: string, chars?: number): ReloadItem => ({
  key: e.id,
  kind: e.kind,
  label: `${e.id} ${labelOf(e, root)}`,
  ...(chars !== undefined ? { chars } : {}),
  call: callOf(e),
})

const skillItem = (s: SkillSeen): ReloadItem => ({ key: `skill:${s.name}`, kind: 'skill', label: `skill ${s.name}`, chars: s.chars, call: skillCall(s.name) })

// [SP_CTX_02_81] What this apply took: the entries whose text stood in `input`
// and stands in no row of `output`, then the skills whose last host row record
// goes. `gone`/`kept`: the host row records the apply removes and leaves.
export function reloadOf(
  entries: readonly ResourceEntry[],
  input: readonly SessionMessage[],
  output: readonly SessionMessage[],
  gone: readonly HostRowRecord[],
  kept: readonly HostRowRecord[],
  root?: string,
): ReloadData | undefined {
  const before = entries.length ? pairsOf(input, root) : []
  const after = entries.length ? pairsOf(output, root) : []
  const taken = entries.flatMap(e => {
    const was = inContext(e, before)
    return was && !inContext(e, after) ? [entryItem(e, root, was.chars)] : []
  })
  const stays = new Set(skillsOf(kept).map(s => s.name))
  const skills = skillsOf(gone).filter(s => !stays.has(s.name)).map(skillItem)
  return cutList([...taken.sort(heaviest), ...skills.sort(heaviest)])
}

// [SP_CTX_02_82] The list of a handoff's seed: every skill whose text stood
// in the old session and every entry of the register.
export function seedReload(entries: readonly ResourceEntry[], records: readonly HostRowRecord[], root?: string): ReloadData | undefined {
  return cutList([...skillsOf(records).map(skillItem), ...entries.map(e => entryItem(e, root))])
}

const APPLY_HEAD = 'Resources that went with the compressed rows — open again what the next step needs before going on:'
const SEED_HEAD = 'Resources of the session you continue — their text is not here; open what the next step needs:'

const itemLine = (i: ReloadItem): string => `- ${i.label}${i.chars !== undefined ? ` (~${i.chars} chars)` : ''}: ${i.call}`
const moreLine = (more: number): string[] => (more > 0 ? [`+${more} more: ${LIST_CALL}`] : [])

// [SP_CTX_02_81] The block of a report: a line per item. "" without a list.
export function reloadText(data: ReloadData | undefined, kind: 'compaction' | 'seed'): string {
  if (!data?.items.length) return ''
  return [kind === 'seed' ? SEED_HEAD : APPLY_HEAD, ...data.items.map(itemLine), ...moreLine(data.more)].join('\n')
}

// ---- [SP_CTX_02_80] ReloadHint

export type HintInput = {
  rows: readonly SessionMessage[]
  // the rows and call ids the accepted edits of this call take
  taken: { rows: ReadonlySet<number>; ids: ReadonlySet<string> }
  // the same of the edits already queued
  queued: { rows: ReadonlySet<number>; ids: ReadonlySet<string> }
  entries: readonly ResourceEntry[]
  records: readonly HostRowRecord[]
  root?: string
  // how the text names a call: its alias, else its id
  alias: (id: string) => string
}

const named = (items: readonly string[], max: number): string => [...items.slice(0, max), ...(items.length > max ? [`+${items.length - max} more`] : [])].join(', ')

// [SP_CTX_02_80] What the edits of this call take while it still stands in
// the context: the skills opened in their rows, the named entries whose last
// text goes, and the file reads not named. "" when there is nothing to say.
export function reloadHint(h: HintInput): string {
  const pairs = pairsOf(h.rows, h.root)
  const inTaken = (p: Pair) => h.taken.ids.has(p.id)
  const inQueued = (p: Pair) => inTaken(p) || h.queued.ids.has(p.id)
  // skills: a Skill call or a command row of the taken rows, of a recorded skill
  const recorded = new Map(skillsOf(h.records).map(s => [s.name, s.chars]))
  const opened = new Set<string>()
  for (const p of pairs) {
    const skill = (p.input as { skill?: unknown } | null | undefined)?.skill
    if (p.tool === SKILL_TOOL && inTaken(p) && typeof skill === 'string') opened.add(skill)
  }
  for (const i of h.taken.rows) {
    const row = h.rows[i]
    const cmd = row && row.role === 'user' ? commandOf(row.text) : undefined
    if (cmd) opened.add(cmd.name.replace(/^\//, ''))
  }
  const skills = [...opened].filter(n => recorded.has(n)).map(n => `${n} (~${recorded.get(n)} chars)`)
  // named entries whose every matching real pair is taken
  const left = pairs.filter(p => !inQueued(p))
  const goes = h.entries.filter(e => inContext(e, pairs) && !inContext(e, left)).map(e => `${e.id} ${labelOf(e, h.root)}`)
  // reads not named
  const written = new Set<string>()
  for (const p of pairs) {
    const input = p.input as { file_path?: unknown; notebook_path?: unknown } | null | undefined
    const path = FILE_WRITERS.includes(p.tool) ? (input?.file_path ?? input?.notebook_path) : undefined
    if (typeof path === 'string') written.add(normalPath(path, h.root))
  }
  // the real reads the edits leave, by path: one lookup per taken read (PERF-03)
  const leftReads = new Map<string, (Lines | undefined)[]>()
  for (const q of left) {
    if (!q.real || q.path === undefined) continue
    const list = leftReads.get(q.path)
    if (list) list.push(q.lines)
    else leftReads.set(q.path, [q.lines])
  }
  const reads = new Map<string, { pair: Pair; path: string; lines?: Lines }>()
  for (const p of pairs) {
    const path = p.path
    if (path === undefined || !inTaken(p) || !p.real || p.chars < HINT_READ_MIN) continue
    if (path.includes(ARCHIVE_PART) || written.has(path)) continue
    const lines = p.lines
    const draft: Draft = { kind: 'file', path, ...(lines ? { lines } : {}) }
    if (h.entries.some(e => matches(e, p))) continue
    // read again outside the edits: a read there gives every line of this one
    if (leftReads.get(path)?.some(l => covers(l, lines))) continue
    const key = keyOf(draft)
    if ((reads.get(key)?.pair.chars ?? -1) < p.chars) reads.set(key, { pair: p, path, ...(lines ? { lines } : {}) })
  }
  const sorted = [...reads.values()].sort((a, b) => b.pair.chars - a.pair.chars)
  const readWords = sorted.slice(0, HINT_READS_MAX).map(r => `${h.alias(r.pair.id)} ${shown(r.path, h.root)}${linesText(r.lines)} (~${r.pair.chars} chars)`)
  if (!skills.length && !goes.length && !readWords.length) return ''
  return [
    HINT_HEAD,
    skills.length ? `Skills opened in these rows (the apply report gives the call to open each again): ${named(skills, RELOAD_MAX)}.` : '',
    goes.length ? `Named: ${named(goes, RELOAD_MAX)} — the apply report will list them.` : '',
    readWords.length
      ? `File reads not named: ${readWords.join('; ')}${sorted.length > HINT_READS_MAX ? `; +${sorted.length - HINT_READS_MAX} more` : ''}. If one still governs your work, name it before the turn ends: ${NAME_EXAMPLE}`
      : '',
  ]
    .filter(Boolean)
    .join(' ')
}

// ---- [SP_CTX_02_82] WholeReload

// [SP_CTX_02_82] The register once another compaction stands: the skills
// whose text stood before it wait for the first prompt; undefined: nothing to
// write (no skill and no entry).
export function withWhole(reg: ResourceRegister, records: readonly HostRowRecord[], now: number): ResourceRegister | undefined {
  // a list still waiting for its prompt keeps its skills: a second compaction
  // before that prompt finds no host row record of them
  const seen = new Map((reg.whole?.skills ?? []).map(s => [s.name, s.chars]))
  for (const s of skillsOf(records)) seen.set(s.name, s.chars)
  const skills = [...seen].map(([name, chars]) => ({ name, chars })).slice(0, MAX_RESOURCES)
  if (!skills.length && !reg.entries.length) return reg.listed.length || reg.whole ? { entries: reg.entries, next: reg.next, listed: [] } : undefined
  return { ...reg, listed: [], whole: { at: now, skills } }
}

// [SP_CTX_02_82] WholeText: what the first prompt after the host's own
// compaction carries beside the intro text. "" without a pending list.
export function wholeText(reg: ResourceRegister, root?: string): string {
  const w = reg.whole
  if (!w || (!w.skills.length && !reg.entries.length)) return ''
  const skills = w.skills.length
    ? ` Skills opened before it: ${named(w.skills.map(s => s.name), MAX_RESOURCES)} — the host puts their text back itself (a long one cut, with the host's note at its end), and a ${SKILL_TOOL} call of one then answers only that it is loaded. If a skill you rely on is not above, open it with ${SKILL_TOOL}; for a cut tail, Read its SKILL.md under the base directory its first line names.`
    : ''
  const items = reg.entries.map(e => entryItem(e, root))
  const head = items.length ? ' Resources you named — their text is gone, open again what the next step needs before going on:' : ''
  return [modText(`the host compressed the whole conversation.${skills}${head}`), ...items.slice(0, RELOAD_MAX).map(itemLine), ...moreLine(items.length - RELOAD_MAX)].join('\n')
}

// [SP_CTX_02_82] Once the prompt that carried WholeText entered: the pending
// list goes, and every entry is a listed item.
// `keys`: what the journal records of the list (skills and entries).
export function wholeDelivered(reg: ResourceRegister, now: number): { reg: ResourceRegister; keys: string[] } | undefined {
  if (!reg.whole) return undefined
  const keys = [...reg.whole.skills.map(s => `skill:${s.name}`), ...reg.entries.map(e => e.id)].slice(0, MAX_RESOURCES)
  return { reg: { entries: reg.entries, next: reg.next, listed: reg.entries.map(e => ({ key: e.id, at: now })).slice(-MAX_RESOURCES) }, keys }
}

// [SP_CTX_02_82] CarryRegistries: the register of the session a handoff seeds.
export function carriedResources(reg: ResourceRegister, keys: readonly string[], now: number): ResourceRegister {
  return { entries: reg.entries, next: reg.next, listed: keys.slice(0, MAX_RESOURCES).map(key => ({ key, at: now })) }
}

// ---- [SP_CTX_02_83] listed items and reopening

// [SP_CTX_02_81] The register with the keys of a list given; the oldest go past the bound.
export function withListed(reg: ResourceRegister, keys: readonly string[], now: number): ResourceRegister | undefined {
  if (!keys.length) return undefined
  const fresh = new Set(keys)
  const listed = [...reg.listed.filter(l => !fresh.has(l.key)), ...keys.map(key => ({ key, at: now }))]
  return { ...reg, listed: listed.slice(-MAX_RESOURCES) }
}

// [SP_CTX_02_83] A call of the main agent that ended without error: the
// listed entries it opens again leave `listed`. `keys`: what the journal records.
export function reopenedBy(reg: ResourceRegister, call: Pick<Pair, 'tool' | 'input'>, root?: string): { reg: ResourceRegister; keys: string[] } | undefined {
  if (!reg.listed.length) return undefined
  const probe = probeOf(call.tool, call.input, root)
  const listed = new Set(reg.listed.map(l => l.key))
  const keys = reg.entries.filter(e => listed.has(e.id) && matches(e, probe)).map(e => e.id)
  return keys.length ? { reg: { ...reg, listed: reg.listed.filter(l => !keys.includes(l.key)) }, keys } : undefined
}

// [SP_CTX_02_83] A new host row record of a skill: its listed item leaves.
export function skillReopened(reg: ResourceRegister, name: string): { reg: ResourceRegister; keys: string[] } | undefined {
  const key = `skill:${name}`
  return reg.listed.some(l => l.key === key) ? { reg: { ...reg, listed: reg.listed.filter(l => l.key !== key) }, keys: [key] } : undefined
}

// [SP_CTX_02_83] What the reopen check of one finished call needs: the
// register's view without the file system (undefined: not read yet), its
// Update port, the project root, the input of a call by its id as the rows
// hold it (the event carries the input's fields among its own), and the journal.
export type ReopenIO = {
  peek: () => ResourceRegister | undefined
  // the register as last read, or read now (an unreadable file is read each time: it is small)
  cached: () => Promise<Read<ResourceRegister>>
  update: Update<ResourceRegister>
  root: () => Promise<string | undefined>
  inputOf: (id: string) => Promise<unknown>
  journal: (keys: readonly string[]) => void
}

// [SP_CTX_02_83] After a call of the main agent that ended without error: the
// listed entries it opens again leave `listed`, and the journal records each.
// Nothing is read while no list waits.
export async function reopenAfterCall(io: ReopenIO, call: { tool: string; id: string; event: unknown }): Promise<void> {
  let seen = io.peek()
  if (!seen) {
    const read = await io.cached()
    if (read.state === 'unreadable') return
    seen = read.value
  }
  if (!seen.listed.length) return
  const listed = new Set(seen.listed.map(l => l.key))
  // a `call` entry is told by its input alone: read it from the rows only when one may match
  const mayCall = seen.entries.some(e => e.kind === 'call' && e.tool === call.tool && listed.has(e.id))
  if (call.tool !== READ_TOOL && !mayCall) return
  const input = call.tool === READ_TOOL ? call.event : await io.inputOf(call.id)
  const root = await io.root()
  let keys: string[] = []
  await io.update(reg => {
    const out = reopenedBy(reg, { tool: call.tool, input }, root)
    keys = out?.keys ?? []
    return out?.reg
  })
  if (keys.length) io.journal(keys)
}

// [SP_CTX_02_83] A new host row record: when it is a skill's own row (not a
// copy a compaction returned) and the skill stands in a list, the item leaves
// and the journal records it.
export async function reopenAfterSkill(io: Pick<ReopenIO, 'update' | 'journal'>, host: { kind: string; name?: string; copy?: true }): Promise<void> {
  const name = host.name
  if (host.kind !== 'skill' || name === undefined || host.copy) return
  let keys: string[] = []
  await io.update(reg => {
    const out = skillReopened(reg, name)
    keys = out?.keys ?? []
    return out?.reg
  })
  if (keys.length) io.journal(keys)
}

// ---- [SP_CTX_02_78] the list of context_list

// [SP_CTX_02_78] What context_list gives with "resources": true.
export function resourcesList(read: Read<ResourceRegister>, records: readonly HostRowRecord[], rows: readonly SessionMessage[], root?: string): string {
  if (read.state === 'unreadable') return `The resource register cannot be read (${read.reason}); the next resource you name starts a new one.`
  const reg = read.value
  const skills = new Map<string, { chars: number; id: string }>()
  for (const r of records) if (r.kind === 'skill') skills.set(skillName(r), { chars: r.chars, id: r.id })
  if (!skills.size && !reg.entries.length) return 'No resources.'
  const pairs = pairsOf(rows, root)
  return [
    skills.size ? `Skills in context: ${[...skills].map(([name, s]) => `${name} (~${s.chars} chars, ${s.id})`).join(', ')}` : '',
    ...reg.entries.map(e => {
      const at = inContext(e, pairs)
      return `${e.id} ${labelOf(e, root)}: ${at ? `in context ~${at.chars} chars` : `not in context — ${callOf(e)}`}`
    }),
    `Resources: ${reg.entries.length} of ${MAX_RESOURCES}`,
  ]
    .filter(Boolean)
    .join('\n')
}

// [SP_CTX_02_78] The header line of a plain context_list; "" without entries.
export function resourcesHeader(read: Read<ResourceRegister> | undefined): string {
  const n = read && read.state !== 'unreadable' ? read.value.entries.length : 0
  return n ? `Resources: ${n} named; {"resources":true} lists them` : ''
}

// The Update port of the register (an unreadable file is left alone).
export type ResourcesUpdate = Update<ResourceRegister>
