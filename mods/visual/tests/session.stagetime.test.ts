// [PL_SESS_P23] [C_SESS_DEC_37] [SP_SESS_DEC_55] The time of stages marked late, on the real order of calls of session
// 1e80f56a (2026-12-22): the plan declared after several reads, three documents written in one stretch, then three
// marks within two seconds.

import { expect, test } from 'claude-code/testing'
import { renderSection } from '../hooks/session/expand'
import type { Lang } from '../hooks/session/labels'
import { checkLayout } from '../hooks/session/layout'
import { MAIN, onRequest, onSpawn, onTool, onTurnEnd, onTurnStart } from '../hooks/session/measure'
import { applyOutput } from '../hooks/session/narrator'
import type { SessionIO } from '../hooks/session/port'
import { asMeasure, SessionMemory } from '../hooks/session/state'
import { runOp } from '../hooks/session/tool'
import type { Tokens } from '../hooks/session/types'
import { sessionDraw, viewData } from '../hooks/session/viewdata'
import { openFolder } from '../hooks/store'
import type { TreeNode } from '../hooks/notation/validate'
import { FakeHost, HOME, NO_PAGE } from './fakehost'

const MIN = 60_000
const usage: Tokens = { input: 10, output: 20, cacheRead: 300, cacheWrite: 40 }

/** A session on a clock in minutes: the main agent's turn, its calls and its marks. */
function session() {
  const host = new FakeHost()
  const mem = new SessionMemory()
  const prepared = new Set<string>()
  const io: SessionIO = { host, folder: () => openFolder(host, HOME, host.session, prepared), agents: async () => [], clients: () => 0, root: async () => undefined, exists: async () => false, ...NO_PAGE }
  const react = (fn: Parameters<SessionMemory['react']>[1]) => mem.react(io, fn)
  return {
    mem,
    react,
    turn: (id: string, at: number) => react((s, m) => onTurnStart(s, m, MAIN, id, at)),
    end: (id: string, ms: number, at: number) => react((s, m) => onTurnEnd(s, m, MAIN, id, ms, at)),
    calls: async (from: number, count: number, agent = MAIN) => {
      for (let i = 0; i < count; i++) await react(s => onTool(s, agent, 'Bash', { description: `step ${i}` }, from + i))
    },
    mark: async (at: number, input: Record<string, unknown>) => {
      host.clock = at
      return (await runOp(io, mem, input)).text.split('\n')[0]!
    },
    /** The line of an attempt in the answer of `state` for a stage. */
    attemptLine: async (at: number, stage: string, n = 1) => {
      host.clock = at
      return (await runOp(io, mem, { op: 'state', stage })).text.split('\n').find(line => line.startsWith(`  ${n} `))
    },
    stage: (id: string) => mem.state.view.plan!.stages.find(st => st.id === id)!,
    metric: (id: string, n = 1) => mem.state.measure.stages[id]?.find(a => a.n === n),
    /** [stage, time in minutes, the stage it shares the time with] as the page shows them. */
    times: (now: number) => viewData(mem.state, null, 'working', 'en', now).stages.map(st => [st.id, Math.round(st.time / MIN), st.with]),
  }
}

const stages = (...ids: string[]) => ids.map(id => ({ id, title: id }))

test('the work before the plan of a new task goes to its first stage: time, tokens, calls, action notes, the subagents launched in it; the answer names it; a pack of marks shares the time of the stage that holds the work (session 1e80f56a) [SP_SESS_05_01] [SP_SESS_02_03] [SP_SESS_DEC_55]', async () => {
  const t = session()
  await t.turn('t1', MIN)
  await t.calls(2 * MIN, 3)
  await t.react(s => onRequest(s, MAIN, usage, 3 * MIN))
  await t.react((s, m) => onTurnStart(s, m, 'a1', 'ta', 3 * MIN))
  await t.react(s => onSpawn(s, 'a1', { subagentType: 'Explore', description: 'Find mentions', background: true }, 3 * MIN))
  await t.calls(3 * MIN, 2, 'a1')
  await t.calls(4 * MIN, 1)
  // The file written in the middle of the turn reads back with the account of its work.
  expect(asMeasure(JSON.parse(JSON.stringify(t.mem.state.measure)))?.turn).toEqual({ turnId: 't1', split: 0, tools: 4, usage })
  expect(await t.mark(8 * MIN, { op: 'plan', title: 'Pause', new: true, stages: [{ id: 'concept', title: 'c', status: 'running' }, ...stages('spec', 'plan', 'signoff', 'code')] }))
    .toBe('session_view: plan ok — plan rev 1: 5 stages (0 kept from the earlier plan); status from the input: concept running; counted in concept: 4 calls over 7 min before this mark, subagent "Find mentions"')
  const outside = () => t.metric('')!
  expect([t.stage('concept').attempts[0]!.startedAt, t.metric('concept')!.mainUsage, t.metric('concept')!.tools, t.metric('concept')!.mainTime]).toEqual([MIN, usage, 6, 7 * MIN])
  expect([outside().mainUsage.output, outside().tools, outside().mainTime]).toEqual([0, 0, 0])
  expect(new Set(t.mem.state.measure.actions!.map(a => a.stageId))).toEqual(new Set(['concept']))
  expect(t.stage('concept').items.map(it => it.key)).toEqual(['a1'])

  // Three documents in one stretch, then three marks in two seconds.
  await t.calls(10 * MIN, 5)
  await t.mark(24 * MIN, { op: 'stage', stage: 'concept', action: 'done', then: 'spec' })
  await t.mark(24 * MIN + 900, { op: 'stage', stage: 'spec', action: 'done', then: 'plan' })
  await t.mark(24 * MIN + 1_800, { op: 'stage', stage: 'plan', action: 'done', then: 'signoff' })
  // The person's answer took four minutes: a stage without calls that is not short keeps its own time.
  await t.mark(28 * MIN, { op: 'stage', stage: 'signoff', action: 'done', then: 'code' })
  expect(t.times(30 * MIN)).toEqual([['concept', 23, null], ['spec', 0, 1], ['plan', 0, 1], ['signoff', 4, null], ['code', 2, null]])
  expect([await t.attemptLine(30 * MIN, 'concept'), await t.attemptLine(30 * MIN, 'spec')])
    .toEqual(['  1 done, started 29 min ago, took 23 min', '  1 done, started 6 min ago, counted with concept'])
  // The list of the page: the stage's number in place of its time, no zero of tokens; the page's language.
  const row = (lang: Lang) => {
    const body = checkLayout('root = Page([p])\np = Section("p", StageList())').sections[0]!.tree!.args.body as TreeNode
    const drawn = renderSection('p', body, sessionDraw(t.mem.state, null, 'working', lang, 30 * MIN), 715)
    return drawn.kind === 'svg' ? [...drawn.svg.matchAll(/>((?:with|разом з) \d+|0)</g)].map(x => x[1]) : drawn.error
  }
  expect([row('en').slice(0, 2), row('uk').slice(0, 2)]).toEqual([['with 1', 'with 1'], ['разом з 1', 'разом з 1']])
  // The turn's end gives the last stage only what no mark gave before: the shares add up to the turn.
  await t.end('t1', 29 * MIN, 30 * MIN)
  const total = ['', 'concept', 'spec', 'plan', 'signoff', 'code'].reduce((sum, id) => sum + (t.metric(id)?.mainTime ?? 0), 0)
  expect(total).toBe(29 * MIN)
})

test('a new task over a finished one and over a stage left running under the same id: the turn\'s work goes to the new stage and the task counts from it; stages declared done share the first one\'s time; no call before the mark moves nothing [SP_SESS_05_01] [SP_SESS_02_02] [SP_SESS_02_03]', async () => {
  const t = session()
  await t.turn('t1', MIN)
  await t.mark(MIN, { op: 'plan', title: 'First', stages: [{ id: 'work', title: 'w', status: 'running' }] })
  await t.calls(2 * MIN, 2)
  await t.end('t1', 4 * MIN, 5 * MIN)
  await t.turn('t2', 10 * MIN)
  await t.calls(11 * MIN, 3)
  const answer = await t.mark(16 * MIN, { op: 'plan', title: 'Second', new: true, stages: [{ id: 'read', title: 'r', status: 'done' }, { id: 'draft', title: 'd', status: 'done' }, { id: 'work', title: 'w', status: 'running' }] })
  expect(answer).toMatch(/; counted in read: 3 calls over 6 min before this mark$/)
  expect([t.mem.state.view.task!.startedAt, t.metric('read')!.tools, t.metric('')!.tools, t.metric('work')!.tools]).toEqual([10 * MIN, 3, 2, 0])
  expect(t.times(18 * MIN)).toEqual([['read', 6, null], ['draft', 0, 1], ['work', 2, null]])
  // Nothing runs, and no call stands before the start: the stage counts from its mark.
  await t.mark(20 * MIN, { op: 'stage', stage: 'work', action: 'done' })
  expect(await t.mark(25 * MIN, { op: 'stage', stage: 'work', action: 'return', reason: 'a check failed' })).not.toContain('counted in')
  expect(t.stage('work').attempts[1]!.startedAt).toBe(25 * MIN)
})

test('whose time a short stage shares: the one before a review that has just begun, not the review; one with a call of its own, one with nobody before it and one long after the last work keep theirs [SP_SESS_05_01] [SP_SESS_02_03] [SP_SESS_DEC_55]', async () => {
  const t = session()
  await t.mark(0, { op: 'plan', title: 'T', stages: stages('early', 'code', 'test', 'review', 'docs', 'late') })
  // Nobody before it: its own zero.
  await t.mark(MIN, { op: 'stage', stage: 'early', action: 'done' })
  await t.mark(2 * MIN, { op: 'stage', stage: 'code', action: 'start' })
  await t.calls(3 * MIN, 1)
  // Session 80371896: `code done then review`, and six seconds later `test done`.
  await t.mark(20 * MIN, { op: 'stage', stage: 'code', action: 'done', then: 'review' })
  await t.mark(20 * MIN + 6_000, { op: 'stage', stage: 'test', action: 'done' })
  await t.calls(25 * MIN, 1)
  await t.mark(30 * MIN, { op: 'stage', stage: 'review', action: 'done', then: 'docs' })
  await t.calls(30 * MIN + 1_000, 1)
  await t.mark(30 * MIN + 5_000, { op: 'stage', stage: 'docs', action: 'done' })
  await t.mark(40 * MIN, { op: 'stage', stage: 'late', action: 'done' })
  expect(t.times(41 * MIN)).toEqual([['early', 0, null], ['code', 18, null], ['test', 0, 2], ['review', 10, null], ['docs', 0, null], ['late', 0, null]])
  // Session c5a0168e: a stage left after its work holds the time of the next; one passed over holds nothing.
  await t.mark(50 * MIN, { op: 'stage', stage: 'late', action: 'return', reason: 'more to do' })
  await t.calls(51 * MIN, 1)
  await t.mark(60 * MIN, { op: 'stage', stage: 'late', action: 'skip' })
  await t.mark(60 * MIN + 1_000, { op: 'stage', stage: 'early', action: 'return', reason: 'a record' })
  await t.mark(60 * MIN + 2_000, { op: 'stage', stage: 'early', action: 'done' })
  const early = viewData(t.mem.state, null, 'working', 'en', 61 * MIN).stages[0]!
  expect(early.attemptList.map(a => a.with)).toEqual([null, 6])
})

test('a stage with a time of its own never hides it: skipped after its work and returned, restarted by the plan; a pack holds through marks six seconds apart [SP_SESS_05_01] [SP_SESS_02_03] [SP_SESS_DEC_55]', async () => {
  const t = session()
  await t.mark(0, { op: 'plan', title: 'T', stages: stages('a', 'b', 'c', 'd', 'e', 'f') })
  await t.mark(0, { op: 'stage', stage: 'a', action: 'start' })
  await t.calls(MIN, 5)
  await t.mark(10 * MIN, { op: 'stage', stage: 'a', action: 'skip' })
  await t.mark(10 * MIN + 1_000, { op: 'stage', stage: 'a', action: 'return', reason: 'not over' })
  await t.mark(10 * MIN + 7_000, { op: 'stage', stage: 'a', action: 'done' })
  expect(t.times(11 * MIN)[0]).toEqual(['a', 10, null])
  expect((await t.attemptLine(11 * MIN, 'a', 2))).toBe('  2 done, started 0 min ago, counted with the attempt before it (reason: not over)')
  // Restarted in the plan, b keeps the ten minutes of its first attempt though the second ends at once.
  await t.mark(20 * MIN, { op: 'stage', stage: 'b', action: 'start' })
  await t.calls(21 * MIN, 1)
  await t.mark(30 * MIN, { op: 'stage', stage: 'b', action: 'restart', reason: 'the task changed' })
  await t.mark(30 * MIN, { op: 'stage', stage: 'c', action: 'start' })
  await t.calls(31 * MIN, 1)
  await t.mark(35 * MIN, { op: 'stage', stage: 'c', action: 'done', then: 'b' })
  await t.mark(35 * MIN + 6_000, { op: 'stage', stage: 'b', action: 'done', then: 'd' })
  await t.mark(35 * MIN + 12_000, { op: 'stage', stage: 'd', action: 'done', then: 'e' })
  await t.mark(35 * MIN + 18_000, { op: 'stage', stage: 'e', action: 'done' })
  // Passed over at once, then done in the same pack: the skip is no time of its own.
  await t.mark(35 * MIN + 19_000, { op: 'stage', stage: 'f', action: 'skip' })
  await t.mark(35 * MIN + 20_000, { op: 'stage', stage: 'f', action: 'return', reason: 'done with the rest' })
  await t.mark(35 * MIN + 21_000, { op: 'stage', stage: 'f', action: 'done' })
  expect(t.times(40 * MIN).slice(1)).toEqual([['b', 10, null], ['c', 5, null], ['d', 0, 3], ['e', 0, 3], ['f', 0, 3]])
})

test('where the work before a mark begins: a plan without a running stage leaves it to the next start, a stage closed with no work cuts it, a boundary of the narrator does not; a subagent of an earlier turn stays outside [SP_SESS_05_01] [SP_SESS_02_03] [SP_SESS_DEC_55]', async () => {
  // The old task's stage runs; the new plan declares its stages planned and the next call starts the first one.
  const t = session()
  await t.mark(0, { op: 'plan', title: 'Old', stages: [{ id: 'old', title: 'o', status: 'running' }] })
  await t.turn('t1', 10 * MIN)
  await t.calls(11 * MIN, 5)
  expect(await t.mark(20 * MIN, { op: 'plan', title: 'New', new: true, stages: stages('a', 'b') })).not.toContain('counted in')
  expect(await t.mark(20 * MIN + 1_000, { op: 'stage', stage: 'a', action: 'start' })).toMatch(/; counted in a: 5 calls over 10 min before this mark$/)
  expect([t.mem.state.view.task!.startedAt, t.stage('a').attempts[0]!.startedAt, t.metric('a')!.mainTime]).toEqual([10 * MIN, 10 * MIN, 10 * MIN + 1_000])

  // `done a` with no call before it: b begins after that mark, not at the turn's start.
  const u = session()
  await u.mark(0, { op: 'plan', title: 'T', stages: stages('a', 'b') })
  await u.react((s, m) => onTurnStart(s, m, 'bg', 'tb', MIN))
  await u.react(s => onSpawn(s, 'bg', { subagentType: 'Explore', description: 'Long search', background: true }, MIN))
  await u.turn('t1', 10 * MIN)
  await u.mark(15 * MIN, { op: 'stage', stage: 'a', action: 'done' })
  await u.calls(16 * MIN, 2)
  expect(await u.mark(20 * MIN, { op: 'stage', stage: 'b', action: 'start' })).toMatch(/; counted in b: 2 calls over 5 min before this mark$/)
  expect([u.stage('b').attempts[0]!.startedAt, u.mem.state.measure.agents.find(n => n.id === 'bg')!.stageId, u.times(21 * MIN)[0]]).toEqual([15 * MIN, null, ['a', 0, null]])

  // The narrator made a plan from events in the middle of the turn: the keeper's first plan takes the whole turn.
  const v = session()
  await v.turn('t1', 10 * MIN)
  await v.calls(11 * MIN, 8)
  await v.react((s, m) => applyOutput(s, m, { notes: [], plan: true, draft: false, draftAt: null, groups: [], boundary: false }, { retold: [], plan: { title: 'E', goal: null, stages: [{ title: 'Read' }], current: 1 }, notes: [], groups: [] }, null, 15 * MIN))
  expect(asMeasure(JSON.parse(JSON.stringify(v.mem.state.measure)))?.turn?.since).toBe(10 * MIN)
  await v.calls(16 * MIN, 2)
  expect(await v.mark(20 * MIN, { op: 'plan', title: 'T', stages: [{ id: 'a', title: 'a', status: 'running' }] })).toMatch(/; counted in a: 10 calls over 10 min before this mark$/)
  expect([v.metric('a')!.mainTime, v.metric('a')!.tools, v.metric('')!.mainTime, v.metric('')!.tools]).toEqual([10 * MIN, 10, 0, 0])
  await v.end('t1', 12 * MIN, 22 * MIN)
  expect(v.metric('a')!.mainTime).toBe(12 * MIN)

  // The keeper marks the narrator's own plan: the calls stay with the stage that ran, the next one takes none of them.
  const w = session()
  await w.turn('t1', 10 * MIN)
  await w.react((s, m) => applyOutput(s, m, { notes: [], plan: true, draft: false, draftAt: null, groups: [], boundary: false }, { retold: [], plan: { title: 'E', goal: null, stages: [{ title: 'Read' }, { title: 'Write' }], current: 1 }, notes: [], groups: [] }, null, 10 * MIN))
  await w.calls(11 * MIN, 3)
  await w.react((s, m) => applyOutput(s, m, { notes: [], plan: true, draft: false, draftAt: null, groups: [], boundary: false }, { retold: [], plan: { title: 'E', goal: null, stages: [{ title: 'Read' }, { title: 'Write' }], current: null }, notes: [], groups: [] }, null, 15 * MIN))
  expect(await w.mark(16 * MIN, { op: 'stage', stage: 'e2', action: 'start' })).not.toContain('counted in')
  expect([w.metric('e1')!.tools, w.metric('e2')!.tools]).toEqual([3, 0])

  // A new task whose stage has the id of the one that ran: the turn's time is no time of the new attempt.
  const x = session()
  await x.mark(0, { op: 'plan', title: 'Old', stages: [{ id: 'a', title: 'a', status: 'running' }] })
  await x.turn('t1', 10 * MIN)
  await x.mark(20 * MIN, { op: 'plan', title: 'New', new: true, stages: [{ id: 'a', title: 'a', status: 'done' }] })
  expect([x.metric('a')!.mainTime, x.metric('')!.mainTime]).toEqual([0, 10 * MIN])
})
