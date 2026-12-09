// [PL_SESS_P2] The measurement on the events of the live probes Q1–Q2 ([SP_SESS_01_04]): the tokens of a stage
// are the main agent's and the subagents' requests without subtraction, a subagent's metrics stay in the
// attempt it was launched in, a turn across a stage boundary splits its tokens by its requests and its time at
// the boundary (the keeper's call on the session's chain); a subagent's node comes
// from its first event (`turn.start` before `agent.spawn` resolves) and its item follows its status.

import { expect, test } from 'claude-code/testing'
import { opPlan, opStage } from '../hooks/session/keeper'
import { AGENT_PLAN_AFTER } from '../hooks/session/constants'
import { LABELS } from '../hooks/session/labels'
import { MAIN, newTokens, onReport, onRequest, onSpawn, onTool, onTurnEnd, onTurnStart, onWindow, recover, type TurnMemory } from '../hooks/session/measure'
import { AGENT_BRIEF, AGENT_HINT, agentRemindAnswer, briefPrompt, KEEPER_BRIEF, keeperBrief, markAgentHinted, remindAnswer } from '../hooks/session/remind'
import type { SessionIO } from '../hooks/session/port'
import { asMeasure, SessionMemory } from '../hooks/session/state'
import { runOp } from '../hooks/session/tool'
import { emptyState, type SessionState, type Tokens } from '../hooks/session/types'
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

test('reminder to a subagent: once, after AGENT_PLAN_AFTER calls without a plan, while the page is open; never with a refusal [SP_SESS_05_01] [SP_SESS_02_05]', () => {
  const { s, mem } = setup()
  onSpawn(s, SUB, { description: 'Review' }, 2_000)
  onTurnStart(s, mem, SUB, 't-sub', 2_010)
  const none = new Set<string>()
  type Res = { deny?: string; context?: readonly string[]; result?: string }
  const ok: Res = { result: 'x' }
  const withContext: Res = { result: 'x', context: ['other'] }
  const denied: Res = { deny: 'no' }
  for (let i = 1; i < AGENT_PLAN_AFTER; i++) onTool(s, SUB, 'Read', { file_path: `f${i}` }, 2_100 + i)
  expect(agentRemindAnswer(ok, s, SUB, 1, none)).toBe(null)
  onTool(s, SUB, 'Read', { file_path: 'last' }, 2_200)
  expect(agentRemindAnswer(ok, s, SUB, 0, none)).toBe(null)
  expect(agentRemindAnswer(denied, s, SUB, 1, none)).toBe(null)
  expect(agentRemindAnswer(withContext, s, SUB, 1, none)).toEqual({ result: 'x', context: ['other', AGENT_HINT] })
  // The module's mark at once, the state's on the chain: either stops a second reminder.
  expect(agentRemindAnswer(ok, s, SUB, 1, new Set([SUB]))).toBe(null)
  expect(markAgentHinted(s, SUB)).toEqual({ view: true, measure: false })
  expect(markAgentHinted(s, SUB)).toEqual({ view: false, measure: false })
  expect(agentRemindAnswer(ok, s, SUB, 1, none)).toBe(null)
  // The main agent never gets it; a subagent with a plan or a final node neither.
  for (let i = 0; i < AGENT_PLAN_AFTER; i++) onTool(s, MAIN, 'Read', {}, 3_000 + i)
  expect(agentRemindAnswer(ok, s, MAIN, 1, none)).toBe(null)
  const other = 'b9'
  for (let i = 0; i < AGENT_PLAN_AFTER; i++) onTool(s, other, 'Read', {}, 4_000 + i)
  s.view.agentPlans = [{ agent: other, rev: 9, title: 'x', goal: null, stages: [{ id: 'a', title: 'A', goal: null, status: 'planned', attempt: 0, startedAt: null, endedAt: null, reason: null }], at: 1, updatedAt: 1 }]
  expect(agentRemindAnswer(ok, s, other, 1, none)).toBe(null)
  s.view.agentPlans = []
  onReport(s, { agentId: other, status: 'completed' }, 5_000, LABELS.en.closed)
  expect(agentRemindAnswer(ok, s, other, 1, none)).toBe(null)
})

test('the brief line: appended to a subagent\'s launch prompt while the page is open; never twice, never to a resumed run or an empty prompt [SP_SESS_05_01] [SP_SESS_02_05] [SP_SESS_DEC_35]', () => {
  expect(briefPrompt('Review the parser.  \n', 1, false)).toBe(`Review the parser.\n\n${AGENT_BRIEF}`)
  expect(AGENT_BRIEF.includes('mcp__visual__session_view')).toBe(true)
  // The page closed, a resumed run (the host ignores a rewrite), an empty prompt, a prompt that already names the
  // tool, a prompt that is no text: unchanged.
  expect([briefPrompt('Review the parser.', 0, false), briefPrompt('Go on.', 1, true), briefPrompt('   ', 2, false), briefPrompt('Keep your plan with session_view.', 1, false), briefPrompt(undefined, 1, false)])
    .toEqual([null, null, null, null, null])
  // A rewritten prompt names the tool: a second pass leaves it.
  expect(briefPrompt(briefPrompt('x', 1, false), 1, false)).toBe(null)
})

test('reminder with no keeper\'s plan: the narrator\'s stages to confirm with one plan call carrying their status; the bare request without any plan (session 4sharedFlutter) [SP_SESS_05_01] [SP_SESS_02_05] [SP_SESS_DEC_43]', () => {
  const s = emptyState()
  s.measure.startedAt = 0
  const due = 20 * 60_000
  const ok: { deny?: string; context?: readonly string[]; result?: string } = { result: 'x' }
  expect(remindAnswer('Bash', ok, s, 1, null, due)).toEqual({
    result: 'x',
    context: ['The session page is open and the task has no plan from you. Declare the task\'s plan now with one session_view call (op plan, the stages of the task with their status), then mark each stage with op stage as you go.'],
  })
  const stage = (id: string, n: number, title: string, status: 'done' | 'running' | 'planned') =>
    ({ id, n, title, goal: null, status, attempts: [], rev: 1, earlierPlan: false, items: [], by: 'narrator' as const })
  s.view.plan = { rev: 1, source: 'events', stages: [stage('e1', 1, 'Read the ticket', 'done'), stage('e2', 2, 'Look up native code', 'running'), stage('e3', 3, 'Implement', 'planned')], replacedAt: null }
  expect(remindAnswer('Bash', ok, s, 1, null, due)!.context).toEqual([
    'The session page is open and the task has no plan from you, so the page shows stages guessed from events: 1 "Read the ticket" done; 2 "Look up native code" running; 3 "Implement" planned. Declare the task\'s plan now with one session_view call (op plan, each stage with its status): keep these stages or correct them, then mark each stage with op stage as you go.',
  ])
})

test('keeper\'s brief line: beside the person\'s prompt (terminal and VS Code) while the page is open and no keeper\'s plan stands; never for a plugin\'s, a notification\'s, an unseen prompt or one naming the tool; a command prompt gets it; after `/clear` the earlier session\'s plan does not count [SP_SESS_05_01] [SP_SESS_02_05] [SP_SESS_DEC_43]', () => {
  const s = emptyState()
  const typed = { text: 'Work on the ticket', origin: { kind: 'composer' } }
  const DIR = '/home/u/.claude/visual/s1'
  expect(keeperBrief(typed, s, 1, DIR, DIR)).toEqual([KEEPER_BRIEF])
  expect(keeperBrief({ ...typed, origin: { kind: 'sdk' }, context: ['other'] }, s, 1, DIR, DIR)).toEqual(['other', KEEPER_BRIEF])
  expect(KEEPER_BRIEF.includes('mcp__visual__session_view')).toBe(true)
  // A command prompt (`/dev-flow do <URL>` started the 4sharedFlutter session) is the person's words too.
  const command = { text: '/dev-flow do https://tracker/T-1', command: { name: 'dev-flow', args: 'do https://tracker/T-1' }, origin: { kind: 'sdk' } }
  expect(keeperBrief(command, s, 1, DIR, DIR)).toEqual([KEEPER_BRIEF])
  expect([
    keeperBrief({ ...typed, origin: { kind: 'plugin' } }, s, 1, DIR, DIR),
    keeperBrief({ ...typed, origin: { kind: 'task-notification' } }, s, 1, DIR, DIR),
    keeperBrief({ ...typed, isMeta: true }, s, 1, DIR, DIR),
    keeperBrief(typed, s, 0, DIR, DIR),
    keeperBrief({ ...typed, text: 'Keep your plan with session_view' }, s, 1, DIR, DIR),
  ]).toEqual([null, null, null, null, null])
  const plan = opPlan({ title: 'T', stages: [{ id: 'a', title: 'A' }] }, s, 1_000)
  if (plan.kind !== 'ok') throw new Error(plan.kind)
  s.view = plan.view
  expect(keeperBrief(typed, s, 1, DIR, DIR)).toBe(null)
  // A prompt after `/clear`: the loaded state is the earlier session's, its keeper's plan does not count; nor with no folder.
  expect([keeperBrief(typed, s, 1, `${DIR}-next`, DIR), keeperBrief(typed, s, 1, null, DIR)]).toEqual([[KEEPER_BRIEF], [KEEPER_BRIEF]])
  expect(s.view.keeper.lastRemindAt).toBe(null)
})
