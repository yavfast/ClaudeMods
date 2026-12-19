// [PL_NEXT_P5] [SP_NEXT_02_03] [SP_NEXT_DEC_18] PermissionCheck — every row of [SP_NEXT_05_01] PermissionCheck, the
// invariant «the plan in the auto mode is not allowed by the mod; a step is allowed only in the auto mode, only for a
// judged plan and only on a bare ask» ([SP_NEXT_05_02]) and the plan mode ([SP_NEXT_05_04]).

import { expect, test } from 'claude-code/testing'
import { check, checkFailed, type CheckVerdict } from '../hooks/permission'
import { newMemory, planCall } from '../hooks/run'
import { noteSpawn } from '../hooks/stops'
import { CHECK_FAILED, PLAN_ALLOW, STEP_ALLOW, TOOL_FULL_NAME } from '../hooks/texts'
import { callOf, FakeHost, step } from './host'

const planCheck = async (mode: unknown, core: CheckVerdict, agentId?: string) => {
  const m = newMemory()
  const h = new FakeHost()
  h.mode = mode
  if (agentId !== undefined) noteSpawn(m, agentId, 'default')
  const v = await check(m, { tool: TOOL_FULL_NAME, tool_use_id: 'p', agentId }, async () => core, h)
  return { v, judged: m.judgedPlans.has('p') }
}

/** The verdict the mod returns on step 1 of a plan, and the verdict it keeps for the receipt. */
const stepCheck = async (o: { mode: unknown; judged: boolean; core: CheckVerdict; tool?: string; agentId?: string; spawnMode?: string }) => {
  const m = newMemory()
  const h = new FakeHost()
  h.mode = o.mode
  if (o.agentId !== undefined && o.spawnMode !== undefined) noteSpawn(m, o.agentId, o.spawnMode)
  if (o.judged) m.judgedPlans.add('p')
  const script = o.tool === 'AskUserQuestion' ? 'await tools.AskUserQuestion({ questions: [] })' : 'await tools.Bash({ command: "a" })'
  await planCall(m, { tool_use_id: 'p', script, agentId: o.agentId }, h)
  const { id, tool } = callOf((await step(m, h, { turnId: 't', index: 0, agentId: o.agentId })).chunks)
  const v = await check(m, { tool, tool_use_id: id, agentId: o.agentId }, async () => o.core, h)
  return { v: v.decision, reason: v.reason, kept: m.runs.get(o.agentId ?? 'main')?.current?.verdict }
}

const ask = (extra: Partial<CheckVerdict> = {}): CheckVerdict => ({ decision: 'ask', reason: 'mode', ...extra })

test('Check of the plan: auto keeps the verdict and marks an ask judged; an unknown mode keeps it; acceptEdits allows an ask', async () => {
  expect(await planCheck('auto', ask())).toEqual({ v: ask(), judged: true })
  expect(await planCheck(5, ask())).toEqual({ v: ask(), judged: false })
  expect(await planCheck('acceptEdits', ask())).toEqual({ v: { decision: 'allow', reason: PLAN_ALLOW }, judged: false })
  expect(await planCheck('acceptEdits', { decision: 'deny' })).toEqual({ v: { decision: 'deny' }, judged: false })
  // an allow by a person's rule in the auto mode is no judgement: the plan's steps keep the core's verdict
  expect(await planCheck('auto', { decision: 'allow', rule: 'mcp__next-steps__plan' })).toEqual({ v: { decision: 'allow', rule: 'mcp__next-steps__plan' }, judged: false })
  // a subagent spawned in the default mode while the session is in auto: the plan's ask becomes allow
  expect((await planCheck('auto', ask(), 'sub1')).v.decision).toBe('allow')
  // the plan mode: the mod's allow, which the host does not take over its own verdict (SP_NEXT_02_03)
  expect((await planCheck('plan', ask())).v.decision).toBe('allow')
})

test('Check of a step: a bare ask of a judged plan in auto becomes allow; deny stays; the verdict is kept', async () => {
  expect(await stepCheck({ mode: 'auto', judged: true, core: ask() })).toEqual({ v: 'allow', reason: STEP_ALLOW, kept: 'allow' })
  expect(await stepCheck({ mode: 'auto', judged: true, core: { decision: 'deny', reason: 'rule' } })).toEqual({ v: 'deny', reason: 'rule', kept: 'deny' })
  expect(await stepCheck({ mode: 'auto', judged: true, core: { decision: 'allow' } })).toEqual({ v: 'allow', reason: undefined, kept: 'allow' })
})

test('Check of a step: an ask that is not bare stays ask — rule, setting, hook, plugin, ceiling, a tool that needs the person', async () => {
  for (const extra of [{ rule: 'Bash(echo X*)' }, { setting: 'x' }, { hook: 'h' }, { plugin: 'p' }, { ceiling: 'ask' as const }]) {
    expect(await stepCheck({ mode: 'auto', judged: true, core: ask(extra) })).toEqual({ v: 'ask', reason: 'mode', kept: 'ask' })
  }
  expect(await stepCheck({ mode: 'auto', judged: true, core: ask(), tool: 'AskUserQuestion' })).toEqual({ v: 'ask', reason: 'mode', kept: 'ask' })
})

test('Check of a step: no allow for an unjudged plan, outside auto, or for a subagent spawned in default', async () => {
  // the plan was taken in acceptEdits, then the session went to auto
  expect((await stepCheck({ mode: 'auto', judged: false, core: ask() })).kept).toBe('ask')
  expect((await stepCheck({ mode: 'default', judged: true, core: ask() })).kept).toBe('ask')
  expect((await stepCheck({ mode: 'acceptEdits', judged: false, core: ask() })).kept).toBe('ask')
  expect((await stepCheck({ mode: 'plan', judged: false, core: ask() })).kept).toBe('ask')
  expect((await stepCheck({ mode: 'auto', judged: true, core: ask(), agentId: 'sub1', spawnMode: 'default' })).kept).toBe('ask')
})

test('Check: a foreign call passes unchanged; the .catch denies a plan or a step and passes a foreign call', async () => {
  const m = newMemory()
  const h = new FakeHost()
  const v: CheckVerdict = ask()
  expect(await check(m, { tool: 'Bash', tool_use_id: 'x' }, async () => v, h)).toBe(v)
  expect(checkFailed(m, { tool: 'Bash', tool_use_id: 'x' })).toBe(null)
  expect(checkFailed(m, { tool: TOOL_FULL_NAME, tool_use_id: 'p' })).toEqual({ decision: 'deny', reason: CHECK_FAILED })
  await planCall(m, { tool_use_id: 'p', script: 'await tools.Bash({ command: "a" })' }, h)
  const { id } = callOf((await step(m, h, { turnId: 't', index: 0 })).chunks)
  await check(m, { tool: 'Bash', tool_use_id: id }, async () => ({ decision: 'allow' }), h)
  expect(checkFailed(m, { tool: 'Bash', tool_use_id: 'y' })).toBe(null)
  expect(m.runs.get('main')?.current?.verdict).toBe('allow')
  expect(checkFailed(m, { tool: 'Bash', tool_use_id: id })).toEqual({ decision: 'deny', reason: CHECK_FAILED })
  expect(m.runs.get('main')?.current?.verdict).toBe('deny')
})
