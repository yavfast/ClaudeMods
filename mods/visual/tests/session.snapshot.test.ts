// [PL_SESS_P7] [SP_SESS_02_07] [SP_SESS_02_08] [SP_SESS_02_12] [SP_SESS_02_15] [SP_SESS_04_03] The layout in force
// and the session snapshot: the operation `layout` (an error refused, no file, the default layout), a broken file
// after a valid one and on the load, a component no longer in the vocabulary, the budget of a growing map warned
// once per crossing, the strip with and without the page server, and the snapshot's write rhythm.
//
// Keep: complex — the transitions of §04_03 (load vs change, the working version, a cancelled call), the warnings once
// per crossing and the render timer with the write queue are logic a reader cannot check by eye.

import { expect, test } from 'claude-code/testing'
import { HELP_MAX_CHARS, MAP_INFO_REM, MAP_STACK_REM, PAGE_WIDTH, PRESENTATION_WIDTH, SNAPSHOT_MIN_MS } from '../hooks/session/constants'
import { HELP_PARTS, helpText } from '../hooks/session/help'
import { checkLayout, DEFAULT_LAYOUT, pageOptions, type ActiveLayout } from '../hooks/session/layout'
import { LAYOUT_VOCAB } from '../hooks/notation/vocab'
import { MAIN, onTurnStart } from '../hooks/session/measure'
import type { PageStatus, SessionIO } from '../hooks/session/port'
import { render, requestRender, sessionSnapshotPath } from '../hooks/session/render'
import { drawMapTab, drawPage, gridWidth, ladderWidths, pendingWarnings } from '../hooks/session/snapshot'
import { sessionEventOf, setPageSize } from '../hooks/session/events'
import { SessionMemory } from '../hooks/session/state'
import { STRIP_FIELDS } from '../hooks/session/strip'
import { emptyState } from '../hooks/session/types'
import { sessionDraw } from '../hooks/session/viewdata'
import { runOp } from '../hooks/session/tool'
import { openFolder, type RunOptions } from '../hooks/store'
import { bare, DIR, FakeHost, HOME, ROOT } from './fakehost'

const LAYOUT = `${ROOT}/.session-view/layout.vis`
const SNAP = sessionSnapshotPath(DIR)

/** A host with `realpath` echoing the project's paths (failing for the paths in `failing`), folders in its listings and a file time per path. */
class SnapHost extends FakeHost {
  readonly times = new Map<string, number>()
  readonly failing = new Set<string>()
  override async write(path: string, text: string): Promise<void> {
    this.times.set(path, this.clock)
    return super.write(path, text)
  }
  override async list(dir: string): Promise<string[]> {
    const prefix = `${dir}/`
    return [...new Set([...this.files.keys()].filter(p => p.startsWith(prefix)).map(p => p.slice(prefix.length).split('/')[0]!))]
  }
  override async run(argv: readonly string[], options?: RunOptions) {
    if (argv[0] === 'realpath') return this.failing.has(argv[4]!) ? { exitCode: 1, stdout: '', stderr: 'denied' } : { exitCode: 0, stdout: `${argv[3]}\n${argv[4]}\n`, stderr: '' }
    return super.run(argv, options)
  }
}

function setup(status: PageStatus = 'running') {
  const host = new SnapHost()
  const mem = new SessionMemory()
  const prepared = new Set<string>()
  const page = { status, clients: 0, redraws: 0, dir: DIR as string | null }
  const timers: { at: number; fn: () => void }[] = []
  const io: SessionIO = {
    host, folder: () => openFolder(host, HOME, host.session, prepared), agents: async () => [], clients: () => mem.clients,
    root: async () => ROOT, exists: async path => host.files.has(path),
    mtime: async path => (host.files.has(path) ? host.times.get(path) ?? 1 : null),
    page: () => ({ status: page.status, dir: page.dir, address: page.status === 'running' ? 'http://127.0.0.1:4000/?t=x' : null }),
    redraw: () => {
      page.redraws += 1
    },
    after: (ms, fn) => {
      timers.push({ at: host.clock + ms, fn })
    },
  }
  // The operations' warnings are read here; the caller's state line has its own tests (session.keeper).
  const call = async (input: Record<string, unknown>) => bare(await runOp(io, mem, input))
  /** One render on the chain, and the snapshot's write landed. */
  const draw = async () => {
    await mem.chain(() => render(io, mem))
    await mem.snap.flight
  }
  /** Moves the clock, firing the timers due by then. */
  const advance = async (ms: number) => {
    host.clock += ms
    for (;;) {
      timers.sort((a, b) => a.at - b.at)
      const due = timers[0]
      if (!due || due.at > host.clock) break
      timers.shift()
      due.fn()
    }
    await mem.chain(async () => undefined)
    await mem.snap.flight
  }
  /** Writes `layout.vis` (its time moves, so the working version sees it after LAYOUT_POLL_MS). */
  const writeLayout = async (text: string) => {
    host.clock += 5_000
    await host.write(LAYOUT, text)
  }
  const snapshot = () => JSON.parse(host.files.get(SNAP) ?? 'null') as Record<string, any> | null
  return { host, mem, io, page, timers, call, draw, advance, writeLayout, snapshot }
}

const STAGES = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(id => ({ id, title: `Stage ${id.toUpperCase()}` }))

test('layout: an error refused with the layout kept, no file gives the default one, a broken file after a valid one and on the load, a removed component [SP_SESS_05_05] [SP_SESS_02_07] [SP_SESS_02_08] [SP_SESS_04_03] [SP_SESS_05_02]', async () => {
  const t = setup()
  await t.call({ op: 'plan', title: 'Task', stages: STAGES.slice(0, 3) })
  const keeper = { ...t.mem.state.view.keeper }

  // No file: the default layout, its text plan and the hint.
  let out = await t.call({ op: 'layout' })
  expect(out.refused).toBe(false)
  expect(out.text.split('\n')[0]).toBe('session_view: layout ok — no project layout; the default layout is active')
  expect(out.text).toContain('layout: default · lang en · mode working')
  expect(out.text).toContain('3 | plan [both] StageList — 3 stages, collapsed: no · side [working] Column(NowLine, AgentTree — 0 agents)')
  expect(out.text).toContain('4 | ask [working] RequestBox')
  expect(out.text).toContain('strip: stage · progress · agents · focus')
  expect(out.text.split('\n').at(-1)).toBe('hint: read help part layout, then write .session-view/layout.vis')

  // A section error (L8): refused, nothing changed.
  await t.writeLayout('root = Page([task, m])\ntask = Section("task", TaskHeader())\nm = Section("m", Metric("T", $/metrics/tokenz))')
  out = await t.call({ op: 'layout' })
  expect(out.refused).toBe(true)
  expect(out.text.split('\n')[0]).toBe('session_view: layout refused — LAYOUT_INVALID: 1 error; the active layout stays (default)')
  expect(out.text).toContain('m/value: UNKNOWN_PATH — unknown path $/metrics/tokenz')
  expect(t.mem.layout.active?.source).toBe('default')

  // Valid: rev 1, its text plan; the same file again is unchanged.
  await t.writeLayout('root = Page([task, stages], "uk")\ntask = Section("task", TaskHeader())\nstages = Section("stages", StageBand())')
  out = await t.call({ op: 'layout' })
  expect(out.text.split('\n')[0]).toBe('session_view: layout ok — project layout rev 1, 2 sections')
  expect(out.text).toContain('layout: project .session-view/layout.vis rev 1 · lang uk · mode working')
  expect(t.mem.lang).toBe('uk')
  out = await t.call({ op: 'layout' })
  expect(out.text.split('\n')[0]).toBe('session_view: layout unchanged — project layout rev 1')

  // [CONC-02] A call cancelled before its write changes nothing; the working version then puts the file in force.
  await t.writeLayout('root = Page([task, stages, now], "uk")\ntask = Section("task", TaskHeader())\nstages = Section("stages", StageBand())\nnow = Section("now", NowLine())')
  out = await runOp(t.io, t.mem, { op: 'layout' }, () => true)
  expect(out.text).toBe('session_view: layout refused — INTERNAL: the call was cancelled before its change was written')
  expect(t.mem.layout.active?.rev).toBe(1)
  await t.draw()
  expect(t.mem.layout.active?.rev).toBe(2)

  // [SP_SESS_02_07] A broken file after the valid one (DEC_16): the working version keeps rev 2 and names the error.
  await t.writeLayout('root = Page([task]\ntask = Section("task", TaskHeader())')
  await t.draw()
  expect(t.mem.layout.active?.rev).toBe(2)
  expect(t.snapshot()?.layout.source).toBe('project')
  expect(t.snapshot()?.layout.error).toMatch(/^1 error; layout: /)
  // A fixed file becomes rev 3 with the next comparison.
  await t.writeLayout('root = Page([task])\ntask = Section("task", TaskHeader())')
  await t.draw()
  expect(t.snapshot()?.layout).toEqual({ source: 'project', rev: 3, error: null })

  // [SP_SESS_05_02] A layout file that cannot be read keeps the layout in force and names why; neither it nor the
  // layout's operations touch the keeper's account or the measurement.
  const measure = (m: SessionMemory) => JSON.stringify({ ...m.state.measure, savedAt: 0 })
  const measured = measure(t.mem)
  t.host.failing.add(LAYOUT)
  await t.writeLayout('root = Page([task, stages])\ntask = Section("task", TaskHeader())\nstages = Section("stages", StageBand())')
  await t.draw()
  expect(t.mem.layout.active?.rev).toBe(3)
  expect(t.snapshot()?.layout.error).toBe('1 error; layout: LAYOUT_UNREADABLE — .session-view/layout.vis: realpath exited 1: denied')
  out = await t.call({ op: 'layout' })
  expect(out.text.split('\n')[1]).toBe('layout: LAYOUT_UNREADABLE — .session-view/layout.vis: realpath exited 1: denied')
  expect(measure(t.mem)).toBe(measured)
  expect(t.mem.state.view.keeper.calls).toBe(keeper.calls)
  expect(t.mem.state.view.keeper.lastCallAt).toBe(keeper.lastCallAt)
  // The same on the load: the default layout with the reason, the keeper and the measurement as they were.
  const unread = setup()
  unread.host.failing.add(LAYOUT)
  await unread.writeLayout('root = Page([task])\ntask = Section("task", TaskHeader())')
  await unread.call({ op: 'note', text: 'n' })
  const before = { keeper: { ...unread.mem.state.view.keeper }, measure: measure(unread.mem) }
  await unread.draw()
  expect(unread.snapshot()?.layout).toEqual({ source: 'default', rev: 0, error: '1 error; layout: LAYOUT_UNREADABLE — .session-view/layout.vis: realpath exited 1: denied' })
  expect({ keeper: unread.mem.state.view.keeper, measure: measure(unread.mem) }).toEqual(before)

  // On the load: a syntax error → the default layout with `layout.error`.
  const load = setup()
  await load.writeLayout('root = Page([task]\ntask = Section("task", TaskHeader())')
  await load.call({ op: 'note', text: 'n' })
  await load.draw()
  expect(load.snapshot()?.layout.source).toBe('default')
  expect(load.snapshot()?.layout.error).toMatch(/^1 error; layout: /)

  // [SP_SESS_03_02] On the load, a component the vocabulary no longer has: the section is unavailable in working,
  // hidden in presentation, warned once.
  const old = setup()
  await old.writeLayout('root = Page([task, gone])\ntask = Section("task", TaskHeader())\ngone = Section("gone", Gauge(1))')
  await old.call({ op: 'note', text: 'first' })
  await old.draw()
  const rows = old.snapshot()?.rows as { sections: { name: string; kind: string; error: string | null }[] }[]
  expect(rows.map(r => r.sections.map(s => `${s.name}:${s.kind}`))).toEqual([['task:svg'], ['gone:error']])
  expect(rows[1]!.sections[0]!.error).toMatch(/^unavailable: unknown-component/)
  out = await old.call({ op: 'note', text: 'second' })
  expect(out.text.split('\n').slice(1)).toEqual(['warning: gone: unavailable — unknown-component'])
  out = await old.call({ op: 'note', text: 'third' })
  expect(out.text.split('\n')).toHaveLength(1)
  old.mem.state.view.mode = 'presentation'
  await old.draw()
  expect((old.snapshot()?.rows as unknown[]).length).toBe(1)

  // [SP_SESS_02_13] On the load, a script missing and one unreadable: each section unavailable with its reason, the
  // answer naming SCRIPT_MISSING for both.
  const scripts = setup()
  const locked = `${ROOT}/.session-view/scripts/locked.js`
  await scripts.host.write(locked, 'el.textContent = "x"')
  scripts.host.unreadable.add(locked)
  await scripts.writeLayout('root = Page([task, s, u])\ntask = Section("task", TaskHeader())\ns = Section("s", Script("gone"))\nu = Section("u", Script("locked"))')
  await scripts.call({ op: 'note', text: 'first' })
  await scripts.draw()
  const errors = (scripts.snapshot()?.rows as { sections: { name: string; error: string | null }[] }[]).flatMap(r => r.sections).filter(s => s.error !== null)
  expect(errors.map(s => s.name)).toEqual(['s', 'u'])
  expect(errors[0]!.error).toBe('unavailable: SCRIPT_MISSING — .session-view/scripts/gone.js is not there')
  expect(errors[1]!.error).toMatch(/^unavailable: SCRIPT_MISSING — \.session-view\/scripts\/locked\.js: cannot be read: EACCES/)
  out = await scripts.call({ op: 'note', text: 'second' })
  expect(out.text.split('\n').slice(1)).toEqual(['warning: s: unavailable — SCRIPT_MISSING', 'warning: u: unavailable — SCRIPT_MISSING'])
})

test('the budget of a growing map warns once per crossing; the strip of a running stage and of a stopped server [SP_SESS_05_05] [SP_SESS_02_12] [SP_SESS_02_15] [SP_SESS_01_16]', async () => {
  const t = setup()
  // [SP_SESS_02_24] Only a map fixed to its graph has a budget.
  await t.writeLayout('root = Page([map])\nmap = Section("map", ObjectMap(null, null, "graph"))')
  await t.call({ op: 'layout' })
  const objects = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `o${i + 1}`, name: `Object ${i + 1}`, kind: 'module' }))

  await t.call({ op: 'map', objects: objects(9) })
  await t.draw()
  let out = await t.call({ op: 'note', text: 'within' })
  expect(out.text.split('\n')).toHaveLength(1)
  await t.call({ op: 'map', objects: objects(11) })
  await t.draw()
  out = await t.call({ op: 'note', text: 'over' })
  expect(out.text.split('\n').slice(1)).toEqual([
    'warning: map: over-budget — 9 nodes and 12 edges read well; this ObjectMap has 11 nodes and 0 edges; split it into an overview and a detail section; add an ObjectMap(null, "stage", "graph") section for the current stage, or leave the map\'s view auto',
  ])
  out = await t.call({ op: 'note', text: 'still over' })
  expect(out.text.split('\n')).toHaveLength(1)
  // Back within the budget, then over again: warned again.
  await t.call({ op: 'map', remove: ['o9', 'o10', 'o11'] })
  await t.draw()
  await t.call({ op: 'note', text: 'back' })
  expect(t.mem.state.view.budgetWarned).toEqual([])
  await t.call({ op: 'map', objects: objects(11) })
  await t.draw()
  out = await t.call({ op: 'note', text: 'over again' })
  expect(out.text).toContain('warning: map: over-budget')
  // [SP_SESS_05_05] «02_33 карта вкладки»: beside the layout's graph section the tab's map is drawn too, with the
  // card actions on the session's objects, and counts no budget (only the section is in the drawing's budget).
  const tab = t.snapshot()?.mapTab as { svg: string; width: number; error: string | null }
  expect([tab.width, tab.error, tab.svg.includes('data-sv-node="o1"'), tab.svg.includes('{&quot;a&quot;:&quot;card&quot;,&quot;object&quot;:&quot;o1&quot;}')]).toEqual([672, null, true, true])
  expect([...t.mem.layout.budgetDrawn]).toEqual(['map'])
  // A section the last drawing did not count (another mode's, none drawn since the load) keeps its mark.
  const view = { ...t.mem.state.view, budgetWarned: ['map'] }
  expect(pendingWarnings(view, null, new Map(), new Set())).toEqual([])
  expect(view.budgetWarned).toEqual(['map'])
  pendingWarnings(view, null, new Map(), new Set(['map']))
  expect(view.budgetWarned).toEqual([])

  // [SP_SESS_02_15] The strip: a plan of 7, two done, the third running, no tab connected.
  const s = setup()
  await s.writeLayout('root = Page([task], "uk")\ntask = Section("task", TaskHeader())')
  await s.call({ op: 'layout' })
  await s.call({ op: 'plan', title: 'Task', stages: STAGES })
  await s.call({ op: 'stage', stage: 'a', action: 'start' })
  await s.call({ op: 'stage', stage: 'a', action: 'done', then: 'b' })
  await s.call({ op: 'stage', stage: 'b', action: 'done', then: 'c' })
  await s.mem.react(s.io, (st, m) => onTurnStart(st, m, MAIN, 't1', s.host.clock))
  await s.draw()
  expect(s.mem.strip).toBe('Етап 3/7 · 29 % · агенти: 1 · сторінка ○')
  expect(s.snapshot()?.strip).toBe(s.mem.strip)
  expect(s.mem.stripText).toBe('Етап 3/7 · 29 % · агенти: 1 · [сторінка ○](http://127.0.0.1:4000/?t=x)')
  const redraws = s.page.redraws
  // The server of another session's folder: no page of this one, no link.
  s.page.dir = '/elsewhere'
  await s.draw()
  expect(s.mem.stripText).toBe('Етап 3/7 · 29 % · агенти: 1 · сторінка: /visual page')

  // The server stopped: the strip follows a keeper's note, no snapshot is written.
  const stopped = setup('stopped')
  await stopped.call({ op: 'note', text: 'a note' })
  await stopped.draw()
  expect(stopped.mem.strip).toBe('page: /visual page')
  expect(stopped.host.files.has(SNAP)).toBe(false)
  await stopped.call({ op: 'plan', title: 'Task', stages: STAGES.slice(0, 2) })
  await stopped.call({ op: 'stage', stage: 'a', action: 'start' })
  await stopped.draw()
  expect(stopped.mem.strip).toBe('Stage 1/2 · 0% · page: /visual page')
  expect(stopped.host.files.has(SNAP)).toBe(false)
  expect(redraws).toBeGreaterThan(0)
})

test('the snapshot is written only when it changed and at most every SNAPSHOT_MIN_MS; the help parts and their limits; the default layout checks clean', async () => {
  const t = setup()
  await t.call({ op: 'note', text: 'one' })
  await t.draw()
  const first = t.snapshot()
  expect(first?.seq).toBe(1)
  expect(first?.layout).toEqual({ source: 'default', rev: 0, error: null })
  // [SP_SESS_05_05] «02_11 типовий макет за режимом»: the working mode on the grid of PAGE_WIDTH.
  type Rows = { sections: { name: string; kind: string; controls: string[]; alt: string; svg: string | null; narrows: { width: number; svg: string }[]; weight: number; column: number; height: number | null }[] }[]
  const names = (rows: Rows) => rows.map(r => r.sections.map(s => s.name))
  // [C_SESS_DEC_33] No map section: the page shows the map on its own tab (`mapTab`).
  expect([names(first?.rows as Rows), first?.width, first?.remUnits]).toEqual([[['task'], ['attention'], ['plan', 'side'], ['ask']], PAGE_WIDTH, 13])
  // [SP_SESS_DEC_40] The agents' block: the second column of the plan's row, with no height of its own (the addition
  // of 2026-12-09).
  expect((first?.rows as Rows)[2]!.sections.map(s => [s.name, s.column, s.weight, s.height])).toEqual([['plan', 0, 3, null], ['side', 1, 2, null]])
  const controls = (first?.rows as Rows).flatMap(r => r.sections).filter(s => s.kind === 'control').map(s => [s.name, s.controls])
  expect(controls).toEqual([['attention', ['offers']], ['ask', ['requests']]])
  // [SP_SESS_05_05] «01_10 вузькі малюнки»: a section carries a drawing per step of the narrow ladder it takes — a
  // middle step no wider than NARROW_FIT of the width before it, the narrowest whenever it is narrower: the header the
  // first and the last step, the plan the last two, the side column the last.
  // [SP_SESS_02_41] Then the phone's width, PHONE_REM of the mode, for every section.
  const unitsOf = (svg: string) => /viewBox="0 0 (\d+)/.exec(svg)?.[1]
  const ladder = (rows: Rows) => rows.flatMap(r => r.sections).filter(s => s.kind === 'svg').map(s => [s.name, unitsOf(s.svg!), s.narrows.map(n => [n.width, unitsOf(n.svg)])])
  expect([first?.narrowFit, ladder(first?.rows as Rows)]).toEqual([0.8, [['task', '1200', [[660, '660'], [438, '438'], [312, '312']]], ['plan', '715', [[552, '552'], [438, '438'], [312, '312']]], ['side', '477', [[438, '438'], [312, '312']]]]])
  // [SP_SESS_05_05] «02_33 карта вкладки»: the main panel takes the grid less the info panel and a gap, with the
  // sections' ladder; the view switch in the working mode.
  type Tab = { svg: string | null; width: number; narrows: { width: number; svg: string }[]; info: number; stack: number; error: string | null }
  const tabOf = (tab: Tab) => [tab.width, unitsOf(tab.svg!), tab.narrows.map(n => [n.width, unitsOf(n.svg)]), tab.info, tab.stack, tab.error]
  expect(tabOf(first?.mapTab as Tab)).toEqual([672, '672', [[438, '438'], [312, '312']], MAP_INFO_REM, MAP_STACK_REM, null])
  expect((first?.mapTab as Tab).svg!.includes('mapview')).toBe(true)

  // Nothing changed: not written again (the data's durations follow the clock, so a later moment is a new snapshot).
  await t.draw()
  expect(t.snapshot()?.seq).toBe(1)

  // markDue wakes one render at most every SNAPSHOT_MIN_MS after the last one.
  t.mem.wake = () => requestRender(t.io, t.mem)
  t.host.clock += SNAPSHOT_MIN_MS
  await t.call({ op: 'note', text: 'two' })
  await t.advance(0)
  expect(t.snapshot()?.seq).toBe(2)
  await t.call({ op: 'note', text: 'three' })
  await t.call({ op: 'note', text: 'four' })
  await t.advance(SNAPSHOT_MIN_MS - 1)
  expect(t.snapshot()?.seq).toBe(2)
  expect(t.timers).toHaveLength(1)
  await t.advance(1)
  expect(t.snapshot()?.seq).toBe(3)
  expect((t.snapshot()?.data.notes as { text: string }[]).map(n => n.text)).toEqual(['one', 'two', 'three', 'four'])
  // The plan section's text alternative: the notice of no stages, then every note (here on the plan itself) in the order of time.
  const plan = (t.snapshot()?.rows as Rows).flatMap(r => r.sections).find(s => s.name === 'plan')!
  expect(plan.alt.split('\n').map(line => line.split(' ').at(-1))).toEqual(['yet', 'one', 'two', 'three', 'four'])
  // Presentation: the task, the attention bar and the plan on the narrower grid.
  t.mem.state.view.mode = 'presentation'
  t.host.clock += SNAPSHOT_MIN_MS
  await t.draw()
  expect([names(t.snapshot()?.rows as Rows), t.snapshot()?.width, t.snapshot()?.remUnits]).toEqual([[['task'], ['attention'], ['plan']], PRESENTATION_WIDTH, 9.75])
  // [SP_SESS_02_41] The phone's step in units of the mode; none for a ladder that is narrower already.
  const last = (rows: Rows) => rows.flatMap(r => r.sections).filter(s => s.kind === 'svg').map(s => s.narrows.at(-1)!.width)
  expect([last(t.snapshot()?.rows as Rows), ladderWidths(480, 800, 'working')]).toEqual([[234, 234], [368, 292]])
  // The plan takes the whole row there.
  const wide = (t.snapshot()?.rows as { sections: { name: string; svg: string | null }[] }[]).flatMap(r => r.sections).find(s => s.name === 'plan')!
  expect(wide.svg?.includes(`viewBox="0 0 ${PRESENTATION_WIDTH} `)).toBe(true)
  // The ladder follows the grid of the mode.
  expect(ladder(t.snapshot()?.rows as Rows)).toEqual([['task', '900', [[495, '495'], [329, '329'], [234, '234']]], ['plan', '900', [[495, '495'], [329, '329'], [234, '234']]]])
  // The map tab on the grid of the mode, its info panel at the mode's scale; no view switch in the presentation.
  expect(tabOf(t.snapshot()?.mapTab as Tab)).toEqual([502, '502', [[329, '329'], [234, '234']], MAP_INFO_REM, MAP_STACK_REM, null])
  expect((t.snapshot()?.mapTab as Tab).svg!.includes('mapview')).toBe(false)
  t.mem.state.view.mode = 'working'

  // The help: each part within HELP_MAX_CHARS; `all` cut with its line; an unknown part; no keeper account.
  for (const part of HELP_PARTS) expect(helpText(part).length).toBeLessThanOrEqual(HELP_MAX_CHARS)
  const all = helpText('all')
  expect(all.length).toBeLessThanOrEqual(HELP_MAX_CHARS)
  if (HELP_PARTS.map(p => helpText(p).length + p.length + 5).reduce((a, b) => a + b, 0) > HELP_MAX_CHARS) expect(all.endsWith('… (cut; ask a part)')).toBe(true)
  const calls = t.mem.state.view.keeper.calls
  const help = await t.call({ op: 'help', part: 'layout' })
  expect(help.text).toContain(DEFAULT_LAYOUT)
  expect((await t.call({ op: 'help', part: 'nope' })).text).toBe('session_view: help refused — BAD_PART: part "nope" is unknown\nhint: part: one of overview, components, sources, layout, actions, scripts, limits, all')
  expect(t.mem.state.view.keeper.calls).toBe(calls)

  // The default layout is word for word valid.
  const checked = checkLayout(DEFAULT_LAYOUT)
  expect([checked.structural, checked.warnings, checked.sections.flatMap(s => s.problems)]).toEqual([[], [], []])
  // The strip's fields are the vocabulary's enum of `Page.strip` (the notation keeps its own copy: it imports nothing from session/).
  const strip = LAYOUT_VOCAB.byName.get('Page')!.args.find(a => a.name === 'strip')!.type
  expect(strip.kind === 'list' && strip.item.kind === 'enum' ? strip.item.values : null).toEqual([...STRIP_FIELDS])
})

// Keep: the formula of the grid from the page's size and the event's bounds (SP_SESS_05_05 «02_12 сітка за розміром сторінки»).
test('the grid follows the page\'s size: REM_UNITS units in 1 rem, by GRID_STEP within GRID_MIN–GRID_MAX; the event and its bounds [SP_SESS_05_05] [SP_SESS_02_12] [SP_SESS_02_18] [SP_SESS_DEC_41]', async () => {
  expect(sessionEventOf({ type: 'sess.width', id: 'session', width: 1224, rem: 16.004 })).toEqual({ kind: 'width', size: { width: 1224, rem: 16 } })
  for (const bad of [{ width: 0, rem: 16 }, { width: 1224, rem: 200 }, { width: 1224, rem: 16, extra: 1 }, { width: 12.5, rem: 16 }, { width: 1224 }]) {
    expect(sessionEventOf({ type: 'sess.width', ...bad })).toEqual({ skip: 'sess.width with a wrong field' })
  }
  const grids = (width: number, rem: number) => [gridWidth('working', { width, rem }), gridWidth('presentation', { width, rem })]
  expect([grids(1224, 16), grids(3000, 16), grids(600, 16), grids(1224, 20), grids(20_000, 4)]).toEqual([[1000, 750], [2440, 1830], [800, 600], [800, 600], [3200, 2400]])
  // The event's change: the pair once, the same pair again changes nothing; the snapshot is drawn on the new grid.
  const t = setup()
  await t.call({ op: 'note', text: 'one' })
  await t.draw()
  expect(t.snapshot()?.width).toBe(PAGE_WIDTH)
  expect(setPageSize({ width: 1224, rem: 16 })(t.mem.state)).toEqual({ view: true, measure: false })
  expect(setPageSize({ width: 1224, rem: 16 })(t.mem.state)).toEqual({ view: false, measure: false })
  t.host.clock += SNAPSHOT_MIN_MS
  await t.draw()
  const units = (t.snapshot()?.rows as { sections: { name: string; svg: string | null }[] }[]).flatMap(r => r.sections)
    .filter(s => s.svg !== null).map(s => [s.name, /viewBox="0 0 (\d+)/.exec(s.svg!)?.[1]])
  expect([t.snapshot()?.width, units]).toEqual([1000, [['task', '1000'], ['plan', '595'], ['side', '397']]])
  // [SP_SESS_05_05] «02_33 карта вкладки»: the map tab follows the grid of the page's size; a page narrower than
  // MAP_STACK_REM stacks the panels, and the map takes the whole grid.
  const tabWidth = () => [t.snapshot()?.width, (t.snapshot()?.mapTab as { width: number }).width]
  expect(tabWidth()).toEqual([1000, 472])
  setPageSize({ width: 3000, rem: 16 })(t.mem.state)
  t.host.clock += SNAPSHOT_MIN_MS
  await t.draw()
  expect(tabWidth()).toEqual([2440, 1912])
  setPageSize({ width: 1100, rem: 16 })(t.mem.state)
  t.host.clock += SNAPSHOT_MIN_MS
  await t.draw()
  expect(tabWidth()).toEqual([880, 880])
})

// Keep: the failure branch of the tab's map (SP_SESS_05_05 «02_33 збій карти вкладки»): the tab's error, never the page's.
test('a map tab whose drawing fails: no svg, no narrow drawings, the reason; the sections are drawn [SP_SESS_05_05] [SP_SESS_02_33]', () => {
  const draw = sessionDraw(emptyState(), null, 'working', 'en', 1_000)
  const broken = { ...draw, data: { ...draw.data, map: null as unknown as typeof draw.data.map } }
  const tab = drawMapTab(broken, 'working', PAGE_WIDTH)
  expect([tab.svg, tab.narrows, tab.width, tab.info, tab.alt]).toEqual([null, [], 672, MAP_INFO_REM, ''])
  expect(tab.error).toMatch(/^the map failed: (?!the section failed)\S/)
  const checked = checkLayout(DEFAULT_LAYOUT)
  const layout: ActiveLayout = { source: 'default', rev: 0, text: DEFAULT_LAYOUT, scripts: new Map(), checked, page: pageOptions(checked), unavailable: new Map() }
  const sections = drawPage(layout, broken, 'working').rows.flatMap(r => r.sections)
  expect(sections.filter(s => s.error !== null).map(s => s.name)).toEqual([])
})

test('a column of sections: one column of the row at the largest weight of its shown sections, the height carried [SP_SESS_05_05] [SP_SESS_01_11] [SP_SESS_02_12] [SP_SESS_DEC_40]', () => {
  // Keep: the width rule of a column (SP_SESS_02_12) — the default layout's column has equal weights and does not show it.
  const text = [
    'root = Page([Row([a, Column([b, c])])])',
    'a = Section("a", Text("a"), null, "both", 3)',
    'b = Section("b", Text("b"), null, "working", 2, 360)',
    'c = Section("c", Text("c"))',
  ].join('\n')
  const checked = checkLayout(text)
  expect(checked.structural).toEqual([])
  const layout: ActiveLayout = { source: 'project', rev: 1, text, scripts: new Map(), checked, page: pageOptions(checked), unavailable: new Map() }
  const units = (svg: string | null) => Number(/viewBox="0 0 (\d+)/.exec(svg ?? '')?.[1])
  const row = (mode: 'working' | 'presentation') => drawPage(layout, sessionDraw(emptyState(), null, mode, 'en', 1_000), mode).rows[0]!.sections
    .map(s => [s.name, s.column, s.weight, s.height, units(s.svg)])
  expect(row('working')).toEqual([['a', 0, 3, null, 715], ['b', 1, 2, 360, 477], ['c', 1, 2, null, 477]])
  // Presentation hides b: the column takes c's own weight.
  expect(row('presentation')).toEqual([['a', 0, 3, null, 669], ['c', 1, 1, null, 223]])
})
