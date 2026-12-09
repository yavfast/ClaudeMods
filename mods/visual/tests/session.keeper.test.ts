// [PL_SESS_P1] The keeper's operations through the tool's whole path (input check, chain, write): the plan's
// replacement with what it keeps ([SP_SESS_02_02]) and the stage's state machine ([SP_SESS_04_01]) with its
// invariant of at most one running stage ([SP_SESS_05_02]).

import { expect, test } from 'claude-code/testing'
import type { SessionIO } from '../hooks/session/port'
import { SessionMemory } from '../hooks/session/state'
import { runOp } from '../hooks/session/tool'
import type { MeasureState, Stage, ViewState } from '../hooks/session/types'
import { openFolder } from '../hooks/store'
import { DIR, FakeHost, HOME, NO_PAGE } from './fakehost'

/** The tool over a fake host: its calls, the state file as written. */
function keeper() {
  const host = new FakeHost()
  const mem = new SessionMemory()
  const prepared = new Set<string>()
  const io: SessionIO = { host, folder: () => openFolder(host, HOME, host.session, prepared), agents: async () => [], clients: () => 0, root: async () => undefined, exists: async () => false, ...NO_PAGE }
  const call = (input: Record<string, unknown>) => runOp(io, mem, input)
  const view = () => JSON.parse(host.files.get(`${DIR}/sess/view.json`)!) as ViewState
  const stage = (id: string) => view().plan!.stages.find(s => s.id === id)!
  return { host, mem, call, view, stage }
}

const PLAN = { op: 'plan', title: 'Ship the parser', stages: [{ id: 'a', title: 'Read' }, { id: 'b', title: 'Write' }, { id: 'c', title: 'Test' }] }

/** At most one stage of the current plan runs ([SP_SESS_DEC_04]). */
function runningCount(view: ViewState): number {
  return view.plan ? view.plan.stages.filter(s => !s.earlierPlan && s.status === 'running').length : 0
}

test('plan: a new plan, a repeat, a replacement that keeps the running stage and earlier attempts, a plan without the running stage [SP_SESS_05_01] [SP_SESS_02_02]', async () => {
  const k = keeper()
  // [SP_SESS_02_01] [SP_SESS_02_29] A subagent (its call carries `agentId`) keeps only its own plan: the task's
  // operations refuse it and change nothing (session.agentplan.test.ts holds its own plan).
  expect(await k.call({ op: 'item', text: 'x', agentId: 'a1' })).toEqual({ text: 'session_view: item refused — NOT_KEEPER: item belongs to the main agent\nhint: a subagent keeps only its own plan: op plan, stage, note; report the rest to the main agent', refused: true })
  expect(k.host.files.has(`${DIR}/sess/view.json`)).toBe(false)
  // A new plan: rev 1, every stage planned, the task set.
  const first = await k.call({ ...PLAN, stages: [...PLAN.stages, { id: 'd0', title: 'Ship' }] })
  expect(first).toEqual({ text: 'session_view: plan ok — plan rev 1: 4 stages (0 kept from the earlier plan)', refused: false })
  expect(k.view().plan!.stages.map(s => [s.id, s.n, s.status, s.rev])).toEqual([['a', 1, 'planned', 1], ['b', 2, 'planned', 1], ['c', 3, 'planned', 1], ['d0', 4, 'planned', 1]])
  expect(k.view().task).toEqual({ title: 'Ship the parser', goal: null, by: 'keeper', startedAt: k.host.clock })

  // A repeat: unchanged, the same rev; the keeper's account still counts it.
  const again = await k.call({ ...PLAN, stages: [...PLAN.stages, { id: 'd0', title: 'Ship' }] })
  expect(again.text).toBe('session_view: plan unchanged — the same task and stages')
  expect([k.view().plan!.rev, k.view().keeper.calls]).toEqual([1, 2])

  // a done, b running; the new plan b, c, d keeps b with its attempt, a goes after as an earlier plan's stage.
  await k.call({ op: 'stage', stage: 'a', action: 'start' })
  await k.call({ op: 'stage', stage: 'a', action: 'done', then: 'b' })
  const bBefore = k.stage('b')
  k.host.clock += 1_000
  const replaced = await k.call({ op: 'plan', title: 'Ship the parser', stages: [{ id: 'b', title: 'Write it' }, { id: 'c', title: 'Test' }, { id: 'd', title: 'Docs' }] })
  expect(replaced.text).toBe('session_view: plan ok — plan rev 5: 3 stages (2 kept from the earlier plan with their status: b running, c planned)')
  const plan = k.view().plan!
  expect(plan.stages.map(s => [s.id, s.n, s.status, s.earlierPlan])).toEqual([['b', 1, 'running', false], ['c', 2, 'planned', false], ['d', 3, 'planned', false], ['a', 4, 'done', true]])
  expect(k.stage('b').attempts).toEqual(bBefore.attempts)
  expect(k.stage('b').title).toBe('Write it')
  // Each stage takes the new plan's rev; the plan records its replacement.
  expect(plan.stages.every(s => s.rev === plan.rev && s.rev > bBefore.rev)).toBe(true)
  expect(plan.replacedAt).toBe(k.host.clock)

  // A stage of an earlier plan cannot change; a new plan without the running stage is refused, nothing changes.
  expect((await k.call({ op: 'stage', stage: 'a', action: 'return', reason: 'redo' })).text.startsWith('session_view: stage refused — UNKNOWN_STAGE: stage a belongs to an earlier plan')).toBe(true)
  const file = k.host.files.get(`${DIR}/sess/view.json`)
  const dropped = await k.call({ op: 'plan', title: 'Other', stages: [{ id: 'c', title: 'Test' }] })
  expect(dropped).toEqual({ text: 'session_view: plan refused — PLAN_DROPS_RUNNING: the new plan has no stage b, which is running\nhint: keep b in the plan, or finish it first', refused: true })
  expect(k.host.files.get(`${DIR}/sess/view.json`)).toBe(file)

  // An earlier plan's stage named again comes back into the current plan with its attempts.
  await k.call({ op: 'stage', stage: 'b', action: 'done' })
  const back = await k.call({ op: 'plan', title: 'Ship the parser', stages: [{ id: 'a', title: 'Read' }, { id: 'c', title: 'Test' }] })
  expect(back.text).toBe('session_view: plan ok — plan rev 7: 2 stages (2 kept from the earlier plan with their status: a done, c planned)')
  expect(k.view().plan!.stages.map(s => [s.id, s.status, s.earlierPlan, s.attempts.length])).toEqual([['a', 'done', false, 1], ['c', 'planned', false, 0], ['b', 'done', true, 1]])
})

test('plan: a new task with new: true starts every stage anew and leaves the earlier task behind, over a keeper\'s or the narrator\'s plan; a new title without it warns [SP_SESS_05_01] [SP_SESS_02_02] [SP_SESS_DEC_33]', async () => {
  // Keep: the regression of the 4sharedFlutter session of 2026-12-03 (C_SESS_DEC_27): a new task's plan came with
  // the earlier task's stages done.
  const k = keeper()
  await k.call(PLAN)
  await k.call({ op: 'stage', stage: 'a', action: 'start', note: 'Reading.' })
  k.host.clock += 5_000
  await k.call({ op: 'stage', stage: 'a', action: 'done', then: 'b' })
  await k.call({ op: 'item', text: 'Write the lexer' })
  // The person opened a on the page (the page event `sess.stageopen`); an object was read in a and in b.
  const st = k.mem.state
  st.view.openStages = ['a']
  st.measure.focus.lexer = { reads: 2, changes: 0, creates: 0, named: 0, lastAt: k.host.clock, lastAgent: 'main', lastStage: 'b', agents: ['main'], stages: ['a', 'b'] }
  st.measure.recent.push({ at: k.host.clock, agent: 'main', objectId: 'lexer', path: 'src/lexer.ts', kind: 'read', stageId: 'b' })

  // A new title without new: true keeps the statuses, names them, and warns.
  const renamed = await k.call({ op: 'plan', title: 'Fix the review findings', stages: [{ id: 'a', title: 'Read' }, { id: 'b', title: 'Write' }, { id: 'e', title: 'Check' }] })
  expect(renamed.text).toBe('session_view: plan ok — plan rev 5: 3 stages (2 kept from the earlier plan with their status: a done, b running)\nwarning: the task\'s title changed, but 2 stages kept their status; if a new task started, call plan again with new: true')

  // new: true without b, which runs: no PLAN_DROPS_RUNNING; a and c planned with no attempts, no earlier plan's stage.
  k.host.clock += 60_000
  const fresh = await k.call({ op: 'plan', title: 'Fix the review findings', stages: [{ id: 'a', title: 'Read' }, { id: 'c', title: 'Test' }], new: true })
  expect(fresh).toEqual({ text: "session_view: plan ok — plan rev 6: new task, 2 stages planned; the earlier task's stages and notes left the page", refused: false })
  const view = k.view()
  expect(view.plan!.stages.map(s => [s.id, s.status, s.attempts.length, s.earlierPlan, s.items.length])).toEqual([['a', 'planned', 0, false, 0], ['c', 'planned', 0, false, 0]])
  expect([view.notes, view.openStages]).toEqual([[], []])
  expect(view.task).toEqual({ title: 'Fix the review findings', goal: null, by: 'keeper', startedAt: k.host.clock })
  // The earlier task's stages own no metrics and no focus: a new attempt 1 of a starts from zero.
  const measure = JSON.parse(k.host.files.get(`${DIR}/sess/measure.json`)!) as MeasureState
  expect(Object.keys(measure.stages).filter(id => id !== '')).toEqual([])
  expect([measure.focus.lexer!.stages, measure.focus.lexer!.lastStage, measure.focus.lexer!.reads, measure.recent.map(r => r.stageId)]).toEqual([[], null, 2, [null]])

  // The new task's stages run from planned, as the keeper of that session tried.
  expect((await k.call({ op: 'stage', stage: 'a', action: 'start' })).refused).toBe(false)
  // A repeat with new: true starts the plan again rather than answering unchanged.
  expect((await k.call({ op: 'plan', title: 'Fix the review findings', stages: [{ id: 'a', title: 'Read' }], new: true })).text).toBe("session_view: plan ok — plan rev 8: new task, 1 stage planned; the earlier task's stages and notes left the page")
  // new is a boolean.
  expect((await k.call({ op: 'plan', title: 'T', stages: [{ id: 'a', title: 'Read' }], new: 'yes' })).text).toBe('session_view: plan refused — BAD_INPUT: new is not true or false\nhint: new: true or false')

  // Over the narrator's plan: its notes go and the task's time starts again.
  const n = keeper()
  await n.call({ op: 'plan', title: 'Load the state', stages: [{ id: 'z', title: 'Z' }] })
  n.mem.state.view.plan = { rev: 1, source: 'events', stages: [{ id: 'e1', n: 1, title: 'Look around', goal: null, status: 'done', attempts: [], rev: 1, earlierPlan: false, items: [], by: 'narrator' }], replacedAt: null }
  n.mem.state.view.task = { title: 'From events', goal: null, by: 'narrator', startedAt: 0 }
  n.mem.state.view.notes = [{ id: 'n1', stageId: 'e1', attempt: null, text: 'The agent read the parser.', by: 'narrator', at: 0, retold: null, retoldAt: null }]
  n.host.clock += 1_000
  expect((await n.call({ op: 'plan', title: 'Next task', stages: [{ id: 'a', title: 'Read' }], new: true })).text).toBe("session_view: plan ok — plan rev 2: new task, 1 stage planned; the earlier task's stages and notes left the page")
  expect([n.view().notes, n.view().task!.startedAt]).toEqual([[], n.host.clock])

  // Over notes taken without a plan (the keeper's note on the plan is accepted with none): they go too.
  const q = keeper()
  expect((await q.call({ op: 'note', text: 'Fixed the parser.' })).refused).toBe(false)
  q.host.clock += 1_000
  expect((await q.call({ op: 'plan', title: 'Next task', stages: [{ id: 'a', title: 'Read' }], new: true })).text).toBe("session_view: plan ok — plan rev 1: new task, 1 stage planned; the earlier task's stages and notes left the page")
  expect([q.view().notes, q.view().task!.startedAt]).toEqual([[], q.host.clock])
})

test('plan with status: new stages declared done, skipped or running in one call over the narrator\'s plan; two running, a kept stage\'s other status, a second running and an unknown status are refused (session 4sharedFlutter) [SP_SESS_05_01] [SP_SESS_02_02] [SP_SESS_DEC_46]', async () => {
  const k = keeper()
  await k.call({ op: 'plan', title: 'Load the state', stages: [{ id: 'z', title: 'Z' }] })
  const t0 = k.host.clock
  k.mem.state.view.plan = {
    rev: 1, source: 'events', replacedAt: null, stages: [
      { id: 'e1', n: 1, title: 'Read', goal: null, status: 'done', attempts: [], rev: 1, earlierPlan: false, items: [], by: 'narrator' },
      { id: 'e2', n: 2, title: 'Look up', goal: null, status: 'running', attempts: [{ n: 1, startedAt: t0, endedAt: null, status: 'running', reason: null }], rev: 1, earlierPlan: false, items: [], by: 'narrator' },
    ],
  }
  k.mem.state.view.task = { title: 'From events', goal: null, by: 'narrator', startedAt: 0 }
  k.host.clock += 60_000
  const now = k.host.clock
  const r = await k.call({ op: 'plan', title: 'ANDROID-8024', stages: [
    { id: 'a', title: 'Read', status: 'done' }, { id: 'b', title: 'Look up', status: 'skipped' }, { id: 'c', title: 'Review', status: 'running' }, { id: 'd', title: 'Verify' },
  ] })
  expect(r.text).toBe('session_view: plan ok — plan rev 2: 4 stages (0 kept from the earlier plan); status from the input: a done, b skipped, c running')
  expect(k.view().plan!.stages.map(s => [s.id, s.status, s.attempts.map(a => [a.n, a.startedAt, a.endedAt, a.status])])).toEqual([
    ['a', 'done', [[1, now, now, 'done']]], ['b', 'skipped', [[1, now, now, 'skipped']]], ['c', 'running', [[1, now, null, 'running']]], ['d', 'planned', []],
  ])
  expect(runningCount(k.view())).toBe(1)
  expect((await k.call({ op: 'plan', title: 'T', stages: [{ id: 'x', title: 'X', status: 'running' }, { id: 'y', title: 'Y', status: 'running' }] })).text)
    .toBe('session_view: plan refused — BAD_INPUT: at most one stage running\nhint: give status running to one stage at most')
  expect((await k.call({ op: 'plan', title: 'ANDROID-8024', stages: [{ id: 'a', title: 'Read' }, { id: 'c', title: 'Review', status: 'done' }] })).text)
    .toBe('session_view: plan refused — BAD_INPUT: c keeps its status running\nhint: change it with op stage')
  expect((await k.call({ op: 'plan', title: 'ANDROID-8024', stages: [{ id: 'c', title: 'Review' }, { id: 'e', title: 'Fix', status: 'running' }] })).text)
    .toBe('session_view: plan refused — STAGE_BUSY: c is running\nhint: finish c first, or declare e without status running')
  expect((await k.call({ op: 'plan', title: 'T', stages: [{ id: 'x', title: 'X', status: 'half' }] })).text)
    .toBe('session_view: plan refused — BAD_INPUT: stages[0].status "half" is unknown\nhint: status: planned, running, done, skipped or failed')
})

test('stage: start while another runs, done with then, a then that cannot start, a return with and without a reason; progress drops on a return, its reason is a note [SP_SESS_05_01] [SP_SESS_04_01] [SP_SESS_02_02]', async () => {
  const k = keeper()
  await k.call(PLAN)
  await k.call({ op: 'stage', stage: 'a', action: 'start' })
  await k.call({ op: 'stage', stage: 1, action: 'done' })
  await k.call({ op: 'stage', stage: 'b', action: 'start' })

  const busy = await k.call({ op: 'stage', stage: 'c', action: 'start' })
  expect(busy.text).toBe('session_view: stage refused — STAGE_BUSY: b is running\nhint: finish b first, or use then')

  // done b then c: b done, c running, both with new revs.
  const revB = k.stage('b').rev
  const revC = k.stage('c').rev
  const then = await k.call({ op: 'stage', stage: 'b', action: 'done', then: 'c', note: 'Writer works.' })
  expect(then.text).toBe('session_view: stage ok — b done; c running (attempt 1); progress 67%')
  expect([k.stage('b').status, k.stage('c').status]).toEqual(['done', 'running'])
  expect(k.stage('b').rev > revB && k.stage('c').rev > revC && k.stage('b').rev !== k.stage('c').rev).toBe(true)
  expect(k.view().notes.map(n => [n.stageId, n.attempt, n.text])).toEqual([['b', 1, 'Writer works.']])

  // done c then a, a done: the whole call is refused, c still runs.
  const file = k.host.files.get(`${DIR}/sess/view.json`)
  const cannot = await k.call({ op: 'stage', stage: 'c', action: 'done', then: 'a' })
  expect(cannot.text).toBe('session_view: stage refused — BAD_TRANSITION: a is done; start is not allowed\nhint: allowed: return with a reason')
  expect(k.stage('c').status).toBe('running')
  expect(k.host.files.get(`${DIR}/sess/view.json`)).toBe(file)

  // c fails; a return without a reason is refused; a return reopens b as attempt 2 with its reason.
  await k.call({ op: 'stage', stage: 'c', action: 'fail', note: 'Two tests fail.' })
  expect(k.stage('c').attempts[0]).toEqual({ n: 1, startedAt: k.host.clock, endedAt: k.host.clock, status: 'failed', reason: 'Two tests fail.' })
  expect((await k.call({ op: 'stage', stage: 'b', action: 'return' })).text).toBe('session_view: stage refused — REASON_REQUIRED: return needs a reason')
  const ret = await k.call({ op: 'stage', stage: 'b', action: 'return', reason: 'The review failed.' })
  expect(ret.text).toBe('session_view: stage ok — b running (attempt 2); progress 33%')
  expect(k.stage('b').attempts.map(a => [a.n, a.status, a.reason])).toEqual([[1, 'done', null], [2, 'running', 'The review failed.']])
  // The reason is a keeper's note of attempt 2 too: presentation explains the fall of the progress (C_SESS 3.9).
  expect(k.view().notes.slice(-1).map(n => [n.stageId, n.attempt, n.text, n.by])).toEqual([['b', 2, 'The review failed.', 'keeper']])
  // An action into the status the stage has is unchanged.
  expect((await k.call({ op: 'stage', stage: 'b', action: 'start' })).text).toBe('session_view: stage unchanged — b is already running')
})

test('every transition of a stage keeps at most one running stage: the table of 04_01 by status and action [SP_SESS_05_02] [SP_SESS_04_01]', async () => {
  // Each status reached on a stage `x` of its own plan, with `y` running or not.
  const statuses = ['planned', 'running', 'done', 'skipped', 'failed'] as const
  const actions = ['start', 'done', 'skip', 'fail', 'return'] as const
  const reach: Record<(typeof statuses)[number], Record<string, unknown>[]> = {
    planned: [],
    running: [{ op: 'stage', stage: 'x', action: 'start' }],
    done: [{ op: 'stage', stage: 'x', action: 'start' }, { op: 'stage', stage: 'x', action: 'done' }],
    skipped: [{ op: 'stage', stage: 'x', action: 'skip' }],
    failed: [{ op: 'stage', stage: 'x', action: 'start' }, { op: 'stage', stage: 'x', action: 'fail' }],
  }
  const expected: Record<string, string> = {
    'planned start': 'running', 'planned skip': 'skipped', 'running done': 'done', 'running skip': 'skipped', 'running fail': 'failed',
    'done return': 'running', 'skipped return': 'running', 'failed return': 'running',
  }
  for (const status of statuses) {
    for (const yRuns of [false, true]) {
      for (const action of actions) {
        const k = keeper()
        await k.call({ op: 'plan', title: 'T', stages: [{ id: 'x', title: 'X' }, { id: 'y', title: 'Y' }] })
        for (const step of reach[status]) await k.call(step)
        if (yRuns && status !== 'running') await k.call({ op: 'stage', stage: 'y', action: 'start' })
        const before: Stage = k.stage('x')
        const out = await k.call({ op: 'stage', stage: 'x', action, reason: 'again' })
        const after = k.stage('x')
        const where = `${status}${yRuns ? ' (y runs)' : ''} ${action}`
        const to = expected[`${status} ${action}`]
        const busy = yRuns && status !== 'running' && (action === 'start' || action === 'return') && to !== undefined
        if (status === (action === 'start' || action === 'return' ? 'running' : { done: 'done', skip: 'skipped', fail: 'failed' }[action])) {
          expect(out.text.includes(' unchanged — '), where).toBe(true)
        } else if (busy) {
          expect(out.text.includes('STAGE_BUSY: y is running'), where).toBe(true)
          expect(after, where).toEqual(before)
        } else if (to !== undefined) {
          expect([out.refused, after.status], where).toEqual([false, to])
        } else {
          expect(out.text.includes('BAD_TRANSITION'), where).toBe(true)
          expect(after, where).toEqual(before)
        }
        expect(runningCount(k.view()) <= 1, where).toBe(true)
      }
    }
  }
})
