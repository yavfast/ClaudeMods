// [PL_SESS_P2] The measurement on the events of the live probes Q1–Q2 ([SP_SESS_01_04]): the tokens of a stage
// are the main agent's and the subagents' requests without subtraction, a subagent's metrics stay in the
// attempt it was launched in, a turn across a stage boundary splits its tokens by its requests and its time at
// the boundary (the keeper's call on the session's chain); a subagent's node comes
// from its first event (`turn.start` before `agent.spawn` resolves) and its item follows its status.

import { expect, test } from 'claude-code/testing'
import { opPlan, opStage } from '../hooks/session/keeper'
import { MAIN, onReport, onRequest, onSpawn, onTool, onTurnEnd, onTurnStart, recover, tokenSum, type TurnMemory } from '../hooks/session/measure'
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
  expect(tokenSum(metric('b').mainUsage) + tokenSum(metric('b').subUsage)).toBe(tokenSum(main) + tokenSum(sub))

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
  expect(tokenSum(metric('c').subUsage)).toBe(0)
  expect(tokenSum(metric('b').subUsage)).toBe(tokenSum(sub) + tokenSum(late))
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
  onReport(s, { agentId: SUB, status: 'completed' }, 21_700)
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
  onReport(s, { agentId: SUB, status: 'failed' }, 9_500)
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

