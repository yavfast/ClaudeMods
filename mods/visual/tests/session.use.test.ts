// [PL_SESS_P25] [SP_SESS_02_36] [SP_SESS_DEC_57] The use of a stage beyond the counts: the main agent's calls by tool
// name, the distinct files, the skills — where each goes (the attempt's `main`, the turn's account outside stages, a
// subagent's node), and how the account outside stages joins the first stage of a keeper's mark.

import { expect, test } from 'claude-code/testing'
import { both, MAIN, onSpawn, onTool, onTurnEnd, onTurnStart } from '../hooks/session/measure'
import type { SessionIO } from '../hooks/session/port'
import { asMeasure, asView, SessionMemory } from '../hooks/session/state'
import { runOp } from '../hooks/session/tool'
import { fileKey, onCommandSkill, onUse } from '../hooks/session/use'
import { openFolder } from '../hooks/store'
import { FakeHost, HOME, NO_PAGE } from './fakehost'

const MIN = 60_000
const ROOT = '/work/project'
const quiet = (): void => undefined

/** A session on a clock in minutes: turns, calls with their use, the keeper's marks. */
function session() {
  const host = new FakeHost()
  const mem = new SessionMemory()
  const prepared = new Set<string>()
  const io: SessionIO = { host, folder: () => openFolder(host, HOME, host.session, prepared), agents: async () => [], clients: () => 0, root: async () => undefined, exists: async () => false, ...NO_PAGE }
  const react = (fn: Parameters<SessionMemory['react']>[1]) => mem.react(io, fn)
  return {
    mem,
    react,
    turn: (id: string, at: number, skill: string | null = null, agent = MAIN) => react((s, m) => both(onTurnStart(s, m, agent, id, at), agent === MAIN ? onCommandSkill(s, skill, quiet) : { view: false, measure: false })),
    end: (id: string, ms: number, at: number) => react((s, m) => onTurnEnd(s, m, MAIN, id, ms, at)),
    call: (at: number, tool: string, input: Record<string, unknown> = {}, agent = MAIN) => react(s => both(onTool(s, agent, tool, input, at), onUse(s, agent, tool, input, ROOT, quiet))),
    mark: async (at: number, input: Record<string, unknown>) => {
      host.clock = at
      return (await runOp(io, mem, input)).text.split('\n')[0]!
    },
    main: (id: string, n = 1) => mem.state.measure.stages[id]?.find(a => a.n === n)?.main,
  }
}

const key = (path: string) => fileKey(ROOT, path)

test('the work before a mark joins the first stage of the mark with its tool names, files and skills, and a skill the person\'s command opened joins it even when no call came before the mark; under a stage of the narrator\'s plan the use waits in the turn\'s account [SP_SESS_05_07] [SP_SESS_02_36]', async () => {
  const t = session()
  await t.turn('t1', MIN, 'dev-flow')
  await t.call(2 * MIN, 'Read', { file_path: 'docs/a.md' })
  await t.call(3 * MIN, 'Edit', { file_path: 'docs/b.md' })
  const outside = { kinds: { Read: 1, Edit: 1 }, files: { read: [key('docs/a.md')], changed: [key('docs/b.md')] }, skills: ['dev-flow'] }
  expect(t.mem.state.measure.turn?.use).toEqual(outside)
  // The account outside stages survives a write and a read of the file.
  expect(asMeasure(JSON.parse(JSON.stringify(t.mem.state.measure)))?.turn?.use).toEqual(outside)

  await t.mark(5 * MIN, { op: 'plan', title: 'Task', stages: [{ id: 'one', title: 'One', status: 'running' }] })
  expect(t.main('one')).toEqual(outside)
  expect(t.mem.state.measure.turn?.use).toBe(undefined)
  expect(t.mem.state.measure.stages['']?.[0]?.main).toBe(undefined)

  // Inside the stage the use goes to its attempt: a file read again is one file.
  await t.call(6 * MIN, 'Read', { file_path: `${ROOT}/docs/a.md` })
  await t.call(6 * MIN, 'Read', { file_path: 'docs/c.md' })
  expect([t.main('one')!.kinds, t.main('one')!.files.read.length]).toEqual([{ Read: 3, Edit: 1 }, 2])
  await t.mark(7 * MIN, { op: 'stage', stage: 'one', action: 'done' })
  await t.end('t1', 6 * MIN, 7 * MIN)

  // A turn the person began with a command, and the plan of a new task as its first call.
  await t.turn('t2', 10 * MIN, 'review')
  expect(t.mem.state.measure.turn?.use?.skills).toEqual(['review'])
  expect(await t.mark(11 * MIN, { op: 'plan', title: 'Next', new: true, stages: [{ id: 'one', title: 'One again', status: 'running' }] })).toContain('plan ok')
  expect(t.main('one')).toEqual({ kinds: {}, files: { read: [], changed: [] }, skills: ['review'] })
  expect(t.mem.state.measure.turn?.use).toBe(undefined)

  // Under a stage of the narrator's plan the use stays in the turn's account, so the keeper's first plan, which
  // drops the narrator's stages, takes it whole with the calls.
  const n = session()
  await n.turn('t1', MIN)
  await n.call(2 * MIN, 'Read', { file_path: 'docs/a.md' })
  await n.react(s => {
    s.view.plan = { rev: 1, source: 'events', replacedAt: null, stages: [{ id: 'e1', n: 1, title: 'Look', goal: null, status: 'running', attempts: [{ n: 1, startedAt: 2 * MIN, endedAt: null, status: 'running', reason: null }], rev: 1, earlierPlan: false, items: [], by: 'narrator' }] }
    return { view: true, measure: false }
  })
  await n.call(3 * MIN, 'Edit', { file_path: 'docs/b.md' })
  await n.call(3 * MIN, 'Bash')
  expect(n.mem.state.measure.stages['e1']?.[0]?.main).toBe(undefined)
  expect(await n.mark(5 * MIN, { op: 'plan', title: 'Task', stages: [{ id: 'one', title: 'One', status: 'running' }] })).toContain('counted in one: 3 calls')
  expect(n.main('one')).toEqual({ kinds: { Read: 1, Edit: 1, Bash: 1 }, files: { read: [key('docs/a.md')], changed: [key('docs/b.md')] }, skills: [] })
})

test('a file is one however its path is written, a search gives none, and a subagent\'s files and skills live in its node [SP_SESS_05_07] [SP_SESS_02_36] [SP_SESS_01_20]', async () => {
  expect(key('./a/../a/f.ts')).toBe(key('a/f.ts'))
  expect(key(`${ROOT}/a/f.ts`)).toBe(key('a/f.ts'))
  expect(key('/x/y.md') === key('x/y.md')).toBe(false)
  expect(fileKey(null, './a/../a/f.ts')).toBe(fileKey(null, 'a/f.ts'))
  expect(fileKey(null, '../f.ts') === fileKey(null, 'f.ts')).toBe(false)
  expect(/^[0-9a-z]{1,7}$/.test(key('a/f.ts'))).toBe(true)

  const t = session()
  await t.turn('t1', MIN)
  await t.mark(MIN, { op: 'plan', title: 'Task', stages: [{ id: 'one', title: 'One', status: 'running' }] })
  await t.call(2 * MIN, 'Read', { file_path: 'a.ts' })
  await t.call(2 * MIN, 'Read', { file_path: './a.ts' })
  await t.call(2 * MIN, 'Edit', { file_path: 'a.ts' })
  await t.call(2 * MIN, 'Write', { file_path: 'b.ts' })
  await t.call(2 * MIN, 'Grep', { path: 'src', pattern: 'x' })
  await t.call(2 * MIN, 'Read', { file_path: '/outside/y.md' })
  await t.call(2 * MIN, 'Skill', { skill: 'dev-flow' })
  await t.call(2 * MIN, 'Skill', { skill: 'dev-flow' })
  expect(t.main('one')).toEqual({
    kinds: { Read: 3, Edit: 1, Write: 1, Grep: 1, Skill: 2 },
    files: { read: [key('a.ts'), key('/outside/y.md')], changed: [key('a.ts'), key('b.ts')] },
    skills: ['dev-flow'],
  })

  await t.turn('ta', 3 * MIN, null, 'a1')
  await t.react(s => onSpawn(s, 'a1', { subagentType: 'Explore', description: 'Find' }, 3 * MIN))
  await t.call(3 * MIN, 'Read', { file_path: 'c.ts' }, 'a1')
  await t.call(3 * MIN, 'Skill', { skill: 'visual:session-plan' }, 'a1')
  const node = t.mem.state.measure.agents.find(a => a.id === 'a1')!
  expect([node.files, node.skills, node.toolKinds]).toEqual([{ read: [key('c.ts')], changed: [] }, ['visual:session-plan'], { Read: 1, Skill: 1 }])
  expect(t.main('one')!.kinds.Read).toBe(3)

  // A state written before this phase has none of the fields, and reads as before.
  const old = JSON.parse(JSON.stringify(t.mem.state)) as { measure: { agents: Record<string, unknown>[]; stages: Record<string, Record<string, unknown>[]>; turn: Record<string, unknown> | null }; view: Record<string, unknown> }
  for (const a of old.measure.agents) {
    delete a.files
    delete a.skills
  }
  for (const list of Object.values(old.measure.stages)) for (const metric of list) delete metric.main
  delete old.view.ends
  expect([asMeasure(old.measure) !== null, asView(old.view) !== null]).toEqual([true, true])
})
