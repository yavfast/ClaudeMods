// [PL_SESS_P2] The measurement on the events of the live probes Q1–Q2 ([SP_SESS_01_04]): the tokens of a stage
// are the main agent's and the subagents' requests without subtraction, a subagent's metrics stay in the
// attempt it was launched in, a turn across a stage boundary splits its tokens by its requests and its time at
// the boundary (the keeper's call on the session's chain); a subagent's node comes
// from its first event (`turn.start` before `agent.spawn` resolves) and its item follows its status.

import { expect, test } from 'claude-code/testing'
import { opAgentPlan, opAgentStage } from '../hooks/session/agentplan'
import { opPlan, opStage } from '../hooks/session/keeper'
import { AGENT_PLAN_AFTER, EVENT_REMIND_MS, KEEPER_EVENTS_MAX } from '../hooks/session/constants'
import { LABELS } from '../hooks/session/labels'
import { MAIN, newTokens, onListed, onReport, onRequest, onSpawn, onTool, onTurnEnd, onTurnStart, onWindow, recover, type TurnMemory } from '../hooks/session/measure'
import {
  AGENT_BRIEF, AGENT_HINT, agentEndEvent, agentRemindAnswer, briefPrompt, commitEvent, commitEventOf, eventReminderDue, isCommit, KEEPER_BRIEF, keeperBrief,
  keeperReminder, markAgentHinted, pendingEvents, remindAnswer, withEnded, withEvent, workSince,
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
  const mem: TurnMemory = { mainTurn: null, agentTurns: {}, turnSeen: false }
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
})

test('reminder with no keeper\'s plan: the narrator\'s stages to confirm with one plan call carrying their status; the bare request without any plan; the page closed (session 4sharedFlutter) [SP_SESS_05_01] [SP_SESS_02_05] [SP_SESS_DEC_43] [SP_SESS_DEC_52]', () => {
  const s = emptyState()
  s.measure.startedAt = 0
  s.measure.activity = [{ kind: 'work', from: 0, to: null }]
  const due = 20 * 60_000
  const ok: { deny?: string; context?: readonly string[]; result?: string } = { result: 'x' }
  expect(remindAnswer('Bash', ok, s, null, due)).toEqual({
    kind: 'time',
    answer: {
      result: 'x',
      context: ['The task has no plan from you. If it takes several steps, declare your plan now with one session_view call (op plan, the stages with their status) — it is your working list, and the session page shows it to the person — then mark each stage with op stage as you go.'],
    },
  })
  const stage = (id: string, n: number, title: string, status: 'done' | 'running' | 'planned') =>
    ({ id, n, title, goal: null, status, attempts: [], rev: 1, earlierPlan: false, items: [], by: 'narrator' as const })
  s.view.plan = { rev: 1, source: 'events', stages: [stage('e1', 1, 'Read the ticket', 'done'), stage('e2', 2, 'Look up native code', 'running'), stage('e3', 3, 'Implement', 'planned')], replacedAt: null }
  expect(remindAnswer('Bash', ok, s, null, due)!.answer.context).toEqual([
    'The task has no plan from you, so the session page shows stages guessed from events: 1 "Read the ticket" done; 2 "Look up native code" running; 3 "Implement" planned. Declare your plan now with one session_view call (op plan, each stage with its status): keep these stages or correct them, then mark each stage with op stage as you go.',
  ])
  // Never with AskUserQuestion's answer or a refusal.
  expect([remindAnswer('AskUserQuestion', ok, s, null, due), remindAnswer('Bash', { deny: 'no' }, s, null, due)]).toEqual([null, null])
})

test('work time: the keeper\'s silence counts only work — a 36 min AskUserQuestion wait is left out; the reminder ends with the state line (session 4sharedFlutter, 46 min) [SP_SESS_05_01] [SP_SESS_02_05] [SP_SESS_DEC_52]', () => {
  const s = emptyState()
  s.measure.startedAt = 0
  const plan = opPlan({ title: 'T', stages: [{ id: 'a', title: 'A', status: 'done' }, { id: 'b', title: 'B', status: 'running' }, { id: 'c', title: 'C' }] }, s, 0)
  if (plan.kind !== 'ok') throw new Error(plan.kind)
  s.view = plan.view
  s.view.keeper.lastCallAt = 0
  const MIN = 60_000
  // 8 min of work, then 36 min of the person's answer to a dialog, then work again.
  s.measure.activity = [{ kind: 'work', from: 0, to: 8 * MIN }, { kind: 'person', from: 8 * MIN, to: 44 * MIN }, { kind: 'work', from: 44 * MIN, to: null }]
  expect(workSince(s.measure, 0, 44 * MIN)).toBe(8 * MIN)
  // After a module reload no interval is open: the main agent's call counts the time since the last one as work.
  const reloaded = { ...s.measure, activity: [{ kind: 'work' as const, from: 0, to: 8 * MIN }, { kind: 'gap' as const, from: 8 * MIN, to: 9 * MIN }] }
  expect(workSince(reloaded, 0, 12 * MIN)).toBe(11 * MIN)
  const ok: { deny?: string; context?: readonly string[] } = {}
  expect(remindAnswer('Read', ok, s, null, 44 * MIN)).toBe(null)
  const later = remindAnswer('Read', ok, s, null, 47 * MIN)
  expect(later!.kind).toBe('time')
  expect(later!.answer.context).toEqual([
    'Your session_view plan was last updated 11 min of work ago. At the next stage boundary or notable result, update it (op stage or note); before you finish, leave no stage planned or running.\nplan: 1 a done · 2 b running · 3 c planned; progress 33%',
  ])
})

test('reminder by events: a subagent\'s end and a commit of the main agent after the keeper\'s last call; only with a keeper\'s plan, at most every EVENT_REMIND_MS; the events the keeper answered go [SP_SESS_05_01] [SP_SESS_02_05] [SP_SESS_02_03] [SP_SESS_DEC_52]', () => {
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
})

test('a commit in a shell command: git at the start of a command with its options, then commit (COMMIT_PATTERN) [SP_SESS_05_01] [SP_SESS_02_03] [SP_SESS_DEC_52]', () => {
  // The rule of §02_03 «Коміт» by words: `commit` ends at whitespace or a separator; `-c` and `-C` take the next word.
  const yes = ['git commit;echo ok', 'git commit&&git push', 'git commit -m x', 'cd x && git commit -m y', 'git -C x commit', 'git -c user.name=a commit -q', 'git --no-pager commit', 'make; git commit', 'a | git commit', '(git commit -m x)', 'ls\ngit commit', 'git commit']
  const no = ['echo git commit', 'git log', 'git -c commit', 'git commitx', 'gitcommit', 'git add . commit', '', 'npm run commit']
  expect(yes.map(isCommit)).toEqual(yes.map(() => true))
  expect(no.map(isCommit)).toEqual(no.map(() => false))
  expect(isCommit(undefined)).toBe(false)
})

test('keeper\'s brief line: beside the person\'s prompt (terminal and VS Code), the page open or not, while no keeper\'s plan stands; never for a plugin\'s, a notification\'s, an unseen prompt or one naming the tool; a command prompt gets it; after `/clear` the earlier session\'s plan does not count [SP_SESS_05_01] [SP_SESS_02_05] [SP_SESS_DEC_43] [SP_SESS_DEC_52]', () => {
  const s = emptyState()
  const typed = { text: 'Work on the ticket', origin: { kind: 'composer' } }
  const DIR = '/home/u/.claude/visual/s1'
  expect(keeperBrief(typed, s, DIR, DIR)).toEqual([KEEPER_BRIEF])
  expect(keeperBrief({ ...typed, origin: { kind: 'sdk' }, context: ['other'] }, s, DIR, DIR)).toEqual(['other', KEEPER_BRIEF])
  expect(KEEPER_BRIEF.includes('mcp__visual__session_view')).toBe(true)
  expect(KEEPER_BRIEF.includes('page is open')).toBe(false)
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
