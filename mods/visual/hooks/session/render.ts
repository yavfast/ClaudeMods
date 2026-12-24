// [PL_SESS_P7] [SP_SESS_02_07] [SP_SESS_02_08] [SP_SESS_02_12] [SP_SESS_04_03] The layout in force and the
// snapshot: reading `.session-view/layout.vis` and the scripts it names (limits, «outside the root»), the
// transitions of §04_03 (the load, the working version compared at most every LAYOUT_POLL_MS, the operation
// `layout`), and `render()`: the strip with every snapshot, the page's snapshot only while its server starts or
// runs, written at most every SNAPSHOT_MIN_MS by the write mechanics of hooks/snapshotfile.ts.

import { MAX_REPORTED } from '../constants'
import { THEME } from '../draw/theme'
import { clip, type VisError } from '../errors'
import { queueWrite, writeSnapshotFile } from '../snapshotfile'
import { LAYOUT_MAX_CHARS, LAYOUT_POLL_MS, NARROW_FIT, SCRIPT_MAX_CHARS, SNAPSHOT_MIN_MS } from './constants'
import { LABELS } from './labels'
import { type ActiveLayout, checkLayout, defaultLayout, pageOptions, scriptsOf, type Unavailable } from './layout'
import { projectWarning } from './map'
import type { PageStatus, SessionIO } from './port'
import { PROJECT_DIR, readProjectFile } from './project'
import { budgetOver, drawMapTab, drawPage, errorLines, gridWidth, newestHot, remUnits, type SessionSnapshot, snapshotKey, snapshotLabels, textPlan } from './snapshot'
import type { SessionMemory } from './state'
import { type PageState, stripLine, stripMarkdown } from './strip'
import type { Mode } from './types'
import { sessionDraw } from './viewdata'

/** [SP_SESS_01_02] The session snapshot of the page, `<session folder>/page/session.json`. */
export function sessionSnapshotPath(dir: string): string {
  return `${dir}/page/session.json`
}

/** The bytes a file of `chars` characters may take in UTF-8: the read stops past them, the check counts characters. */
const utf8Bound = (chars: number): number => chars * 4

/** An error of a layout read with the section it belongs to (null: the whole layout). */
type LayoutError = { section: string | null; problem: VisError }

function problem(code: string, statement: string | null, message: string): VisError {
  return { source: 'validator', code, severity: 'error', statement, component: null, path: null, message: clip(message), hint: null }
}

/** [SP_SESS_02_08] A layout file as read and checked: its candidate for the layout in force and all its errors. */
type LayoutRead =
  | { kind: 'missing' }
  | { kind: 'read'; layout: Omit<ActiveLayout, 'rev'>; errors: LayoutError[]; structural: boolean; watch: string[] }

/**
 * [SP_SESS_02_07] [SP_SESS_02_13] Reads `layout.vis` and checks it, then reads the scripts its sections name: a file
 * outside the root, too big or unreadable is a structural error of the layout; a script missing or too big an error
 * of its section (SCRIPT_MISSING, SCRIPT_TOO_BIG), a script outside the root structural (LAYOUT_OUTSIDE).
 */
async function readLayout(io: SessionIO, root: string): Promise<LayoutRead> {
  const file = await readProjectFile(io.host, root, 'layout.vis', utf8Bound(LAYOUT_MAX_CHARS))
  if (file.kind === 'missing') return { kind: 'missing' }
  const empty = checkLayout('')
  if (file.kind === 'error') {
    const code = file.code === 'TOO_BIG' ? 'LAYOUT_TOO_BIG' : file.code === 'LAYOUT_OUTSIDE' ? 'LAYOUT_OUTSIDE' : 'LAYOUT_UNREADABLE'
    const layout = { source: 'project' as const, text: '', scripts: new Map<string, string>(), checked: empty, page: pageOptions(empty), unavailable: new Map<string, Unavailable>() }
    return { kind: 'read', layout, errors: [{ section: null, problem: problem(code, null, file.reason) }], structural: true, watch: [] }
  }
  const checked = checkLayout(file.text)
  const errors: LayoutError[] = checked.structural.map(p => ({ section: null, problem: p }))
  const unavailable = new Map<string, Unavailable>()
  for (const section of checked.sections) {
    const first = section.problems.find(p => p.severity === 'error')
    if (!first) continue
    unavailable.set(section.name, { code: first.code, message: first.message })
    for (const p of section.problems) if (p.severity === 'error') errors.push({ section: section.name, problem: p })
  }
  let structural = checked.structural.length > 0
  const scripts = new Map<string, string>()
  const refs = structural ? [] : scriptsOf(checked)
  for (const ref of refs) {
    if (scripts.has(ref.name)) continue
    const script = await readProjectFile(io.host, root, `scripts/${ref.name}.js`, utf8Bound(SCRIPT_MAX_CHARS))
    const rel = `${PROJECT_DIR}/scripts/${ref.name}.js`
    if (script.kind === 'ok' && script.text.length <= SCRIPT_MAX_CHARS) {
      scripts.set(ref.name, script.text)
      continue
    }
    if (script.kind === 'error' && script.code === 'LAYOUT_OUTSIDE') {
      structural = true
      errors.push({ section: ref.section, problem: problem('LAYOUT_OUTSIDE', null, `${rel}: ${script.reason}`) })
      continue
    }
    // One code for the answer and the section: a script missing or unreadable is SCRIPT_MISSING, a long one SCRIPT_TOO_BIG.
    const tooBig = script.kind === 'ok' || (script.kind === 'error' && script.code === 'TOO_BIG')
    const code = tooBig ? 'SCRIPT_TOO_BIG' : 'SCRIPT_MISSING'
    const why = script.kind === 'missing' ? `${rel} is not there`
      : tooBig ? `${rel} is longer than ${SCRIPT_MAX_CHARS} characters`
      : script.kind === 'error' ? script.reason : rel
    const p = problem(code, null, why)
    errors.push({ section: ref.section, problem: p })
    if (!unavailable.has(ref.section)) unavailable.set(ref.section, { code, message: p.message })
  }
  const layout = { source: 'project' as const, text: file.text, scripts, checked, page: pageOptions(checked), unavailable }
  return { kind: 'read', layout, errors, structural, watch: refs.map(r => r.name) }
}

/** True when a read layout is the one in force: the same text and the same scripts. */
function sameAsActive(active: ActiveLayout | null, read: Omit<ActiveLayout, 'rev'>): boolean {
  if (active?.source !== 'project' || active.text !== read.text || active.scripts.size !== read.scripts.size) return false
  for (const [name, text] of read.scripts) if (active.scripts.get(name) !== text) return false
  return true
}

/** [SP_SESS_02_07] The reason a layout version does not apply, for `layout.error`: its errors, at most MAX_REPORTED. */
function errorReason(errors: readonly LayoutError[]): string {
  const shown = errors.slice(0, MAX_REPORTED).map(e => `${e.section ?? 'layout'}: ${e.problem.code} — ${e.problem.message}`)
  return clip([`${errors.length} error${errors.length === 1 ? '' : 's'}`, ...shown].join('; '))
}

/** [SP_SESS_04_03] Makes a layout the one in force: the default one, or a project's next version. */
function activate(mem: SessionMemory, layout: Omit<ActiveLayout, 'rev'> | null): ActiveLayout {
  const memory = mem.layout
  const active = layout === null ? defaultLayout() : { ...layout, rev: ++memory.rev }
  memory.active = active
  memory.budgetOver.clear()
  memory.budgetDrawn = new Set()
  // [SP_SESS_02_04] The narrator speaks the page's language.
  mem.lang = active.page.lang
  return active
}

/** The files the working version compares: the layout, the project's map and the scripts of the layout last read. */
async function stampOf(io: SessionIO, root: string, scripts: readonly string[]): Promise<string> {
  const paths = ['layout.vis', 'map.json', ...scripts.map(name => `scripts/${name}.js`)]
  const times = await Promise.all(paths.map(rel => io.mtime(`${root}/${PROJECT_DIR}/${rel}`)))
  return JSON.stringify(times)
}

/**
 * [SP_SESS_04_03] The load of the module (the first render or operation): no file → the default layout; a structural
 * error → the default one with `layout.error`; otherwise the project's first version, its sections with errors
 * unavailable (a warning each with the next answer). Call it on the chain.
 */
export async function loadLayout(io: SessionIO, mem: SessionMemory): Promise<void> {
  if (mem.layout.active !== null) return
  const root = await io.root()
  if (root === undefined) {
    activate(mem, null)
    return
  }
  const read = await readLayout(io, root).catch((e: unknown) => {
    io.host.debug(`visual: session view: the layout is not read: ${e instanceof Error ? e.message : String(e)}`)
    return null
  })
  if (read === null || read.kind === 'missing') activate(mem, null)
  else if (read.structural) {
    activate(mem, null)
    mem.layout.error = errorReason(read.errors)
  } else {
    activate(mem, read.layout)
    mem.layout.error = null
  }
  mem.layout.watch = read?.kind === 'read' ? read.watch : []
  mem.layout.stamp = await stampOf(io, root, mem.layout.watch)
}

/**
 * [SP_SESS_02_07] The working version, at most every LAYOUT_POLL_MS while the page lives: when the time of a file
 * changed, the project's map is read anew, a deleted layout falls back to the default one, a changed layout without
 * errors becomes the next version (`sectionWarned` cleared), one with errors leaves the layout in force and names
 * why in `layout.error` (DEC_16). Call it on the chain.
 */
export async function pollLayout(io: SessionIO, mem: SessionMemory): Promise<void> {
  const memory = mem.layout
  const now = io.host.now()
  if (now - memory.polledAt < LAYOUT_POLL_MS) return
  memory.polledAt = now
  const root = await io.root()
  if (root === undefined) return
  const stamp = await stampOf(io, root, memory.watch)
  if (stamp === memory.stamp) return
  const before = memory.stamp === null ? null : (JSON.parse(memory.stamp) as (number | null)[])
  const after = JSON.parse(stamp) as (number | null)[]
  memory.stamp = stamp
  if (mem.dir !== null && before?.[1] !== after[1]) {
    await mem.readProject(io)
    await mem.indexMaps(io, mem.dir)
  }
  const read = await readLayout(io, root)
  if (read.kind === 'missing') {
    if (memory.active?.source === 'project') activate(mem, null)
    memory.error = null
    memory.watch = []
    mem.markDue()
    return
  }
  memory.watch = read.watch
  memory.stamp = await stampOf(io, root, memory.watch)
  if (sameAsActive(memory.active, read.layout)) {
    memory.error = null
    return
  }
  if (read.errors.length > 0) {
    memory.error = errorReason(read.errors)
    mem.markDue()
    return
  }
  activate(mem, read.layout)
  memory.error = null
  if (mem.dir !== null) {
    mem.state.view.sectionWarned = []
    mem.save(io.host, mem.dir, { view: true, measure: false }, false)
  }
  mem.markDue()
}

/** What `layout` answers: the text and whether it is a refusal. */
export type LayoutAnswer = { text: string; refused: boolean }

/**
 * [SP_SESS_02_08] The operation `layout` (call it on the chain, the session `dir` loaded): the project's map read
 * anew, `layout.vis` and its scripts read and checked; no file → the default layout with its text plan and a hint;
 * any error → LAYOUT_INVALID with the errors, the layout in force stays; the same as in force → unchanged; else every
 * section drawn for both modes with the current data (the budget), the next version in force, `sectionWarned`
 * cleared and `budgetWarned` set to the sections over their budget, which the answer names. A call cancelled before
 * the write changes nothing (CONC-02): the stamp of the files read is kept only once the version is decided, so the
 * working version still sees a file this call did not make the one in force.
 */
export async function opLayout(io: SessionIO, mem: SessionMemory, dir: string, aborted: () => boolean = () => false): Promise<LayoutAnswer> {
  await loadLayout(io, mem)
  await mem.readProject(io)
  const warnings = projectWarning(mem.project)
  const root = await io.root()
  const read = root === undefined ? null : await readLayout(io, root)
  await mem.indexMaps(io, dir)
  const memory = mem.layout
  const now = io.host.now()
  const mode = mem.state.view.mode
  const plan = (layout: ActiveLayout) => textPlan(layout, sessionDraw(mem.state, mem.maps, mode, layout.page.lang, now, THEME, mem.host, mem.limits), mode)
  const lines = (head: string, extra: readonly string[], layout: ActiveLayout) => [head, ...extra.map(w => `warning: ${w}`), plan(layout)].join('\n')
  if (read === null || read.kind === 'missing') {
    const active = memory.active?.source === 'default' ? memory.active : activate(mem, null)
    memory.error = null
    memory.watch = []
    if (root !== undefined) memory.stamp = await stampOf(io, root, [])
    mem.markDue()
    const head = 'session_view: layout ok — no project layout; the default layout is active'
    return { text: `${lines(head, warnings, active)}\nhint: read help part layout, then write ${PROJECT_DIR}/layout.vis`, refused: false }
  }
  const stamp = await stampOf(io, root!, read.watch)
  const seen = () => {
    memory.watch = read.watch
    memory.stamp = stamp
  }
  const stays = memory.active?.source === 'project' ? `project rev ${memory.active.rev}` : 'default'
  if (read.errors.length > 0) {
    seen()
    memory.error = errorReason(read.errors)
    mem.markDue()
    const n = read.errors.length
    const head = `session_view: layout refused — LAYOUT_INVALID: ${n} error${n === 1 ? '' : 's'}; the active layout stays (${stays})`
    return { text: [head, ...errorLines(read.errors)].join('\n'), refused: true }
  }
  if (sameAsActive(memory.active, read.layout)) {
    seen()
    memory.error = null
    mem.markDue()
    return { text: lines(`session_view: layout unchanged — project layout rev ${memory.active!.rev}`, warnings, memory.active!), refused: false }
  }
  // [SP_SESS_02_12] Every section drawn for both modes: the answer names each section over its budget.
  const candidate = { ...read.layout, rev: memory.rev + 1 }
  const over = new Map<string, string>()
  const counted = new Set<string>()
  for (const m of ['working', 'presentation'] as const satisfies readonly Mode[]) {
    const drawn = drawPage(candidate, sessionDraw(mem.state, mem.maps, m, candidate.page.lang, now, THEME, mem.host, mem.limits), m, gridWidth(m, mem.state.view.pageSize))
    for (const section of drawn.budget.keys()) counted.add(section)
    for (const [section, warning] of budgetOver(drawn.budget)) if (!over.has(section)) over.set(section, warning)
  }
  // [CONC-02] The last abort check: past it the view is written and the version put in force.
  if (aborted()) return { text: 'session_view: layout refused — INTERNAL: the call was cancelled before its change was written', refused: true }
  const view = { ...mem.state.view, sectionWarned: [], budgetWarned: [...over.keys()] }
  const committed = await mem.commit(io.host, dir, { view })
  if (!committed.ok) return { text: `session_view: layout refused — STORAGE: ${committed.reason}`, refused: true }
  seen()
  const active = activate(mem, read.layout)
  memory.error = null
  for (const [section, warning] of over) memory.budgetOver.set(section, warning)
  memory.budgetDrawn = counted
  mem.markDue()
  const budget = [...over.values()]
  const k = active.checked.sections.length
  return { text: lines(`session_view: layout ok — project layout rev ${active.rev}, ${k} section${k === 1 ? '' : 's'}`, [...warnings, ...budget], active), refused: false }
}

/** [SP_SESS_01_16] The page's state for the strip, from the server's status and the open connections. */
export function pageState(status: PageStatus, clients: number): PageState {
  if (status === 'starting' || status === 'running') return clients >= 1 ? 'open' : 'idle'
  return status === 'failed' ? 'failed' : 'stopped'
}

/**
 * [SP_SESS_02_12] [SP_SESS_02_15] One render (on the chain): the layout loaded on the first one and its working version
 * compared while the page lives; the strip from the view data, redrawn when it changed (the server stopped too); the
 * page's snapshot only while the current session's server starts or runs, its sections drawn for the session's mode,
 * the sections over their budget kept for the next answer, and its write queued when its body changed.
 */
export async function render(io: SessionIO, mem: SessionMemory): Promise<void> {
  const dir = mem.dir
  if (dir === null) return
  const now = io.host.now()
  mem.lastRenderAt = now
  const page = io.page()
  const live = (page.status === 'starting' || page.status === 'running') && page.dir === dir
  await loadLayout(io, mem)
  if (live) await pollLayout(io, mem)
  // [SP_VIS_02_21] The project theme, read once per snapshot (agents' colours, the drawings of the sections); the
  // strip alone draws no colour, so without a live page it is not read.
  const theme = live && io.theme ? await io.theme() : THEME
  const layout = mem.layout.active!
  const s = mem.state
  const mode = s.view.mode
  const draw = sessionDraw(s, mem.maps, mode, layout.page.lang, now, theme, mem.host, mem.limits)
  // The server of another session's folder is no page of this one.
  const status = page.dir === dir ? page.status : 'stopped'
  const strip = stripLine({ fields: layout.page.strip, data: draw.data, focus: newestHot(s, draw.data), page: pageState(status, mem.clients), lang: layout.page.lang })
  // [SP_SESS_02_15] The band's text: the page's state links to this session's running page only.
  const band = stripMarkdown(strip, live ? page.address : null)
  mem.strip = strip
  if (band !== mem.stripText) {
    mem.stripText = band
    io.redraw()
  }
  mem.snapshotDue = false
  if (!live) return
  // [SP_SESS_DEC_41] The grid of the page's size, the one the page reported last.
  const grid = gridWidth(mode, s.view.pageSize)
  const drawn = drawPage(layout, draw, mode, grid)
  mem.layout.budgetOver.clear()
  for (const [section, warning] of budgetOver(drawn.budget)) mem.layout.budgetOver.set(section, warning)
  mem.layout.budgetDrawn = new Set(drawn.budget.keys())
  const body: SessionSnapshot = {
    at: now,
    mode,
    level: s.view.level,
    lang: layout.page.lang,
    width: grid,
    remUnits: remUnits(mode),
    narrowFit: NARROW_FIT,
    accent: layout.page.accent,
    density: layout.page.density,
    labels: snapshotLabels(LABELS[layout.page.lang]),
    layout: { source: layout.source, rev: layout.rev, error: mem.layout.error },
    rows: drawn.rows,
    // [SP_SESS_02_33] The map of the page's own tab, outside the layout and its budget.
    mapTab: drawMapTab(draw, mode, grid, s.view.pageSize),
    data: draw.data,
    // [SP_SESS_01_10] [SP_SESS_01_18] The last REQUESTS_SHOWN requests (the same list as `data.requests`).
    requests: draw.data.requests,
    strip,
  }
  mem.pending = { dir, body }
  void queueWrite(mem.snap, () => writePending(io, mem), e => io.host.debug(`visual: session snapshot not saved: ${e instanceof Error ? e.message : String(e)}`))
}

/** [SP_SESS_01_10] The write of the latest snapshot body: skipped when only its moment changed. */
async function writePending(io: SessionIO, mem: SessionMemory): Promise<void> {
  const pending = mem.pending
  if (pending === null) return
  await writeSnapshotFile(mem.snap, io.host, pending.dir, sessionSnapshotPath(pending.dir), pending.body, snapshotKey(pending.body))
}

/**
 * [SP_SESS_02_12] Asks for a render: one timer at a time, at least SNAPSHOT_MIN_MS after the last render; the render
 * runs on the session's chain and clears the mark when it starts there, so a change during a render plans the next
 * one. A timer still marked SNAPSHOT_MIN_MS past its moment (its dispatch refused, the chain stuck) is planned again.
 * `io` is the port of `session.start` (plugin-hooks 121): the timer outlives the hook that marked the snapshot due.
 */
export function requestRender(io: SessionIO, mem: SessionMemory): void {
  const now = io.host.now()
  if (mem.renderArmed && now < mem.renderDueAt + SNAPSHOT_MIN_MS) return
  const delay = Math.max(0, mem.lastRenderAt + SNAPSHOT_MIN_MS - now)
  mem.renderArmed = true
  mem.renderDueAt = now + delay
  const failed = (what: string) => (e: unknown) => io.host.debug(`visual: session view ${what}: ${e instanceof Error ? e.message : String(e)}`)
  try {
    io.after(delay, () => {
      void mem.chain(async () => {
        mem.renderArmed = false
        await render(io, mem)
      }).catch(failed('not rendered'))
    })
  } catch (e) {
    mem.renderArmed = false
    failed('render not planned')(e)
  }
}
