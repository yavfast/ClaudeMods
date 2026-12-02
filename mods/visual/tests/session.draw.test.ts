// [PL_SESS_P6] Drawing the sections of the session layout: the expansion of paths and templates, the folding of the
// stage band, the failure of one section, and the format, tones, signs, actions, determinism and time of a page;
// [PL_SESS_P12] the task state, the task header and the stage list of the default layout.

import { expect, test } from 'claude-code/testing'
import { MAX_EXPANDED_VALUES } from '../hooks/constants'
import { bandBlocks, type BandBlock } from '../hooks/draw/session'
import { THEME } from '../hooks/draw/theme'
import type { TreeNode } from '../hooks/notation/validate'
import { VIEW_DATA, type FieldType } from '../hooks/session/catalog'
import { SNAPSHOT_MIN_MS, STAGE_LIST_MAX } from '../hooks/session/constants'
import { expand, formatter, renderSection, sectionWidths, type SessionDraw } from '../hooks/session/expand'
import { onPath } from '../hooks/session/focus'
import { opItem, opNote, opPlan, opStage } from '../hooks/session/keeper'
import { LABELS } from '../hooks/session/labels'
import { checkLayout } from '../hooks/session/layout'
import { buildIndex, emptyMap } from '../hooks/session/map'
import { MAIN } from '../hooks/session/measure'
import { opOffer } from '../hooks/session/offers'
import { takeRequest } from '../hooks/session/requests'
import { SessionMemory } from '../hooks/session/state'
import { emptyState, type MapData, type SessionState } from '../hooks/session/types'
import { sessionDraw, taskState, type StageView } from '../hooks/session/viewdata'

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
  return { id: `n${k}`, stage: null, stageTitle: null, text: `note ${k}`, original: `note ${k}`, by: 'keeper' as const, at: k, age: 0 }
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
  expect([view.data.stages.map(st => st.acceptable), view.data.requests.map(r => [r.label, r.state]), asked.fixed.object]).toEqual([
    [true, true, false, false, false], [['Варіант «B»', 'queued']], { name: 'Page', bind: 'src/page/**' },
  ])
  expect(tones(view.data.stages)).toEqual(['✓done', '✓done', '●active', '↷muted', '○normal'])
  expect(Object.fromEntries(view.data.map.objects.map(o => [o.id, o.tone]))).toEqual({ band: 'done', page: 'active', docs: 'muted' })
  // The catalog and the built data have the same fields at every level (the help and the path checks read the catalog).
  expect(fieldGaps(VIEW_DATA, view.data, '$')).toEqual([])

  // A returned stage: attempt 2 under the title.
  const page = bodies([
    'root = Page([band, map, rest])',
    'band = Section("band", StageBand())',
    'map = Section("map", ObjectMap())',
    'rest = Section("rest", Column([TaskHeader(), NowLine(), AgentTree(), NoteFeed(), Timeline(), Timeline("stages"), Timeline("focus"), Metrics(), Metrics("tokens"), Metrics("tools")]))',
  ].join('\n'))
  const drawnBand = renderSection('band', page.get('band')!, view, 1200)
  if (drawnBand.kind !== 'svg') throw new Error(drawnBand.error)
  expect(drawnBand.svg.includes('спроба 2')).toBe(true)

  // Actions: every data-sv parses as JSON; map nodes and edges carry their marks.
  const drawnMap = renderSection('map', page.get('map')!, view, 1200)
  if (drawnMap.kind !== 'svg') throw new Error(drawnMap.error)
  const actions = [...drawnMap.svg.matchAll(/data-sv="([^"]*)"/g)].map(m => JSON.parse(m[1]!.replaceAll('&quot;', '"')))
  expect(actions.map(x => x.object).sort()).toEqual(['band', 'docs', 'page'])
  expect(actions.every(x => x.a === 'card')).toBe(true)
  expect(drawnMap.svg.includes('data-sv-edge="page band"')).toBe(true)
  expect(drawnMap.budget).toEqual([{ component: 'ObjectMap', path: drawnMap.budget[0]!.path, over: false, limits: ['9 nodes', '12 edges'], counts: ['3 nodes', '1 edge'] }])

  // [SP_SESS_02_12] A map wider than its place is scaled alone: the «now» line and the agents beside it in a Column
  // keep their type size (one `scale`, the map's; the drawing is as wide as asked). keep — the default `side` section.
  const chain: MapData = {
    objects: ['Session page 0', 'Parser 1', 'Session page 2'].map((name, k) => ({ id: `c${k}`, name, kind: 'module' as const, bind: [`src/c${k}/**`] })),
    links: [{ from: 'c0', to: 'c1', kind: 'uses' }, { from: 'c1', to: 'c2', kind: 'uses' }],
  }
  const chained = sessionDraw(planned(1, 1), buildIndex(ROOT, emptyMap(), chain, { files: null, docs: new Map() }), 'working', 'en', 100_000)
  const beside = bodies('root = Page([side, alone])\nside = Section("side", Column([NowLine(), AgentTree(), ObjectMap()]))\nalone = Section("alone", Column([NowLine(), AgentTree()]))')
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

test('the task state; the task header with its chapter bar; the stage list with the open stage, its folding and the modes [SP_SESS_05_05] [SP_SESS_01_13] [SP_SESS_01_14]', () => {
  // «01_13 стан завдання»: waiting over working, working over the plan, a finished current plan, else idle.
  const st = (status: StageView['status'], earlierPlan = false) => ({ status, earlierPlan })
  expect([
    taskState(true, 'work', [st('running')]), taskState(false, 'work', [st('done')]),
    taskState(false, 'person', [st('done'), st('skipped'), st('planned', true)]), taskState(false, 'gap', [st('done'), st('planned')]),
    taskState(false, 'person', []),
  ]).toEqual(['waiting', 'working', 'done', 'idle', 'idle'])

  // A plan of five stages: the first accepted, the second done, the third returned and running with five items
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
  const first = s.view.plan!.stages[0]!
  takeRequest(s, new SessionMemory(), { cid: 'c1', kind: 'accept', target: { kind: 'stage', id: 's1', rev: first.rev } }, 400_000)
  const view = sessionDraw(s, null, 'working', 'en', 500_000)
  expect(view.data.stages.map(x => [x.sign, x.acceptable, x.items.length])).toEqual([['✔', false, 0], ['✓', true, 0], ['●', false, 5], ['○', false, 0], ['○', false, 0]])
  const page = bodies('root = Page([task, plan])\ntask = Section("task", TaskHeader())\nplan = Section("plan", StageList())')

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

  // «01_14 список етапів»: «accept» on the second stage, the word on the first; under the third its goal, the reason
  // of the return, the items, the newest three notes and «2 earlier» with the action `expand`.
  const list = renderSection('plan', page.get('plan')!, view, 715)
  if (list.kind !== 'svg') throw new Error(list.error)
  const actions = [...list.svg.matchAll(/data-sv="([^"]*)"/g)].map(m => JSON.parse(m[1]!.replaceAll('&quot;', '"')))
  expect(actions).toEqual([{ a: 'accept', stage: 's2', rev: s.view.plan!.stages[1]!.rev }, { a: 'expand', section: 'plan' }])
  for (const text of ['>accepted<', '>result one<', '>Goal 3<', '↩ attempt 2: no test yet', '>3 of 5<', '>item 5<', '>2 earlier<', '>note 3<', '>note 5<', '>Goal 4<', '>plan note<', '>tokens<']) {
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

  // «02_12 рядок списку на вузькій ширині»: the title keeps its words — a result left with a stub is not shown, nor
  // are the marks of the running stage that do not fit beside its title; the time and tokens columns stay. At the
  // plan's own width the rows have all of them.
  const listAt = (width: number): string => {
    const drawn = renderSection('plan', page.get('plan')!, tight, width)
    if (drawn.kind !== 'svg') throw new Error(drawn.error)
    return drawn.svg
  }
  const rowAt = (svg: string) => [svg.includes('>Read the lexer code<'), svg.includes('>result one<'), svg.includes('>tokens<'), svg.includes('>Implement the count<'), svg.includes('>3 of 5<')]
  expect([rowAt(listAt(438)), rowAt(listAt(715))]).toEqual([[true, false, true, true, false], [true, true, true, true, true]])
  // Marks go only for a whole title: a title cut either way keeps «attempt n» and the items count — a running stage
  // with a long title, and the same stage done, whose result caps the title.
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
  // Done: the last note is the row's result, shown at the plan's width and left out where under RESULT_MIN is left.
  expect([runningRows, [715, 552, 438].map(marksAt)]).toEqual([
    [[false, true, true], [false, true, true], [false, true, true]],
    [[false, true, true, true], [false, true, true, false], [false, true, true, false]],
  ])
})
