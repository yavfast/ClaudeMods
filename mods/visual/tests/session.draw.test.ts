// [PL_SESS_P6] Drawing the sections of the session layout: the expansion of paths and templates, the folding of the
// stage band, the failure of one section, and the format, tones, signs, actions, determinism and time of a page;
// [PL_SESS_P12] the task state, the task header and the stage list of the default layout.

import { expect, test } from 'claude-code/testing'
import { MAX_EXPANDED_VALUES } from '../hooks/constants'
import { mapTiles, mapTree } from '../hooks/draw/maprows'
import { bandBlocks, stageHasMore, type BandBlock } from '../hooks/draw/session'
import { THEME } from '../hooks/draw/theme'
import type { TreeNode } from '../hooks/notation/validate'
import { VIEW_DATA, type FieldType } from '../hooks/session/catalog'
import { MAP_ROWS_MAX, MAP_TILES_IDLE_MAX, SNAPSHOT_MIN_MS, STAGE_LIST_MAX } from '../hooks/session/constants'
import { expand, formatter, renderSection, sectionWidths, type SessionDraw } from '../hooks/session/expand'
import { mapStructure, onPath, opFocus } from '../hooks/session/focus'
import { opItem, opNote, opPlan, opStage } from '../hooks/session/keeper'
import { LABELS } from '../hooks/session/labels'
import { checkLayout } from '../hooks/session/layout'
import { buildIndex, emptyMap } from '../hooks/session/map'
import { MAIN, onTurnEnd, onTurnStart } from '../hooks/session/measure'
import { opOffer } from '../hooks/session/offers'
import { takeRequest } from '../hooks/session/requests'
import { SessionMemory } from '../hooks/session/state'
import { emptyState, type HostState, type MapData, type SessionState } from '../hooks/session/types'
import { sessionDraw, type StateInput, taskState, type StageView } from '../hooks/session/viewdata'

const ROOT = '/work/proj'

/** A state with a plan of `n` stages; stages before `running` (1-based) done, `running` started. */
function planned(n: number, running: number): SessionState {
  const s = emptyState()
  const stages = Array.from({ length: n }, (_, k) => ({ id: `s${k + 1}`, title: `Stage ${k + 1}` }))
  const step = (outcome: ReturnType<typeof opPlan>): void => {
    if (outcome.kind !== 'ok') throw new Error(`keeper: ${outcome.kind}`)
    s.view = outcome.view
  }
  step(opPlan({ title: 'Task', goal: 'Draw the page', stages }, s, 1_000))
  for (let k = 1; k <= running; k++) {
    step(opStage({ stage: `s${k}`, action: 'start' }, s, 1_000 + k * 60_000))
    if (k < running) step(opStage({ stage: `s${k}`, action: 'done' }, s, 1_000 + k * 60_000 + 30_000))
  }
  return s
}

/** The bodies of a layout's sections by name. */
function bodies(source: string): Map<string, TreeNode> {
  const layout = checkLayout(source)
  expect(layout.structural).toEqual([])
  return new Map(layout.sections.map(sec => [sec.name, sec.tree!.args.body as TreeNode]))
}

/** The band as its text: `✓ ×6 · 7 · 8 · 9 · 10`. */
const bandText = (blocks: BandBlock[]): string =>
  blocks.map(b => (b.kind === 'before' ? `${b.sign} ×${b.count}` : b.kind === 'after' ? `+${b.count}` : String(b.stage.n))).join(' · ')

test('a path and a template expand by the data, the band folds past STAGE_BAND_MAX, a failed section stays alone [SP_SESS_05_05] [SP_SESS_02_07] [SP_SESS_01_14] [SP_SESS_02_12]', () => {
  const s = planned(4, 2)
  const view = sessionDraw(s, null, 'working', 'en', 400_000)
  const sections = bodies([
    'root = Page([t, head])',
    't = Section("t", Table(["n", "stage", "state"], _template($/stages, row)))',
    'row = [$n, $title, $status]',
    'head = Section("head", Text($/task/title))',
  ].join('\n'))

  // «02_07 шлях і шаблон»: a table row per stage, the statuses by the data.
  const table = expand(sections.get('t')!, view.data, view.format)
  if ('reason' in table) throw new Error(table.reason)
  expect(table.tree.args.rows).toEqual([
    ['1', 'Stage 1', 'done'], ['2', 'Stage 2', 'running'], ['3', 'Stage 3', 'planned'], ['4', 'Stage 4', 'planned'],
  ])
  const head = expand(sections.get('head')!, view.data, view.format)
  if ('reason' in head) throw new Error(head.reason)
  expect(head.tree.args.text).toBe('Task')
  const drawn = renderSection('t', sections.get('t')!, view, 600)
  expect(drawn.kind).toBe('svg')
  if (drawn.kind === 'svg') expect(drawn.svg.includes('Stage 3')).toBe(true)

  // «01_14 смуга понад межу»: the two examples of the spec.
  const band = (n: number, running: number): string => bandText(bandBlocks(sessionDraw(planned(n, running), null, 'working', 'en', 2_000_000).data.stages))
  expect(band(10, 7)).toBe('✓ ×6 · 7 · 8 · 9 · 10')
  expect(band(20, 3)).toBe('✓ ×2 · 3 · 4 · 5 · 6 · 7 · +13')
  expect(band(7, 7)).toBe('1 · 2 · 3 · 4 · 5 · 6 · 7')
  // The folded block carries the action «expand» of its section.
  const folded = renderSection('stages', bodies('root = Page([b])\nb = Section("stages", StageBand())').get('stages')!, sessionDraw(planned(10, 7), null, 'working', 'en', 2_000_000), 1200)
  if (folded.kind !== 'svg') throw new Error(folded.error)
  expect(folded.svg.includes('×6')).toBe(true)
  expect(folded.svg.includes('data-sv="{&quot;a&quot;:&quot;expand&quot;,&quot;section&quot;:&quot;stages&quot;}"')).toBe(true)

  // «02_12 збій секції»: an expansion past MAX_EXPANDED_VALUES and a drawer that throws give `error`, not the frame.
  const many = { ...view, data: { ...view.data, notes: Array.from({ length: MAX_EXPANDED_VALUES }, (_, k) => ({ ...noteOf(k) })) } }
  const big = renderSection('n', bodies('root = Page([n])\nn = Section("n", Table(["t"], _template($/notes, cell)))\ncell = [$text]').get('n')!, many, 600)
  expect(big).toEqual({ kind: 'error', error: `the section expands to more than ${MAX_EXPANDED_VALUES} values` })
  const broken = { ...view, data: { ...view.data, task: null as unknown as SessionDraw['data']['task'] } }
  const header = renderSection('task', bodies('root = Page([h])\nh = Section("task", TaskHeader())').get('task')!, broken, 600)
  expect(header.kind).toBe('error')
  // The other sections of the same data still draw.
  expect(renderSection('head', sections.get('head')!, broken, 600).kind).toBe('svg')
})

/** A note view of the data, for a long list. */
/** The paths where a value's keys differ from its catalog record (lists: their first element). */
function fieldGaps(type: FieldType, value: unknown, at: string): string[] {
  if (value === null || value === undefined) return []
  if (type.kind === 'list') return Array.isArray(value) && value.length > 0 ? fieldGaps(type.item, value[0], `${at}/0`) : []
  if (type.kind !== 'record') return []
  const keys = Object.keys(value as object).sort().join(',')
  const want = Object.keys(type.fields).sort().join(',')
  const own = keys === want ? [] : [`${at}: ${keys} vs ${want}`]
  return [...own, ...Object.entries(type.fields).flatMap(([k, f]) => fieldGaps(f.type, (value as Record<string, unknown>)[k], `${at}/${k}`))]
}

function noteOf(k: number) {
  return { id: `n${k}`, stage: null, stageTitle: null, text: `note ${k}`, original: `note ${k}`, by: 'keeper' as const, at: k, age: 0, agent: null, agentName: null }
}

test('values format by the language; stages and objects take their tones and signs; actions parse; one data gives one SVG; a full page draws within SNAPSHOT_MIN_MS', () => {
  // The format of §02_12, both languages.
  const uk = formatter(LABELS.uk)
  const en = formatter(LABELS.en)
  const duration = { kind: 'duration' } as const
  const int = { kind: 'int' } as const
  expect([uk.value(35_000, duration), uk.value(41 * 60_000, duration), uk.value(65 * 60_000, duration)]).toEqual(['35 с', '41 хв', '1 год 5 хв'])
  expect([en.value(35_000, duration), en.value(41 * 60_000, duration), en.value(65 * 60_000, duration)]).toEqual(['35 s', '41 min', '1 h 5 min'])
  expect([uk.value(9_999, int), uk.value(12_345, int), uk.value(1_234_567, int)]).toEqual(['9999', '12,3 тис.', '1,2 млн'])
  expect([en.value(12_345, int), en.value(1_234_567, int), en.value(999_960, int), uk.value(999_960, int)]).toEqual(['12.3k', '1.2M', '1M', '1 млн'])
  expect([uk.value(true, { kind: 'bool' }), en.value(false, { kind: 'bool' }), uk.value(null, int), en.value(3.14159, { kind: 'number' })]).toEqual(['так', 'no', '—', '3.14'])
  expect(/^\d\d:\d\d$/.test(uk.time(1_700_000_000_000))).toBe(true)

  // Objects of a map: a changed object is `done`, a hot one `active`, an idle one of the task map (shown) `muted`.
  const map: MapData = {
    objects: [
      { id: 'band', name: 'Band', kind: 'module', bind: ['src/band/**'] },
      { id: 'page', name: 'Page', kind: 'component', bind: ['src/page/**'] },
    ],
    links: [{ from: 'page', to: 'band', kind: 'uses' }],
  }
  const taskMap: MapData = { objects: [{ id: 'docs', name: 'Docs', kind: 'document', bind: ['docs/**'] }], links: [] }
  const index = buildIndex(ROOT, map, taskMap, { files: null, docs: new Map() })

  // Tones and signs of stages: done, running (the one focus), failed, skipped, planned.
  const s = planned(5, 3)
  const step = (outcome: ReturnType<typeof opStage>): void => {
    if (outcome.kind !== 'ok') throw new Error(`keeper: ${JSON.stringify(outcome)}`)
    s.view = outcome.view
  }
  const touch = (tool: string, path: string, at: number): void => {
    onPath(s, index, MAIN, tool, { file_path: `${ROOT}/${path}` }, true, at)
  }
  step(opStage({ stage: 's4', action: 'skip' }, s, 200_000))
  touch('Edit', 'src/band/draw.ts', 210_000)
  step(opStage({ stage: 's3', action: 'fail' }, s, 220_000))
  const tones = (list: StageView[]) => list.map(st => `${st.sign}${st.tone}`)
  expect(tones(sessionDraw(s, index, 'working', 'uk', 225_000).data.stages)).toEqual(['✓done', '✓done', '✕error', '↷muted', '○normal'])
  step(opStage({ stage: 's3', action: 'return', reason: 'again' }, s, 230_000))
  step(opNote({ text: 'drawing the band' }, s, 231_000))
  touch('Read', 'src/page/view.ts', 500_000)
  // [SP_SESS_01_17] [SP_SESS_01_18] An offer and a page request answering it, so the catalog check reaches OfferView and RequestView.
  const offered = opOffer({ question: 'Which?', options: [{ label: 'A', about: 'first' }, { label: 'B', object: 'page' }] }, s, 501_000, { project: { status: 'none', map: emptyMap(), reason: null }, index })
  if (offered.kind !== 'ok') throw new Error(`offer: ${JSON.stringify(offered)}`)
  const part = new SessionMemory()
  part.maps = index
  const asked = takeRequest(s, part, { cid: 'c1', kind: 'choice', target: { kind: 'offer', id: s.view.offers[0]!.id, rev: s.view.offers[0]!.rev }, option: 1 }, 502_000)
  const now = 520_000
  const view = sessionDraw(s, index, 'working', 'uk', now)
  expect([view.data.stages.map(st => st.open), view.data.requests.map(r => [r.label, r.state]), asked.fixed.object]).toEqual([
    [false, false, false, false, false], [['Варіант «B»', 'queued']], { name: 'Page', bind: 'src/page/**' },
  ])
  expect(tones(view.data.stages)).toEqual(['✓done', '✓done', '●active', '↷muted', '○normal'])
  expect(Object.fromEntries(view.data.map.objects.map(o => [o.id, o.tone]))).toEqual({ band: 'done', page: 'active', docs: 'muted' })
  // The catalog and the built data have the same fields at every level (the help and the path checks read the catalog).
  expect(fieldGaps(VIEW_DATA, view.data, '$')).toEqual([])

  // A returned stage: attempt 2 under the title.
  const page = bodies([
    'root = Page([band, map, rest])',
    'band = Section("band", StageBand())',
    'map = Section("map", ObjectMap(null, null, "graph"))',
    'rest = Section("rest", Column([TaskHeader(), NowLine(), AgentTree(), NoteFeed(), Timeline(), Timeline("stages"), Timeline("focus"), Metrics(), Metrics("tokens"), Metrics("tools")]))',
  ].join('\n'))
  const drawnBand = renderSection('band', page.get('band')!, view, 1200)
  if (drawnBand.kind !== 'svg') throw new Error(drawnBand.error)
  expect(drawnBand.svg.includes('спроба 2')).toBe(true)

  // Actions: every data-sv parses as JSON; the nodes and edges of the map's graph carry their marks.
  const drawnMap = renderSection('map', page.get('map')!, view, 1200)
  if (drawnMap.kind !== 'svg') throw new Error(drawnMap.error)
  const actions = [...drawnMap.svg.matchAll(/data-sv="([^"]*)"/g)].map(m => JSON.parse(m[1]!.replaceAll('&quot;', '"')))
  expect(actions.map(x => x.object).sort()).toEqual(['band', 'docs', 'page'])
  expect(actions.every(x => x.a === 'card')).toBe(true)
  expect(drawnMap.svg.includes('data-sv-edge="page band"')).toBe(true)
  expect(drawnMap.budget).toEqual([{ component: 'ObjectMap', path: drawnMap.budget[0]!.path, over: false, limits: ['9 nodes', '12 edges'], counts: ['3 nodes', '1 edge'] }])

  // [SP_SESS_02_12] The graph of a map wider than its place is scaled alone: the «now» line and the agents beside it in a Column
  // keep their type size (one `scale`, the map's; the drawing is as wide as asked). keep — the default `side` section.
  const chain: MapData = {
    objects: ['Session page 0', 'Parser 1', 'Session page 2'].map((name, k) => ({ id: `c${k}`, name, kind: 'module' as const, bind: [`src/c${k}/**`] })),
    links: [{ from: 'c0', to: 'c1', kind: 'uses' }, { from: 'c1', to: 'c2', kind: 'uses' }],
  }
  const chained = sessionDraw(planned(1, 1), buildIndex(ROOT, emptyMap(), chain, { files: null, docs: new Map() }), 'working', 'en', 100_000)
  const beside = bodies('root = Page([side, alone])\nside = Section("side", Column([NowLine(), AgentTree(), ObjectMap(null, null, "graph")]))\nalone = Section("alone", Column([NowLine(), AgentTree()]))')
  // The count of scaled groups, whether the first text stands outside them, the drawing's width.
  const scales = (name: string): (number | string | boolean)[] => {
    const drawn = renderSection(name, beside.get(name)!, chained, 477)
    if (drawn.kind !== 'svg') throw new Error(drawn.error)
    const at = drawn.svg.indexOf('scale(')
    return [drawn.svg.match(/scale\(/g)?.length ?? 0, at < 0 || drawn.svg.indexOf('<text') < at, /viewBox="0 0 ([0-9.]+) /.exec(drawn.svg)![1]!]
  }
  expect([scales('side'), scales('alone')]).toEqual([[1, true, '477'], [0, true, '477']])

  // NoteFeed's text alternative lists what its drawing shows: the newest first.
  const feed = bodies('root = Page([notes])\nnotes = Section("notes", NoteFeed(8, "all"))')
  const fed = renderSection('notes', feed.get('notes')!, view, 600)
  if (fed.kind !== 'svg') throw new Error(fed.error)
  const times = fed.alt.split('\n').map(line => line.split(' ')[1]!)
  expect([times.length > 1, [...times].sort().reverse()]).toEqual([true, times])

  // One data, one SVG.
  const rest = renderSection('rest', page.get('rest')!, view, 1200)
  expect(rest.kind).toBe('svg')
  expect(renderSection('rest', page.get('rest')!, sessionDraw(s, index, 'working', 'uk', now), 1200)).toEqual(rest)

  // Time: 40 stages and 100 objects, every section of the page.
  const heavy = planned(40, 20)
  const objectsOf = Array.from({ length: 100 }, (_, k) => ({ id: `o${k}`, name: `Object ${k}`, kind: 'module' as const, bind: [`src/m${k}/**`] }))
  const links = objectsOf.slice(1).map((o, k) => ({ from: o.id, to: `o${k}`, kind: 'uses' as const }))
  const bigIndex = buildIndex(ROOT, { objects: objectsOf, links }, { objects: [], links: [] }, { files: null, docs: new Map() })
  for (let k = 0; k < 100; k++) onPath(heavy, bigIndex, MAIN, 'Edit', { file_path: `${ROOT}/src/m${k}/a.ts` }, true, 1_300_000 + k)
  const started = Date.now()
  const heavyView = sessionDraw(heavy, bigIndex, 'working', 'uk', 1_400_000)
  const widths = sectionWidths([1, 1, 1])
  for (const [name, body] of page) {
    const out = renderSection(name, body, heavyView, widths[0]!)
    expect(out.kind).toBe('svg')
  }
  expect(Date.now() - started < SNAPSHOT_MIN_MS).toBe(true)
})

/** The unfold signs of a stage list: how many point right (a folded stage) and down (an unfolded one). */
const unfoldSigns = (svg: string): [number, number] => [svg.split('l5 3.5l-5 3.5z').length - 1, svg.split('h7l-3.5 5z').length - 1]

test('the task state; the task header with its chapter bar; the stage list with the open stage, its folding and the modes [SP_SESS_05_05] [SP_SESS_01_13] [SP_SESS_01_14]', () => {
  // «01_13 стан завдання»: waiting over working, working over the plan, a finished current plan, else idle.
  const st = (status: StageView['status'], earlierPlan = false) => ({ status, earlierPlan })
  const rule = (input: Partial<StateInput>) => taskState({ open: false, host: null, kind: 'person', stages: [], mainTurns: 0, ...input })
  expect([
    rule({ open: true, kind: 'work', stages: [st('running')] }), rule({ kind: 'work', stages: [st('done')] }),
    rule({ stages: [st('done'), st('skipped'), st('planned', true)] }), rule({ kind: 'gap', stages: [st('done'), st('planned')] }),
    rule({}),
  ].map(r => r.state)).toEqual(['waiting', 'working', 'done', 'idle', 'idle'])
  // «02_27 очікування хоста»: the host's wait and its reason, an open dialog first, busy over the measurement, the
  // main agent's finished turn with the host idle or (without its state) the person's interval, an unknown reason.
  const host = (status: HostState['status'], waitingFor: string | null = null): HostState => ({ status, waitingFor, at: 0 })
  expect([
    rule({ host: host('waiting', 'permission prompt') }), rule({ open: true, host: host('waiting', 'permission prompt') }),
    rule({ host: host('busy') }), rule({ host: host('idle'), mainTurns: 1, stages: [st('planned')] }), rule({ mainTurns: 1 }),
    rule({ host: host('waiting', 'a reason of a later host') }),
  ]).toEqual([
    { state: 'waiting', waitingFor: 'permission' }, { state: 'waiting', waitingFor: 'answer' }, { state: 'working', waitingFor: null },
    { state: 'turn', waitingFor: null }, { state: 'turn', waitingFor: null }, { state: 'waiting', waitingFor: 'input' },
  ])
  // The data and the header's mark: the band's line of the chat, «your turn» in the line «now»; «02_27 шапка й вкладка».
  const asked = emptyState()
  const turns = new SessionMemory()
  onTurnStart(asked, turns, MAIN, 't1', 1_000)
  onTurnEnd(asked, turns, MAIN, 't1', 9_000, 10_000)
  const permission = sessionDraw(asked, null, 'working', 'uk', 20_000, THEME, host('waiting', 'permission prompt'))
  expect([permission.data.task.state, permission.data.task.waitingFor, permission.data.activity.chat, permission.data.activity.waiting])
    .toEqual(['waiting', 'permission', 'Сесія чекає на вас у чаті: дозвіл', true])
  expect(permission.data.activity.line).toBe('Сесія чекає на вас у чаті: дозвіл')
  const taskBody = bodies('root = Page([t])\nt = Section("task", TaskHeader())').get('task')!
  const mark = (view: SessionDraw): string => {
    const drawn = renderSection('task', taskBody, view, 1200)
    if (drawn.kind !== 'svg') throw new Error(drawn.error)
    return drawn.svg
  }
  expect(mark(permission)).toContain('чекає на вас: дозвіл')
  expect(mark(permission)).toContain(THEME.tones.warn)
  const turn = sessionDraw(asked, null, 'working', 'uk', 20_000, THEME, host('idle'))
  expect([turn.data.task.state, turn.data.activity.chat, turn.data.activity.line]).toEqual(['turn', null, 'ваш хід'])
  expect(mark(turn)).toContain('ваш хід')
  const unknown = sessionDraw(asked, null, 'working', 'en', 20_000, THEME, null)
  expect([unknown.data.task.state, unknown.data.activity.line]).toEqual(['turn', 'your turn'])

  // A plan of five stages: the first done with a note, the second done, the third returned and running with five items
  // (three closed) and five notes besides the reason of the return, the rest planned; one note on the plan itself.
  const s = emptyState()
  const step = (outcome: ReturnType<typeof opPlan>): void => {
    if (outcome.kind !== 'ok') throw new Error(`keeper: ${JSON.stringify(outcome)}`)
    s.view = outcome.view
  }
  step(opPlan({ title: 'Task', goal: 'Draw the page', stages: [1, 2, 3, 4, 5].map(k => ({ id: `s${k}`, title: `Stage ${k}`, goal: `Goal ${k}` })) }, s, 1_000))
  step(opNote({ text: 'plan note' }, s, 2_000))
  step(opStage({ stage: 's1', action: 'start' }, s, 10_000))
  step(opNote({ text: 'result one' }, s, 20_000))
  step(opStage({ stage: 's1', action: 'done' }, s, 30_000))
  step(opStage({ stage: 's2', action: 'start' }, s, 40_000))
  step(opStage({ stage: 's2', action: 'done' }, s, 50_000))
  step(opStage({ stage: 's3', action: 'start' }, s, 60_000))
  step(opStage({ stage: 's3', action: 'fail' }, s, 70_000))
  step(opStage({ stage: 's3', action: 'return', reason: 'no test yet' }, s, 80_000))
  for (let k = 1; k <= 5; k++) step(opItem({ text: `item ${k}` }, s, 90_000 + k))
  for (let k = 1; k <= 3; k++) step(opItem({ close: `item ${k}` }, s, 91_000 + k))
  // The reason of a return is itself a note of the stage, shown once — in the line of the return, not among the notes.
  for (let k = 1; k <= 5; k++) step(opNote({ text: `note ${k}` }, s, 100_000 + k * 60_000))
  expect(s.view.notes.filter(n => n.stageId === 's3')).toHaveLength(6)
  s.view.level = 'choice'
  const view = sessionDraw(s, null, 'working', 'en', 500_000)
  expect(view.data.stages.map(x => [x.sign, x.open, x.items.length])).toEqual([['✓', false, 0], ['✓', false, 0], ['●', false, 5], ['○', false, 0], ['○', false, 0]])
  const page = bodies('root = Page([task, plan, band])\ntask = Section("task", TaskHeader())\nplan = Section("plan", StageList())\nband = Section("band", StageBand())')

  // «01_14 шапка завдання»: the place in the plan, a segment per stage, the running one filled by its closed items.
  const header = renderSection('task', page.get('task')!, view, 1200)
  if (header.kind !== 'svg') throw new Error(header.error)
  expect(header.svg.includes('stage 3 of 5')).toBe(true)
  expect(header.alt.includes('stage 3 of 5')).toBe(true)
  const segments = [...header.svg.matchAll(/<rect [^>]*rx="2"[^>]*>/g)].map(m => m[0])
  expect(segments).toHaveLength(6)
  const width = (rect: string): number => Number(/ width="([0-9.]+)"/.exec(rect)![1])
  const full = (1200 - 3 * 4) / 5
  const fill = segments.filter(r => r.includes(`fill="${THEME.tones.active}"`))
  expect(fill).toHaveLength(1)
  expect(Math.abs(width(fill[0]!) - full * 0.6) < 0.1).toBe(true)
  expect(Math.abs(width(segments[0]!) - full) < 0.1).toBe(true)
  // Presentation: the time summary in place of the cost.
  const told = sessionDraw(s, null, 'presentation', 'en', 500_000)
  const toldHeader = renderSection('task', page.get('task')!, told, 900)
  if (toldHeader.kind !== 'svg') throw new Error(toldHeader.error)
  expect([told.data.task.summary !== '', toldHeader.svg.includes(told.data.task.summary), toldHeader.svg.includes('>tokens<'), header.svg.includes('>tokens<')]).toEqual([true, true, false, true])
  // Without a running stage the place counts the finished ones.
  const idle = sessionDraw(planned(3, 0), null, 'working', 'en', 2_000)
  const idleHeader = renderSection('task', page.get('task')!, idle, 1200)
  expect(idleHeader.kind === 'svg' && idleHeader.svg.includes('done 0 of 3') && idleHeader.svg.includes('paused')).toBe(true)

  // «01_14 список етапів», «02_26 дія розгортання»: the description under the title of the first stage; under the
  // third its goal, the reason of the return, the items, the newest three notes and «2 earlier». The action `stage`
  // stands on the stages with more to show — a goal besides the description (1), a goal alone (2), earlier notes
  // (3, whose «2 earlier» has no action of its own) — and not on the planned ones, whose goal is all they have.
  const list = renderSection('plan', page.get('plan')!, view, 715)
  if (list.kind !== 'svg') throw new Error(list.error)
  const actionsOf = (svg: string) => [...svg.matchAll(/data-sv="([^"]*)"/g)].map(m => JSON.parse(m[1]!.replaceAll('&quot;', '"')))
  expect(actionsOf(list.svg)).toEqual([{ a: 'stage', stage: 's1', open: true }, { a: 'stage', stage: 's2', open: true }, { a: 'stage', stage: 's3', open: true }])
  // A sign per stage with the action, pointing right: none is unfolded.
  expect(unfoldSigns(list.svg)).toEqual([3, 0])
  // «01_14 без прийняття»: neither the list nor the band has the action, the words or the sign of an accepted stage.
  const band = renderSection('band', page.get('band')!, view, 715)
  if (band.kind !== 'svg') throw new Error(band.error)
  expect([actionsOf(band.svg), /accept|✔/.test(list.svg + band.svg + list.alt + band.alt)]).toEqual([[], false])
  for (const text of ['>result one<', '>Goal 3<', '↩ attempt 2: no test yet', '>3 of 5<', '>item 5<', '>2 earlier<', '>note 3<', '>note 5<', '>Goal 4<', '>plan note<', '>tokens<']) {
    expect([text, list.svg.includes(text)]).toEqual([text, true])
  }
  expect([list.svg.includes('>note 2<'), list.svg.includes('>no test yet<'), list.alt.includes('note 1'), list.alt.includes('○ item 4'), list.alt.includes('plan note')]).toEqual([false, false, true, true, true])
  expect(list.budget).toEqual([])
  // Presentation: no time and tokens columns, no author marks.
  const shown = renderSection('plan', page.get('plan')!, sessionDraw(s, null, 'presentation', 'en', 500_000), 900)
  if (shown.kind !== 'svg') throw new Error(shown.error)
  expect([shown.svg.includes('>tokens<'), shown.svg.includes('>agent<'), list.svg.includes('>agent<'), shown.svg.includes('>note 5<')]).toEqual([false, false, true, true])

  // No stage yet: the notice, and the notes on the plan under it — in the drawing and in its text alternative.
  const bare = emptyState()
  const noted = opNote({ text: 'a note before the plan' }, bare, 3_000)
  if (noted.kind !== 'ok') throw new Error(`keeper: ${JSON.stringify(noted)}`)
  bare.view = noted.view
  const early = renderSection('plan', page.get('plan')!, sessionDraw(bare, null, 'working', 'en', 4_000), 715)
  if (early.kind !== 'svg') throw new Error(early.error)
  expect([early.svg.includes('no stages yet'), early.svg.includes('>a note before the plan<'), early.alt.split('\n').map(line => line.split(' ').at(-1))]).toEqual([true, true, ['yet', 'plan']])

  // «01_14 список понад межу»: 20 stages, the third running — ×2, stages 3–12, +8.
  const long = sessionDraw(planned(20, 3), null, 'working', 'en', 2_000_000)
  expect(bandText(bandBlocks(long.data.stages, STAGE_LIST_MAX))).toBe('✓ ×2 · 3 · 4 · 5 · 6 · 7 · 8 · 9 · 10 · 11 · 12 · +8')
  const folded = renderSection('plan', page.get('plan')!, long, 715)
  if (folded.kind !== 'svg') throw new Error(folded.error)
  expect([folded.svg.includes('>×2<'), folded.svg.includes('>+8<'), folded.svg.includes('>Stage 12<'), folded.svg.includes('>Stage 13<')]).toEqual([true, true, true, false])
  // The header's bar keeps a segment per stage; too narrow for a label each, only the anchor stage has one.
  const longHeader = renderSection('task', page.get('task')!, long, 1200)
  if (longHeader.kind !== 'svg') throw new Error(longHeader.error)
  expect([longHeader.svg.includes('3 Stage 3'), longHeader.svg.includes('4 Stage 4')]).toEqual([true, false])

  // «01_14 шапка на вузькій ширині»: a title too long for its line beside the place keeps the whole line, and the
  // place with the percent stands first in the cost; at the full width the place stays at the right of the title.
  const textTag = (svg: string, text: string): string => {
    const at = svg.indexOf(`>${text}</text>`)
    return at < 0 ? '' : svg.slice(svg.lastIndexOf('<text', at), at)
  }
  s.view.task!.title = 'Token count for the lexer module'
  s.view.plan!.stages[0]!.title = 'Read the lexer code'
  s.view.plan!.stages[2]!.title = 'Implement the count'
  const tight = sessionDraw(s, null, 'working', 'en', 500_000)
  const headerAt = (width: number): string => {
    const drawn = renderSection('task', page.get('task')!, tight, width)
    if (drawn.kind !== 'svg') throw new Error(drawn.error)
    return drawn.svg
  }
  const placeAt = (svg: string) => [svg.includes('>Token count for the lexer module<'), textTag(svg, 'stage 3 of 5').includes('text-anchor="end"'), textTag(svg, 'stage 3 of 5').includes(' x="0"')]
  expect([placeAt(headerAt(438)), placeAt(headerAt(1200))]).toEqual([[true, false, true], [true, true, false]])

  // «02_12 рядок списку на вузькій ширині»: the title keeps its words and the description stands under it at every
  // width; the marks of the running stage that do not fit beside its title are left out; the time and tokens columns
  // stay. At the plan's own width the rows have all of them.
  const listAt = (width: number): string => {
    const drawn = renderSection('plan', page.get('plan')!, tight, width)
    if (drawn.kind !== 'svg') throw new Error(drawn.error)
    return drawn.svg
  }
  const rowAt = (svg: string) => [svg.includes('>Read the lexer code<'), svg.includes('>result one<'), svg.includes('>tokens<'), svg.includes('>Implement the count<'), svg.includes('>3 of 5<')]
  expect([rowAt(listAt(438)), rowAt(listAt(715))]).toEqual([[true, true, true, true, false], [true, true, true, true, true]])
  // Marks go only for a whole title: at the plan's width the long title takes the row whole without them; where it
  // is cut either way it keeps «attempt n» and the items count — a running stage, and the same stage done.
  const longTitle = 'Implement the count of tokens for every statement of the lexer module'
  s.view.plan!.stages[2]!.title = longTitle
  const marksAt = (width: number) => {
    const drawn = renderSection('plan', page.get('plan')!, sessionDraw(s, null, 'working', 'en', 700_000), width)
    if (drawn.kind !== 'svg') throw new Error(drawn.error)
    const svg = drawn.svg
    return [svg.includes(`>${longTitle}<`), svg.includes('>attempt 2<'), svg.includes('>3 of 5<'), svg.includes('>note 5<')]
  }
  const runningRows = [715, 552, 438].map(width => marksAt(width).slice(0, 3))
  step(opStage({ stage: 's3', action: 'done' }, s, 600_000))
  // Done: the last note is the stage's description under the title, at every width.
  expect([runningRows, [715, 552, 438].map(marksAt)]).toEqual([
    [[true, false, false], [false, true, true], [false, true, true]],
    [[true, false, false, true], [false, true, true, true], [false, true, true, true]],
  ])
})

test('a stage of the list shows its description under the title and unfolds to the whole of it [SP_SESS_05_05] [SP_SESS_02_26]', () => {
  const s = emptyState()
  const step = (outcome: ReturnType<typeof opPlan>): void => {
    if (outcome.kind !== 'ok') throw new Error(`keeper: ${JSON.stringify(outcome)}`)
    s.view = outcome.view
  }
  // Three stages: a done one with a goal, two items and five notes — the last one long, ending with a word of its
  // own; a planned one with a goal; a planned one with nothing but its title.
  const long = `${'the count of tokens goes through every statement of the lexer module and '.repeat(3)}ends with TAILWORD`
  step(opPlan({ title: 'Task', stages: [{ id: 'd1', title: 'Count the tokens of the lexer', goal: 'Goal one' }, { id: 'p2', title: 'Planned', goal: 'Goal two' }, { id: 'p3', title: 'Bare' }] }, s, 1_000))
  step(opStage({ stage: 'd1', action: 'start' }, s, 10_000))
  step(opItem({ text: 'item one' }, s, 11_000))
  step(opItem({ text: 'item two' }, s, 12_000))
  step(opItem({ close: 'item one' }, s, 13_000))
  for (let k = 1; k <= 4; k++) step(opNote({ text: `note ${k}` }, s, 20_000 + k * 60_000))
  step(opNote({ text: long }, s, 400_000))
  step(opStage({ stage: 'd1', action: 'done' }, s, 500_000))
  const plan = bodies('root = Page([plan])\nplan = Section("plan", StageList())').get('plan')!
  const drawn = (mode: 'working' | 'presentation' = 'working') => {
    const out = renderSection('plan', plan, sessionDraw(s, null, mode, 'en', 600_000), 715)
    if (out.kind !== 'svg') throw new Error(out.error)
    return out
  }
  const actionsOf = (svg: string) => [...svg.matchAll(/data-sv="([^"]*)"/g)].map(m => JSON.parse(m[1]!.replaceAll('&quot;', '"')))
  const texts = (svg: string) => [...svg.matchAll(/>([^<>]+)</g)].map(m => m[1]!)

  // «02_26 опис під назвою»: the title whole; the description is the last note in two lines, the second cut with «…»;
  // the goal of the planned stage under its title; the bare stage is its title row alone, with no action.
  const folded = drawn()
  const described = texts(folded.svg).filter(line => line.startsWith('the count of tokens') || line.endsWith('…'))
  expect([folded.svg.includes('>Count the tokens of the lexer<'), described.length, described[1]!.endsWith('…'), folded.svg.includes('TAILWORD')]).toEqual([true, 2, true, false])
  expect([folded.svg.includes('>Goal two<'), folded.svg.includes('>Goal one<'), folded.svg.includes('>note 1<'), folded.svg.includes('>item two<')]).toEqual([true, false, false, false])
  expect([actionsOf(folded.svg), unfoldSigns(folded.svg)]).toEqual([[{ a: 'stage', stage: 'd1', open: true }], [1, 0]])
  expect(stageHasMore(sessionDraw(s, null, 'working', 'en', 600_000).data.stages[1]!, false)).toBe(false)

  // «02_26 розгорнутий етап»: the goal, both items, every note in full with its time; no «earlier» line; the action
  // folds the stage back. The text alternative names the same in both states.
  s.view.openStages = ['d1']
  const open = drawn()
  expect(sessionDraw(s, null, 'working', 'en', 600_000).data.stages.map(st => st.open)).toEqual([true, false, false])
  for (const text of ['>Goal one<', '>item one<', '>item two<', '>note 1<', '>note 4<', 'TAILWORD', '>Goal two<']) {
    expect([text, open.svg.includes(text)]).toEqual([text, true])
  }
  expect([open.svg.includes('earlier'), open.svg.includes('…'), actionsOf(open.svg), unfoldSigns(open.svg), open.alt === folded.alt]).toEqual([false, false, [{ a: 'stage', stage: 'd1', open: false }], [0, 1], true])
  // The unfolded stage is the same in the presentation mode: unfolding is a view action of both modes.
  expect([drawn('presentation').svg.includes('TAILWORD'), actionsOf(drawn('presentation').svg), unfoldSigns(drawn('presentation').svg)]).toEqual([true, [{ a: 'stage', stage: 'd1', open: false }], [0, 1]])
  // An id of no stage in the list opens nothing.
  s.view.openStages = ['d1', 'gone']
  expect(sessionDraw(s, null, 'working', 'en', 600_000).data.stages.map(st => st.open)).toEqual([true, false, false])

  // «02_26 дія розгортання», the reason's note: a failed stage whose only note is its reason, retold by the narrator.
  // The row shows the reason and the unfolded block would show the same line without that note: no sign, no action.
  const failed = emptyState()
  for (const op of [
    () => opPlan({ title: 'Task', stages: [{ id: 'f1', title: 'Failing' }] }, failed, 1_000),
    () => opStage({ stage: 'f1', action: 'start' }, failed, 2_000),
    () => opStage({ stage: 'f1', action: 'fail', note: 'the build is broken' }, failed, 3_000),
  ]) {
    const outcome = op()
    if (outcome.kind !== 'ok') throw new Error(`keeper: ${JSON.stringify(outcome)}`)
    failed.view = outcome.view
  }
  failed.view.notes[0]!.retold = 'The build broke'
  const told = renderSection('plan', plan, sessionDraw(failed, null, 'presentation', 'en', 4_000), 715)
  if (told.kind !== 'svg') throw new Error(told.error)
  expect([failed.view.notes.length, told.svg.includes('>the build is broken<'), actionsOf(told.svg), unfoldSigns(told.svg)]).toEqual([1, true, [], [0, 0]])
})

/** A project map: the group Core with Lexer (uses Parser), Parser and `idle` untouched children; the untouched group UI; Readme. */
function projectMap(idle: readonly string[]): MapData {
  const kids = ['Lexer', 'Parser', ...idle]
  const id = (name: string): string => name.toLowerCase().replaceAll(' ', '-')
  return {
    objects: [
      { id: 'core', name: 'Core', kind: 'module' },
      ...kids.map(name => ({ id: id(name), name, kind: 'component' as const, bind: [`src/core/${id(name)}/**`] })),
      { id: 'ui', name: 'UI', kind: 'module' },
      { id: 'sheet', name: 'Sheet', kind: 'component', bind: ['src/ui/sheet/**'] },
      { id: 'pane', name: 'Pane', kind: 'component', bind: ['src/ui/pane/**'] },
      { id: 'readme', name: 'Readme', kind: 'document', bind: ['README.md'] },
    ],
    links: [
      ...kids.map(name => ({ from: id(name), to: 'core', kind: 'partOf' as const })),
      { from: 'sheet', to: 'ui', kind: 'partOf' }, { from: 'pane', to: 'ui', kind: 'partOf' },
      { from: 'lexer', to: 'parser', kind: 'uses' },
    ],
  }
}

/** A session over `map`: Parser changed long ago, Lexer in work; the state, the index and the moment of the drawing. */
function mapped(map: MapData): { s: SessionState; index: ReturnType<typeof buildIndex>; now: number } {
  const s = planned(1, 1)
  const index = buildIndex(ROOT, map, emptyMap(), { files: null, docs: new Map() })
  onPath(s, index, MAIN, 'Edit', { file_path: `${ROOT}/src/core/parser/a.ts` }, true, 100_000)
  onPath(s, index, MAIN, 'Edit', { file_path: `${ROOT}/src/core/lexer/a.ts` }, true, 690_000)
  return { s, index, now: 700_000 }
}

/** The actions of a drawing, as the page reads them. */
const actionsOf = (svg: string): { a: string; object?: string; view?: string }[] =>
  [...svg.matchAll(/data-sv="([^"]*)"/g)].map(m => JSON.parse(m[1]!.replaceAll('&quot;', '"')))

test('the project map: the structure by partOf, the tree with its folded rows, the tiles, the view and its switch, the folders of a session without a map [SP_SESS_05_05] [SP_SESS_02_24]', () => {
  const l = LABELS.en.map
  const auto = bodies('root = Page([m])\nm = Section("m", ObjectMap())').get('m')!
  const draw = (body: TreeNode, v: SessionDraw, width = 600) => {
    const out = renderSection('m', body, v, width)
    if (out.kind !== 'svg') throw new Error(out.error)
    return out
  }

  // «02_24 структура карти»: the parent by the first partOf; a circle (entered from W, an object outside it) cut at the object
  // the walk comes back to; a link outside the maps and a link to itself left out.
  // keep — the rule every view of the map stands on.
  const tangled: MapData = {
    objects: ['a', 'b', 'c', 'w', 'x', 'y', 'z'].map(id => ({ id, name: id.toUpperCase(), kind: 'module' as const })),
    links: [
      { from: 'a', to: 'b', kind: 'partOf' }, { from: 'a', to: 'c', kind: 'partOf' }, { from: 'b', to: 'c', kind: 'partOf' },
      { from: 'w', to: 'x', kind: 'partOf' }, { from: 'x', to: 'y', kind: 'partOf' }, { from: 'y', to: 'x', kind: 'partOf' },
      { from: 'z', to: 'ghost', kind: 'uses' }, { from: 'z', to: 'ghost', kind: 'partOf' }, { from: 'z', to: 'z', kind: 'partOf' }, { from: 'z', to: 'a', kind: 'uses' }, { from: 'z', to: 'a', kind: 'refines' },
    ],
  }
  const structure = mapStructure(buildIndex(ROOT, tangled, emptyMap(), { files: null, docs: new Map() }))
  expect([structure.roots, [...structure.nodes.values()].map(n => [n.id, n.parent, n.children, n.out])]).toEqual([
    ['c', 'x', 'z'],
    [['a', 'b', [], []], ['b', 'c', ['a'], []], ['c', null, ['b'], []], ['w', 'x', [], []], ['x', null, ['w', 'y'], []], ['y', 'x', [], []], ['z', null, [], ['a']]],
  ])
  expect(mapStructure(null).roots).toEqual([])

  // «02_24 дерево»: an open group, its session objects with the links of the one in work, «2 more», a closed group, «1 more» of the root.
  // keep — the grammar of the view.
  const small = mapped(projectMap(['AST', 'Tokens']))
  const working = sessionDraw(small.s, small.index, 'working', 'en', small.now)
  const tree = draw(auto, working)
  expect(tree.alt.split('\n')).toEqual([
    `${l.title}: 9 objects · 2 touched`,
    '- Core',
    '  - Lexer — in work · 0 reads · 1 changes',
    '    → Parser',
    '  - Parser — changed · 0 reads · 1 changes',
    '  2 more: AST, Tokens',
    '+ UI (2 objects)',
    '1 more: Readme',
  ])
  // Only the objects of the session are page targets; the switch offers the three views; the counters have their captions.
  const nodesOf = (svg: string): string[] => [...svg.matchAll(/data-sv-node="([^"]*)"/g)].map(m => m[1]!)
  expect([nodesOf(tree.svg), actionsOf(tree.svg).map(x => (x.a === 'card' ? x.object : `${x.a}:${x.view}`))]).toEqual([
    ['lexer', 'parser'], ['mapview:tree', 'mapview:tiles', 'mapview:graph', 'lexer', 'parser'],
  ])
  const captions = (svg: string): boolean[] => [svg.includes(`>${l.reads}<`), svg.includes(`>${l.changes}<`)]
  expect([captions(tree.svg), captions(draw(auto, working, 360).svg), tree.budget]).toEqual([[true, true], [false, false], []])
  // Presentation: the same rows without the counters, the captions and the switch.
  const shown = sessionDraw(small.s, small.index, 'presentation', 'en', small.now)
  const quiet = draw(auto, shown)
  expect([quiet.alt.split('\n').slice(2, 5), captions(quiet.svg), actionsOf(quiet.svg).map(x => x.a)]).toEqual([
    ['  - Lexer — in work', '    → Parser', '  - Parser — changed'], [false, false], ['card', 'card'],
  ])

  // «02_24 згортання дерева»: past MAP_ROWS_MAX the read and the named objects join «N more», the changed one and the one in
  // work stay rows; a quiet root object with children and no object of the session below it folds to a closed row.
  // keep — the bound of the map's height.
  const pack: MapData = {
    objects: [
      { id: 'pack', name: 'Pack', kind: 'module' },
      ...Array.from({ length: 40 }, (_, k) => ({ id: `m${k}`, name: `M${k}`, kind: 'component' as const, bind: [`src/m${k}/**`] })),
      { id: 'side', name: 'Side', kind: 'module', bind: ['side/README.md'] },
      { id: 's0', name: 'S0', kind: 'component' }, { id: 's1', name: 'S1', kind: 'component' },
    ],
    links: [
      ...Array.from({ length: 40 }, (_, k) => ({ from: `m${k}`, to: 'pack', kind: 'partOf' as const })),
      { from: 's0', to: 'side', kind: 'partOf' }, { from: 's1', to: 'side', kind: 'partOf' },
    ],
  }
  const packed = planned(1, 1)
  const packIndex = buildIndex(ROOT, pack, emptyMap(), { files: null, docs: new Map() })
  // m0 changed, m1 in work (a fresh mark), m2..m34 and Side read, m39 named by the keeper, m35..m38 untouched.
  for (let k = 0; k < 35; k++) onPath(packed, packIndex, MAIN, k === 0 ? 'Edit' : 'Read', { file_path: `${ROOT}/src/m${k}/a.ts` }, true, k === 1 ? 690_000 : 100_000 + k)
  onPath(packed, packIndex, MAIN, 'Read', { file_path: `${ROOT}/side/README.md` }, true, 100_100)
  expect(opFocus({ objects: ['m39'] }, packed, 100_200, { project: { status: 'ok', map: pack, reason: null }, index: packIndex }).kind).toBe('ok')
  const packView = sessionDraw(packed, packIndex, 'working', 'en', 700_000)
  expect(['m0', 'm1', 'm2', 'm39', 'side'].map(id => packView.data.map.objects.find(o => o.id === id)?.state)).toEqual(['changed', 'hot', 'read', 'named', 'read'])
  const rowsOf = (max: number): (string | number)[] => mapTree(packView.mapStructure, packView.data.map.objects, max).map(r => (r.kind === 'object' ? r.id : r.kind === 'more' ? r.names.length : r.kind))
  // 39 rows unfolded: the group, 36 objects of the session under it, one row for the 4 untouched, Side with its closed sign.
  const folded = ['pack', 'm0', 'm1', 38, 'closed']
  expect([rowsOf(39).length, rowsOf(39).slice(-2), rowsOf(38), rowsOf(MAP_ROWS_MAX)]).toEqual([39, [4, 'side'], folded, folded])
  expect([mapTree(packView.mapStructure, packView.data.map.objects, 39).at(-1), mapTree(packView.mapStructure, packView.data.map.objects).at(-1)]).toEqual([
    { kind: 'object', depth: 0, id: 'side', name: 'Side', view: packView.data.map.objects.find(o => o.id === 'side'), group: 'closed' },
    { kind: 'closed', depth: 0, id: 'side', name: 'Side', count: 2 },
  ])
  // The tiles of the same session: a root group that is an object of the session has its caption and tiles though no
  // object of the session is below it.
  const packTiles = mapTiles(packView.mapStructure, packView.data.map.objects)
  expect([packTiles.groups.map(g => [g.id, g.view?.state ?? null, g.tiles.length, g.more]), packTiles.closed, packTiles.rest]).toEqual([
    [['pack', null, 40, 0], ['side', 'read', 2, 0]], [], null,
  ])

  // «02_24 плитки»: the caption of the open group, the session's tiles first, «N more» past MAP_TILES_IDLE_MAX, the closed group a row.
  // keep — the grammar of the view.
  const idle = Array.from({ length: MAP_TILES_IDLE_MAX + 2 }, (_, k) => `Unit ${k}`)
  const big = mapped(projectMap(idle))
  big.s.view.mapView = 'tiles'
  const bigView = sessionDraw(big.s, big.index, 'working', 'en', big.now)
  const tiled = draw(auto, bigView)
  expect(tiled.alt.split('\n')).toEqual([
    `${l.title}: ${idle.length + 7} objects · 2 touched`,
    '- Core',
    '  - Lexer — in work · 0 reads · 1 changes',
    '  - Parser — changed · 0 reads · 1 changes',
    ...idle.slice(0, MAP_TILES_IDLE_MAX).map(name => `  - ${name}`),
    `  - ${LABELS.en.more(2)}`,
    '+ UI (2 objects)',
    '- Readme',
  ])
  expect([nodesOf(tiled.svg), captions(tiled.svg), tiled.svg.includes('→ Parser'), tiled.budget]).toEqual([['lexer', 'parser'], [false, false], false, []])
  const groups = mapTiles(bigView.mapStructure, bigView.data.map.objects)
  expect([groups.groups.map(g => [g.id, g.tiles.length, g.more]), groups.closed, groups.rest?.tiles.map(m => m.id)]).toEqual([
    [['core', 2 + MAP_TILES_IDLE_MAX, 2]], [{ id: 'ui', name: 'UI', count: 2 }], ['readme'],
  ])

  // «02_24 подання й перемикач»: `auto` follows the person's choice in both modes, a fixed view does not and has no switch;
  // only a graph fixed by the layout has a budget. keep — the choice of the view.
  const fixed = bodies('root = Page([m])\nm = Section("m", ObjectMap(null, null, "graph"))').get('m')!
  const kindOf = (svg: string): string => (svg.includes('data-sv-edge=') ? 'graph' : svg.includes('→ Parser') ? 'tree' : 'tiles')
  const chosen = (view: 'tree' | 'tiles' | 'graph' | undefined, mode: 'working' | 'presentation', body: TreeNode) => {
    small.s.view.mapView = view
    const out = draw(body, sessionDraw(small.s, small.index, mode, 'en', small.now))
    return [kindOf(out.svg), actionsOf(out.svg).filter(x => x.a === 'mapview').length, out.budget.length]
  }
  expect([
    chosen(undefined, 'working', auto), chosen('tree', 'working', auto), chosen('tiles', 'working', auto), chosen('graph', 'working', auto),
    chosen('tiles', 'presentation', auto), chosen('tiles', 'working', fixed), chosen('tree', 'presentation', fixed),
  ]).toEqual([['tree', 3, 0], ['tree', 3, 0], ['tiles', 3, 0], ['graph', 3, 0], ['tiles', 0, 0], ['graph', 0, 1], ['graph', 0, 1]])

  // «02_24 без карти»: the folders of the touched paths as rows under the same title; no «from events» mark.
  const bare = planned(1, 1)
  const none = buildIndex(ROOT, emptyMap(), emptyMap(), { files: null, docs: new Map() })
  onPath(bare, none, MAIN, 'Edit', { file_path: `${ROOT}/src/a.ts` }, true, 100_000)
  onPath(bare, none, MAIN, 'Read', { file_path: `${ROOT}/docs/b.md` }, true, 100_001)
  const folders = ['en', 'uk'].map(lang => draw(auto, sessionDraw(bare, none, 'working', lang as 'en' | 'uk', 700_000)))
  expect(folders[0]!.alt.split('\n')).toEqual([`${l.title}: ${l.noMap}`, '- src — changed · 0 reads · 1 changes', '- docs — read · 1 reads · 0 changes'])
  expect([nodesOf(folders[0]!.svg).length, folders[0]!.svg.includes('from events'), folders[1]!.svg.includes('з подій'), folders[1]!.svg.includes(LABELS.uk.map.title)]).toEqual([2, false, false, true])
  // Nothing touched and no map: the notice under the title.
  const empty = draw(auto, sessionDraw(planned(1, 1), none, 'working', 'en', 700_000))
  expect(empty.alt.split('\n')).toEqual([`${l.title}: ${l.noMap}`, LABELS.en.empty.objects])
})
