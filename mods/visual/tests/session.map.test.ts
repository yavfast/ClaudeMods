// [PL_SESS_P3] The maps and the focus ([SP_SESS_05_05]): binds matched by globs and `id:`, the «no match» mark of a
// map read (and its bounds), the focus of a call's path for any agent, the keeper's `map` and `focus`, and the
// objects the page shows in each mode.

import { expect, test } from 'claude-code/testing'
import type { RunOptions } from '../hooks/store'
import { existsProbe, mapView, onPath, refileOutside, relativePath } from '../hooks/session/focus'
import { buildIndex, emptyMap, matchPath, type ProjectMap, unmatchedWarning } from '../hooks/session/map'
import { MAP_HINT, mapHintAnswer, mapHintDue, markMapHinted } from '../hooks/session/remind'
import { both, onTool } from '../hooks/session/measure'
import type { SessionIO } from '../hooks/session/port'
import { SessionMemory } from '../hooks/session/state'
import { runOp } from '../hooks/session/tool'
import { emptyState, type MapObject } from '../hooks/session/types'
import { openFolder } from '../hooks/store'
import { FakeHost, HOME, NO_PAGE, ROOT } from './fakehost'

const MAP = `${ROOT}/.session-view/map.json`

/** A host with `realpath`, `git ls-files` and `grep` answered from fields. */
class MapHost extends FakeHost {
  listing: string[] | 'fail' | 'cut' = []
  anchors: string[] | 'fail' | 'cut' = []
  realpath: 'echo' | 'outside' | 'fail' = 'echo'
  reads: string[] = []
  override async read(path: string, head?: number) {
    this.reads.push(path)
    return super.read(path, head)
  }
  override async run(argv: readonly string[], options?: RunOptions) {
    if (argv[0] === 'realpath') {
      this.runs.push([...argv])
      if (this.realpath === 'fail') return { exitCode: 1, stdout: '', stderr: 'realpath: /proj: Permission denied\n' }
      return { exitCode: 0, stdout: `${argv[3]}\n${this.realpath === 'outside' ? '/elsewhere/map.json' : argv[4]}\n`, stderr: '' }
    }
    if (argv[0] === 'git') {
      this.runs.push([...argv])
      if (this.listing === 'fail') return { exitCode: 128, stdout: '', stderr: 'fatal: not a git repository' }
      if (this.listing === 'cut') return { exitCode: 0, stdout: 'old/a.ts\0do', stderr: '', truncated: true }
      return { exitCode: 0, stdout: this.listing.map(f => `${f}\0`).join(''), stderr: '' }
    }
    if (argv[0] === 'grep') {
      this.runs.push([...argv])
      // A failing grep may still print what it found before the failure (a file it cannot read).
      if (this.anchors === 'fail') return { exitCode: 2, stdout: 'docs/visual.concept.md:{#C_VIS_01}\n', stderr: 'grep: docs/x.md: Permission denied' }
      if (this.anchors === 'cut') return { exitCode: 0, stdout: 'docs/visual.concept.md:{#C_VIS_01}\n', stderr: '', truncated: true }
      return { exitCode: this.anchors.length > 0 ? 0 : 1, stdout: this.anchors.map(a => `${a}\n`).join(''), stderr: '' }
    }
    return super.run(argv, options)
  }
}

function setup(host = new MapHost()) {
  const mem = new SessionMemory()
  const prepared = new Set<string>()
  const io: SessionIO = {
    host, folder: () => openFolder(host, HOME, host.session, prepared), agents: async () => [], clients: () => 0,
    root: async () => ROOT, exists: async path => host.files.has(path), ...NO_PAGE,
  }
  const call = (input: Record<string, unknown>) => runOp(io, mem, input)
  /** A tool call of an agent as the matcherless hook measures it. */
  const tool = async (agent: string, name: string, input: Record<string, unknown>) => {
    const existed = name === 'Write' ? host.files.has(input.file_path as string) : null
    await mem.react(io, (s, m) => both(onTool(s, agent, name, input, host.clock), onPath(s, m.maps, agent, name, input, existed, host.clock)), false, true)
  }
  return { host, mem, io, call, tool }
}

const obj = (id: string, bind: string[], name = id): MapObject => ({ id, name, kind: 'module', bind })
const projectFile = (objects: MapObject[], links: unknown[] = []) => JSON.stringify({ version: 1, objects, links })

test('binds: literal paths, globs with *, ** and ?, and id: documents; «no match» by the listing [SP_SESS_01_15] [SP_SESS_05_05]', () => {
  const docs = new Map([['C_VIS', ['docs/visual.concept.md']]])
  const files = ['mods/visual/hooks/a.ts', 'mods/visual/hooks/session/b.ts', 'docs/visual.concept.md', 'README.md', 'x1.md']
  const index = buildIndex(ROOT, {
    objects: [
      obj('vis', ['mods/visual/**']), obj('top-ts', ['mods/*/hooks/*.ts']), obj('one', ['x?.md']), obj('readme', ['README.md']),
      obj('concept', ['id:C_VIS']), obj('old', ['old/**']), obj('free', []),
    ],
    links: [],
  }, { objects: [], links: [] }, { files, docs })
  const ids = (path: string) => [...matchPath(index, path)].sort()
  expect(ids('mods/visual/hooks/a.ts')).toEqual(['top-ts', 'vis'])
  expect(ids('mods/visual/hooks/session/b.ts')).toEqual(['vis'])
  expect(ids('mods/visual')).toEqual(['vis'])
  expect(ids('mods/other/hooks/a.ts')).toEqual(['top-ts'])
  expect(ids('x1.md')).toEqual(['one'])
  expect(ids('x12.md')).toEqual([])
  expect(ids('README.md')).toEqual(['readme'])
  expect(ids('docs/visual.concept.md')).toEqual(['concept'])
  expect([...index.unmatched]).toEqual(['old'])

  // No listing (not a repository, a failed process, too many files): «no match» is off for every object.
  const off = buildIndex(ROOT, { objects: [obj('old', ['old/**'])], links: [] }, { objects: [], links: [] }, { files: null, docs: new Map() })
  expect(off.unmatched.size).toBe(0)

  // The pass is bounded by the steps of its glob tests; past the bound «no match» is off with one debug line.
  const lines: string[] = []
  const many = Array.from({ length: 100 }, (_, i) => `src/f${i}.ts`)
  const none = { objects: [], links: [] }
  const capped = buildIndex(ROOT, { objects: [obj('old', ['**/gone/*.x'])], links: [] }, none, { files: many, docs: new Map() }, l => lines.push(l), 50)
  expect([capped.unmatched.size, lines]).toEqual([0, ['visual: session view: the «no match» pass is over 50 steps; «no match» is off']])
  // An object that matched leaves every bucket: its glob in '' costs nothing on later files (the bound is never reached).
  lines.length = 0
  const lean = buildIndex(ROOT, { objects: [obj('src', ['src/*.ts', '**/*.zz']), obj('old', ['gone/**'])], links: [] }, none, { files: many, docs: new Map() }, l => lines.push(l), 200)
  expect([[...lean.unmatched], lines]).toEqual([['old'], []])
  // An object left out of the pass (its id: not resolved) never ends it early, though a path of its matches.
  const partial = buildIndex(ROOT, { objects: [obj('spec', ['docs/a.md', 'id:SP_X']), obj('hooks', ['mods/**/*.ts'])], links: [] }, none, { files: ['docs/a.md', 'mods/v/x.ts'], docs: null })
  expect(partial.unmatched.size).toBe(0)
})

test('.session-view files: no folder runs no process; the real path is checked before the read; a failed check names its reason [SP_SESS_03_01] [SP_SESS_02_10]', async () => {
  const { host, call } = setup()
  expect((await call({ op: 'map' })).text).toBe('session_view: map unchanged — task map: 0 objects, 0 links; project map: 0 objects (none)')
  expect(host.runs.filter(r => r[0] === 'realpath')).toEqual([])
  // `.session-view` is a file: «no map», with a trace in the debug log.
  host.files.set(`${ROOT}/.session-view`, 'x')
  await call({ op: 'map' })
  expect(host.debugs.filter(d => d.includes('.session-view lists nothing'))).toHaveLength(1)
  host.files.delete(`${ROOT}/.session-view`)

  host.files.set(MAP, projectFile([obj('a', ['a/**'])]))
  host.realpath = 'outside'
  const outside = await call({ op: 'map' })
  expect(outside.text).toContain('project map: 0 objects (invalid: .session-view/map.json leads outside the project root)')
  expect(host.runs.find(r => r[0] === 'realpath')).toEqual(['realpath', '-m', '--', ROOT, MAP])
  expect(host.reads.includes(MAP)).toBe(false)
  host.realpath = 'fail'
  expect((await call({ op: 'map' })).text).toContain('(invalid: .session-view/map.json: realpath exited 1: realpath: /proj: Permission denied)')
  expect(host.reads.includes(MAP)).toBe(false)
  host.realpath = 'echo'
  expect((await call({ op: 'map' })).text).toContain('project map: 1 objects (ok)')
})

test('paths of calls relative to the project root; the file a Write asks about before the call [SP_SESS_02_14]', () => {
  expect(relativePath(ROOT, `${ROOT}/a/./b//c.ts`)).toBe('a/b/c.ts')
  expect(relativePath(ROOT, 'src/x.ts')).toBe('src/x.ts')
  expect(relativePath(ROOT, `${ROOT}/../proj/x.ts`)).toBe('x.ts')
  expect([relativePath(ROOT, ROOT), relativePath(ROOT, '../x.ts'), relativePath(ROOT, '/elsewhere/x.ts'), relativePath(ROOT, `${ROOT}x/y.ts`), relativePath(ROOT, 7)])
    .toEqual([null, null, null, null, null])
  expect(existsProbe('Write', { file_path: '/proj/a.ts' })).toBe('/proj/a.ts')
  expect([existsProbe('Edit', { file_path: '/proj/a.ts' }), existsProbe('Write', {}), existsProbe('Read', { file_path: '/proj/a.ts' })]).toEqual([null, null, null])
})

test('a map read: id: by one grep -o, the listing by git -z, failures and the line bound leave «no match» off with one debug line [SP_SESS_01_15] [SP_SESS_02_10]', async () => {
  const { host, mem, io, call } = setup()
  host.files.set(MAP, projectFile([obj('concept', ['id:C_VIS']), obj('vis-dec', ['id:C_VIS_DEC']), obj('old', ['old/**'])]))
  host.listing = ['docs/visual.concept.md', 'mods/a.ts']
  host.anchors = ['docs/visual.concept.md:{#C_VIS_01}', 'docs/visual.concept.md:{#C_VIS_DEC_12}', 'docs/other.md:{#C_VISION}']
  const out = await call({ op: 'map' })
  // [SP_SESS_02_25] The answer of `map` names the project objects whose binds match no file.
  expect(out.text).toBe('session_view: map unchanged — task map: 0 objects, 0 links; project map: 3 objects (ok)\nwarning: no file matches the binds of 1 project object(s): old')
  const grep = host.runs.find(r => r[0] === 'grep')!
  expect(grep).toEqual(['grep', '-roE', '--include=*.md', '-e', '\\{#(C_VIS|C_VIS_DEC)(_[A-Za-z0-9_]+)?\\}', 'docs'])
  expect(host.runs.find(r => r[0] === 'git')).toEqual(['git', '-C', ROOT, 'ls-files', '-co', '--exclude-standard', '-z'])
  expect([...matchPath(mem.maps!, 'docs/visual.concept.md')].sort()).toEqual(['concept', 'vis-dec'])
  expect([...mem.maps!.unmatched]).toEqual(['old'])

  // grep fails (or its output is cut) while git works: objects bound by id: are not judged, globs are; one debug line.
  for (const anchors of ['fail', 'cut'] as const) {
    host.anchors = anchors
    host.debugs = []
    await call({ op: 'map' })
    expect([...mem.maps!.unmatched]).toEqual(['old'])
    expect(matchPath(mem.maps!, 'docs/visual.concept.md').size).toBe(0)
    expect(host.debugs.filter(d => d.includes('id: binds not resolved'))).toHaveLength(1)
  }

  // git fails or its listing is cut: «no match» off, one debug line.
  for (const listing of ['fail', 'cut'] as const) {
    host.listing = listing
    host.anchors = []
    host.debugs = []
    await call({ op: 'map' })
    expect(mem.maps!.unmatched.size).toBe(0)
    expect(host.debugs.filter(d => d.includes('no file listing') || d.includes('listing was cut'))).toHaveLength(1)
  }

  // A listing over MAP_FILES_MAX entries counts the entries read and stops.
  host.listing = Array.from({ length: 50_001 }, (_, i) => `f${i}`)
  host.anchors = []
  host.debugs = []
  await mem.chain(() => mem.indexMaps(io, mem.dir!))
  expect(mem.maps!.unmatched.size).toBe(0)
  expect(host.debugs.some(d => d.includes('over 50000 files'))).toBe(true)

  // A broken map.json: the project map is empty, the reason in a warning line.
  host.files.set(MAP, '{"version":1,"objects":[{"id":"Bad"}],"links":[]}')
  const bad = await call({ op: 'map' })
  expect(bad.text).toBe([
    'session_view: map unchanged — task map: 0 objects, 0 links; project map: 0 objects (invalid: objects[0].id "Bad" is not an object id)',
    'warning: MAP_INVALID — .session-view/map.json: objects[0].id "Bad" is not an object id; the project map is empty',
  ].join('\n'))
})

test('focus of calls and of the keeper; the operation map; the objects shown in each mode [SP_SESS_02_14] [SP_SESS_02_02] [SP_SESS_02_10] [SP_SESS_05_05]', async () => {
  const { host, mem, call, tool } = setup()
  host.files.set(MAP, projectFile([obj('visual', ['mods/visual/**'], 'Visual mod'), obj('old', ['old/**'], 'Old part')]))
  host.listing = ['mods/visual/a.ts']
  await call({ op: 'plan', title: 'T', stages: [{ id: 'build', title: 'Build' }] })
  await call({ op: 'stage', stage: 'build', action: 'start' })

  // A subagent's Edit on a bound path: a `change` of the object with the subagent; the main agent's Read without a bind: «outside».
  await tool('a1', 'Edit', { file_path: `${ROOT}/mods/visual/a.ts`, agentId: 'a1' })
  await tool('main', 'Read', { file_path: `${ROOT}/notes/x.md` })
  await tool('main', 'Read', { file_path: '/elsewhere/y.md' })
  await tool('main', 'Write', { file_path: `${ROOT}/mods/visual/new.ts` })
  const f = mem.state.measure.focus.visual!
  expect([f.changes, f.creates, f.agents]).toEqual([1, 1, ['a1', 'main']])
  expect(mem.state.measure.recent.map(r => [r.agent, r.objectId, r.kind, r.stageId])).toEqual([
    ['a1', 'visual', 'change', 'build'], ['main', null, 'read', 'build'], ['main', 'visual', 'create', 'build'],
  ])
  expect(Object.keys(mem.state.measure.outside)).toEqual(['notes/x.md'])

  // The keeper's map: an id of the project map is refused; a task object, a link to a project object.
  const dup = await call({ op: 'map', objects: [{ id: 'visual', name: 'V', kind: 'module' }] })
  expect(dup.text).toBe('session_view: map refused — DUPLICATE_ID: objects[0].id "visual" is an object of the project map\nhint: edit .session-view/map.json to change a project object')
  const ok = await call({ op: 'map', objects: [{ id: 'spec', name: 'Spec', kind: 'document', bind: ['id:SP_SESS'] }], links: [{ from: 'spec', to: 'visual', kind: 'refines' }] })
  expect(ok.text).toBe('session_view: map ok — task map: 1 objects, 1 links; project map: 2 objects (ok)\nwarning: no file matches the binds of 1 project object(s): old')
  expect((await call({ op: 'map', links: [{ from: 'spec', to: 'nope', kind: 'uses' }] })).text).toContain('UNKNOWN_OBJECT: links[0].to "nope" is no map object')

  // The keeper's focus: an unknown name refuses with close names and marks nothing; a name marks `named` of main.
  const marks = mem.state.measure.recent.length
  expect((await call({ op: 'focus', objects: ['Visual mod', 'Old prt'] })).text).toBe('session_view: focus refused — UNKNOWN_OBJECT: "Old prt" is not on the map\nhint: close: Old part')
  expect(mem.state.measure.recent.length).toBe(marks)
  expect((await call({ op: 'focus', objects: ['old part'] })).text).toBe('session_view: focus ok — named 1 object: Old part')
  expect(mem.state.measure.recent.at(-1)).toEqual({ at: host.clock, agent: 'main', objectId: 'old', path: null, kind: 'named', stageId: 'build' })

  // Shown: session objects and the task map; working mode adds «no match», the outside group and the binds.
  const working = mapView(mem.state, mem.maps, 'working', host.clock)
  expect(working.objects.map(o => [o.id, o.state, o.unmatched, o.binding])).toEqual([
    ['visual', 'hot', false, ['mods/visual/**']], ['old', 'hot', true, ['old/**']], ['spec', 'idle', true, ['id:SP_SESS']],
  ])
  expect(working.links).toEqual([{ from: 'spec', to: 'visual', kind: 'refines', lit: true }])
  expect(working.outside).toEqual([{ path: 'notes/x.md', reads: 1, changes: 0 }])
  const shown = mapView(mem.state, mem.maps, 'presentation', host.clock)
  expect(shown.objects.map(o => [o.id, o.unmatched, o.binding, o.reads, o.changes])).toEqual([['visual', false, [], 0, 0], ['old', false, [], 0, 0], ['spec', false, [], 0, 0]])
  expect(shown.outside).toEqual([])
  // Any mark of the active stage keeps an object hot, not only its last mark: a later mark of a subagent of another stage.
  await call({ op: 'stage', stage: 'build', action: 'done' })
  await call({ op: 'plan', title: 'T', stages: [{ id: 'build', title: 'Build' }, { id: 'check', title: 'Check' }] })
  await call({ op: 'stage', stage: 'build', action: 'return', reason: 'again' })
  host.clock += 1_000
  await tool('main', 'Read', { file_path: `${ROOT}/mods/visual/a.ts` })
  mem.state.measure.focus.visual!.lastStage = 'elsewhere'
  expect(mapView(mem.state, mem.maps, 'working', host.clock).objects[0]!.state).toBe('hot')
  host.clock += 200_000
  expect(mapView(mem.state, mem.maps, 'working', host.clock).objects.map(o => o.state)).toEqual(['changed', 'named', 'idle'])
})

test('a large map: only the touched objects with the links between them, `more` at the edges; with no map, folders from events [SP_SESS_02_14] [SP_SESS_05_05]', async () => {
  const { host, mem, call, tool } = setup()
  const objects = Array.from({ length: 300 }, (_, i) => obj(`o${i}`, [`src/m${i}/**`]))
  const links = Array.from({ length: 299 }, (_, i) => ({ from: `o${i}`, to: `o${i + 1}`, kind: 'uses' }))
  host.files.set(MAP, projectFile(objects, links))
  host.listing = objects.map((_, i) => `src/m${i}/f.ts`)
  await call({ op: 'map' })
  for (const i of [10, 11, 12, 50, 200]) await tool('main', 'Read', { file_path: `${ROOT}/src/m${i}/f.ts` })
  const view = mapView(mem.state, mem.maps, 'working', host.clock)
  expect(view.objects.map(o => [o.id, o.more])).toEqual([['o10', 1], ['o11', 0], ['o12', 1], ['o50', 2], ['o200', 2]])
  expect(view.links.map(l => `${l.from}>${l.to}`)).toEqual(['o10>o11', 'o11>o12'])

  // No map at all: the paths «outside» grouped by their top-level folder, named by the narrator when it named them.
  const bare = setup()
  await bare.call({ op: 'note', text: 'n' })
  await bare.tool('main', 'Read', { file_path: `${ROOT}/docs/a.md` })
  await bare.tool('main', 'Edit', { file_path: `${ROOT}/docs/b.md` })
  await bare.tool('main', 'Read', { file_path: `${ROOT}/README.md` })
  bare.mem.state.view.narration.groups.docs = 'Documents'
  const groups = mapView(bare.mem.state, bare.mem.maps, 'working', bare.host.clock)
  expect(groups.fromEvents).toBe(true)
  expect(groups.objects.map(o => [o.id, o.name, o.reads, o.changes, o.state])).toEqual([['docs', 'Documents', 1, 1, 'hot'], ['.', '.', 1, 0, 'hot']])
})

test('the hint about a missing project map goes once, only with the page open and no map file; `map` names the objects without a match [SP_SESS_02_25] [SP_SESS_DEC_27] [SP_SESS_05_05]', () => {
  const none: ProjectMap = { status: 'none', map: emptyMap(), reason: null }
  const index = buildIndex(ROOT, emptyMap(), emptyMap(), { files: null, docs: new Map() })
  const s = emptyState()
  const input = { clients: 1, project: none, maps: index, dir: '/store/s1', hintDir: null }
  // keep — the conditions of the hint: each one alone turns it off.
  expect(mapHintDue(s, input)).toBe(MAP_HINT)
  expect(MAP_HINT.includes('.session-view/map.json') && MAP_HINT.includes('visual:project-map')).toBe(true)
  // [C_SESS_DEC_40] What the request to open the skill is owed.
  expect(MAP_HINT.includes('If, having read the skill, you will not make the map, tell the person in your reply why and what would make you. The mod asks this once per session.')).toBe(true)
  expect([
    mapHintDue(s, { ...input, clients: 0 }),
    // The file is there with an empty map: the project's own choice.
    mapHintDue(s, { ...input, project: { status: 'ok', map: emptyMap(), reason: null } }),
    mapHintDue(s, { ...input, project: { status: 'invalid', map: emptyMap(), reason: 'bad' } }),
    // No read of the maps yet (or no project root).
    mapHintDue(s, { ...input, maps: null }),
    // The hook's own mark, before the write of the state: the folder its last hint went in is this session's.
    mapHintDue(s, { ...input, hintDir: '/store/s1' }),
  ]).toEqual([null, null, null, null, null])
  // The mark of another session's folder (a switch in the process) and a session without a folder yet hold nothing back.
  expect([
    mapHintDue(s, { ...input, hintDir: '/store/s0' }), mapHintDue(s, { ...input, dir: null }), mapHintDue(s, { ...input, dir: null, hintDir: null }),
  ]).toEqual([MAP_HINT, MAP_HINT, MAP_HINT])
  // The answer: beside a reminder's context, not for the person's dialog, not for a refusal.
  expect(mapHintAnswer('Read', { context: ['earlier'] }, s, input)).toEqual({ context: ['earlier', MAP_HINT] })
  expect([mapHintAnswer('AskUserQuestion', {}, s, input), mapHintAnswer('Read', { deny: 'no' }, s, input)]).toEqual([null, null])
  // Once per session: the mark in the state stays across a reload of the module.
  expect(markMapHinted(s, 5_000)).toEqual({ view: true, measure: false })
  expect([s.view.keeper.mapHintAt, mapHintDue(s, input)]).toEqual([5_000, null])

  // The check of a map just made: project objects whose binds match no file, eight ids and the count of the rest.
  const lost = Array.from({ length: 10 }, (_, k) => obj(`lost${k}`, [`gone${k}/**`]))
  const read = buildIndex(ROOT, { objects: [obj('src', ['src/**']), ...lost], links: [] }, { objects: [obj('task', ['nowhere/**'])], links: [] }, { files: ['src/a.ts'], docs: new Map() })
  expect(unmatchedWarning(read)).toBe('no file matches the binds of 10 project object(s): lost0, lost1, lost2, lost3, lost4, lost5, lost6, lost7 (+2 more)')
  expect([unmatchedWarning(index), unmatchedWarning(null)]).toEqual([null, null])
})

test('a map made in the session takes the paths touched before it: their counts, agents and marks go to the objects that bind them [SP_SESS_02_14] [SP_SESS_05_05]', async () => {
  // keep — the page right after the keeper made the map on the mod's hint (live run r2 of phase 14 showed the touched
  // files «outside the map» of a map that binds them).
  const s = emptyState()
  const bare = buildIndex(ROOT, emptyMap(), emptyMap(), { files: null, docs: new Map() })
  onPath(s, bare, 'main', 'Read', { file_path: `${ROOT}/src/core/lexer.ts` }, true, 1_000)
  onPath(s, bare, 'a1', 'Edit', { file_path: `${ROOT}/src/core/lexer.ts` }, true, 2_000)
  onPath(s, bare, 'main', 'Read', { file_path: `${ROOT}/src/core/parser.ts` }, true, 3_000)
  onPath(s, bare, 'main', 'Write', { file_path: `${ROOT}/.session-view/map.json` }, false, 4_000)
  expect(Object.keys(s.measure.outside)).toEqual(['src/core/lexer.ts', 'src/core/parser.ts', '.session-view/map.json'])
  const made = buildIndex(ROOT, {
    objects: [
      { id: 'core', name: 'Core', kind: 'module', bind: ['src/core/**'] },
      { id: 'lexer', name: 'Lexer', kind: 'component', bind: ['src/core/lexer.ts'] },
      { id: 'ui', name: 'UI', kind: 'module', bind: ['src/ui/**'] },
    ],
    links: [{ from: 'lexer', to: 'core', kind: 'partOf' }],
  }, emptyMap(), { files: ['src/core/lexer.ts', 'src/core/parser.ts', 'src/ui/page.ts'], docs: new Map() })
  expect(refileOutside(s.measure, made)).toBe(true)
  const focus = (id: string) => { const f = s.measure.focus[id]; return f ? [f.reads, f.changes, f.lastAt, f.lastAgent, f.agents] : null }
  expect([focus('core'), focus('lexer'), focus('ui'), Object.keys(s.measure.outside)]).toEqual([
    [2, 1, 3_000, 'main', ['main', 'a1']], [1, 1, 2_000, 'a1', ['main', 'a1']], null, ['.session-view/map.json'],
  ])
  // A mark per matching object (in the order a call marks them: literal binds before globs), in the order of the calls;
  // the path without an object keeps its mark.
  expect(s.measure.recent.map(m => `${m.at} ${m.objectId} ${m.kind}`)).toEqual([
    '1000 lexer read', '1000 core read', '2000 lexer change', '2000 core change', '3000 core read', '4000 null create',
  ])
  const shown = mapView(s, made, 'working', 5_000)
  expect([shown.objects.map(o => [o.id, o.reads, o.changes]), shown.outside.map(o => o.path)]).toEqual([[['core', 2, 1], ['lexer', 1, 1]], ['.session-view/map.json']])
  // Nothing left to move: no change, no write.
  expect(refileOutside(s.measure, made)).toBe(false)

  // keep — the same through the mod's own read of the maps: the paths move when the index is rebuilt (the keeper's
  // `map` with no fields after it wrote the file), in the session's own state.
  const { host, mem, call, tool } = setup()
  await call({ op: 'note', text: 'n' })
  await tool('main', 'Read', { file_path: `${ROOT}/src/core/lexer.ts` })
  await tool('main', 'Edit', { file_path: `${ROOT}/notes/x.md` })
  expect(Object.keys(mem.state.measure.outside)).toEqual(['src/core/lexer.ts', 'notes/x.md'])
  host.files.set(MAP, projectFile([obj('core', ['src/core/**'], 'Core')]))
  host.listing = ['src/core/lexer.ts', 'notes/x.md']
  expect((await call({ op: 'map' })).text).toBe('session_view: map unchanged — task map: 0 objects, 0 links; project map: 1 objects (ok)')
  expect([Object.keys(mem.state.measure.outside), mem.state.measure.focus.core?.reads, mem.state.measure.recent.map(m => m.objectId)]).toEqual([['notes/x.md'], 1, ['core', null]])
  // A second read of the same map counts nothing twice.
  await call({ op: 'map' })
  expect([Object.keys(mem.state.measure.outside), mem.state.measure.focus.core?.reads]).toEqual([['notes/x.md'], 1])
})
