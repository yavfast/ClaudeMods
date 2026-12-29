// [PL_SESS_P17] A subagent's own plan through the tool's whole path ([SP_SESS_02_29], [SP_SESS_04_06]): its plan,
// stages and notes, the operations that stay the main agent's, and the invariant that a subagent's call changes
// nothing of the task ([SP_SESS_05_02]).

import { expect, test } from 'claude-code/testing'
import { AGENT_STAGES_MAX, PLAN_SKILL } from '../hooks/session/constants'
import { LABELS } from '../hooks/session/labels'
import { onReport } from '../hooks/session/measure'
import type { SessionIO } from '../hooks/session/port'
import { SessionMemory } from '../hooks/session/state'
import { AGENT_LINE, runOp, TOOL_TEXT_SESS } from '../hooks/session/tool'
import type { MeasureState, ViewState } from '../hooks/session/types'
import { openFolder } from '../hooks/store'
import { bare, DIR, FakeHost, HOME, NO_PAGE } from './fakehost'

/** The tool over a fake host: a call as the main agent or as subagent `agent`, the state files as written. */
function tool() {
  const host = new FakeHost()
  const mem = new SessionMemory()
  const prepared = new Set<string>()
  const io: SessionIO = { host, folder: () => openFolder(host, HOME, host.session, prepared), agents: async () => [], clients: () => 0, root: async () => undefined, exists: async () => false, ...NO_PAGE }
  const main = async (input: Record<string, unknown>) => bare(await runOp(io, mem, input))
  const sub = async (agent: string, input: Record<string, unknown>) => bare(await runOp(io, mem, { ...input, agentId: agent }))
  const raw = (input: Record<string, unknown>) => runOp(io, mem, input)
  const view = () => JSON.parse(host.files.get(`${DIR}/sess/view.json`)!) as ViewState
  const measure = () => mem.state.measure as MeasureState
  const plan = (agent: string) => view().agentPlans!.find(p => p.agent === agent)!
  return { host, mem, main, sub, raw, view, measure, plan }
}

const TASK = { op: 'plan', title: 'Ship the parser', stages: [{ id: 'build', title: 'Build' }, { id: 'review', title: 'Review' }] }
const OWN = { op: 'plan', title: 'Review the diff', stages: [{ id: 'read', title: 'Read' }, { id: 'check', title: 'Check' }, { id: 'report', title: 'Report' }] }

test('subagent plan: declared under its node, merged by id, refused when it drops the running stage; new has no effect [SP_SESS_05_01] [SP_SESS_02_29]', async () => {
  const t = tool()
  await t.main(TASK)
  await t.main({ op: 'stage', stage: 'review', action: 'start' })
  const before = t.view()
  // The first call of a subagent makes its node in the running stage, with its item `agent` ([SP_SESS_02_03]).
  expect((await t.sub('a1', { ...OWN, new: true })).text).toBe('session_view: plan ok — plan rev 3: 3 stages of your own plan')
  const node = t.measure().agents.find(a => a.id === 'a1')!
  expect([node.stageId, node.attempt, node.status]).toEqual(['review', 1, 'running'])
  expect(t.plan('a1').stages.map(s => [s.id, s.status, s.attempt])).toEqual([['read', 'planned', 0], ['check', 'planned', 0], ['report', 'planned', 0]])
  // [SP_SESS_05_02] Nothing of the task changed: the task, its plan's stages, the keeper's account.
  expect([t.view().task, t.view().keeper, t.view().plan!.stages.map(s => s.status)]).toEqual([before.task, before.keeper, before.plan!.stages.map(s => s.status)])

  expect((await t.sub('a1', OWN)).text).toBe('session_view: plan unchanged — the same plan and stages')
  await t.sub('a1', { op: 'stage', stage: 'read', action: 'start' })
  // A plan without the running stage is refused; one that keeps it keeps its status, a new stage is planned.
  const dropped = await t.sub('a1', { op: 'plan', title: 'Review', stages: [{ id: 'check', title: 'Check' }] })
  expect(dropped.text).toBe('session_view: plan refused — PLAN_DROPS_RUNNING: the new plan has no stage read, which is running\nhint: keep read in the plan, or finish it first')
  const merged = await t.sub('a1', { op: 'plan', title: 'Review', stages: [{ id: 'read', title: 'Read it' }, { id: 'fix', title: 'Fix' }] })
  expect(merged.text).toBe('session_view: plan ok — plan rev 5: 2 stages of your own plan (1 kept with their status: read running)')
  expect(t.plan('a1').stages.map(s => [s.id, s.title, s.status, s.attempt])).toEqual([['read', 'Read it', 'running', 1], ['fix', 'Fix', 'planned', 0]])
  // At most AGENT_STAGES_MAX stages.
  const many = Array.from({ length: AGENT_STAGES_MAX + 1 }, (_, i) => ({ id: `s${i}`, title: `S${i}` }))
  expect((await t.sub('a1', { op: 'plan', title: 'Big', stages: many })).text).toBe(`session_view: plan refused — LIMIT: ${AGENT_STAGES_MAX + 1} stages\nhint: at most ${AGENT_STAGES_MAX} stages in a plan`)
})

test('subagent stage: transitions of its own plan, NO_PLAN, return with a reason note [SP_SESS_05_01] [SP_SESS_04_06]', async () => {
  const t = tool()
  await t.main(TASK)
  await t.main({ op: 'stage', stage: 'build', action: 'start' })
  expect((await t.sub('a1', { op: 'stage', stage: 'read', action: 'start' })).text)
    .toBe('session_view: stage refused — NO_PLAN: you have no plan\nhint: declare your own plan first: op plan')
  await t.sub('a1', OWN)
  expect((await t.sub('a1', { op: 'stage', stage: 1, action: 'start' })).text).toBe('session_view: stage ok — read running (attempt 1); progress 0%')
  // One stage of the plan runs at a time.
  expect((await t.sub('a1', { op: 'stage', stage: 'check', action: 'start' })).text)
    .toBe('session_view: stage refused — STAGE_BUSY: read is running\nhint: finish read first, or use then')
  expect((await t.sub('a1', { op: 'stage', stage: 'read', action: 'return' })).text).toBe('session_view: stage refused — REASON_REQUIRED: return needs a reason')
  expect((await t.sub('a1', { op: 'stage', stage: 'read', action: 'done', then: 'check' })).text).toBe('session_view: stage ok — read done; check running (attempt 1); progress 33%')
  t.host.clock += 5_000
  await t.sub('a1', { op: 'stage', stage: 'check', action: 'done' })
  expect((await t.sub('a1', { op: 'stage', stage: 'read', action: 'return', reason: 'a file was missed' })).text).toBe('session_view: stage ok — read running (attempt 2); progress 33%')
  const read = t.plan('a1').stages[0]!
  expect([read.status, read.attempt, read.reason, read.startedAt, read.endedAt]).toEqual(['running', 2, 'a file was missed', t.host.clock, null])
  // The reason is a note of the agent on its stage, in the task stage of its node; never retold.
  const note = t.view().notes.at(-1)!
  expect(note).toEqual({ id: note.id, stageId: 'build', attempt: 1, text: 'a file was missed', by: 'agent', at: t.host.clock, retold: null, retoldAt: null, agent: 'a1', agentStage: 'read' })
  expect((await t.sub('a1', { op: 'stage', stage: 'zzz', action: 'start' })).text).toBe('session_view: stage refused — UNKNOWN_STAGE: no stage zzz in your plan\nhint: stages: read, check, report')
  // The task's plan did not move.
  expect(t.view().plan!.stages.map(s => s.status)).toEqual(['running', 'planned'])
})

test('subagent stage: done or fail of a planned stage ends it at once, beside a running stage too (live run L12, session 4sharedFlutter) [SP_SESS_05_01] [SP_SESS_02_29] [SP_SESS_DEC_45]', async () => {
  const t = tool()
  await t.main(TASK)
  await t.sub('a1', OWN)
  // A return of a planned stage: the refusal names every action a planned stage of its own plan takes.
  expect((await t.sub('a1', { op: 'stage', stage: 'report', action: 'return', reason: 'x' })).text).toContain('hint: allowed: start, skip, done or fail')
  expect((await t.sub('a1', { op: 'stage', stage: 'read', action: 'done', then: 'check' })).text).toBe('session_view: stage ok — read started and done; check running (attempt 1); progress 33%')
  const read = t.plan('a1').stages[0]!
  expect([read.status, read.attempt, read.startedAt, read.endedAt]).toEqual(['done', 1, t.host.clock, t.host.clock])
  // Another stage runs: the planned stage done in parallel ends at once, the running one stays.
  expect((await t.sub('a1', { op: 'stage', stage: 'report', action: 'done' })).text).toBe('session_view: stage ok — report started and done; progress 67%')
  expect(t.plan('a1').stages.map(s => [s.id, s.status, s.attempt])).toEqual([['read', 'done', 1], ['check', 'running', 1], ['report', 'done', 1]])
  // A then that cannot start is refused whole.
  expect((await t.sub('a1', { op: 'stage', stage: 'check', action: 'fail', reason: 'no tests', then: 'report' })).text).toContain('BAD_TRANSITION')
  expect((await t.sub('a1', { op: 'stage', stage: 'check', action: 'fail', reason: 'no tests' })).text).toBe('session_view: stage ok — check failed; progress 67%')
  // [SP_SESS_DEC_49] One table for both plans: the keeper's planned stage ends at once too.
  expect((await t.main({ op: 'stage', stage: 'build', action: 'done' })).text).toMatch(/^session_view: stage ok — build started and done/)
})

test('subagent then: the answer names the stages it passed over, still planned (session 4sharedFlutter) [SP_SESS_05_01] [SP_SESS_04_06] [SP_SESS_DEC_45]', async () => {
  const t = tool()
  await t.main(TASK)
  await t.sub('a1', { op: 'plan', title: 'Review', stages: [{ id: 'read', title: 'Read' }, { id: 'specs', title: 'Specs' }, { id: 'callers', title: 'Callers' }] })
  await t.sub('a1', { op: 'stage', stage: 'read', action: 'start' })
  expect((await t.sub('a1', { op: 'stage', stage: 'read', action: 'done', then: 'callers' })).text)
    .toBe('session_view: stage ok — read done; callers running (attempt 1); still planned before callers: specs; progress 33%')
})

test('subagent plan closes at the node\'s final status: the running stage by the status, planned ones skipped with the reason in the page\'s language (session 4sharedFlutter) [SP_SESS_05_01] [SP_SESS_02_29] [SP_SESS_DEC_45]', async () => {
  const t = tool()
  await t.main(TASK)
  await t.sub('a1', { op: 'plan', title: 'Review', stages: [{ id: 'x', title: 'X' }, { id: 'y', title: 'Y' }, { id: 'z', title: 'Z' }] })
  await t.sub('a1', { op: 'stage', stage: 'x', action: 'done', then: 'y' })
  await t.sub('b1', { op: 'plan', title: 'Check', stages: [{ id: 'w', title: 'W' }] })
  await t.sub('b1', { op: 'stage', stage: 'w', action: 'start' })
  await t.sub('c1', { op: 'plan', title: 'Done', stages: [{ id: 'v', title: 'V' }] })
  await t.sub('c1', { op: 'stage', stage: 'v', action: 'done' })
  const s = t.mem.state
  const planOf = (agent: string) => s.view.agentPlans!.find(p => p.agent === agent)!
  const before = planOf('c1').rev
  const now = t.host.clock + 1_000
  expect(onReport(s, { agentId: 'a1', status: 'completed' }, now, LABELS.uk.closed)).toEqual({ view: true, measure: true })
  expect(planOf('a1').stages.map(st => [st.id, st.status, st.reason, st.endedAt])).toEqual([['x', 'done', null, t.host.clock], ['y', 'done', null, now], ['z', 'skipped', 'агент не позначив до кінця', now]])
  onReport(s, { agentId: 'b1', status: 'stopped' }, now, LABELS.uk.closed)
  expect(planOf('b1').stages.map(st => [st.status, st.reason])).toEqual([['skipped', 'агента зупинено']])
  onReport(s, { agentId: 'c1', status: 'completed' }, now, LABELS.uk.closed)
  expect(planOf('c1').rev).toBe(before)
})

test('subagent note: to its running stage, to a named stage, without a plan; the same note twice is unchanged [SP_SESS_05_01] [SP_SESS_02_29]', async () => {
  const t = tool()
  await t.main(TASK)
  await t.main({ op: 'stage', stage: 'build', action: 'start' })
  // A short subagent may give a note without declaring a plan; a stage then is unknown.
  expect((await t.sub('a2', { op: 'note', text: 'Looked at the parser' })).text).toMatch(/^session_view: note ok — note n\d+ on your own plan$/)
  expect((await t.sub('a2', { op: 'note', text: 'Looked at the parser' })).text).toBe('session_view: note unchanged — the same as your last note')
  expect((await t.sub('a2', { op: 'note', text: 'x', stage: 'read' })).text)
    .toBe('session_view: note refused — UNKNOWN_STAGE: no stage read: you have no plan\nhint: declare your own plan first: op plan, or give no stage')
  await t.sub('a2', OWN)
  await t.sub('a2', { op: 'stage', stage: 'check', action: 'start' })
  await t.sub('a2', { op: 'note', text: 'Two calls skip the cache' })
  await t.sub('a2', { op: 'note', text: 'Plan is clear', stage: 'read' })
  expect(t.view().notes.filter(n => n.by === 'agent').map(n => [n.agentStage, n.stageId, n.text]))
    .toEqual([[null, 'build', 'Looked at the parser'], ['check', 'build', 'Two calls skip the cache'], ['read', 'build', 'Plan is clear']])
  // The keeper's note on the same task stage is not taken for a repeat of the agent's.
  expect((await t.main({ op: 'note', text: 'Plan is clear' })).text).toMatch(/^session_view: note ok — note n\d+ on build$/)
})

test('subagent: the main agent\'s operations are refused, help answers, the keeper\'s account stays [SP_SESS_05_01] [SP_SESS_02_01] [SP_SESS_05_02]', async () => {
  const t = tool()
  await t.main(TASK)
  const calls = t.view().keeper.calls
  for (const input of [{ op: 'item', text: 'x' }, { op: 'focus', objects: ['a'] }, { op: 'map', objects: [] }, { op: 'layout' }, { op: 'offer', question: 'q?', options: [{ label: 'a' }, { label: 'b' }] }]) {
    const out = await t.sub('a1', input)
    expect(out).toEqual({ text: `session_view: ${input.op} refused — NOT_KEEPER: ${input.op} belongs to the main agent\nhint: a subagent keeps only its own plan: op plan, stage, note, state; report the rest to the main agent`, refused: true })
  }
  expect((await t.sub('a1', { op: 'help' })).text.startsWith('session_view: help ok — overview')).toBe(true)
  await t.sub('a1', OWN)
  expect(t.view().keeper.calls).toBe(calls)
  // [SP_SESS_02_01] The description tells a subagent what it keeps, within its limit.
  expect(TOOL_TEXT_SESS.includes(AGENT_LINE)).toBe(true)
  // [SP_SESS_DEC_52] 4000: the line of the typical scenario, op state and the actions restart and reset.
  expect(TOOL_TEXT_SESS.length <= 4000).toBe(true)
  // [SP_SESS_DEC_54] The line «How to keep it» names the skill, the boundary in the same step and a subagent's stage.
  expect([`open the skill ${PLAN_SKILL}`, 'in the same step as your other records', 'a subagent counts in the stage running at its launch'].map(w => TOOL_TEXT_SESS.includes(w))).toEqual([true, true, true])
  // [C_SESS_DEC_40] Its second sentence says what the request to open the skill is owed.
  expect(TOOL_TEXT_SESS.includes(`open the skill ${PLAN_SKILL}. If, having read it, you will keep no plan, tell the person in your reply why and what would make you. Declare the plan`)).toBe(true)
})

test('subagent: restart keeps the attempt and its reason, reset clears it; statuses of plan move kept stages, back only by a restart with reason and one note [SP_SESS_05_01] [SP_SESS_04_06] [SP_SESS_02_29] [SP_SESS_DEC_49] [SP_SESS_DEC_50]', async () => {
  const t = tool()
  await t.main(TASK)
  await t.sub('a1', OWN)
  await t.sub('a1', { op: 'stage', stage: 'read', action: 'done', then: 'check' })
  expect((await t.sub('a1', { op: 'stage', stage: 'read', action: 'restart' })).text).toBe('session_view: stage refused — REASON_REQUIRED: restart needs a reason')
  expect((await t.sub('a1', { op: 'stage', stage: 'read', action: 'restart', reason: 'new files' })).text).toBe('session_view: stage ok — read planned (restarted); progress 0%')
  const stage = (id: string) => t.plan('a1').stages.find(s => s.id === id)!
  expect([stage('read').status, stage('read').attempt, stage('read').reason]).toEqual(['planned', 1, 'new files'])
  expect(t.view().notes.filter(n => n.agent === 'a1').map(n => [n.agentStage, n.text])).toEqual([['read', 'new files']])
  expect((await t.sub('a1', { op: 'stage', stage: 'read', action: 'reset' })).text).toBe('session_view: stage ok — read planned (reset); progress 0%')
  expect([stage('read').attempt, stage('read').startedAt, stage('read').reason]).toEqual([0, null, null])
  expect((await t.sub('a1', { op: 'stage', stage: 'read', action: 'reset' })).text).toBe('session_view: stage unchanged — read is already planned')
  // Statuses of plan: check (running) done and report running in one call; then read back to planned without reason, with it.
  const kept = (status: Record<string, string>, reason?: string) => t.sub('a1', { ...OWN, ...(reason ? { reason } : {}), stages: OWN.stages.map(s => ({ ...s, ...(status[s.id] ? { status: status[s.id] } : {}) })) })
  expect((await kept({ check: 'done', report: 'running' })).text)
    .toBe('session_view: plan ok — plan rev 6: 3 stages of your own plan (3 kept with their status: read planned, check done, report running); moved: check running → done, report planned → running')
  expect((await kept({ check: 'planned' })).text).toBe('session_view: plan refused — REASON_REQUIRED: restarting check: give reason\nhint: reason: why these stages run again')
  expect((await kept({ check: 'running' })).text).toMatch(/^session_view: plan refused — BAD_INPUT: check is done; it cannot become running/)
  const notes = t.view().notes.length
  expect((await kept({ check: 'planned' }, 'the diff grew')).text).toMatch(/; restarted: check \(attempts kept\)$/)
  expect([stage('check').status, stage('check').attempt, stage('check').reason]).toEqual(['planned', 1, 'the diff grew'])
  expect(t.view().notes.slice(notes).map(n => [n.by, n.agentStage, n.text])).toEqual([['agent', null, 'the diff grew']])
})

test('subagent note edit and remove: its own note only [SP_SESS_05_01] [SP_SESS_02_29] [SP_SESS_DEC_51]', async () => {
  const t = tool()
  await t.main(TASK)
  await t.sub('a1', OWN)
  await t.sub('a1', { op: 'stage', stage: 'read', action: 'start' })
  const id = /note (n\d+)/.exec((await t.sub('a1', { op: 'note', text: 'Found two calls' })).text)![1]!
  const note = () => t.view().notes.find(n => n.id === id)
  expect((await t.sub('a1', { op: 'note', edit: id, text: 'Found three calls', stage: null })).text).toBe(`session_view: note ok — note ${id} edited`)
  expect([note()!.text, note()!.agentStage]).toEqual(['Found three calls', null])
  expect((await t.sub('a1', { op: 'note', edit: id, stage: 'check' })).text).toBe(`session_view: note ok — note ${id} edited`)
  expect(note()!.agentStage).toBe('check')
  // Another subagent and the main agent do not change it.
  expect((await t.sub('a2', { op: 'note', remove: id })).text).toBe(`session_view: note refused — UNKNOWN_NOTE: no note ${id} of yours\nhint: you have no notes`)
  expect((await t.main({ op: 'note', remove: id })).text).toMatch(/^session_view: note refused — UNKNOWN_NOTE/)
  expect((await t.sub('a1', { op: 'note', remove: id })).text).toBe(`session_view: note ok — note ${id} removed`)
  expect(note()).toBe(undefined)
})
