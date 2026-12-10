// [PL_SESS_P1] The keeper's operations through the tool's whole path (input check, chain, write): the plan's
// replacement with what it keeps ([SP_SESS_02_02]) and the stage's state machine ([SP_SESS_04_01]) with its
// invariant of at most one running stage ([SP_SESS_05_02]).

import { expect, test } from 'claude-code/testing'
import type { SessionIO } from '../hooks/session/port'
import { STATE_MAX } from '../hooks/session/constants'
import { opPlan, opStage } from '../hooks/session/keeper'
import { subNode } from '../hooks/session/measure'
import { SessionMemory } from '../hooks/session/state'
import { runOp } from '../hooks/session/tool'
import { emptyState, type MeasureState, type Stage, type ViewState } from '../hooks/session/types'
import { openFolder } from '../hooks/store'
import { bare, DIR, FakeHost, HOME, NO_PAGE } from './fakehost'

/** The tool over a fake host: its calls, the state file as written. */
function keeper() {
  const host = new FakeHost()
  const mem = new SessionMemory()
  const prepared = new Set<string>()
  const io: SessionIO = { host, folder: () => openFolder(host, HOME, host.session, prepared), agents: async () => [], clients: () => 0, root: async () => undefined, exists: async () => false, ...NO_PAGE }
  const call = async (input: Record<string, unknown>) => bare(await runOp(io, mem, input))
  const raw = (input: Record<string, unknown>) => runOp(io, mem, input)
  const view = () => JSON.parse(host.files.get(`${DIR}/sess/view.json`)!) as ViewState
  const stage = (id: string) => view().plan!.stages.find(s => s.id === id)!
  return { host, mem, call, raw, view, stage }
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
  expect(await k.call({ op: 'item', text: 'x', agentId: 'a1' })).toEqual({ text: 'session_view: item refused — NOT_KEEPER: item belongs to the main agent\nhint: a subagent keeps only its own plan: op plan, stage, note, state; report the rest to the main agent', refused: true })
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
  expect((await k.call({ op: 'plan', title: 'ANDROID-8024', stages: [{ id: 'c', title: 'Review' }, { id: 'e', title: 'Fix', status: 'running' }] })).text)
    .toBe('session_view: plan refused — STAGE_BUSY: c is running\nhint: finish c first (give it status done), or declare e without status running')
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
  expect(cannot.text).toBe('session_view: stage refused — BAD_TRANSITION: a is done; start is not allowed\nhint: allowed: return, restart or reset')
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

test('every transition of a stage keeps at most one running stage: the table of 04_01 by status and action, restart and reset included [SP_SESS_05_02] [SP_SESS_04_01] [SP_SESS_DEC_49]', async () => {
  // Each status reached on a stage `x` of its own plan, with `y` running or not.
  const statuses = ['planned', 'running', 'done', 'skipped', 'failed'] as const
  const actions = ['start', 'done', 'skip', 'fail', 'return', 'restart', 'reset'] as const
  const reach: Record<(typeof statuses)[number], Record<string, unknown>[]> = {
    planned: [],
    running: [{ op: 'stage', stage: 'x', action: 'start' }],
    done: [{ op: 'stage', stage: 'x', action: 'start' }, { op: 'stage', stage: 'x', action: 'done' }],
    skipped: [{ op: 'stage', stage: 'x', action: 'skip' }],
    failed: [{ op: 'stage', stage: 'x', action: 'start' }, { op: 'stage', stage: 'x', action: 'fail' }],
  }
  const expected: Record<string, string> = {
    'planned start': 'running', 'planned skip': 'skipped', 'planned done': 'done', 'planned fail': 'failed',
    'running done': 'done', 'running skip': 'skipped', 'running fail': 'failed', 'running restart': 'planned', 'running reset': 'planned',
    'done return': 'running', 'skipped return': 'running', 'failed return': 'running',
    'done restart': 'planned', 'skipped restart': 'planned', 'failed restart': 'planned', 'done reset': 'planned', 'skipped reset': 'planned', 'failed reset': 'planned',
  }
  const leadsTo: Record<string, string> = { start: 'running', return: 'running', done: 'done', skip: 'skipped', fail: 'failed', restart: 'planned', reset: 'planned' }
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
        if (status === leadsTo[action]) {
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

test('stage without a start in the task\'s plan: done of a planned stage ends it at once beside the running one; then names the stages it passed over (session 4sharedFlutter) [SP_SESS_05_01] [SP_SESS_04_01] [SP_SESS_DEC_49]', async () => {
  const k = keeper()
  await k.call({ op: 'plan', title: 'T', stages: [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }, { id: 'c', title: 'C' }, { id: 'd', title: 'D' }] })
  await k.call({ op: 'stage', stage: 'a', action: 'start' })
  const now = k.host.clock
  expect((await k.call({ op: 'stage', stage: 'd', action: 'done' })).text).toBe('session_view: stage ok — d started and done; progress 25%')
  expect([k.stage('a').status, k.stage('d').status, k.stage('d').attempts.map(a => [a.n, a.startedAt, a.endedAt, a.status])]).toEqual(['running', 'done', [[1, now, now, 'done']]])
  expect((await k.call({ op: 'stage', stage: 'a', action: 'done', then: 'c' })).text)
    .toBe('session_view: stage ok — a done; c running (attempt 1); still planned before c: b; progress 50%')
  expect(runningCount(k.view())).toBe(1)
})

test('restart and reset: restart keeps the attempts and needs a reason, the next attempt takes it; restart of a running stage closes its attempt; reset takes the attempts out, their metrics and nodes to the bucket outside stages [SP_SESS_05_01] [SP_SESS_04_01] [SP_SESS_DEC_49]', async () => {
  const k = keeper()
  await k.call({ op: 'plan', title: 'T', stages: [{ id: 'b', title: 'B' }, { id: 'c', title: 'C' }, { id: 'd', title: 'D' }] })
  await k.call({ op: 'stage', stage: 'b', action: 'start' })
  await k.call({ op: 'stage', stage: 'b', action: 'done' })
  expect((await k.call({ op: 'stage', stage: 'b', action: 'restart' })).text).toBe('session_view: stage refused — REASON_REQUIRED: restart needs a reason')
  expect((await k.call({ op: 'stage', stage: 'b', action: 'restart', reason: 'scope changed' })).text)
    .toBe('session_view: stage ok — b planned (restarted; 1 attempt kept); progress 0%')
  expect([k.stage('b').attempts.length, k.stage('b').restart?.reason]).toEqual([1, 'scope changed'])
  expect(k.view().notes.map(n => [n.stageId, n.attempt, n.text])).toEqual([['b', 2, 'scope changed']])
  // A restart of a planned stage changes nothing; the next start opens attempt 2 with the reason.
  expect((await k.call({ op: 'stage', stage: 'b', action: 'restart', reason: 'again' })).text).toBe('session_view: stage unchanged — b is already planned')
  await k.call({ op: 'stage', stage: 'b', action: 'start' })
  expect([k.stage('b').attempts.map(a => [a.n, a.status, a.reason]), k.stage('b').restart ?? null]).toEqual([[[1, 'done', null], [2, 'running', 'scope changed']], null])
  await k.call({ op: 'stage', stage: 'b', action: 'done', then: 'c' })
  // A restart of the running stage: its attempt closes as skipped with the reason.
  await k.call({ op: 'stage', stage: 'c', action: 'restart', reason: 'wrong branch' })
  expect([k.stage('c').status, k.stage('c').attempts.map(a => [a.status, a.reason])]).toEqual(['planned', [['skipped', 'wrong branch']]])
  // A reset of an ended stage with metrics, a note and a subagent launched in it.
  await k.call({ op: 'stage', stage: 'd', action: 'start' })
  await k.call({ op: 'note', text: 'Found it', stage: 'd' })
  subNode(k.mem.state, 'sub1', 'running', k.host.clock)
  await k.call({ op: 'stage', stage: 'd', action: 'done' })
  expect(k.mem.state.measure.agents.find(a => a.id === 'sub1')!.stageId).toBe('d')
  expect((await k.call({ op: 'stage', stage: 'd', action: 'reset' })).text).toBe('session_view: stage ok — d planned (reset; attempts cleared); progress 33%')
  expect([k.stage('d').status, k.stage('d').attempts]).toEqual(['planned', []])
  expect([k.mem.state.measure.stages.d, k.mem.state.measure.stages['']?.length, k.mem.state.measure.agents.find(a => a.id === 'sub1')!.stageId]).toEqual([undefined, 1, null])
  expect(k.view().notes.filter(n => n.stageId === 'd').map(n => n.attempt)).toEqual([null])
  // A reset of a planned stage without history changes nothing; of one with a restart waiting, it takes the history out.
  expect((await k.call({ op: 'stage', stage: 'd', action: 'reset' })).text).toBe('session_view: stage unchanged — d is already planned')
  expect((await k.call({ op: 'stage', stage: 'c', action: 'reset' })).text).toBe('session_view: stage ok — c planned (reset; attempts cleared); progress 33%')
  expect([k.stage('c').attempts, k.stage('c').restart ?? null]).toEqual([[], null])
  // A restart and a reset of the running stage are stage boundaries: the turn splits there (DEC_19).
  const s = emptyState()
  const declared = opPlan({ title: 'T', stages: [{ id: 'x', title: 'X', status: 'running' }, { id: 'y', title: 'Y' }] }, s, 1)
  if (declared.kind !== 'ok') throw new Error(declared.kind)
  s.view = declared.view
  const restart = opStage({ stage: 'x', action: 'restart', reason: 'r' }, s, 2)
  expect(restart.kind === 'ok' && restart.boundary).toBe(true)
  const started = opStage({ stage: 'x', action: 'start' }, s, 3)
  if (started.kind !== 'ok') throw new Error(started.kind)
  const reset = opStage({ stage: 'x', action: 'reset' }, s, 4)
  expect(reset.kind === 'ok' && reset.boundary).toBe(true)
})

test('moves of kept stages by the statuses of plan: forward in one call, back only by a restart with a reason; one note for the restarts (session 4sharedFlutter) [SP_SESS_05_01] [SP_SESS_02_02] [SP_SESS_DEC_50]', async () => {
  const k = keeper()
  const ids = ['analysis', 'spec', 'implement', 'review', 'test', 'docs', 'commit']
  const stages = (status: Record<string, string> = {}) => ids.map(id => ({ id, title: id, ...(status[id] ? { status: status[id] } : {}) }))
  await k.call({ op: 'plan', title: 'ANDROID-8031', stages: stages({ analysis: 'done', spec: 'done', implement: 'done', review: 'running' }) })
  const r = await k.call({ op: 'plan', title: 'ANDROID-8031', stages: stages({ review: 'done', test: 'done', docs: 'skipped', commit: 'running' }) })
  expect(r.text).toBe('session_view: plan ok — plan rev 2: 7 stages (7 kept from the earlier plan with their status: analysis done, spec done, implement done, review done, test done, docs skipped, commit running); moved: review running → done, test planned → done, docs planned → skipped, commit planned → running')
  expect(runningCount(k.view())).toBe(1)
  expect(k.stage('test').attempts.map(a => [a.status, a.endedAt === a.startedAt])).toEqual([['done', true]])
  expect((await k.call({ op: 'plan', title: 'ANDROID-8031', stages: stages({ analysis: 'running' }) })).text)
    .toBe('session_view: plan refused — BAD_INPUT: analysis is done; it cannot become running\nhint: to redo it use op stage return, or set it to planned with reason to restart it')
  expect((await k.call({ op: 'plan', title: 'ANDROID-8031', stages: stages({ spec: 'planned', implement: 'planned' }) })).text)
    .toBe('session_view: plan refused — REASON_REQUIRED: restarting spec, implement: give reason\nhint: reason: why these stages run again')
  const notes = k.view().notes.length
  const restarted = await k.call({ op: 'plan', title: 'ANDROID-8031', reason: 'offline mode added', stages: stages({ spec: 'planned', implement: 'planned' }) })
  expect(restarted.text).toMatch(/; restarted: spec, implement \(attempts kept\)$/)
  expect([k.stage('spec').status, k.stage('spec').attempts.length, k.stage('spec').restart?.reason]).toEqual(['planned', 1, 'offline mode added'])
  expect(k.view().notes.slice(notes).map(n => [n.stageId, n.text])).toEqual([[null, 'offline mode added']])
})

test('the state line ends each answer of plan, stage and note, a refusal too; a subagent\'s names its own plan [SP_SESS_05_01] [SP_SESS_01_09] [SP_SESS_DEC_51]', async () => {
  const k = keeper()
  expect((await k.raw({ op: 'stage', stage: 'a', action: 'start' })).text.split('\n').pop()).toBe('plan: none from you — declare it with op plan')
  await k.call({ op: 'plan', title: 'T', stages: [{ id: 'a', title: 'A', status: 'done' }, { id: 'b', title: 'B', status: 'done' }, { id: 'c', title: 'C' }] })
  await k.call({ op: 'stage', stage: 'b', action: 'return', reason: 'review failed' })
  await k.call({ op: 'stage', stage: 'c', action: 'done' })
  await k.call({ op: 'stage', stage: 'c', action: 'restart', reason: 'scope changed' })
  const line = 'plan: 1 a done · 2 b running (attempt 2) · 3 c planned (restart); progress 33%'
  expect((await k.raw({ op: 'note', text: 'Looking' })).text.split('\n').pop()).toBe(line)
  const refusal = await k.raw({ op: 'stage', stage: 'a', action: 'start' })
  expect([refusal.refused, refusal.text.split('\n').slice(-2)]).toEqual([true, ['hint: allowed: return, restart or reset', line]])
  expect((await k.raw({ op: 'item', text: 'x' })).text.includes('plan: ')).toBe(false)
  // A plan answer unchanged and refused, and a refusal of the input check, end with it too.
  const again = { op: 'plan', title: 'T', stages: [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }, { id: 'c', title: 'C' }] }
  expect((await k.raw(again)).text).toMatch(/^session_view: plan unchanged — [^\n]*\nplan: 1 a done/)
  expect((await k.raw({ ...again, stages: [{ id: 'a', title: 'A', status: 'running' }, { id: 'b', title: 'B', status: 'running' }] })).text.split('\n').pop()).toBe(line)
  expect((await k.raw({ op: 'stage', stage: 'a' })).text).toMatch(/^session_view: stage refused — BAD_INPUT[^\n]*\nhint: [^\n]*\nplan: 1 a done/)
  await k.raw({ op: 'plan', title: 'Mine', stages: [{ id: 'read', title: 'Read', status: 'running' }], agentId: 'a1' })
  expect((await k.raw({ op: 'note', text: 'Read it', agentId: 'a1' })).text).toMatch(/^session_view: note ok — note n\d+ on read of your own plan\nyour plan: 1 read running$/)
})

test('note edit and remove: only a note of the caller\'s own; an edited text is retold again [SP_SESS_05_01] [SP_SESS_02_02] [SP_SESS_DEC_51]', async () => {
  const k = keeper()
  await k.call(PLAN)
  const id = /note (n\d+)/.exec((await k.call({ op: 'note', text: 'Found the cause' })).text)![1]!
  const note = () => k.mem.state.view.notes.find(n => n.id === id)
  note()!.retold = 'Retold'
  expect((await k.call({ op: 'note', edit: id, text: 'Found the real cause' })).text).toBe(`session_view: note ok — note ${id} edited`)
  expect([note()!.text, note()!.retold]).toEqual(['Found the real cause', null])
  await k.call({ op: 'stage', stage: 'a', action: 'start' })
  expect((await k.call({ op: 'note', edit: id, stage: 'a' })).text).toBe(`session_view: note ok — note ${id} edited`)
  expect([note()!.stageId, note()!.attempt]).toEqual(['a', 1])
  expect((await k.call({ op: 'note', edit: id, stage: null })).text).toBe(`session_view: note ok — note ${id} edited`)
  expect(note()!.stageId).toBe(null)
  expect((await k.call({ op: 'note', edit: id })).text).toBe('session_view: note refused — BAD_INPUT: give text or stage\nhint: note: {edit: id, text?, stage?}')
  expect((await k.call({ op: 'note', text: 'x', remove: id })).text).toMatch(/^session_view: note refused — BAD_INPUT: one of text, edit or remove/)
  k.mem.state.view.notes.push({ id: 'n90', stageId: null, attempt: null, text: 'by the narrator', by: 'narrator', at: 1, retold: null, retoldAt: null })
  expect((await k.call({ op: 'note', edit: 'n90', text: 'mine now' })).text).toBe(`session_view: note refused — UNKNOWN_NOTE: no note n90 of yours\nhint: your newest notes: ${id}`)
  expect((await k.call({ op: 'note', remove: id, agentId: 'a1' })).text).toBe(`session_view: note refused — UNKNOWN_NOTE: no note ${id} of yours\nhint: you have no notes`)
  expect((await k.call({ op: 'note', remove: id })).text).toBe(`session_view: note ok — note ${id} removed`)
  expect(note()).toBe(undefined)
})

test('state: the task\'s view, a stage in full and a subagent\'s own plan; it changes nothing; a long answer drops the oldest notes first [SP_SESS_05_01] [SP_SESS_02_02] [SP_SESS_05_02] [SP_SESS_DEC_51]', async () => {
  const k = keeper()
  await k.call({ op: 'plan', title: 'Ship', stages: [{ id: 'a', title: 'Read', status: 'done' }, { id: 'b', title: 'Write', status: 'running' }, { id: 'c', title: 'Test' }, { id: 'd', title: 'Commit' }] })
  await k.call({ op: 'item', text: 'Fix null check' })
  await k.call({ op: 'item', text: 'Rerun tests' })
  await k.call({ op: 'item', close: 'Rerun tests' })
  for (let i = 1; i <= 10; i++) await k.call({ op: 'note', text: `Note ${i}` })
  const offer = await k.call({ op: 'offer', question: 'Ship it?', options: [{ label: 'Yes' }, { label: 'No' }] })
  const offerId = /— (o\d+) open/.exec(offer.text)![1]!
  await k.raw({ op: 'plan', title: 'Check', stages: [{ id: 'build', title: 'Build', status: 'running' }, { id: 'device', title: 'Device' }], agentId: 'a1' })
  const files = [...k.host.files.entries()].map(([p, c]) => `${p}:${c}`).join('\n')
  const calls = k.mem.state.view.keeper.calls
  k.mem.snapshotDue = false
  const out = await k.raw({ op: 'state' })
  const lines = out.text.split('\n')
  expect(lines[0]).toBe('session_view: state ok — task "Ship"; plan rev 1 from you')
  expect(lines[1]).toBe('plan: 1 a done · 2 b running · 3 c planned · 4 d planned; progress 25%')
  expect(lines[2]).toMatch(/^running: b "Write", attempt 1 for 0 min$/)
  // The open items by time (the subagent's own item too), then the closed ones.
  expect(lines.slice(3, 7).map(l => l.replace(/i\d+/, 'i'))).toEqual(['  items:', '    i open "Fix null check"', '    i open "subagent"', '    i closed "Rerun tests"'])
  expect(lines[7]).toBe('subagents at work:')
  expect(lines[8]).toMatch(/^ {2}a1 ".*" running — its plan: 1 build running · 2 device planned$/)
  expect(lines[9]).toBe(`open offers: ${offerId} "Ship it?"`)
  expect(lines[10]).toBe('recent notes:')
  expect(lines.slice(11, 19).map(l => l.replace(/^ {2}n\d+ /, ''))).toEqual([3, 4, 5, 6, 7, 8, 9, 10].map(i => `b (you, 0 min ago) "Note ${i}"`))
  expect(lines[19]).toBe('page: closed')
  // A stage in full.
  const b = (await k.raw({ op: 'state', stage: 'b' })).text.split('\n')
  expect([b[0], b[1], b[2], b.at(-1)]).toEqual(['session_view: state ok — stage 2 b "Write" running', 'attempts:', '  1 running, started 0 min ago', 'plan: 1 a done · 2 b running · 3 c planned · 4 d planned; progress 25%'])
  expect((await k.raw({ op: 'state', stage: 'x' })).text).toBe('session_view: state refused — UNKNOWN_STAGE: no stage x in the current plan\nhint: stages: a, b, c, d')
  // A subagent's own plan.
  const sub = (await k.raw({ op: 'state', agentId: 'a1' })).text.split('\n')
  expect(sub[0]).toMatch(/^session_view: state ok — your plan "Check" rev \d+$/)
  expect(sub.slice(1, 5)).toEqual(['your plan: 1 build running · 2 device planned', 'stages:', '  1 build "Build" running, attempt 1', '  2 device "Device" planned, attempt 0'])
  // [SP_SESS_05_02] Nothing changed: no file, no keeper's call, no snapshot mark.
  expect([[...k.host.files.entries()].map(([p, c]) => `${p}:${c}`).join('\n'), k.mem.state.view.keeper.calls, k.mem.snapshotDue]).toEqual([files, calls, false])
  // Past STATE_MAX the oldest notes go first, with a counting line.
  for (const n of k.mem.state.view.notes) n.text = 'x'.repeat(290)
  k.mem.state.view.notes.push(...Array.from({ length: 30 }, (_, i) => ({ ...k.mem.state.view.notes[0]!, id: `n${200 + i}` })))
  const stageB = k.mem.state.view.plan!.stages.find(st => st.id === 'b')!
  stageB.items.push(...Array.from({ length: 40 }, (_, i) => ({ id: `i${300 + i}`, text: 'y'.repeat(120), status: 'closed' as const, by: 'keeper' as const, key: null, at: 1, closedAt: 2 })))
  const long = (await k.raw({ op: 'state', stage: 'b' })).text
  expect(long.length <= STATE_MAX + 60).toBe(true)
  expect(long).toMatch(/\n\([1-9]\d* older notes and 0 closed items not shown\)$/)
})
