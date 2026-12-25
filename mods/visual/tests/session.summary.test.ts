// [PL_SESS_P25] [SP_SESS_02_37] [SP_SESS_02_38] [C_SESS_DEC_39] The resource summary: which call of the keeper gets a
// record of a stage's end, what cancels it, and what the card under the call shows — the same numbers as the page.

import { expect, test } from 'claude-code/testing'
import { LABELS } from '../hooks/session/labels'
import { both, MAIN, onReport, onRequest, onSpawn, onTool, onTurnEnd, onTurnStart } from '../hooks/session/measure'
import type { SessionIO } from '../hooks/session/port'
import { asView, SessionMemory } from '../hooks/session/state'
import { summaryCard, summaryOf, summaryText } from '../hooks/session/summary'
import { runOp } from '../hooks/session/tool'
import type { Tokens } from '../hooks/session/types'
import { onUse } from '../hooks/session/use'
import { viewData } from '../hooks/session/viewdata'
import { openFolder } from '../hooks/store'
import { FakeHost, HOME, NO_PAGE } from './fakehost'

const MIN = 60_000
const EN = LABELS.en
const usage: Tokens = { input: 10, output: 20, cacheRead: 300, cacheWrite: 40 }
const quiet = (): void => undefined

/** A session on a clock in minutes: turns, calls with their use, subagents, the keeper's marks with their call ids. */
function session() {
  const host = new FakeHost()
  const mem = new SessionMemory()
  const prepared = new Set<string>()
  let redraws = 0
  const io: SessionIO = {
    host, folder: () => openFolder(host, HOME, host.session, prepared), agents: async () => [], clients: () => 0, root: async () => undefined, exists: async () => false,
    ...NO_PAGE, redraw: () => { redraws += 1 },
  }
  const react = (fn: Parameters<SessionMemory['react']>[1]) => mem.react(io, fn)
  return {
    mem,
    react,
    redraws: () => redraws,
    turn: (id: string, at: number, agent = MAIN) => react((s, m) => onTurnStart(s, m, agent, id, at)),
    end: (id: string, ms: number, at: number, agent = MAIN) => react((s, m) => onTurnEnd(s, m, agent, id, ms, at)),
    call: (at: number, tool: string, input: Record<string, unknown> = {}, agent = MAIN) => react(s => both(onTool(s, agent, tool, input, at), onUse(s, agent, tool, input, null, quiet))),
    spent: (at: number, agent = MAIN) => react(s => onRequest(s, agent, usage, at)),
    spawn: async (at: number, id: string, description: string) => {
      await react((s, m) => onTurnStart(s, m, id, `turn-${id}`, at))
      await react(s => onSpawn(s, id, { subagentType: 'Explore', description }, at))
    },
    /** A call of `session_view`; `call` is its `tool_use_id` as the event carries it. */
    mark: async (at: number, input: Record<string, unknown>, call?: string) => {
      host.clock = at
      return (await runOp(io, mem, call === undefined ? input : { ...input, tool_use_id: call })).text.split('\n')[0]!
    },
    ends: () => mem.state.view.ends ?? [],
    card: (call: string, now: number) => summaryCard(mem.state, mem.summaryTexts, call, now, EN),
  }
}

const stages = (...ids: string[]) => ids.map(id => ({ id, title: id.toUpperCase() }))

test('a record of the end goes under the call that ended the stage: several stages of one call, the call that finished the plan, nothing for a skip that leaves the plan open, a note, a subagent\'s plan or a call without an id; a reset takes it back; a skip that finishes the plan gives the task alone; a namesake stage of a new task leaves the old record and its card\'s text [SP_SESS_05_07] [SP_SESS_02_37]', async () => {
  const t = session()
  await t.turn('t1', MIN)
  await t.mark(MIN, { op: 'plan', title: 'First', stages: [{ id: 'a', title: 'A', status: 'running' }, ...stages('b', 'c', 'd')] }, 'c0')
  await t.call(2 * MIN, 'Bash')
  expect(t.ends()).toEqual([])
  await t.mark(10 * MIN, { op: 'stage', stage: 'a', action: 'done', then: 'b' }, 'c1')
  expect([t.ends(), t.redraws()]).toEqual([[{ call: 'c1', stages: [{ id: 'a', attempt: 1 }], task: false, at: 10 * MIN }], 1])
  // No record: a note, a skip, a call whose event carries no id, a subagent's own plan.
  await t.mark(11 * MIN, { op: 'note', text: 'so far' }, 'c2')
  await t.mark(12 * MIN, { op: 'stage', stage: 'd', action: 'skip' }, 'c3')
  await t.spawn(12 * MIN, 'a1', 'Find')
  await t.mark(13 * MIN, { op: 'plan', agentId: 'a1', title: 'Own', stages: [{ id: 's', title: 'S', status: 'running' }] }, 'c4')
  await t.mark(14 * MIN, { op: 'stage', agentId: 'a1', stage: 's', action: 'done' }, 'c5')
  expect(t.ends().map(e => e.call)).toEqual(['c1'])
  expect([t.card('c2', 15 * MIN), t.card('c5', 15 * MIN)]).toEqual([null, null])
  await t.call(15 * MIN, 'Bash')
  await t.mark(20 * MIN, { op: 'stage', stage: 'b', action: 'done' })
  expect(t.ends().map(e => e.call)).toEqual(['c1'])
  // The last stage: the plan is finished with this call.
  await t.call(21 * MIN, 'Bash')
  await t.mark(30 * MIN, { op: 'stage', stage: 'c', action: 'done' }, 'c6')
  expect(t.ends()[1]).toEqual({ call: 'c6', stages: [{ id: 'c', attempt: 1 }], task: true, at: 30 * MIN })
  expect(asView(JSON.parse(JSON.stringify(t.mem.state.view)))?.ends?.length).toBe(2)
  const finished = t.card('c6', 31 * MIN)!
  expect([finished.includes('**Stage 3 "C" — done**'), finished.includes('**Task "First" — plan finished**')]).toEqual([true, true])

  // A mark taken back: the record goes, the card under its call with it.
  await t.mark(32 * MIN, { op: 'stage', stage: 'c', action: 'reset' })
  expect([t.ends().map(e => e.call), t.card('c6', 33 * MIN)]).toEqual([['c1'], null])

  // A new task with the same stage ids: the old record stays, its card keeps the text it drew last.
  const before = t.card('c1', 33 * MIN)!
  expect(before.includes('**Stage 1 "A" — done**')).toBe(true)
  await t.mark(40 * MIN, { op: 'plan', title: 'Second', new: true, stages: [{ id: 'a', title: 'A2', status: 'done' }, { id: 'b', title: 'B2', status: 'done' }, ...stages('c')] }, 'n1')
  expect(t.ends().map(e => [e.call, e.stages.length, e.task])).toEqual([['c1', 1, false], ['n1', 2, false]])
  expect(t.card('c1', 41 * MIN)).toBe(before)
  t.mem.summaryTexts.clear()
  expect(t.card('c1', 41 * MIN)).toBe('the stage is no longer in the plan')
  // A later mark of the new task leaves the old record alone.
  await t.mark(42 * MIN, { op: 'stage', stage: 'c', action: 'start' }, 'n2')
  await t.mark(43 * MIN, { op: 'stage', stage: 'c', action: 'reset' }, 'n3')
  expect(t.ends().map(e => e.call)).toEqual(['c1', 'n1'])
  expect(t.card('n1', 44 * MIN)!.includes('"A2"')).toBe(true)

  // A skip that finishes the plan ends no attempt: a record without stages, the card of the task alone.
  await t.mark(45 * MIN, { op: 'stage', stage: 'c', action: 'skip' }, 'n4')
  expect(t.ends()[2]).toEqual({ call: 'n4', stages: [], task: true, at: 45 * MIN })
  expect(asView(JSON.parse(JSON.stringify(t.mem.state.view)))?.ends?.length).toBe(3)
  const alone = t.card('n4', 46 * MIN)!
  expect([alone.startsWith('**Task "Second" — plan finished**'), alone.includes('**Stage')]).toEqual([true, false])
  // The skip taken back opens the plan again: its record goes; a third task leaves the records of the second.
  await t.mark(47 * MIN, { op: 'stage', stage: 'c', action: 'reset' }, 'n5')
  expect(t.ends().map(e => e.call)).toEqual(['c1', 'n1'])
  await t.mark(48 * MIN, { op: 'stage', stage: 'c', action: 'skip' }, 'n6')
  await t.mark(50 * MIN, { op: 'plan', title: 'Third', new: true, stages: stages('x') }, 'm1')
  await t.mark(51 * MIN, { op: 'stage', stage: 'x', action: 'start' }, 'm2')
  expect([t.ends().map(e => e.call), t.card('n6', 52 * MIN)]).toEqual([['c1', 'n1', 'n6'], 'the stage is no longer in the plan'])
})

test('the card of a stage has a row per agent and their total, and its numbers are the page\'s: the stage\'s time and tokens, a subagent\'s time and tokens, distinct files counted once across agents [SP_SESS_05_07] [SP_SESS_02_38]', async () => {
  const t = session()
  await t.turn('t1', MIN)
  await t.mark(MIN, { op: 'plan', title: 'Task', stages: [{ id: 'build', title: 'Build', status: 'running' }, ...stages('check')] })
  await t.spent(2 * MIN)
  await t.call(2 * MIN, 'Read', { file_path: 'a.ts' })
  await t.call(2 * MIN, 'Read', { file_path: 'b.ts' })
  await t.call(3 * MIN, 'Edit', { file_path: 'a.ts' })
  await t.call(3 * MIN, 'Skill', { skill: 'dev-flow' })
  await t.spawn(4 * MIN, 'a1', 'Find mentions')
  await t.spent(5 * MIN, 'a1')
  await t.call(5 * MIN, 'Read', { file_path: 'b.ts' }, 'a1')
  await t.call(5 * MIN, 'Read', { file_path: 'c.ts' }, 'a1')
  await t.call(5 * MIN, 'Grep', { path: 'src', pattern: 'x' }, 'a1')
  await t.spawn(4 * MIN, 'a2', 'Fix one')
  await t.spent(6 * MIN, 'a2')
  await t.call(6 * MIN, 'Edit', { file_path: 'd.ts' }, 'a2')
  await t.end('turn-a2', 2 * MIN, 6 * MIN, 'a2')
  await t.react(s => onReport(s, { agentId: 'a2', status: 'completed' }, 6 * MIN, EN.closed))
  await t.mark(9 * MIN, { op: 'stage', stage: 'build', action: 'done', then: 'check' }, 'e1')

  const now = 12 * MIN
  const data = summaryOf(t.mem.state, t.ends()[0]!, now, EN)
  const st = data.stages[0]!
  expect(st.rows.map(r => [r.name, r.running, r.tools, r.read, r.changed])).toEqual([
    ['main', false, 4, 2, 1], ['Explore: Find mentions', true, 3, 2, 0], ['Explore: Fix one', false, 1, 0, 1],
  ])
  expect([st.total.tools, st.total.read, st.total.changed, st.skills, data.task]).toEqual([8, 3, 2, ['dev-flow'], null])
  expect(st.total.kinds).toEqual([{ name: 'Read', count: 4 }, { name: 'Edit', count: 2 }, { name: 'Grep', count: 1 }, { name: 'Skill', count: 1 }])
  // One source of numbers with the page.
  const page = viewData(t.mem.state, null, 'working', 'en', now)
  const stage = page.stages.find(s => s.id === 'build')!
  expect([st.total.time, st.total.tokens, st.total.tools]).toEqual([stage.time, stage.tokens, stage.tools])
  const a1 = page.agents.find(a => a.id === 'a1')!
  expect([st.rows[1]!.time, st.rows[1]!.tokens]).toEqual([a1.time, a1.tokens])
  expect(a1.time).toBe(8 * MIN)
  const text = t.card('e1', now)!
  expect(text.split('\n').filter(line => line.startsWith('|'))).toEqual([
    '| Agent | Time | Tokens | Calls | Files: read / changed | Tools |',
    '|---|--:|--:|--:|--:|---|',
    '| main | 8 min | 70 | 4 | 2 / 1 | Read 2, Edit 1, Skill 1 |',
    '| Explore: Find mentions (running) | 8 min | 70 | 3 | 2 / 0 | Read 2, Grep 1 |',
    '| Explore: Fix one | 2 min | 70 | 1 | 0 / 1 | Edit 1 |',
    '| **total** | 8 min | 210 | 8 | 3 / 2 | Read 4, Edit 2, Grep 1, Skill 1 |',
  ])
  expect(text.includes('Skills: dev-flow')).toBe(true)
})

test('the card\'s text: a name cannot break the table, a returned stage names its attempt and all attempts, a stage closed in a pack says whose work it is, and the call that finished the plan adds the task by stages [SP_SESS_05_07] [SP_SESS_02_38]', async () => {
  const t = session()
  await t.turn('t1', MIN)
  await t.mark(MIN, { op: 'plan', title: 'Sum | up', stages: [{ id: 'a', title: 'A', status: 'running' }, ...stages('b', 'c')] })
  await t.call(2 * MIN, 'mcp__visual__show')
  await t.call(2 * MIN, 'Read', { file_path: 'a.ts' })
  await t.spawn(3 * MIN, 'a1', `first | second\nthird ${'x'.repeat(60)}`)
  await t.call(3 * MIN, 'Read', { file_path: 'b.ts' }, 'a1')
  await t.mark(10 * MIN, { op: 'stage', stage: 'a', action: 'done', then: 'b' }, 'c1')
  // The pack: the second stage closed within a second of the first, with no work of its own.
  await t.mark(10 * MIN + 900, { op: 'stage', stage: 'b', action: 'done', then: 'c' }, 'c2')
  await t.call(11 * MIN, 'Edit', { file_path: 'a.ts' })
  await t.mark(15 * MIN, { op: 'stage', stage: 'c', action: 'fail', note: 'tests red' }, 'c3')
  await t.mark(16 * MIN, { op: 'stage', stage: 'c', action: 'return', reason: 'fix the tests' })
  await t.call(17 * MIN, 'Edit', { file_path: 'c.ts' })
  await t.mark(20 * MIN, { op: 'stage', stage: 'c', action: 'done' }, 'c4')

  const first = t.card('c1', 21 * MIN)!
  const row = first.split('\n').find(line => line.includes('first'))!
  // One line, the name cut and its bar escaped: six cells as in the header.
  expect(row.startsWith('| Explore: first \\| second third xxxxxxxxx… (running) |')).toBe(true)
  expect(row.replace(/\\\|/g, '').split('|').length).toBe(8)
  expect(first.includes('mcp\\_\\_visual\\_\\_show 1')).toBe(true)

  expect(t.card('c2', 21 * MIN)).toBe('**Stage 2 "B" — done**\n\ndone together with stage 1')
  expect(t.card('c3', 21 * MIN)!.startsWith('**Stage 3 "C" — failed** · attempt 1\n\n| Agent |')).toBe(true)

  const last = t.card('c4', 21 * MIN)!
  expect(last.startsWith('**Stage 3 "C" — done** · attempt 2\n\n| Agent |')).toBe(true)
  expect(last.includes('\n\nAll attempts: 8 min · tokens 0 · calls 2\n\n**Task "Sum \\| up" — plan finished**\n\n')).toBe(true)
  expect(last.slice(last.indexOf('**Task')).split('\n').filter(line => line.startsWith('|'))).toEqual([
    '| Stage | Time | Tokens | Calls | Files: read / changed | Subagents |',
    '|---|--:|--:|--:|--:|--:|',
    '| 1 A | 9 min | 0 | 3 | 2 / 0 | 1 |',
    '| 2 B | with 1 | | | | |',
    '| 3 C · attempts: 2 | 8 min | 0 | 2 | 0 / 2 | 0 |',
    '| **total** | 18 min | 0 | 5 | 2 / 2 | 1 |',
  ])
  expect(last.endsWith('Tools: Edit 2, Read 2, mcp\\_\\_visual\\_\\_show 1')).toBe(true)
  // A state with no use recorded (a session of before this phase): the numbers the measurement has, files and tools empty.
  for (const list of Object.values(t.mem.state.measure.stages)) for (const metric of list) delete metric.main
  expect(summaryText(summaryOf(t.mem.state, t.ends()[0]!, 21 * MIN, EN), EN).split('\n')[4]).toBe('| main | 9 min | 0 | 2 | 0 / 0 |  |')
})
