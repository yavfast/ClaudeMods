// [PL_SESS_P2] The measurement on the events of the live probes Q1–Q2 ([SP_SESS_01_04]): the tokens of a stage
// are the main agent's and the subagents' requests without subtraction, a subagent's metrics stay in the
// attempt it was launched in, a turn across a stage boundary splits its tokens by its requests and its time at
// the boundary (the keeper's call on the session's chain); a subagent's node comes
// from its first event (`turn.start` before `agent.spawn` resolves) and its item follows its status.

import { expect, test } from 'claude-code/testing'
import { opAgentPlan, opAgentStage } from '../hooks/session/agentplan'
import { opPlan, opStage } from '../hooks/session/keeper'
import { AGENT_PLAN_AFTER, EVENT_REMIND_MS, KEEPER_EVENTS_MAX, PLAN_SKILL } from '../hooks/session/constants'
import { LABELS } from '../hooks/session/labels'
import {
  launchWindow, MAIN, newTokens, onListed, onReport, onRequest, onSpawn, onTool, onTurnEnd, onTurnStart, onWindow, recover, type TurnMemory,
} from '../hooks/session/measure'
import {
  AGENT_BRIEF, AGENT_HINT, agentEndEvent, agentRemindAnswer, briefPrompt, commitEvent, commitEventOf, eventReminderDue, isCommit, KEEPER_BRIEF,
  KEEPER_BRIEF_FINISHED, keeperBrief, keeperReminder, markAgentHinted, pendingEvents, remindAnswer, withEnded, withEvent, workSince,
} from '../hooks/session/remind'
import type { SessionIO } from '../hooks/session/port'
import { asMeasure, SessionMemory } from '../hooks/session/state'
import { runOp } from '../hooks/session/tool'
import { type AgentNode, emptyState, type KeeperEvent, type SessionState, type Tokens } from '../hooks/session/types'
import { viewData } from '../hooks/session/viewdata'
import { openFolder } from '../hooks/store'
import { FakeHost, HOME, NO_PAGE } from './fakehost'

const SUB = 'a4ce7a04628ba9c68'

/** Tokens of one request as the probe saw the turn's totals. */
const tokens = (cacheRead: number, output: number, cacheWrite: number): Tokens => ({ input: 12, output, cacheRead, cacheWrite })

function setup(): { s: SessionState; mem: TurnMemory } {
  const s = emptyState()
  const mem: TurnMemory = { mainTurn: null, agentTurns: {}, turnSeen: false, launchAt: null }
  const plan = opPlan({ title: 'Probe', stages: [{ id: 'b', title: 'Read' }, { id: 'c', title: 'Report' }] }, s, 1_000)
  if (plan.kind !== 'ok') throw new Error(`plan: ${plan.kind}`)
  s.view = plan.view
  const start = opStage({ stage: 'b', action: 'start' }, s, 1_100)
  if (start.kind !== 'ok') throw new Error(`start: ${start.kind}`)
  s.view = start.view
  return { s, mem }
}

test('a stage holds the main agent\'s and the subagent\'s tokens without subtraction; a subagent\'s stay in its launch attempt; a turn splits at the boundary', async () => {
  const host = new FakeHost()
  const mem = new SessionMemory()
  const prepared = new Set<string>()
  const io: SessionIO = { host, folder: () => openFolder(host, HOME, host.session, prepared), agents: async () => [], clients: () => 0, root: async () => undefined, exists: async () => false, ...NO_PAGE }
  const at = (t: number) => (host.clock = t)
  const react = (fn: Parameters<SessionMemory['react']>[1]) => mem.react(io, fn)
  at(1_000)
  await runOp(io, mem, { op: 'plan', title: 'Probe', stages: [{ id: 'b', title: 'Read' }, { id: 'c', title: 'Report' }] })
  await runOp(io, mem, { op: 'stage', stage: 'b', action: 'start' })
  const main = tokens(498709, 873, 35661)
  const sub = tokens(519264, 580, 27857)
  await react((s, m) => onTurnStart(s, m, MAIN, 't-main', 1_655))
  await react(s => onTool(s, MAIN, 'Agent', {}, 6_874))
  await react((s, m) => onTurnStart(s, m, SUB, 't-sub', 6_981))
  await react(s => onRequest(s, SUB, sub, 21_000))
  await react(s => onRequest(s, MAIN, main, 25_000))

  const metric = (id: string) => mem.state.measure.stages[id]!.find(a => a.n === 1)!
  expect(metric('b').mainUsage).toEqual(main)
  expect(metric('b').subUsage).toEqual(sub)
  // The main agent's usage holds no subagent's (probe Q2): the stage's total is the plain sum.
  expect(newTokens(metric('b').mainUsage) + newTokens(metric('b').subUsage)).toBe(newTokens(main) + newTokens(sub))

  // A turn across the boundary: the request after `done b then c` goes to c; the subagent's stays in b; the
  // main agent's turn gives b its time up to the boundary and c the rest.
  at(26_000)
  await runOp(io, mem, { op: 'stage', stage: 'b', action: 'done', then: 'c' })
  const late = tokens(1000, 10, 0)
  await react(s => onRequest(s, MAIN, late, 27_000))
  await react(s => onRequest(s, SUB, late, 27_500))
  await react((s, m) => onTurnEnd(s, m, SUB, 't-sub', 14_541, 28_000))
  await react((s, m) => onTurnEnd(s, m, MAIN, 't-main', 32_392, 33_824))
  expect(metric('c').mainUsage).toEqual(late)
  expect(newTokens(metric('c').subUsage)).toBe(0)
  expect(newTokens(metric('b').subUsage)).toBe(newTokens(sub) + newTokens(late))
  expect(metric('b').subTime).toBe(14_541)
  expect([metric('b').mainTime, metric('c').mainTime]).toEqual([26_000 - 1_655, 32_392 - (26_000 - 1_655)])
  // The keeper's marks give the attempt's length.
  expect(metric('b').time).toBe(26_000 - 1_000)
  expect(mem.state.measure.stages['']).toBeUndefined()
})

test('probe Q1: a subagent\'s node comes from its turn.start, agent.spawn completes it, its item follows its status', () => {
  const { s, mem } = setup()
  onTurnStart(s, mem, MAIN, 't-main', 1_655)
  onTurnStart(s, mem, SUB, 't-sub', 6_981)
  const node = s.measure.agents.find(a => a.id === SUB)!
  expect(node.status).toBe('running')
  expect(node.stageId).toBe('b')
  expect(node.attempt).toBe(1)
  expect(node.color).toBe(1)
  const item = () => s.view.plan!.stages[0]!.items.find(it => it.by === 'agent' && it.key === SUB)!
  expect(item().text).toBe('subagent')
  expect(item().status).toBe('open')

  onSpawn(s, SUB, { subagentType: 'Explore', description: 'Read spike docs', background: false }, 6_990)
  expect(node.parent).toBe(MAIN)
  expect(node.type).toBe('Explore')
  expect(node.background).toBe(false)
  expect(item().text).toBe('Read spike docs')
  expect(s.measure.agents.filter(a => a.id === SUB).length).toBe(1)
  // A subagent the first one launched: its parent comes from `agent.spawn`'s `parentAgentId`.
  onTurnStart(s, mem, 'nested', 't-nested', 8_000)
  onSpawn(s, 'nested', { subagentType: 'general-purpose', description: 'Nested', parentAgentId: SUB, background: false }, 8_010)
  expect(s.measure.agents.find(a => a.id === 'nested')!.parent).toBe(SUB)

  onTurnEnd(s, mem, SUB, 't-sub', 14_541, 21_609)
  expect(node.status).toBe('waiting')
  onReport(s, { agentId: SUB, status: 'completed' }, 21_700, LABELS.en.closed)
  expect(node.status).toBe('done')
  expect(item().status).toBe('closed')
  // A run again (`agent.spawn` with `resume`): its turn.start opens the node and its item again.
  onTurnStart(s, mem, SUB, 't-sub-2', 40_000)
  expect(node.status).toBe('running')
  expect(item().status).toBe('open')
})

test('a running node shows its turn in progress: finished turns + now − turnAt; a turn end, a final status and a recovery clear it; a node of an older file has none [SP_SESS_01_07] [SP_SESS_01_13]', () => {
  const { s, mem } = setup()
  const at = (now: number) => viewData(s, null, 'working', 'en', now).agents.map(a => [a.id, a.status, a.time])
  onTurnStart(s, mem, MAIN, 't1', 2_000)
  onTurnStart(s, mem, SUB, 'u1', 3_000)
  // The live run of phase 11: «running · 8 s» in a turn of two minutes — the turn in progress was missing.
  expect(at(8_000)).toEqual([[MAIN, 'running', 6_000], [SUB, 'running', 5_000]])
  onTurnEnd(s, mem, SUB, 'u1', 4_500, 7_500)
  expect(at(9_000)).toEqual([[MAIN, 'running', 7_000], [SUB, 'waiting', 4_500]])
  onTurnStart(s, mem, SUB, 'u2', 9_000)
  onReport(s, { agentId: SUB, status: 'failed' }, 9_500, LABELS.en.closed)
  const sub = s.measure.agents.find(a => a.id === SUB)
  expect([sub?.status, sub?.turnAt]).toEqual(['failed', null])
  // An older measure.json has no turnAt: it loads, and a running node shows its finished turns only.
  const old = JSON.parse(JSON.stringify(s.measure))
  for (const node of old.agents) delete node.turnAt
  const loaded = asMeasure(old)
  expect(loaded === null ? null : loaded.agents.map(a => a.turnAt ?? 'none')).toEqual(['none', 'none'])
  s.measure.savedAt = 9_500
  recover(s, mem, 100_000)
  expect([at(200_000)[0], s.measure.agents.map(a => a.turnAt ?? null)]).toEqual([[MAIN, 'waiting', 0], [null, null]])
})

test('token measure: a minute and every page number count new tokens, never the cache read; the main agent\'s context is its last request\'s input [SP_SESS_05_01] [SP_SESS_02_03] [SP_SESS_DEC_36]', () => {
  const { s, mem } = setup()
  onTurnStart(s, mem, MAIN, 't1', 2_000)
  const first = { input: 10, output: 400, cacheRead: 300_000, cacheWrite: 2_000 }
  onRequest(s, MAIN, first, 60_100)
  expect([newTokens(first), s.measure.minutes.at(-1)!.tokens]).toEqual([2_410, 2_410])
  expect(s.measure.context).toEqual({ tokens: 302_010, window: null, at: 60_100 })
  // [SP_SESS_05_02] The stage's total is the new tokens of its sums; the node keeps all four fields.
  const node = s.measure.agents.find(a => a.id === MAIN)!
  expect([node.usage.cacheRead, newTokens(node.usage)]).toEqual([300_000, 2_410])
  // A subagent's request gives no context of its own.
  onRequest(s, SUB, { input: 5, output: 50, cacheRead: 9_000, cacheWrite: 100 }, 60_200)
  expect(s.measure.context!.tokens).toBe(302_010)
  // The window from the host at the turn's end; a missing or bad one leaves it.
  expect(onWindow(s, 1_000_000, 61_000)).toEqual({ view: false, measure: true })
  expect(onWindow(s, 0, 61_100)).toEqual({ view: false, measure: false })
  expect(onWindow(s, undefined, 61_100)).toEqual({ view: false, measure: false })
  expect(s.measure.context).toEqual({ tokens: 302_010, window: 1_000_000, at: 60_100 })
  // The next request keeps the window; with no context yet, the window comes with zero tokens.
  onRequest(s, MAIN, { input: 1, output: 1, cacheRead: 100, cacheWrite: 0 }, 62_000)
  expect(s.measure.context).toEqual({ tokens: 101, window: 1_000_000, at: 62_000 })
  const fresh = setup()
  onWindow(fresh.s, 200_000, 5_000)
  expect(fresh.s.measure.context).toEqual({ tokens: 0, window: 200_000, at: 5_000 })
})

test('reminder to a subagent: once, after AGENT_PLAN_AFTER calls without a plan, the page open or not; never with a refusal [SP_SESS_05_01] [SP_SESS_02_05] [SP_SESS_DEC_52]', () => {
  const { s, mem } = setup()
  onSpawn(s, SUB, { description: 'Review' }, 2_000)
  onTurnStart(s, mem, SUB, 't-sub', 2_010)
  const none = new Set<string>()
  type Res = { deny?: string; context?: readonly string[]; result?: string }
  const ok: Res = { result: 'x' }
  const withContext: Res = { result: 'x', context: ['other'] }
  const denied: Res = { deny: 'no' }
  for (let i = 1; i < AGENT_PLAN_AFTER; i++) onTool(s, SUB, 'Read', { file_path: `f${i}` }, 2_100 + i)
  expect(agentRemindAnswer(ok, s, SUB, none)).toBe(null)
  onTool(s, SUB, 'Read', { file_path: 'last' }, 2_200)
  expect(agentRemindAnswer(denied, s, SUB, none)).toBe(null)
  expect(agentRemindAnswer(withContext, s, SUB, none)).toEqual({ result: 'x', context: ['other', AGENT_HINT] })
  expect(AGENT_HINT.includes('page is open')).toBe(false)
  // The module's mark at once, the state's on the chain: either stops a second reminder.
  expect(agentRemindAnswer(ok, s, SUB, new Set([SUB]))).toBe(null)
  expect(markAgentHinted(s, SUB)).toEqual({ view: true, measure: false })
  expect(markAgentHinted(s, SUB)).toEqual({ view: false, measure: false })
  expect(agentRemindAnswer(ok, s, SUB, none)).toBe(null)
  // The main agent never gets it; a subagent with a plan or a final node neither.
  for (let i = 0; i < AGENT_PLAN_AFTER; i++) onTool(s, MAIN, 'Read', {}, 3_000 + i)
  expect(agentRemindAnswer(ok, s, MAIN, none)).toBe(null)
  const other = 'b9'
  for (let i = 0; i < AGENT_PLAN_AFTER; i++) onTool(s, other, 'Read', {}, 4_000 + i)
  s.view.agentPlans = [{ agent: other, rev: 9, title: 'x', goal: null, stages: [{ id: 'a', title: 'A', goal: null, status: 'planned', attempt: 0, startedAt: null, endedAt: null, reason: null }], at: 1, updatedAt: 1 }]
  expect(agentRemindAnswer(ok, s, other, none)).toBe(null)
  s.view.agentPlans = []
  onReport(s, { agentId: other, status: 'completed' }, 5_000, LABELS.en.closed)
  expect(agentRemindAnswer(ok, s, other, none)).toBe(null)
})

test('the brief line: appended to a subagent\'s launch prompt, the page open or not; never twice, never to a resumed run or an empty prompt [SP_SESS_05_01] [SP_SESS_02_05] [SP_SESS_DEC_35] [SP_SESS_DEC_52]', () => {
  expect(briefPrompt('Review the parser.  \n', false)).toBe(`Review the parser.\n\n${AGENT_BRIEF}`)
  expect(AGENT_BRIEF.includes('mcp__visual__session_view')).toBe(true)
  // A resumed run (the host ignores a rewrite), an empty prompt, a prompt that already names the tool, a prompt that
  // is no text: unchanged.
  expect([briefPrompt('Go on.', true), briefPrompt('   ', false), briefPrompt('Keep your plan with session_view.', false), briefPrompt(undefined, false)])
    .toEqual([null, null, null, null])
  // A rewritten prompt names the tool: a second pass leaves it.
  expect(briefPrompt(briefPrompt('x', false), false)).toBe(null)
  // A path with the word is not the tool's name: named-values may have put it into the prompt as a constant.
  expect(briefPrompt('Read docs/session_view.sp.md and mods/session_view/a.ts.', false)?.endsWith(AGENT_BRIEF)).toBe(true)
})

test('reminder with no keeper\'s plan: the narrator\'s stages to confirm with one plan call carrying their status; the bare request without any plan; for a finished plan the request for a new one; all name the skill; not again before REMIND_EVERY_MS; the page closed (session 4sharedFlutter) [SP_SESS_05_01] [SP_SESS_02_05] [SP_SESS_DEC_43] [SP_SESS_DEC_52] [SP_SESS_DEC_54] [C_SESS_DEC_35]', () => {
  const s = emptyState()
  s.measure.startedAt = 0
  s.measure.activity = [{ kind: 'work', from: 0, to: null }]
  const due = 20 * 60_000
  const ok: { deny?: string; context?: readonly string[]; result?: string } = { result: 'x' }
  expect(remindAnswer('Bash', ok, s, null, due)).toEqual({
    answer: {
      result: 'x',
      context: [`The task has no plan from you. If it takes several steps, open the skill ${PLAN_SKILL} and declare your plan now with one session_view call (op plan, the stages with their status) — it is your working list, and the session page shows it to the person — then mark each stage boundary when it happens. If, having read the skill, you will keep no plan, tell the person in your reply why and what would make you.`],
    },
    kind: 'time',
  })
  // Not again before REMIND_EVERY_MS (15 min) since the last one.
  s.view.keeper.lastRemindAt = due
  expect([remindAnswer('Bash', ok, s, null, due + 14 * 60_000), remindAnswer('Bash', ok, s, null, due + 15 * 60_000) !== null]).toEqual([null, true])
  s.view.keeper.lastRemindAt = null
  const stage = (id: string, n: number, title: string, status: 'done' | 'running' | 'planned') =>
    ({ id, n, title, goal: null, status, attempts: [], rev: 1, earlierPlan: false, items: [], by: 'narrator' as const })
  s.view.plan = { rev: 1, source: 'events', stages: [stage('e1', 1, 'Read the ticket', 'done'), stage('e2', 2, 'Look up native code', 'running'), stage('e3', 3, 'Implement', 'planned')], replacedAt: null }
  expect(remindAnswer('Bash', ok, s, null, due)!.answer.context).toEqual([
    `The task has no plan from you, so the session page shows stages guessed from events: 1 "Read the ticket" done; 2 "Look up native code" running; 3 "Implement" planned. Declare your plan now with one session_view call (op plan, each stage with its status): keep these stages or correct them, then mark each stage boundary when it happens. The skill ${PLAN_SKILL} says how.`,
  ])
  // Never with AskUserQuestion's answer or a refusal.
  expect([remindAnswer('AskUserQuestion', ok, s, null, due), remindAnswer('Bash', { deny: 'no' }, s, null, due)]).toEqual([null, null])
  // [C_SESS_DEC_35] The keeper's finished plan (no stage planned or running) counts as none: the request for a new plan.
  const done = opPlan({ title: 'T', stages: [{ id: 'a', title: 'A', status: 'done' }, { id: 'b', title: 'B', status: 'skipped' }] }, s, 0)
  if (done.kind !== 'ok') throw new Error(done.kind)
  s.view = done.view
  s.view.keeper.lastCallAt = 0
  expect(remindAnswer('Bash', ok, s, null, due)!.answer.context).toEqual([
    `Your session_view plan is finished: no stage is planned or running. If you have moved on to a new task of several steps, declare its plan now with one session_view call (op plan, new: true, the stages with their status), then mark each stage boundary when it happens. The skill ${PLAN_SKILL} says how.`,
  ])
})

test('work time: the silence counts only work — a 36 min AskUserQuestion wait is left out; without a keeper\'s plan the reminder «no plan» comes after 10 min of work, with one none at all (sessions 4sharedFlutter, 46 min, and ANDROID-7987) [SP_SESS_05_01] [SP_SESS_02_05] [SP_SESS_DEC_52] [SP_SESS_DEC_54]', () => {
  const s = emptyState()
  s.measure.startedAt = 0
  const MIN = 60_000
  // 8 min of work, then 36 min of the person's answer to a dialog, then work again.
  s.measure.activity = [{ kind: 'work', from: 0, to: 8 * MIN }, { kind: 'person', from: 8 * MIN, to: 44 * MIN }, { kind: 'work', from: 44 * MIN, to: null }]
  expect(workSince(s.measure, 0, 44 * MIN)).toBe(8 * MIN)
  // After a module reload no interval is open: the main agent's call counts the time since the last one as work.
  const reloaded = { ...s.measure, activity: [{ kind: 'work' as const, from: 0, to: 8 * MIN }, { kind: 'gap' as const, from: 8 * MIN, to: 9 * MIN }] }
  expect(workSince(reloaded, 0, 12 * MIN)).toBe(11 * MIN)
  const ok: { deny?: string; context?: readonly string[] } = {}
  // No keeper's plan: 8 min of work — none yet; 3 min more — the reminder «no plan».
  expect(remindAnswer('Read', ok, s, null, 44 * MIN)).toBe(null)
  expect(remindAnswer('Read', ok, s, null, 47 * MIN)!.answer.context![0]).toMatch(/^The task has no plan from you\./)
  // A keeper's open plan, 44 min of work without a session_view call: no reminder by time, at any call.
  const plan = opPlan({ title: 'T', stages: [{ id: 'a', title: 'A', status: 'done' }, { id: 'b', title: 'B', status: 'running' }, { id: 'c', title: 'C' }] }, s, 0)
  if (plan.kind !== 'ok') throw new Error(plan.kind)
  s.view = plan.view
  s.view.keeper.lastCallAt = 0
  s.measure.activity = [{ kind: 'work', from: 0, to: null }]
  expect([remindAnswer('Read', ok, s, null, 44 * MIN), remindAnswer('Bash', ok, s, null, 90 * MIN)]).toEqual([null, null])
})

test('reminder by events: a subagent\'s end and a commit of the main agent after the keeper\'s last call; only with the keeper\'s open plan, at most every EVENT_REMIND_MS; the events the keeper answered go [SP_SESS_05_01] [SP_SESS_02_05] [SP_SESS_02_03] [SP_SESS_DEC_52] [SP_SESS_DEC_54]', () => {
  const s = emptyState()
  s.measure.startedAt = 0
  s.measure.activity = [{ kind: 'work', from: 0, to: null }]
  const ok: { deny?: string; context?: readonly string[] } = {}
  const node = { id: 'a1', description: 'Device regression check', type: 'general-purpose', status: 'done' } as AgentNode
  // Without a keeper's plan the events give no reminder and go.
  expect(eventReminderDue([agentEndEvent(node, 1_000)], s, null, 2_000)).toBe(null)
  expect(pendingEvents([agentEndEvent(node, 1_000)], s)).toEqual([])
  const plan = opPlan({ title: 'T', stages: [{ id: 'build', title: 'Build', status: 'running' }, { id: 'device', title: 'Device' }] }, s, 0)
  if (plan.kind !== 'ok') throw new Error(plan.kind)
  s.view = plan.view
  s.view.keeper.lastCallAt = 500
  const events = pendingEvents([agentEndEvent(node, 1_000)], s)
  const r = remindAnswer('Read', ok, s, null, 2_000, events)
  expect(r!.kind).toBe('events')
  expect(r!.answer.context).toEqual([
    'Since your last session_view update: the subagent "Device regression check" ended: done. If a stage ended or a result came, mark it now (op stage done, then the next; op note for the result).\nplan: 1 build running · 2 device planned; progress 0%',
  ])
  // The keeper called after the event: it goes.
  s.view.keeper.lastCallAt = 1_500
  expect(pendingEvents([agentEndEvent(node, 1_000)], s)).toEqual([])
  // A second event within EVENT_REMIND_MS of the last reminder waits.
  s.view.keeper.lastRemindAt = 2_000
  expect(eventReminderDue([commitEvent(2_500)], s, null, 2_000 + EVENT_REMIND_MS - 1)).toBe(null)
  expect(eventReminderDue([commitEvent(2_500)], s, null, 2_000 + EVENT_REMIND_MS)).toMatch(/^Since your last session_view update: a commit was made\./)
  // The commit of the main agent's Bash call: neither refused nor failed; a subagent's is no event.
  expect(commitEventOf('Bash', MAIN, { command: 'cd x && git commit -m y' }, {}, 7)).toEqual({ kind: 'commit', text: 'a commit was made', at: 7 })
  expect([
    commitEventOf('Bash', MAIN, { command: 'git commit -m y' }, { isError: true }, 7),
    commitEventOf('Bash', MAIN, { command: 'git commit -m y' }, { deny: 'no' }, 7),
    commitEventOf('Bash', 'a1', { command: 'git commit -m y' }, {}, 7),
    commitEventOf('Read', MAIN, { command: 'git commit' }, {}, 7),
  ]).toEqual([null, null, null, null])
  // The hook's whole step (rule STRUCT-02): a commit of this call joins, a reminder by events empties the list.
  s.view.keeper.lastRemindAt = null
  s.view.keeper.lastCallAt = 3_000
  const step = keeperReminder([], s, null, 'Bash', MAIN, { command: 'git commit -m z' }, {}, 4_000)
  expect([step.reminded?.kind, step.events]).toEqual(['events', []])
  const quiet = keeperReminder([], s, 4_000, 'Bash', MAIN, { command: 'git commit -m z' }, {}, 4_500)
  expect([quiet.reminded, quiet.events.map(e => e.kind)]).toEqual([null, ['commit']])
  expect(withEnded([], [node, { ...node, description: '', type: 'Explore' }], 5).map(e => e.text)).toEqual(['the subagent "Device regression check" ended: done', 'the subagent "Explore" ended: done'])
  // KEEPER_EVENTS_MAX: the oldest go.
  let list: KeeperEvent[] = []
  for (let i = 0; i < KEEPER_EVENTS_MAX + 2; i++) list = withEvent(list, commitEvent(i))
  expect(list.map(e => e.at)).toEqual(Array.from({ length: KEEPER_EVENTS_MAX }, (_, i) => i + 2))
  // [C_SESS_DEC_35] A finished plan gives no reminder by events: the brief line and the reminder «no plan» ask for a new one.
  const fin = emptyState()
  const all = opPlan({ title: 'T', stages: [{ id: 'a', title: 'A', status: 'done' }] }, fin, 0)
  if (all.kind !== 'ok') throw new Error(all.kind)
  fin.view = all.view
  expect([pendingEvents([commitEvent(5)], fin), eventReminderDue([commitEvent(5)], fin, null, 10 * EVENT_REMIND_MS)]).toEqual([[], null])
})

test('a commit in a shell command: git at the start of a command with its options, then commit (COMMIT_PATTERN) [SP_SESS_05_01] [SP_SESS_02_03] [SP_SESS_DEC_52]', () => {
  // The rule of §02_03 «Коміт» by words: `commit` ends at whitespace or a separator; `-c` and `-C` take the next word.
  const yes = ['git commit;echo ok', 'git commit&&git push', 'git commit -m x', 'cd x && git commit -m y', 'git -C x commit', 'git -c user.name=a commit -q', 'git --no-pager commit', 'make; git commit', 'a | git commit', '(git commit -m x)', 'ls\ngit commit', 'git commit']
  const no = ['echo git commit', 'git log', 'git -c commit', 'git commitx', 'gitcommit', 'git add . commit', '', 'npm run commit']
  expect(yes.map(isCommit)).toEqual(yes.map(() => true))
  expect(no.map(isCommit)).toEqual(no.map(() => false))
  expect(isCommit(undefined)).toBe(false)
})

test('keeper\'s brief line: beside the person\'s prompt (terminal and VS Code), the page open or not, while no keeper\'s open plan stands; never for a plugin\'s, a notification\'s, an unseen prompt or one naming the tool; a command prompt gets it; after `/clear` the earlier session\'s plan does not count; a finished plan gets the line for a new plan [SP_SESS_05_01] [SP_SESS_02_05] [SP_SESS_DEC_43] [SP_SESS_DEC_52] [C_SESS_DEC_35]', () => {
  const s = emptyState()
  const typed = { text: 'Work on the ticket', origin: { kind: 'composer' } }
  const DIR = '/home/u/.claude/visual/s1'
  expect(keeperBrief(typed, s, DIR, DIR)).toEqual([KEEPER_BRIEF])
  expect(keeperBrief({ ...typed, origin: { kind: 'sdk' }, context: ['other'] }, s, DIR, DIR)).toEqual(['other', KEEPER_BRIEF])
  expect(KEEPER_BRIEF.includes('mcp__visual__session_view')).toBe(true)
  expect(KEEPER_BRIEF.includes('page is open')).toBe(false)
  // [SP_SESS_DEC_54] It names the skill and the boundary in the same step as the keeper's other records.
  expect([KEEPER_BRIEF.includes(`open the skill ${PLAN_SKILL}`), KEEPER_BRIEF.includes('in the same step as your other records')]).toEqual([true, true])
  // [C_SESS_DEC_40] It ends with what the request to open the skill is owed.
  expect(KEEPER_BRIEF.endsWith('in the same step as your other records of it. If, having read the skill, you will keep no plan, tell the person in your reply why and what would make you.)')).toBe(true)
  // A command prompt (`/dev-flow do <URL>` started the 4sharedFlutter session) is the person's words too.
  const command = { text: '/dev-flow do https://tracker/T-1', command: { name: 'dev-flow', args: 'do https://tracker/T-1' }, origin: { kind: 'sdk' } }
  expect(keeperBrief(command, s, DIR, DIR)).toEqual([KEEPER_BRIEF])
  expect([
    keeperBrief({ ...typed, origin: { kind: 'plugin' } }, s, DIR, DIR),
    keeperBrief({ ...typed, origin: { kind: 'task-notification' } }, s, DIR, DIR),
    keeperBrief({ ...typed, isMeta: true }, s, DIR, DIR),
    keeperBrief({ ...typed, text: 'Keep your plan with session_view' }, s, DIR, DIR),
  ]).toEqual([null, null, null, null])
  const plan = opPlan({ title: 'T', stages: [{ id: 'a', title: 'A' }] }, s, 1_000)
  if (plan.kind !== 'ok') throw new Error(plan.kind)
  s.view = plan.view
  expect(keeperBrief(typed, s, DIR, DIR)).toBe(null)
  // A prompt after `/clear`: the loaded state is the earlier session's, its keeper's plan does not count; nor with no folder.
  expect([keeperBrief(typed, s, `${DIR}-next`, DIR), keeperBrief(typed, s, null, DIR)]).toEqual([[KEEPER_BRIEF], [KEEPER_BRIEF]])
  // [C_SESS_DEC_35] The keeper's finished plan counts as none: the line asks for a new plan (`new: true`).
  const finished = opStage({ stage: 'a', action: 'done' }, s, 2_000)
  if (finished.kind !== 'ok') throw new Error(finished.kind)
  s.view = finished.view
  expect(keeperBrief(typed, s, DIR, DIR)).toEqual([KEEPER_BRIEF_FINISHED])
  expect([KEEPER_BRIEF_FINISHED.includes('new: true'), KEEPER_BRIEF_FINISHED.includes(PLAN_SKILL), KEEPER_BRIEF_FINISHED.includes('mcp__visual__session_view')]).toEqual([true, true, true])
  expect(s.view.keeper.lastRemindAt).toBe(null)
})

test('a subagent plan that works on: the report closes it, the next turn of the same agent opens what the mod closed; the agent goes on without refusals (session 4sharedFlutter, P7) [SP_SESS_05_01] [SP_SESS_02_29] [SP_SESS_05_02] [SP_SESS_DEC_48]', () => {
  const { s, mem } = setup()
  const BG = 'a64d0456eb922bf64'
  onSpawn(s, BG, { description: 'Device regression check', background: true }, 2_000)
  onTurnStart(s, mem, BG, 't1', 2_010)
  const declared = opAgentPlan({ title: 'Check', stages: [{ id: 'read', title: 'Read', status: 'done' }, { id: 'build', title: 'Build', status: 'running' }, { id: 'device', title: 'Device' }, { id: 'logs', title: 'Logs' }] }, s, 2_100, BG)
  if (declared.kind !== 'ok') throw new Error(declared.kind)
  s.view = declared.view
  const stages = () => s.view.agentPlans!.find(p => p.agent === BG)!.stages.map(st => [st.id, st.status, st.attempt, st.auto ?? null])
  onTurnEnd(s, mem, BG, 't1', 990, 3_000)
  onReport(s, { agentId: BG, status: 'completed' }, 3_010, LABELS.en.closed)
  expect(stages()).toEqual([['read', 'done', 1, null], ['build', 'done', 1, 'running'], ['device', 'skipped', 1, 'planned'], ['logs', 'skipped', 1, 'planned']])
  // Woken by its background task: the next turn opens what the mod closed; read stays done.
  onTurnStart(s, mem, BG, 't2', 5_000)
  expect(stages()).toEqual([['read', 'done', 1, null], ['build', 'running', 1, null], ['device', 'planned', 0, null], ['logs', 'planned', 0, null]])
  const go = opAgentStage({ stage: 'build', action: 'done', then: 'device' }, s, 5_100, BG)
  expect(go.kind === 'ok' ? go.summary : go).toBe('build done; device running (attempt 1); progress 50%')
  // The host's list still names it completed while its turn runs: the node and its plan stay open.
  onListed(s, [{ id: BG, status: 'completed' }], 5_200, LABELS.en.closed)
  expect(stages()[2]).toEqual(['device', 'running', 1, null])
  // Closed again; meanwhile another stage runs when it opens: the stage closed while running is planned again, as before its start.
  onTurnEnd(s, mem, BG, 't2', 900, 6_000)
  onReport(s, { agentId: BG, status: 'completed' }, 6_010, LABELS.en.closed)
  s.view.agentPlans!.find(p => p.agent === BG)!.stages.find(st => st.id === 'logs')!.status = 'running'
  onTurnStart(s, mem, BG, 't3', 7_000)
  const device = s.view.agentPlans!.find(p => p.agent === BG)!.stages.find(st => st.id === 'device')!
  expect([device.status, device.attempt, device.startedAt, device.endedAt, device.auto]).toEqual(['planned', 0, null, null, null])
})

/**
 * [SP_SESS_02_03] «Переприв'язка субагента»: a session whose plan runs `a` within the main agent's turn; `call` is the
 * hook's step of a main call (the launch window, then the call's measure), `launch` a background subagent's launch.
 */
async function windowSetup(stages: { id: string; title: string }[] = [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }]) {
  const host = new FakeHost()
  const mem = new SessionMemory()
  const prepared = new Set<string>()
  const io: SessionIO = { host, folder: () => openFolder(host, HOME, host.session, prepared), agents: async () => [], clients: () => 0, root: async () => undefined, exists: async () => false, ...NO_PAGE }
  const react = (fn: Parameters<SessionMemory['react']>[1]) => mem.react(io, fn)
  host.clock = 1_000
  await runOp(io, mem, { op: 'plan', title: 'Review', stages })
  await runOp(io, mem, { op: 'stage', stage: 'a', action: 'start' })
  await react((s, m) => onTurnStart(s, m, MAIN, 't-main', 1_100))
  const call = (tool: string, at: number, input: Record<string, unknown> = {}) => react((s, m) => {
    launchWindow(m, MAIN, tool, at)
    return onTool(s, MAIN, tool, input, at)
  })
  const launch = async (id: string, description: string, at: number) => {
    await call('Agent', at, { description })
    await react((s, m) => onTurnStart(s, m, id, `t-${id}`, at + 50))
    await react(s => onSpawn(s, id, { subagentType: 'general-purpose', description, background: true }, at + 60))
  }
  return { host, mem, io, react, call, launch }
}

test('a subagent launched just before the boundary moves into the stage the next session_view call starts: node, item, metrics, action notes and its plan notes; the answer names it (session ANDROID-7987) [SP_SESS_05_01] [SP_SESS_02_03] [SP_SESS_DEC_53] [C_SESS_DEC_36]', async () => {
  const { host, mem, io, react, launch } = await windowSetup()
  const REVIEWER = 'ade40efb38fb944ec'
  await launch(REVIEWER, 'Pre-commit review round 1', 2_000)
  // Two calls and a request of the subagent, its own plan with a note, a turn that ended (background: it waits).
  await react(s => onTool(s, REVIEWER, 'Read', { file_path: '/p/a.ts', description: 'Read the diff' }, 2_100))
  await react(s => onTool(s, REVIEWER, 'Grep', { pattern: 'x' }, 2_200))
  const used = tokens(1_000, 50, 200)
  await react(s => onRequest(s, REVIEWER, used, 2_300))
  await runOp(io, mem, { op: 'plan', title: 'Review', stages: [{ id: 'diff', title: 'Diff', status: 'running' }], agentId: REVIEWER })
  await runOp(io, mem, { op: 'note', text: 'Two findings in the parser.', agentId: REVIEWER })
  await react((s, m) => onTurnEnd(s, m, REVIEWER, `t-${REVIEWER}`, 900, 2_950))
  host.clock = 3_000
  const answer = await runOp(io, mem, { op: 'stage', stage: 'a', action: 'done', then: 'b' })
  expect(answer.text.split('\n')[0]).toMatch(/; moved to b: subagent "Pre-commit review round 1"$/)
  const s = mem.state
  const node = s.measure.agents.find(n => n.id === REVIEWER)!
  expect([node.stageId, node.attempt]).toEqual(['b', 1])
  const items = (id: string) => s.view.plan!.stages.find(st => st.id === id)!.items.filter(it => it.by === 'agent').map(it => [it.key, it.text])
  expect([items('a'), items('b')]).toEqual([[], [[REVIEWER, 'Pre-commit review round 1']]])
  const metric = (id: string) => s.measure.stages[id]!.find(m => m.n === 1)!
  expect([metric('b').subUsage, metric('b').subTime, metric('b').tools]).toEqual([used, 900, 2])
  // The attempt of a keeps the main agent's own call (`Agent`) and nothing of the subagent's.
  expect([newTokens(metric('a').subUsage), metric('a').subTime, metric('a').tools]).toEqual([0, 0, 1])
  expect((s.measure.actions ?? []).filter(m => m.agent === REVIEWER).map(m => [m.stageId, m.attempt])).toEqual([['b', 1], ['b', 1]])
  expect((s.measure.actions ?? []).filter(m => m.agent === MAIN).map(m => m.stageId)).toEqual(['a'])
  expect(s.view.notes.filter(n => n.agent === REVIEWER).map(n => [n.stageId, n.attempt])).toEqual([['b', 1]])
})

test('no move: another main call after the launch, a subagent that ended, a main turn end between, a boundary into the bucket "", a subagent\'s own stage call [SP_SESS_05_01] [SP_SESS_02_03] [SP_SESS_DEC_53]', async () => {
  const SUB1 = 'a1'
  type Window = Awaited<ReturnType<typeof windowSetup>>
  const after = async (between: (w: Window) => Promise<unknown>, input: Record<string, unknown> = { op: 'stage', stage: 'a', action: 'done', then: 'b' }) => {
    const w = await windowSetup()
    await w.launch(SUB1, 'Review', 2_000)
    await between(w)
    w.host.clock = 3_000
    const answer = await runOp(w.io, w.mem, input)
    return [answer.text.includes('moved to'), w.mem.state.measure.agents.find(n => n.id === SUB1)!.stageId]
  }
  // `Agent`, then `Read`: the window closed.
  expect(await after(w => w.call('Read', 2_500, { file_path: '/p/x.ts' }))).toEqual([false, 'a'])
  // The subagent ended before the call (a launch in the foreground returns with its end).
  expect(await after(w => w.react(s => onReport(s, { agentId: SUB1, status: 'completed' }, 2_500, LABELS.en.closed)))).toEqual([false, 'a'])
  // The main agent's turn ended between the launch and the call.
  expect(await after(w => w.react((s, m) => onTurnEnd(s, m, MAIN, 't-main', 1_000, 2_500)))).toEqual([false, 'a'])
  // `stage done a` without `then`: the bucket "" is no stage to move into.
  expect(await after(async () => undefined, { op: 'stage', stage: 'a', action: 'done' })).toEqual([false, 'a'])
  // The subagent's own `stage` call: its plan, not the task's.
  expect(await after(
    w => runOp(w.io, w.mem, { op: 'plan', title: 'R', stages: [{ id: 'x', title: 'X' }], agentId: SUB1 }),
    { op: 'stage', stage: 'x', action: 'start', agentId: SUB1 },
  )).toEqual([false, 'a'])
})

test('several launches: two Agent calls in a row, then plan with b running, then stage done b then c — both subagents in b, then both in c; a second launch keeps the window\'s start, a subagent\'s call leaves it; a launch with no stage running moves from the bucket "" with its tokens [SP_SESS_05_01] [SP_SESS_02_03] [SP_SESS_DEC_53]', async () => {
  const w = await windowSetup([{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }, { id: 'c', title: 'C' }])
  await w.launch('s1', 'Review the parser', 2_000)
  await w.launch('s2', 'Review the tests', 2_100)
  expect(w.mem.launchAt).toBe(2_000)
  await w.react((s, m) => {
    launchWindow(m, 's1', 'Read', 2_200)
    return onTool(s, 's1', 'Read', {}, 2_200)
  })
  expect(w.mem.launchAt).toBe(2_000)
  w.host.clock = 3_000
  const first = await runOp(w.io, w.mem, { op: 'plan', title: 'Review', stages: [{ id: 'a', title: 'A', status: 'done' }, { id: 'b', title: 'B', status: 'running' }, { id: 'c', title: 'C' }] })
  expect(first.text.split('\n')[0]).toMatch(/; moved to b: subagent "Review the parser", subagent "Review the tests"$/)
  const stages = () => w.mem.state.measure.agents.filter(n => n.id !== MAIN).map(n => n.stageId)
  expect(stages()).toEqual(['b', 'b'])
  w.host.clock = 4_000
  const second = await runOp(w.io, w.mem, { op: 'stage', stage: 'b', action: 'done', then: 'c' })
  expect(second.text.split('\n')[0]).toMatch(/; moved to c: subagent "Review the parser", subagent "Review the tests"$/)
  expect(stages()).toEqual(['c', 'c'])
  // From the bucket "": a main call closes the window, c ends with no stage after it, a launch, then c returns.
  await w.call('Read', 4_500, { file_path: '/p/x.ts' })
  w.host.clock = 4_600
  await runOp(w.io, w.mem, { op: 'stage', stage: 'c', action: 'done' })
  await w.launch('s3', 'Review the docs', 5_000)
  const used = tokens(2_000, 40, 100)
  await w.react(s => onRequest(s, 's3', used, 5_100))
  expect(w.mem.state.measure.agents.find(n => n.id === 's3')!.stageId).toBe(null)
  w.host.clock = 5_200
  const third = await runOp(w.io, w.mem, { op: 'stage', stage: 'c', action: 'return', reason: 'docs check' })
  expect(third.text.split('\n')[0]).toMatch(/; moved to c: subagent "Review the docs"$/)
  const s3 = w.mem.state.measure.agents.find(n => n.id === 's3')!
  expect([s3.stageId, s3.attempt, stages().slice(0, 2)]).toEqual(['c', 2, ['c', 'c']])
  const metrics = w.mem.state.measure.stages
  expect([newTokens(metrics['']!.find(x => x.n === 1)!.subUsage), newTokens(metrics['c']!.find(x => x.n === 2)!.subUsage)]).toEqual([0, newTokens(used)])
})
