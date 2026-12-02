// [SP_SESS_01_15] [SP_SESS_02_10] [SP_SESS_03_04] [SP_SESS_DEC_12] The map: one form for the project's file
// `.session-view/map.json` and the task map of the state; its check (`MAP_INVALID` for the file, the codes of
// 03_04 for the operation `map`); the index a path is matched by (binds compiled once per map read: literal paths
// and documents of `id:` in a table, globs bucketed by their first segment, rule PERF-03); the read of the maps
// (the project's file, `id:` resolved by one `grep`, the «no match» mark by one `git ls-files`, both bounded by
// the lines they read and by a cut output, the «no match» pass by the steps of its glob tests, rule PERF-02); the
// object's revision ([SP_SESS_01_19]); the operation `map`.

import { firstLine, type HostIO } from '../store'
import {
  ABOUT_MAX, MAP_FILE_MAX, MAP_FILES_MAX, MAP_MATCH_WORK, MAP_RUN_MS, MAX_MAP_LINKS, MAX_MAP_OBJECTS, MAX_TASK_LINKS, MAX_TASK_OBJECTS,
} from './constants'
import { type OpInput, type OpOutcome, type Refusal, refused } from './keeper'
import { PROJECT_DIR, readProjectFile } from './project'
import { charCount, cleanText, isObjectId } from './text'
import type { MapData, MapLink, MapObject, ObjectId, SessionState } from './types'

/** [SP_SESS_01_15] The kinds of a map object and of a link. */
export const OBJECT_KINDS: readonly MapObject['kind'][] = ['component', 'module', 'document', 'entity', 'system', 'other']
export const LINK_KINDS: readonly MapLink['kind'][] = ['dependsOn', 'uses', 'creates', 'refines', 'partOf']
/** [SP_SESS_01_15] A map object's name, characters; its binds and the characters of one bind. */
const NAME_MAX = 60
const BINDS_MAX = 10
const BIND_MAX = 200
/** [SP_SESS_01_15] A document ID of `id:<ID>`. */
const DOC_ID = /^[A-Za-z][A-Za-z0-9_]*$/
const DOC_ID_MAX = 80
/** The prefix of a bind to a document. */
const ID_BIND = 'id:'

/** An empty map. */
export const emptyMap = (): MapData => ({ objects: [], links: [] })

const isRefusal = (v: unknown): v is Refusal => typeof v === 'object' && v !== null && (v as Refusal).kind === 'refused'
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** [SP_SESS_03_04] A bind's problem (BAD_BIND), or null: empty, absolute, `..`, `id:` without an ID or with one not in form. */
export function badBind(bind: string): string | null {
  if (bind === '') return 'is empty'
  if (bind.startsWith(ID_BIND)) {
    const id = bind.slice(ID_BIND.length)
    if (id === '') return 'id: has no ID'
    return id.length <= DOC_ID_MAX && DOC_ID.test(id) ? null : `id:${id} is not an ID [A-Za-z][A-Za-z0-9_]*`
  }
  if (bind.startsWith('/')) return 'is an absolute path'
  if (bind.split('/').includes('..')) return 'has ..'
  return null
}

/** A cleaned string field: absent (undefined), or its text, or a refusal. */
function textField(raw: unknown, path: string, max: number, required: boolean): string | undefined | Refusal {
  if (raw === undefined || raw === null) return required ? refused('BAD_INPUT', `${path} is missing`, `${path}: a string`) : undefined
  if (typeof raw !== 'string') return refused('BAD_INPUT', `${path} is not a string`, `${path}: a string`)
  const text = cleanText(raw)
  if (text === '') return required ? refused('EMPTY', `${path} is empty`) : undefined
  const n = charCount(text)
  if (n > max) return refused('TOO_LONG', `${path} has ${n} characters`, `at most ${max} characters`)
  return text
}

/** [SP_SESS_01_15] One map object, cleaned and checked; `path` names it in a problem (`objects[2]`). */
export function checkObject(raw: unknown, path: string): MapObject | Refusal {
  if (!isRecord(raw)) return refused('BAD_INPUT', `${path} is not an object`, `${path}: {id, name, kind, about?, bind?}`)
  if (typeof raw.id !== 'string') return refused('BAD_INPUT', `${path}.id is not a string`, `${path}.id: a string`)
  const id = cleanText(raw.id)
  if (!isObjectId(id)) return refused('BAD_ID', `${path}.id "${id}" is not an object id`, 'an id is [a-z0-9][a-z0-9.-]*, at most 40 characters')
  const name = textField(raw.name, `${path}.name`, NAME_MAX, true)
  if (isRefusal(name)) return name
  if (typeof raw.kind !== 'string' || !(OBJECT_KINDS as readonly string[]).includes(raw.kind)) {
    return refused('BAD_INPUT', `${path}.kind is not a kind`, `${path}.kind: ${OBJECT_KINDS.join(', ')}`)
  }
  const about = textField(raw.about, `${path}.about`, ABOUT_MAX, false)
  if (isRefusal(about)) return about
  const object: MapObject = { id, name: name as string, kind: raw.kind as MapObject['kind'] }
  if (about !== undefined) object.about = about
  if (raw.bind !== undefined && raw.bind !== null) {
    if (!Array.isArray(raw.bind)) return refused('BAD_INPUT', `${path}.bind is not a list`, `${path}.bind: a list of path globs or id:<DOC_ID>`)
    if (raw.bind.length > BINDS_MAX) return refused('LIMIT', `${path}.bind has ${raw.bind.length} binds`, `at most ${BINDS_MAX} binds`)
    const binds: string[] = []
    for (let i = 0; i < raw.bind.length; i++) {
      const b = raw.bind[i]
      if (typeof b !== 'string') return refused('BAD_INPUT', `${path}.bind[${i}] is not a string`, 'a bind is a path glob or id:<DOC_ID>')
      const text = cleanText(b)
      const n = charCount(text)
      if (n > BIND_MAX) return refused('TOO_LONG', `${path}.bind[${i}] has ${n} characters`, `at most ${BIND_MAX} characters`)
      const bad = badBind(text)
      if (bad !== null) return refused('BAD_BIND', `${path}.bind[${i}] ${bad}`, 'a bind is a glob relative to the project root (*, **, ?) or id:<DOC_ID>')
      binds.push(text)
    }
    if (binds.length > 0) object.bind = binds
  }
  return object
}

/** [SP_SESS_01_15] One link, checked (its ends are checked against the maps by the caller). */
export function checkLink(raw: unknown, path: string): MapLink | Refusal {
  if (!isRecord(raw)) return refused('BAD_INPUT', `${path} is not an object`, `${path}: {from, to, kind}`)
  for (const end of ['from', 'to'] as const) {
    const v = raw[end]
    if (typeof v !== 'string') return refused('BAD_INPUT', `${path}.${end} is not a string`, `${path}.${end}: an object id`)
    if (!isObjectId(v)) return refused('BAD_ID', `${path}.${end} "${v}" is not an object id`, 'an id is [a-z0-9][a-z0-9.-]*, at most 40 characters')
  }
  if (typeof raw.kind !== 'string' || !(LINK_KINDS as readonly string[]).includes(raw.kind)) {
    return refused('BAD_INPUT', `${path}.kind is not a link kind`, `${path}.kind: ${LINK_KINDS.join(', ')}`)
  }
  return { from: raw.from as string, to: raw.to as string, kind: raw.kind as MapLink['kind'] }
}

/** [SP_SESS_01_15] The project's map as the mod read it. */
export type ProjectMap = { status: 'ok' | 'invalid' | 'none'; map: MapData; reason: string | null }

/** [SP_SESS_01_15] [SP_SESS_03_04] The text of `map.json` checked; a problem is MAP_INVALID with its reason. */
export function parseMapFile(text: string): ProjectMap {
  const invalid = (reason: string): ProjectMap => ({ status: 'invalid', map: emptyMap(), reason })
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return invalid('not JSON')
  }
  if (!isRecord(raw)) return invalid('not a JSON object')
  if (raw.version !== 1) return invalid('version is not 1')
  if (!Array.isArray(raw.objects)) return invalid('objects is not a list')
  if (!Array.isArray(raw.links)) return invalid('links is not a list')
  if (raw.objects.length > MAX_MAP_OBJECTS) return invalid(`${raw.objects.length} objects, at most ${MAX_MAP_OBJECTS}`)
  if (raw.links.length > MAX_MAP_LINKS) return invalid(`${raw.links.length} links, at most ${MAX_MAP_LINKS}`)
  const objects: MapObject[] = []
  const ids = new Set<ObjectId>()
  for (let i = 0; i < raw.objects.length; i++) {
    const o = checkObject(raw.objects[i], `objects[${i}]`)
    if (isRefusal(o)) return invalid(o.message)
    if (ids.has(o.id)) return invalid(`objects[${i}].id "${o.id}" repeats`)
    ids.add(o.id)
    objects.push(o)
  }
  const links: MapLink[] = []
  for (let i = 0; i < raw.links.length; i++) {
    const l = checkLink(raw.links[i], `links[${i}]`)
    if (isRefusal(l)) return invalid(l.message)
    if (!ids.has(l.from)) return invalid(`links[${i}].from "${l.from}" is no object of the file`)
    if (!ids.has(l.to)) return invalid(`links[${i}].to "${l.to}" is no object of the file`)
    links.push(l)
  }
  return { status: 'ok', map: { objects, links }, reason: null }
}

/** [SP_SESS_02_10] Reads the project's map: none without the file; a problem leaves it empty with its reason. */
export async function readProjectMap(host: HostIO, root: string): Promise<ProjectMap> {
  const file = await readProjectFile(host, root, 'map.json', MAP_FILE_MAX)
  if (file.kind === 'missing') return { status: 'none', map: emptyMap(), reason: null }
  if (file.kind === 'error') return { status: 'invalid', map: emptyMap(), reason: file.reason }
  return parseMapFile(file.text)
}

// --- Globs -------------------------------------------------------------------------------------------------

/** A segment of a compiled glob: `**`, a literal, or a pattern with `*` and `?`. */
type Seg = { kind: 'any' } | { kind: 'lit'; text: string } | { kind: 'pat'; chars: string[] }

/** A path's segments: `.` and empty segments dropped (`./a//b/` is `a/b`). */
export function segmentsOf(path: string): string[] {
  return path.split('/').filter(s => s !== '' && s !== '.')
}

/**
 * [SP_SESS_01_15] A glob compiled once per map read. A run of `**` is one `**` (the same paths match), so a walk
 * of the closure in globMatch passes at most one of them and its states are charged (rule PERF-02).
 */
function compileGlob(glob: string): Seg[] {
  return segmentsOf(glob).filter((s, i, all) => !(s === '**' && all[i - 1] === '**')).map((s): Seg => {
    if (s === '**') return { kind: 'any' }
    if (!s.includes('*') && !s.includes('?')) return { kind: 'lit', text: s }
    return { kind: 'pat', chars: Array.from(s) }
  })
}

/** [SP_SESS_01_15] A budget of steps of glob tests (rule PERF-02): each step of a test takes one, the work done. */
type Work = { left: number }

/** The steps one path segment of a glob test costs beside its states: the new set of states and its closure. */
const PART_STEPS = 4

/** No bound: a single path of a tool call is matched against the maps, whose size is bounded already. */
const UNBOUNDED = (): Work => ({ left: Number.POSITIVE_INFINITY })

/**
 * One segment against a pattern with `*` (anything) and `?` (one character): two pointers, no backtracking search;
 * each step takes one from `work`.
 */
function segMatch(pattern: string[], t: string[], work: Work): boolean {
  let p = 0
  let i = 0
  let star = -1
  let mark = 0
  while (i < t.length) {
    work.left--
    if (p < pattern.length && (pattern[p] === '?' || pattern[p] === t[i])) {
      p++
      i++
    } else if (p < pattern.length && pattern[p] === '*') {
      star = p++
      mark = i
    } else if (star >= 0) {
      p = star + 1
      i = ++mark
    } else return false
  }
  while (p < pattern.length && pattern[p] === '*') p++
  return p === pattern.length
}

/** A path as the glob tests take it: its segments and the characters of each, made once per path. */
type PathParts = { parts: string[]; chars: string[][] }

/** [SP_SESS_02_14] A project-relative path split for the glob tests. */
function pathParts(path: string): PathParts {
  const parts = segmentsOf(path)
  return { parts, chars: parts.map(p => Array.from(p)) }
}

/** One glob segment against one path segment. */
function segTest(seg: Seg, part: string, chars: string[], work: Work): boolean {
  return seg.kind === 'lit' ? seg.text === part : segMatch((seg as { chars: string[] }).chars, chars, work)
}

/**
 * [SP_SESS_01_15] A path's segments against a compiled glob: a pass over the segments with the set of glob
 * positions reached (`**` takes any number of segments), so no backtracking: O(segments × glob length). A glob
 * that does not end in `**` is tried first on the last segment: only that glob segment can take the path's last
 * segment. Each path segment takes PART_STEPS and one step per position visited from `work`, each segment test
 * its own.
 */
function globMatch(segs: Seg[], path: PathParts, work: Work): boolean {
  const { parts, chars } = path
  const last = segs[segs.length - 1]
  if (last && last.kind !== 'any') {
    if (parts.length === 0) return false
    work.left--
    if (!segTest(last, parts[parts.length - 1]!, chars[chars.length - 1]!, work)) return false
  }
  const closure = (states: Set<number>): Set<number> => {
    for (const i of [...states]) {
      let j = i
      while (j < segs.length && segs[j]!.kind === 'any') states.add(++j)
    }
    return states
  }
  let states = closure(new Set([0]))
  for (let k = 0; k < parts.length; k++) {
    const next = new Set<number>()
    // A segment's own cost (its set of states and closure) plus each state visited.
    work.left -= PART_STEPS + states.size
    for (const i of states) {
      if (i >= segs.length) continue
      const seg = segs[i]!
      if (seg.kind === 'any') next.add(i)
      else if (segTest(seg, parts[k]!, chars[k]!, work)) next.add(i + 1)
    }
    if (next.size === 0 || work.left < 0) return false
    states = closure(next)
  }
  return states.has(segs.length)
}

// --- The index -----------------------------------------------------------------------------------------------

/** Where an object comes from. */
export type ObjectFrom = 'project' | 'task'

/**
 * [SP_SESS_01_15] What one map read resolved: the project's files (null — no listing) and the documents of `id:`
 * (null — `grep` failed, its output was cut or over its line bound: no `id:` is known to match or not).
 */
export type Resolved = { files: string[] | null; docs: Map<string, string[]> | null }

/** [SP_SESS_02_14] The maps as a path is matched against them; built on each map read. */
export type MapIndex = {
  /** The project root the paths are relative to. */
  root: string
  /** The objects of both maps by id. */
  objects: Map<ObjectId, { object: MapObject; from: ObjectFrom }>
  /** Ids by lower-case name. */
  byName: Map<string, ObjectId[]>
  /** The links of both maps, the project's first. */
  links: MapLink[]
  /** Literal binds and documents of `id:` → objects. */
  exact: Map<string, Set<ObjectId>>
  /** Globs by their first literal segment; `''` for globs that start with a pattern. */
  globs: Map<string, { segs: Seg[]; id: ObjectId }[]>
  /** [SP_SESS_01_15] Objects with binds and no match in the read; a focus mark on one takes it off until the next read. */
  unmatched: Set<ObjectId>
}

/** The `id:` IDs of the maps' binds, each once. */
export function docIdsOf(...maps: MapData[]): string[] {
  const ids = new Set<string>()
  for (const map of maps) for (const o of map.objects) for (const b of o.bind ?? []) if (b.startsWith(ID_BIND)) ids.add(b.slice(ID_BIND.length))
  return [...ids]
}

/** [SP_SESS_02_14] The objects a project-relative path matches: the table, then the globs of its first segment and of `''`. */
export function matchPath(index: MapIndex, path: string): Set<ObjectId> {
  const found = new Set<ObjectId>(index.exact.get(path) ?? [])
  const split = pathParts(path)
  const work = UNBOUNDED()
  for (const head of split.parts.length > 0 ? [split.parts[0]!, ''] : ['']) {
    for (const g of index.globs.get(head) ?? []) if (!found.has(g.id) && globMatch(g.segs, split, work)) found.add(g.id)
  }
  return found
}

/**
 * [SP_SESS_01_15] Builds the index of both maps from one read: binds compiled, `id:` resolved, «no match» marked.
 * The «no match» pass looks each listed file up once and tests only the globs of objects not matched yet; it stops
 * when every bound object matched, and past `work` steps of glob tests (rule PERF-02: the work done, not the tests)
 * «no match» is off with one debug line.
 * Without the documents of `id:` an object with such a bind is not judged.
 */
export function buildIndex(root: string, project: MapData, task: MapData, resolved: Resolved, debug: (text: string) => void = () => {}, work = MAP_MATCH_WORK): MapIndex {
  const index: MapIndex = { root, objects: new Map(), byName: new Map(), links: [], exact: new Map(), globs: new Map(), unmatched: new Set() }
  const addExact = (path: string, id: ObjectId) => {
    let set = index.exact.get(path)
    if (!set) index.exact.set(path, (set = new Set()))
    set.add(id)
  }
  const bound = new Set<ObjectId>()
  const matched = new Set<ObjectId>()
  for (const [map, from] of [[project, 'project'], [task, 'task']] as const) {
    for (const o of map.objects) {
      if (index.objects.has(o.id)) continue
      index.objects.set(o.id, { object: o, from })
      const key = o.name.toLowerCase()
      index.byName.set(key, [...(index.byName.get(key) ?? []), o.id])
      const binds = o.bind ?? []
      const docBound = binds.some(b => b.startsWith(ID_BIND))
      if (binds.length > 0 && !(docBound && resolved.docs === null)) bound.add(o.id)
      for (const b of binds) {
        if (b.startsWith(ID_BIND)) {
          const files = resolved.docs?.get(b.slice(ID_BIND.length)) ?? []
          for (const f of files) addExact(f, o.id)
          if (files.length > 0) matched.add(o.id)
          continue
        }
        const segs = compileGlob(b)
        if (segs.every(s => s.kind === 'lit')) {
          addExact(segs.map(s => (s as { text: string }).text).join('/'), o.id)
          continue
        }
        const head = segs[0]!.kind === 'lit' ? (segs[0] as { text: string }).text : ''
        const list = index.globs.get(head) ?? []
        list.push({ segs, id: o.id })
        index.globs.set(head, list)
      }
    }
    index.links.push(...map.links)
  }
  if (resolved.files === null) return index
  // [SP_SESS_01_15] «No match»: the globs of bound objects not matched yet, by head; an object that matches
  // leaves every bucket it has a glob in, so the pass tests only what is still waiting.
  const waiting = new Map<string, { segs: Seg[]; id: ObjectId }[]>()
  const headsOf = new Map<ObjectId, Set<string>>()
  for (const [head, globs] of index.globs) {
    const left = globs.filter(g => bound.has(g.id) && !matched.has(g.id))
    if (left.length === 0) continue
    waiting.set(head, left)
    for (const g of left) {
      let heads = headsOf.get(g.id)
      if (!heads) headsOf.set(g.id, (heads = new Set()))
      heads.add(head)
    }
  }
  const settle = (id: ObjectId) => {
    if (matched.has(id)) return
    matched.add(id)
    for (const head of headsOf.get(id) ?? []) {
      const left = (waiting.get(head) ?? []).filter(g => g.id !== id)
      if (left.length > 0) waiting.set(head, left)
      else waiting.delete(head)
    }
  }
  const budget: Work = { left: work }
  for (const file of resolved.files) {
    if (matched.size >= bound.size) break
    // Only bound objects count: one left out (its `id:` not resolved) never ends the pass early.
    for (const id of index.exact.get(file) ?? []) if (bound.has(id)) settle(id)
    const split = pathParts(file)
    for (const head of split.parts.length > 0 ? [split.parts[0]!, ''] : ['']) {
      const globs = waiting.get(head)
      if (!globs) continue
      for (const g of globs) {
        // Every visit of a bucket takes a step, a settled entry too (rule PERF-02: count every visit).
        budget.left--
        const hit = !matched.has(g.id) && globMatch(g.segs, split, budget)
        if (budget.left < 0) {
          debug(`visual: session view: the «no match» pass is over ${work} steps; «no match» is off`)
          return index
        }
        if (hit) settle(g.id)
      }
    }
  }
  for (const id of bound) if (!matched.has(id)) index.unmatched.add(id)
  return index
}

/**
 * [SP_SESS_01_15] The project's files: one `git ls-files` of tracked and untracked, not ignored files, NUL-separated
 * (`-z`: a path is never quoted); null — not a repository, a failed process, or over MAP_FILES_MAX entries
 * counted as they are read (rule PERF-02); each null leaves one debug line (rule ERR-01).
 */
async function listFiles(host: HostIO, root: string): Promise<string[] | null> {
  let out: { exitCode: number; stdout: string; stderr: string; truncated?: boolean }
  try {
    out = await host.run(['git', '-C', root, 'ls-files', '-co', '--exclude-standard', '-z'], { timeoutMs: MAP_RUN_MS })
  } catch (err) {
    host.debug(`visual: session view: no file listing for the map: ${err instanceof Error ? err.message : String(err)}`)
    return null
  }
  if (out.exitCode !== 0) {
    host.debug(`visual: session view: no file listing for the map: git exited ${out.exitCode}: ${firstLine(out.stderr)}`)
    return null
  }
  if (out.truncated) {
    host.debug('visual: session view: the file listing was cut by the host; «no match» is off')
    return null
  }
  const files: string[] = []
  let at = 0
  while (at < out.stdout.length) {
    let end = out.stdout.indexOf('\0', at)
    if (end < 0) end = out.stdout.length
    if (end > at) {
      if (files.length >= MAP_FILES_MAX) {
        host.debug(`visual: session view: the file listing has over ${MAP_FILES_MAX} files; «no match» is off`)
        return null
      }
      files.push(out.stdout.slice(at, end))
    }
    at = end + 1
  }
  return files
}

/**
 * [SP_SESS_01_15] The documents of `id:<ID>`: one `grep` by its argument vector (no shell) over `docs/**\/*.md`
 * for the anchors `{#<ID>}` and `{#<ID>_…}`; `-o` prints each anchor with its file, so a file is credited only to
 * the IDs its anchors carry. An ID without a file is a bind without a match. A failed process, an output the host
 * cut or more lines than MAP_FILES_MAX (counted as they are read, rule PERF-02) is no answer: null, with one debug
 * line (rule ERR-01) — a part of the answer would mark the IDs not reached «no match».
 */
async function resolveIds(host: HostIO, root: string, ids: string[]): Promise<Map<string, string[]> | null> {
  const docs = new Map<string, string[]>()
  if (ids.length === 0) return docs
  const wanted = new Set(ids)
  const pattern = `\\{#(${ids.join('|')})(_[A-Za-z0-9_]+)?\\}`
  const failed = (why: string) => {
    host.debug(`visual: session view: id: binds not resolved: ${why}`)
    return null
  }
  let out: { exitCode: number; stdout: string; stderr: string; truncated?: boolean }
  try {
    out = await host.run(['grep', '-roE', '--include=*.md', '-e', pattern, 'docs'], { cwd: root, timeoutMs: MAP_RUN_MS })
  } catch (err) {
    return failed(err instanceof Error ? err.message : String(err))
  }
  if (out.exitCode > 1) return failed(`grep exited ${out.exitCode}: ${firstLine(out.stderr)}`)
  if (out.truncated) return failed('the output was cut by the host')
  const seen = new Map<string, Set<string>>()
  let lines = 0
  for (const line of out.stdout.split('\n')) {
    if (line === '') continue
    if (++lines > MAP_FILES_MAX) return failed(`over ${MAP_FILES_MAX} anchors`)
    const at = line.lastIndexOf(':{#')
    if (at < 0 || !line.endsWith('}')) continue
    const file = line.slice(0, at)
    const anchor = line.slice(at + 3, -1)
    // The IDs an anchor carries: itself and each prefix that ends before a `_` (a set lookup each, rule PERF-03).
    const candidates = [anchor]
    for (let i = anchor.indexOf('_'); i > 0; i = anchor.indexOf('_', i + 1)) candidates.push(anchor.slice(0, i))
    for (const id of candidates) {
      if (!wanted.has(id)) continue
      let files = seen.get(id)
      if (!files) seen.set(id, (files = new Set()))
      files.add(file)
    }
  }
  for (const [id, files] of seen) docs.set(id, [...files])
  return docs
}

/**
 * [SP_SESS_01_15] One map read's resolution: the project's files (only when some object has a path glob: the
 * listing serves «no match» of globs alone) and the documents of the maps' `id:` binds.
 */
export async function resolveMaps(host: HostIO, root: string, project: MapData, task: MapData): Promise<Resolved> {
  const globbed = [project, task].some(map => map.objects.some(o => (o.bind ?? []).some(b => !b.startsWith(ID_BIND))))
  const files = globbed ? await listFiles(host, root) : []
  const docs = await resolveIds(host, root, docIdsOf(project, task))
  return { files, docs }
}

/** [SP_SESS_01_19] The revision of an object: FNV-1a, 31 bits, over its canonical JSON; never 0. */
export function objectRev(o: MapObject): number {
  const text = JSON.stringify([o.id, o.name, o.kind, o.about ?? null, o.bind ?? []])
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h & 0x7fffffff) || 1
}

// --- The operation `map` -------------------------------------------------------------------------------------

/** What the operations of the map get from the module: the project's map of this read and the index. */
export type MapContext = { project: ProjectMap; index: MapIndex | null }

/** `ok`, `invalid: <reason>` or `none` of the project's map. */
function projectState(project: ProjectMap): string {
  return project.status === 'invalid' ? `invalid: ${project.reason}` : project.status
}

/** [SP_SESS_02_10] The summary of the answer. */
function mapSummary(task: MapData, project: ProjectMap): string {
  return `task map: ${task.objects.length} objects, ${task.links.length} links; project map: ${project.map.objects.length} objects (${projectState(project)})`
}

/** [SP_SESS_02_25] Ids of unmatched objects the answer of `map` names. */
const UNMATCHED_SHOWN = 8

/**
 * [SP_SESS_02_25] The warning of `map` after the index is built: the objects of the project map whose binds match no
 * file — the check of a map just made (the keeper does not see the page's mark «no match»). Null with none.
 */
export function unmatchedWarning(index: MapIndex | null): string | null {
  if (!index) return null
  const ids = [...index.unmatched].filter(id => index.objects.get(id)?.from === 'project')
  if (ids.length === 0) return null
  const rest = ids.length - UNMATCHED_SHOWN
  return `no file matches the binds of ${ids.length} project object(s): ${ids.slice(0, UNMATCHED_SHOWN).join(', ')}${rest > 0 ? ` (+${rest} more)` : ''}`
}

/** [SP_SESS_02_10] The warning of a broken `map.json`, in the answer of `map` (and `layout`, phase 7). */
export function projectWarning(project: ProjectMap): string[] {
  return project.status === 'invalid' ? [`MAP_INVALID — ${PROJECT_DIR}/map.json: ${project.reason}; the project map is empty`] : []
}

/**
 * [SP_SESS_02_10] `map`: `remove` (task objects and their links) → `objects` (a new id is added, an id of the task
 * map replaced; an id of the project map is DUPLICATE_ID) → `links` (added; the same from, to, kind is no
 * change). A refusal at any step changes nothing.
 */
export function opMap(input: OpInput, state: SessionState, _now: number, ctx: MapContext): OpOutcome {
  const project = ctx.project
  const warnings = projectWarning(project)
  if (input.objects === undefined && input.links === undefined && input.remove === undefined) {
    return { kind: 'unchanged', why: mapSummary(state.view.taskMap, project), warnings }
  }
  const projectIds = new Set(project.map.objects.map(o => o.id))
  const before = state.view.taskMap
  // Objects by id and links by key (rule PERF-03); a limit is checked as each one is added.
  const objects = new Map(before.objects.map(o => [o.id, o]))
  const linkKey = (l: MapLink) => `${l.from}\n${l.to}\n${l.kind}`
  const links = new Map(before.links.map(l => [linkKey(l), l]))
  const remove = (input.remove as unknown[] | undefined) ?? []
  for (let i = 0; i < remove.length; i++) {
    const id = remove[i] as string
    if (!objects.has(id)) {
      const known = [...objects.keys()].join(', ') || 'none'
      return refused('UNKNOWN_OBJECT', `remove[${i}] "${id}" is not in the task map`, `task map objects: ${known}`)
    }
    objects.delete(id)
    for (const [key, l] of links) if (l.from === id || l.to === id) links.delete(key)
  }
  const given = new Set<ObjectId>()
  const rawObjects = (input.objects as unknown[] | undefined) ?? []
  for (let i = 0; i < rawObjects.length; i++) {
    const o = checkObject(rawObjects[i], `objects[${i}]`)
    if (isRefusal(o)) return o
    if (given.has(o.id)) return refused('DUPLICATE_ID', `objects[${i}].id "${o.id}" repeats in the call`)
    if (projectIds.has(o.id)) {
      return refused('DUPLICATE_ID', `objects[${i}].id "${o.id}" is an object of the project map`, `edit ${PROJECT_DIR}/map.json to change a project object`)
    }
    given.add(o.id)
    objects.set(o.id, o)
    if (objects.size > MAX_TASK_OBJECTS) {
      return refused('LIMIT', `the task map would have over ${MAX_TASK_OBJECTS} objects`, `at most ${MAX_TASK_OBJECTS}; remove some first`)
    }
  }
  const rawLinks = (input.links as unknown[] | undefined) ?? []
  for (let i = 0; i < rawLinks.length; i++) {
    const l = checkLink(rawLinks[i], `links[${i}]`)
    if (isRefusal(l)) return l
    for (const end of ['from', 'to'] as const) {
      if (!objects.has(l[end]) && !projectIds.has(l[end])) {
        return refused('UNKNOWN_OBJECT', `links[${i}].${end} "${l[end]}" is no map object`, 'a link joins objects of the task map or the project map')
      }
    }
    links.set(linkKey(l), links.get(linkKey(l)) ?? l)
    if (links.size > MAX_TASK_LINKS) {
      return refused('LIMIT', `the task map would have over ${MAX_TASK_LINKS} links`, `at most ${MAX_TASK_LINKS}; remove some first`)
    }
  }
  const after: MapData = { objects: [...objects.values()], links: [...links.values()] }
  if (JSON.stringify(after) === JSON.stringify(before)) return { kind: 'unchanged', why: mapSummary(before, project), warnings }
  const view = state.view
  view.taskMap = after
  return { kind: 'ok', view, summary: mapSummary(after, project), warnings }
}
