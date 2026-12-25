// [SP_SESS_02_14] [SP_SESS_02_02] Focus: the path of a tool call → the objects of the maps. A call of any agent
// with a path (the table of 02_14) marks the objects whose binds match it, or the group «outside the map»; the
// keeper's operation `focus` marks objects by id or name (`named`). And the objects the page shows: their state,
// the ones shown (session objects; in working mode also those without a match), the links between them with
// `more` and `lit`, and — with no map at all — the top-level folders of the paths as objects «from events».

import { FOCUS_HOT_MS, FOCUS_RECENT, OUTSIDE_PATHS } from './constants'
import { type OpInput, type OpOutcome, refused } from './keeper'
import { type MapContext, type MapIndex, matchPath, type ObjectFrom, objectRev } from './map'
import { activeStage, type Changed, MAIN, nodeOf, type ToolInput, topFolder } from './measure'
import { PROJECT_DIR } from './project'
import { cleanText, clipText } from './text'
import type { AgentId, FocusMark, MapLink, MapObject, MeasureState, Mode, ObjectFocus, ObjectId, SessionState, StageId, Time } from './types'

const NONE: Changed = { view: false, measure: false }
const MEASURE: Changed = { view: false, measure: true }

/** [SP_SESS_02_01] The objects one call of `focus` names: 1–10. */
export const FOCUS_OBJECTS_MAX = 10

/** [SP_SESS_02_14] The tools whose call carries a path: the input field and the kind of the mark (`write`: create or change). */
const PATH_FIELDS: Record<string, { field: string; kind: 'read' | 'change' | 'write'; search?: true }> = {
  Read: { field: 'file_path', kind: 'read' },
  Grep: { field: 'path', kind: 'read', search: true },
  Glob: { field: 'path', kind: 'read', search: true },
  Edit: { field: 'file_path', kind: 'change' },
  MultiEdit: { field: 'file_path', kind: 'change' },
  Write: { field: 'file_path', kind: 'write' },
  NotebookEdit: { field: 'notebook_path', kind: 'change' },
}

/** [SP_SESS_02_14] The tools whose calls the focus reads. */
export const PATH_TOOLS: ReadonlySet<string> = new Set(Object.keys(PATH_FIELDS))

/**
 * [SP_SESS_01_21] [SP_SESS_02_36] FILE_TOOLS: the file a call names and whether the call reads or changes it, by the
 * same table (rule STRUCT-01); null for a search (its path may be a folder), another tool or no path.
 */
export function fileOf(tool: string, input: ToolInput): { path: string; kind: 'read' | 'changed' } | null {
  const spec = Object.hasOwn(PATH_FIELDS, tool) ? PATH_FIELDS[tool] : undefined
  if (!spec || spec.search) return null
  const path = input[spec.field]
  return typeof path === 'string' && path !== '' ? { path, kind: spec.kind === 'read' ? 'read' : 'changed' } : null
}

/**
 * [SP_SESS_02_14] The path whose presence must be asked before the call goes on (`$.fs.exists` before `next(e)`):
 * the file of a tool whose mark is `create` or `change` by that (`Write`); null for any other call.
 */
export function existsProbe(tool: string, input: ToolInput): string | null {
  const spec = PATH_FIELDS[tool]
  const path = spec?.kind === 'write' ? input[spec.field] : undefined
  return typeof path === 'string' && path !== '' ? path : null
}

/**
 * [SP_SESS_02_14] A path of a call relative to the project root: an absolute path inside the root, or a relative
 * one taken from the root; `.` and `..` resolved. Outside the root, the root itself, or no string → null.
 */
export function relativePath(root: string, raw: unknown): string | null {
  if (typeof raw !== 'string' || raw === '') return null
  const parts: string[] = []
  for (const seg of (raw.startsWith('/') ? raw : `${root}/${raw}`).split('/')) {
    if (seg === '' || seg === '.') continue
    if (seg === '..') {
      if (parts.length === 0) return null
      parts.pop()
    } else parts.push(seg)
  }
  const base = root.split('/').filter(s => s !== '' && s !== '.')
  if (parts.length <= base.length) return null
  for (let i = 0; i < base.length; i++) if (parts[i] !== base[i]) return null
  return parts.slice(base.length).join('/')
}

/**
 * [SP_SESS_02_14] [SP_SESS_02_03] The stage a mark of an agent belongs to: the main agent's — the stage active at
 * the moment; a subagent's — the stage of its node (as its metrics, §02_03).
 */
function stageOfAgent(s: SessionState, agent: AgentId): StageId | null {
  const active = activeStage(s.view)?.id ?? null
  if (agent === MAIN) return active
  const node = nodeOf(s.measure, agent)
  return node ? node.stageId : active
}

/** A mark in the log; the oldest go past FOCUS_RECENT. */
function logMark(m: MeasureState, mark: FocusMark): void {
  m.recent.push(mark)
  if (m.recent.length > FOCUS_RECENT) m.recent.splice(0, m.recent.length - FOCUS_RECENT)
}

/** [SP_SESS_01_07] An object's focus after one mark. */
function touch(m: MeasureState, id: ObjectId, agent: AgentId, stage: StageId | null, kind: FocusMark['kind'], now: Time): void {
  const f: ObjectFocus = (m.focus[id] ??= {
    reads: 0, changes: 0, creates: 0, named: 0, lastAt: now, lastAgent: agent, lastStage: stage, agents: [], stages: [],
  })
  if (kind === 'read') f.reads += 1
  else if (kind === 'change') f.changes += 1
  else if (kind === 'create') f.creates += 1
  else f.named += 1
  f.lastAt = now
  f.lastAgent = agent
  f.lastStage = stage
  if (!f.agents.includes(agent)) f.agents.push(agent)
  if (stage !== null && !f.stages.includes(stage)) f.stages.push(stage)
}

/** [SP_SESS_01_07] A path without an object; past OUTSIDE_PATHS the stalest one goes. */
function touchOutside(m: MeasureState, path: string, kind: FocusMark['kind'], now: Time): void {
  const o = (m.outside[path] ??= { reads: 0, changes: 0, lastAt: now })
  if (kind === 'read') o.reads += 1
  else o.changes += 1
  o.lastAt = now
  const keys = Object.keys(m.outside)
  if (keys.length <= OUTSIDE_PATHS) return
  let stalest = keys[0]!
  for (const k of keys) if (m.outside[k]!.lastAt < m.outside[stalest]!.lastAt) stalest = k
  delete m.outside[stalest]
}

/**
 * [SP_SESS_02_14] A call of any agent with a path: the objects its path matches get a mark (and lose «no match»
 * until the next map read: the file exists now), or the path goes to «outside the map». `existed` — whether the
 * file of a `Write` was there before the call (`create` when it was not).
 */
export function onPath(s: SessionState, index: MapIndex | null, agent: AgentId, tool: string, input: ToolInput, existed: boolean | null, now: Time): Changed {
  const spec = PATH_FIELDS[tool]
  if (!spec || index === null) return NONE
  const path = relativePath(index.root, input[spec.field])
  if (path === null) return NONE
  const kind: FocusMark['kind'] = spec.kind === 'write' ? (existed === false ? 'create' : 'change') : spec.kind
  const stage = stageOfAgent(s, agent)
  const objects = matchPath(index, path)
  const m = s.measure
  const search = spec.search ? { search: true as const } : {}
  if (objects.size === 0) {
    touchOutside(m, path, kind, now)
    logMark(m, { at: now, agent, objectId: null, path, kind, stageId: stage, ...search })
    return MEASURE
  }
  for (const id of objects) {
    touch(m, id, agent, stage, kind, now)
    logMark(m, { at: now, agent, objectId: id, path, kind, stageId: stage, ...search })
    index.unmatched.delete(id)
  }
  return MEASURE
}

/**
 * [SP_SESS_02_14] A new index over paths already touched: a path «outside the map» that an object's bind matches now
 * (the map was made or changed in the session) goes to that object — its reads and changes join the object's focus,
 * its marks in the log take the object (one mark per matching object, as a call gives). Whether anything moved.
 * One pass over the paths «outside» (at most OUTSIDE_PATHS) and one over the log.
 */
export function refileOutside(m: MeasureState, index: MapIndex): boolean {
  const moved = new Map<string, ObjectId[]>()
  for (const [path, o] of Object.entries(m.outside)) {
    const ids = [...matchPath(index, path)]
    if (ids.length === 0) continue
    moved.set(path, ids)
    delete m.outside[path]
    for (const id of ids) {
      const f: ObjectFocus = (m.focus[id] ??= {
        reads: 0, changes: 0, creates: 0, named: 0, lastAt: o.lastAt, lastAgent: MAIN, lastStage: null, agents: [], stages: [],
      })
      f.reads += o.reads
      f.changes += o.changes
      index.unmatched.delete(id)
    }
  }
  if (moved.size === 0) return false
  const recent: FocusMark[] = []
  for (const mark of m.recent) {
    const ids = mark.objectId === null && mark.path !== null ? moved.get(mark.path) : undefined
    if (!ids) {
      recent.push(mark)
      continue
    }
    for (const id of ids) {
      recent.push({ ...mark, objectId: id })
      // The agents, the stages and the last mark of the object, as `touch` keeps them.
      const f = m.focus[id]!
      if (!f.agents.includes(mark.agent)) f.agents.push(mark.agent)
      if (mark.stageId !== null && !f.stages.includes(mark.stageId)) f.stages.push(mark.stageId)
      if (mark.at >= f.lastAt) {
        f.lastAt = mark.at
        f.lastAgent = mark.agent
        f.lastStage = mark.stageId
      }
    }
  }
  m.recent = recent.length > FOCUS_RECENT ? recent.slice(recent.length - FOCUS_RECENT) : recent
  return true
}

/** The edit distance of two short texts, for the close names of UNKNOWN_OBJECT. */
function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = row
  }
  return prev[b.length]!
}

/**
 * [SP_SESS_01_09] Up to three names of the maps close to what the keeper wrote. The difference of two lengths is
 * a lower bound of their distance, so a text whose length is too far off costs no distance at all (rule PERF-02).
 */
function closeNames(index: MapIndex, query: string): string[] {
  const q = query.toLowerCase()
  const most = Math.max(2, Math.ceil(q.length / 3))
  const near = (a: string) => Math.abs(a.length - q.length) <= most ? distance(q, a) : Number.POSITIVE_INFINITY
  const scored: { name: string; d: number }[] = []
  for (const { object } of index.objects.values()) {
    const name = object.name.toLowerCase()
    const d = name.includes(q) || q.includes(name) || object.id.includes(q) ? 0 : Math.min(near(name), near(object.id))
    if (d <= most) scored.push({ name: object.name, d })
  }
  return scored.sort((a, b) => a.d - b.d).slice(0, 3).map(x => x.name)
}

/**
 * [SP_SESS_02_02] `focus`: each element found by id or by name (any case) in the project map and the task map;
 * one not found is UNKNOWN_OBJECT with close names and no mark at all; the found ones get the mark `named` of
 * the agent `main` in the active stage.
 */
export function opFocus(input: OpInput, state: SessionState, now: Time, ctx: MapContext): OpOutcome {
  const raw = input.objects as string[]
  if (raw.length < 1 || raw.length > FOCUS_OBJECTS_MAX) {
    return refused('BAD_INPUT', `objects has ${raw.length} entries`, `objects: 1–${FOCUS_OBJECTS_MAX} object ids or names`)
  }
  const index = ctx.index
  if (index === null || index.objects.size === 0) {
    return refused('UNKNOWN_OBJECT', 'there is no map object yet', `declare the task's objects with op map, or write ${PROJECT_DIR}/map.json`)
  }
  const found = new Set<ObjectId>()
  for (const name of raw.map(cleanText)) {
    const ids = index.objects.has(name) ? [name] : index.byName.get(name.toLowerCase()) ?? []
    if (ids.length === 0) {
      const close = closeNames(index, name)
      return refused('UNKNOWN_OBJECT', `"${clipText(name, 60)}" is not on the map`, close.length > 0 ? `close: ${close.join(', ')}` : 'name an object of the maps by its id or name')
    }
    for (const id of ids) found.add(id)
  }
  const stage = activeStage(state.view)?.id ?? null
  for (const id of found) {
    touch(state.measure, id, MAIN, stage, 'named', now)
    logMark(state.measure, { at: now, agent: MAIN, objectId: id, path: null, kind: 'named', stageId: stage })
  }
  const names = [...found].map(id => index.objects.get(id)!.object.name)
  return { kind: 'ok', view: state.view, measure: state.measure, summary: `named ${found.size} object${found.size === 1 ? '' : 's'}: ${names.join(', ')}` }
}

// --- What the page shows --------------------------------------------------------------------------------------

/** [SP_SESS_02_14] An object's state. */
export type ObjectState = 'hot' | 'changed' | 'read' | 'named' | 'idle'

/** [SP_SESS_02_24] A node of the map's structure: an object of the maps with its place among the others. */
export type MapNode = {
  id: ObjectId
  name: string
  parent: ObjectId | null
  children: ObjectId[]
  /** The targets of its outgoing links other than `partOf`, each once, in the order of the links. */
  out: ObjectId[]
}

/** [SP_SESS_02_24] The structure of the maps: every object in the order of the index, the roots among them. */
export type MapStructure = { nodes: ReadonlyMap<ObjectId, MapNode>; roots: readonly ObjectId[] }

/** [SP_SESS_02_24] The structure of no map. */
export const NO_STRUCTURE: MapStructure = { nodes: new Map(), roots: [] }

/**
 * [SP_SESS_02_24] [SP_SESS_DEC_26] The structure the tree and the tiles draw: the parent of an object is the `to` end
 * of its first `partOf` link to another object of the maps; a link that closes a circle of parents is left out — the
 * object of the circle a walk up reaches first (walks start in the order of the index) becomes a root. One pass over
 * the links, one walk up per object that stops at an object already known to reach a root.
 */
export function mapStructure(index: MapIndex | null): MapStructure {
  if (!index || index.objects.size === 0) return NO_STRUCTURE
  const nodes = new Map<ObjectId, MapNode>()
  for (const [id, { object }] of index.objects) nodes.set(id, { id, name: object.name, parent: null, children: [], out: [] })
  const seen = new Set<string>()
  for (const l of index.links) {
    const from = nodes.get(l.from)
    if (!from || l.from === l.to || !nodes.has(l.to)) continue
    if (l.kind === 'partOf') {
      if (from.parent === null) from.parent = l.to
      continue
    }
    const key = `${l.from}\n${l.to}`
    if (seen.has(key)) continue
    seen.add(key)
    from.out.push(l.to)
  }
  const rooted = new Set<ObjectId>()
  for (const node of nodes.values()) {
    const walk = new Set<MapNode>()
    let at: MapNode | undefined = node
    while (at && !rooted.has(at.id) && !walk.has(at)) {
      walk.add(at)
      at = at.parent === null ? undefined : nodes.get(at.parent)
    }
    // The walk came back into itself: the circle is cut at the object it came back to.
    if (at && !rooted.has(at.id)) at.parent = null
    for (const seen of walk) rooted.add(seen.id)
  }
  const roots: ObjectId[] = []
  for (const node of nodes.values()) {
    if (node.parent === null) roots.push(node.id)
    else nodes.get(node.parent)!.children.push(node.id)
  }
  return { nodes, roots }
}

/** [SP_SESS_01_12] An object as the map of the page needs it (the view data adds the tone and the agents' colours, PL_SESS phase 6). */
export type ObjectEntry = {
  id: string
  rev: number
  name: string
  kind: MapObject['kind']
  about: string | null
  from: ObjectFrom | 'events'
  state: ObjectState
  reads: number
  changes: number
  agents: AgentId[]
  /** [SP_SESS_02_16] The stages whose marks touched it (the info panel, SP_SESS_02_33). */
  stages: StageId[]
  /** Links with objects not shown. */
  more: number
  /** The binds: only in working mode. */
  binding: string[]
  /** No match in the last map read; always false in presentation. */
  unmatched: boolean
}

/** [SP_SESS_01_12] The map of the page. */
export type MapView = {
  objects: ObjectEntry[]
  links: { from: string; to: string; kind: MapLink['kind']; lit: boolean }[]
  outside: { path: string; reads: number; changes: number }[]
  fromEvents: boolean
}

/** A text as words: lower case, every run of what is not a letter or a digit one space, a space at each end. */
function wordsOf(text: string): string {
  return ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `
}

/**
 * [SP_SESS_02_14] The names the keeper's plan and notes mention: an object's name as a whole word, any case, in the
 * titles and goals of the current plan's stages or in the keeper's notes. One text, one set of its words: a name
 * is looked for only when its first word is there.
 */
function mentions(s: SessionState): (name: string) => boolean {
  const parts: string[] = []
  for (const st of s.view.plan?.stages ?? []) if (!st.earlierPlan) parts.push(st.title, st.goal ?? '')
  for (const n of s.view.notes) if (n.by === 'keeper') parts.push(n.text)
  const text = wordsOf(parts.join(' \n '))
  const words = new Set(text.split(' '))
  return name => {
    const w = wordsOf(name)
    const first = w.trim().split(' ')[0] ?? ''
    return first !== '' && words.has(first) && text.includes(w)
  }
}

/**
 * [SP_SESS_02_14] An object's state from its focus: hot (`hotAt` — its newest mark in the active stage, from the
 * log; the last mark when it is there), changed, read, named, idle.
 */
export function objectState(f: ObjectFocus | undefined, inPlan: boolean, active: StageId | null, hotAt: number, now: Time): ObjectState {
  const newest = f && f.lastStage === active ? Math.max(hotAt, f.lastAt) : hotAt
  if (now - newest <= FOCUS_HOT_MS) return 'hot'
  if (f && f.changes + f.creates > 0) return 'changed'
  if (f && f.reads > 0) return 'read'
  if ((f && f.named > 0) || inPlan) return 'named'
  return 'idle'
}

/** [SP_SESS_02_14] The page shows folders «from events» only with no map object at all. */
export function fromEvents(index: MapIndex | null): boolean {
  return index === null || index.objects.size === 0
}

/** [SP_SESS_02_04] [SP_SESS_02_14] The folders «from events» (with no map): the top-level folders of the paths «outside». */
export function eventFolders(s: SessionState, index: MapIndex | null): string[] {
  return fromEvents(index) ? [...new Set(Object.keys(s.measure.outside).map(topFolder))] : []
}

/** [SP_SESS_02_14] With no map: the paths «outside» grouped by their top-level folder as objects «from events». */
function eventGroups(s: SessionState, active: StageId | null, working: boolean, now: Time): ObjectEntry[] {
  const groups = new Map<string, { reads: number; changes: number; hotAt: number; agents: Set<AgentId>; stages: Set<StageId> }>()
  const group = (dir: string) => {
    let g = groups.get(dir)
    if (!g) groups.set(dir, (g = { reads: 0, changes: 0, hotAt: Number.NEGATIVE_INFINITY, agents: new Set(), stages: new Set() }))
    return g
  }
  for (const [path, o] of Object.entries(s.measure.outside)) {
    const g = group(topFolder(path))
    g.reads += o.reads
    g.changes += o.changes
  }
  for (const mark of s.measure.recent) {
    if (mark.objectId !== null || mark.path === null) continue
    const g = groups.get(topFolder(mark.path))
    if (!g) continue
    g.agents.add(mark.agent)
    if (mark.stageId !== null) g.stages.add(mark.stageId)
    if (mark.stageId === active) g.hotAt = Math.max(g.hotAt, mark.at)
  }
  return [...groups].map(([dir, g]) => {
    const name = s.view.narration.groups[dir] ?? dir
    const state: ObjectState = now - g.hotAt <= FOCUS_HOT_MS ? 'hot' : g.changes > 0 ? 'changed' : g.reads > 0 ? 'read' : 'idle'
    return {
      id: dir, rev: objectRev({ id: dir, name, kind: 'other' }), name, kind: 'other', about: null, from: 'events', state,
      reads: working ? g.reads : 0, changes: working ? g.changes : 0, agents: [...g.agents], stages: [...g.stages], more: 0, binding: [], unmatched: false,
    }
  })
}

/**
 * [SP_SESS_02_14] [C_SESS_DEC_11] The map the page shows: the objects with marks in the session, those the keeper
 * named, the task map's objects and those the plan or the keeper's notes mention; working mode adds the objects
 * without a match, the group «outside the map» and the binds. Links only between shown objects; `more` counts the
 * links to the others; `lit` — a link with a `hot` end. With no map, the folders «from events».
 */
export function mapView(s: SessionState, index: MapIndex | null, mode: Mode, now: Time): MapView {
  const active = activeStage(s.view)?.id ?? null
  const working = mode === 'working'
  if (index === null || fromEvents(index)) return { objects: eventGroups(s, active, working, now), links: [], outside: [], fromEvents: true }
  const mentioned = mentions(s)
  // The newest mark of each object in the active stage: any mark of the stage makes it hot, not only the last one.
  const hotAt = new Map<ObjectId, number>()
  for (const mark of s.measure.recent) {
    if (mark.objectId !== null && mark.stageId === active) hotAt.set(mark.objectId, Math.max(hotAt.get(mark.objectId) ?? 0, mark.at))
  }
  const shown = new Map<ObjectId, ObjectEntry>()
  for (const [id, { object, from }] of index.objects) {
    const f = s.measure.focus[id]
    const inPlan = mentioned(object.name)
    const unmatched = working && index.unmatched.has(id)
    if (!(f !== undefined || from === 'task' || inPlan || unmatched)) continue
    shown.set(id, {
      id, rev: objectRev(object), name: object.name, kind: object.kind, about: object.about ?? null, from,
      // Presentation shows no path counters ([SP_SESS_02_14]).
      state: objectState(f, inPlan, active, hotAt.get(id) ?? Number.NEGATIVE_INFINITY, now),
      reads: working ? f?.reads ?? 0 : 0, changes: working ? (f?.changes ?? 0) + (f?.creates ?? 0) : 0,
      agents: f ? [...f.agents] : [], stages: f ? [...f.stages] : [], more: 0, binding: working ? [...(object.bind ?? [])] : [], unmatched,
    })
  }
  const links: MapView['links'] = []
  const seen = new Set<string>()
  for (const l of index.links) {
    const key = `${l.from}\n${l.to}\n${l.kind}`
    if (seen.has(key)) continue
    seen.add(key)
    const a = shown.get(l.from)
    const b = shown.get(l.to)
    if (a && b) links.push({ from: l.from, to: l.to, kind: l.kind, lit: a.state === 'hot' || b.state === 'hot' })
    else if (a) a.more += 1
    else if (b) b.more += 1
  }
  const outside = working
    ? Object.entries(s.measure.outside).sort((x, y) => y[1].lastAt - x[1].lastAt).map(([path, o]) => ({ path, reads: o.reads, changes: o.changes }))
    : []
  return { objects: [...shown.values()], links, outside, fromEvents: false }
}
