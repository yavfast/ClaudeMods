// [PL_NEXT_P5] [SP_NEXT_02_01] [SP_NEXT_02_02] [SP_NEXT_02_06] RegisterPlan; PlanCall — the rows of [SP_NEXT_05_01]
// «відмови», «скрипт без викликів», «перший виклик заборонено», «звичайний план», two plans of one answer
// ([SP_NEXT_05_04]); Advance — «інструмента немає», «межі» (`nested`, PLAN_TOTAL_MS, the slice, MAX_CALLS with the
// invariant `calls + len(queue) ≤ MAX_CALLS`), a failed tool list, a run removed while Advance awaited the host
// (CONC-03) and «зупинка повз `catch`» ([SP_NEXT_05_02]).

import { expect, test } from 'claude-code/testing'
import { newMemory, PLAN_SPEC, planCall, planFailed } from '../hooks/run'
import {
  ACCEPTED,
  ended,
  MAX_CALLS,
  MAX_SCRIPT_CHARS,
  noTool,
  PLAN_BUSY,
  PLAN_CODE_MODE,
  PLAN_EMPTY,
  PLAN_FAILED,
  PLAN_TOTAL_MS,
  planTooLong,
  stopped,
  stoppedBare,
  TOOL_FULL_NAME,
  where,
} from '../hooks/texts'
import { turnEnd } from '../hooks/stops'
import { drive, endText, FakeHost, reason, refused, step } from './host'

const resultOf = (a: unknown): string => (a as { result: string }).result
const denyOf = (a: unknown): string => (a as { deny: string }).deny

test('RegisterPlan: name, schema with maxLength, not deferred, runsCode, no isReadOnly or isConcurrencySafe', () => {
  expect(PLAN_SPEC.name).toBe('plan')
  expect(PLAN_SPEC.isDeferred).toBe(false)
  expect(PLAN_SPEC.runsCode).toBe(true)
  expect(PLAN_SPEC.inputSchema.properties.script.maxLength).toBe(MAX_SCRIPT_CHARS)
  expect(Object.hasOwn(PLAN_SPEC, 'isReadOnly') || Object.hasOwn(PLAN_SPEC, 'isConcurrencySafe')).toBe(false)
})

test('PlanCall: refusals — empty, too long, syntax, unsupported; busy for a second plan; Code Mode first', async () => {
  const m = newMemory()
  const h = new FakeHost()
  const call = (script: unknown, id = 'p0'): ReturnType<typeof planCall> => planCall(m, { tool_use_id: id, script }, h)
  expect(await call('  ')).toEqual({ deny: PLAN_EMPTY })
  expect(await call(7)).toEqual({ deny: PLAN_EMPTY })
  expect(await call('x'.repeat(MAX_SCRIPT_CHARS + 1))).toEqual({ deny: planTooLong(MAX_SCRIPT_CHARS + 1) })
  expect(denyOf(await call('let = 1'))).toMatch(/^next-steps: syntax error at line 1, column \d+: /)
  expect(denyOf(await call('class A {}'))).toMatch(/^next-steps: line 1: .* is not in the plan language/)
  expect(m.runs.size).toBe(0)
  expect(await call('await tools.Bash({ command: "a" })', 'p1')).toEqual({ result: ACCEPTED })
  // two plan calls of one answer: the second is busy, the first keeps running
  expect(await call('await tools.Bash({ command: "b" })', 'p2')).toEqual({ deny: PLAN_BUSY })
  expect(m.runs.get('main')?.planId).toBe('p1')
  m.codeModeAgents.add('main')
  expect(await call('')).toEqual({ deny: PLAN_CODE_MODE })
})

test('PlanCall: a script without calls ends in the result; a denied first call stops before it; an ordinary plan waits', async () => {
  const m = newMemory()
  const h = new FakeHost()
  expect(resultOf(await planCall(m, { tool_use_id: 'a', script: 'return 1 + 1' }, h))).toBe(`${ended(0)}\nReturned:\n2`)
  expect(m.runs.size).toBe(0)

  h.preflight = () => ({ decision: 'deny', reason: 'Permission to use Bash with command rm x has been denied.' })
  expect(resultOf(await planCall(m, { tool_use_id: 'b', script: 'await tools.Bash({ command: "rm x" })' }, h))).toBe(
    'next-steps: your plan stopped before call 1 (Bash): the permission check refuses it: Permission to use Bash with command rm x has been denied. The rest of it did not run.',
  )
  // no reason, or a reason of full stops only: `no reason given`
  for (const r of [undefined, '', '...']) {
    h.preflight = () => ({ decision: 'deny', reason: r })
    expect(resultOf(await planCall(m, { tool_use_id: 'b', script: 'await tools.Bash({ command: "rm x" })' }, h))).toContain('the permission check refuses it: no reason given. The rest')
  }
  expect(m.runs.size).toBe(0)

  h.preflight = () => ({ decision: 'ask' })
  expect(await planCall(m, { tool_use_id: 'c', script: 'const a = await tools.Bash({ command: "a" })\nawait tools.Read({ file_path: a.text })' }, h)).toEqual({
    result: ACCEPTED,
  })
  const run = m.runs.get('main')
  expect([run?.state, run?.queue.length, run?.queue[0]?.no, run?.queue[0]?.tool, run?.calls]).toEqual(['waiting', 1, 1, 'Bash', 0])
  // a preflight that fails reads as ask: the call still waits for its step
  h.preflight = () => {
    throw new Error('check failed')
  }
  expect(await planCall(newMemory(), { tool_use_id: 'd', script: 'await tools.Bash({ command: "a" })' }, h)).toEqual({ result: ACCEPTED })
  expect(h.debugs).toEqual(['preflight'])
})

test('PlanCall: the .catch removes only the run of its own call and answers PLAN_FAILED', async () => {
  const m = newMemory()
  const h = new FakeHost()
  await planCall(m, { tool_use_id: 'mine', script: 'await tools.Bash({ command: "a" })' }, h)
  expect(planFailed(m, { tool_use_id: 'other' })).toEqual({ deny: PLAN_FAILED })
  expect(m.runs.size).toBe(1)
  planFailed(m, { tool_use_id: 'mine' })
  expect(m.runs.size).toBe(0)
})

test('Advance: no such tool, a nested plan, the total time before a call and at a step', async () => {
  const h = new FakeHost()
  expect(resultOf(await planCall(newMemory(), { tool_use_id: 'a', script: 'await tools.Nope({})' }, h))).toBe(stopped(where('before', 1, 'Nope'), noTool('Nope')))
  expect(resultOf(await planCall(newMemory(), { tool_use_id: 'b', script: `await tools['${TOOL_FULL_NAME}']({ script: '1' })` }, h))).toBe(
    stopped(where('before', 1, TOOL_FULL_NAME), reason('nested')),
  )
  // the time passes during step 1: the receipt finds PLAN_TOTAL_MS spent before call 2
  const m = newMemory()
  const slow = await drive(m, h, 'await tools.Bash({ command: "a" })\nawait tools.Bash({ command: "b" })', {
    respond: () => {
      h.t += PLAN_TOTAL_MS + 1
      return { text: 'ok', result: { stdout: 'ok', stderr: '' } }
    },
  })
  expect(endText(slow)).toBe(stopped(where('before', 2, 'Bash'), reason('limit-total')))
  expect([slow.steps.length, slow.model, m.runs.size]).toEqual([1, true, 0])
  // the time passes between the receipt and the next step: the step goes to the model with no text
  const m2 = newMemory()
  const late = await drive(m2, h, 'await tools.Bash({ command: "a" })\nawait tools.Bash({ command: "b" })', { before: () => (h.t += PLAN_TOTAL_MS + 1) })
  expect([late.steps.length, late.model, endText(late), m2.runs.size]).toEqual([1, true, undefined, 0])
})

test('Advance: a failed tool list checks no name; a run another event removed while Advance awaited the host stays gone', async () => {
  const h = new FakeHost()
  ;(h as { toolNames: unknown }).toolNames = async () => {
    throw new Error('list failed')
  }
  const m = newMemory()
  expect(await planCall(m, { tool_use_id: 'p', script: 'await tools.Nope({})' }, h)).toEqual({ result: ACCEPTED })
  expect([m.runs.get('main')?.state, h.debugs]).toEqual(['waiting', ['tool list']])
  // the turn ends while the preflight runs: the plan call answers ACCEPTED, and no run is left to step
  const h2 = new FakeHost()
  const m2 = newMemory()
  h2.preflight = () => {
    turnEnd(m2, undefined)
    return { decision: 'allow' }
  }
  expect(await planCall(m2, { tool_use_id: 'q', script: 'await tools.Bash({ command: "a" })' }, h2)).toEqual({ result: ACCEPTED })
  expect([m2.runs.size, (await step(m2, h2, { turnId: 't', index: 0 })).model]).toEqual([0, true])
})

test('Advance: the slice limit before the first call has no place, after one it stands after the last settled call', async () => {
  const h = new FakeHost()
  expect(resultOf(await planCall(newMemory(), { tool_use_id: 'a', script: 'try { for (;;) {} } finally { log("finally") }' }, h))).toBe(stoppedBare(reason('limit-slice')))
  const t = await drive(newMemory(), h, 'await tools.Bash({ command: "a" })\nfor (;;) {}')
  expect(endText(t)).toBe(stopped(where('after', 1, 'Bash'), reason('limit-slice')))
})

test('Advance: MAX_CALLS calls queue whole; one more stops before it, and the queue never passes the cap', async () => {
  const h = new FakeHost()
  const m = newMemory()
  expect(await planCall(m, { tool_use_id: 'a', script: `for (let i = 0; i < ${MAX_CALLS}; i++) tools.Bash({ command: 'echo ' + i })` }, h)).toEqual({
    result: ACCEPTED,
  })
  const run = m.runs.get('main')
  expect([run?.calls, run?.queue.length]).toEqual([0, MAX_CALLS])
  const over = await planCall(newMemory(), { tool_use_id: 'b', script: 'for (let i = 0; i < 60; i++) tools.Bash({ command: "echo " + i })' }, h)
  expect(resultOf(over)).toBe(stopped(where('before', MAX_CALLS + 1, 'Bash'), reason('limit-calls')))
})

test('Advance: a stop runs neither catch nor finally of the script', async () => {
  const h = new FakeHost()
  const t = await drive(newMemory(), h, 'try { await tools.Bash({ command: "x" }) } catch (e) { log("caught") } finally { log("finally") }\nlog("after")', {
    core: () => ({ decision: 'ask' }),
    respond: () => refused('This command requires approval'),
  })
  expect(endText(t)).toBe(`This command requires approval\n\n${stopped(where('at', 1, 'Bash'), reason('asked'))}`)
})
