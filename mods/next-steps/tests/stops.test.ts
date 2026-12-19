// [PL_NEXT_P5] [SP_NEXT_02_08] [SP_NEXT_02_09] Stops — the rows of [SP_NEXT_05_01] Stops (a delivery of the person or
// another session; a task's notification; an agent's turn end and a stale waiting plan; a subagent's report; a
// failing hook) and CodeModeGate
// (the live signal: the main agent gets PLAN_CODE_MODE, its running plan goes on, a subagent without REPL is accepted).

import { expect, test } from 'claude-code/testing'
import { errorLine, hookFailed, newMemory, planCall } from '../hooks/run'
import { check } from '../hooks/permission'
import { agentEnd, frameOf, noteDelivery, noteRepl, turnEnd } from '../hooks/stops'
import { receipt } from '../hooks/receipt'
import { ACCEPTED, PLAN_CODE_MODE, STALE_RUN_MS, STOP_FRAMES, stopped, where } from '../hooks/texts'
import { callOf, drive, FakeHost, reason, step } from './host'

const delivery = (frame: string, extra: { agentId?: string; door?: string } = {}) => ({
  door: extra.door ?? 'delivery',
  agentId: extra.agentId,
  message: { type: 'attachment', name: 'queued_command', content: [{ type: 'text', text: `<system-reminder>\n${frame}\nhello\n</system-reminder>` }] },
})

test('frameOf: the first non-empty line after the opening tag, by an index scan', () => {
  expect(frameOf('  <system-reminder id="r1">\n\n  The user sent a new message while you were working:\nx')).toBe('The user sent a new message while you were working:')
  expect(frameOf('<system-reminderX>\nThe user')).toBe(null)
  expect(frameOf('hello <system-reminder>\nx')).toBe(null)
})

test('Stops: a message of the person or of another session stops the main plan at the next point; other deliveries do not', async () => {
  for (const frame of STOP_FRAMES) {
    const m = newMemory()
    const h = new FakeHost()
    const t = await drive(m, h, 'await tools.Bash({ command: "a" })\nawait tools.Bash({ command: "b" })', { before: () => noteDelivery(m, delivery(frame)) })
    expect([t.steps.length, t.model, m.runs.size]).toEqual([1, true, 0])
  }
  for (const d of [
    delivery('[SYSTEM NOTIFICATION - NOT USER INPUT]'),
    delivery(STOP_FRAMES[0] as string, { agentId: 'sub1' }),
    delivery(STOP_FRAMES[0] as string, { door: 'prompt' }),
  ]) {
    const m = newMemory()
    const t = await drive(m, new FakeHost(), 'await tools.Bash({ command: "a" })\nawait tools.Bash({ command: "b" })', { before: () => noteDelivery(m, d) })
    expect(t.steps.length).toBe(2)
  }
})

test('Stops: an agent\'s turn end removes its own run and its last given step; a subagent\'s report removes what is left and forgets its mode', async () => {
  const h = new FakeHost()
  const m = newMemory()
  await planCall(m, { tool_use_id: 'p', script: 'await tools.Bash({ command: "a" })' }, h)
  await planCall(m, { tool_use_id: 'q', script: 'await tools.Bash({ command: "a" })', agentId: 'sub1' }, h)
  await planCall(m, { tool_use_id: 'r', script: 'await tools.Bash({ command: "a" })', agentId: 'sub2' }, h)
  m.judgedPlans.add('p')
  for (const a of ['main', 'sub1', 'sub2']) m.lastYield.set(a, { key: a, chunks: [], taken: 0, result: {} as never })
  turnEnd(m, 'sub1')
  expect([[...m.runs.keys()], m.judgedPlans.size, [...m.lastYield.keys()]]).toEqual([['main', 'sub2'], 1, ['main', 'sub2']])
  turnEnd(m, undefined)
  expect([[...m.runs.keys()], m.judgedPlans.size, [...m.lastYield.keys()]]).toEqual([['sub2'], 0, ['sub2']])
  m.agentModes.set('sub2', 'default')
  agentEnd(m, 'sub2')
  expect([m.runs.size, m.agentModes.size]).toEqual([0, 0])
})

test('Stops: a stale waiting plan goes with a debug line; a stepping one waits for its receipt, which PLAN_TOTAL_MS stops', async () => {
  const h = new FakeHost()
  const m = newMemory()
  await planCall(m, { tool_use_id: 'p', script: 'await tools.Bash({ command: "a" })' }, h)
  h.t += STALE_RUN_MS + 1
  await check(m, { tool: 'Read', tool_use_id: 'x' }, async () => ({ decision: 'allow' }), h)
  expect([m.runs.size, h.debugs]).toEqual([0, ['plan']])
  // a step that runs longer than STALE_RUN_MS (an Agent call, a permission dialog) keeps its run
  await planCall(m, { tool_use_id: 'q', script: 'await tools.Agent({ prompt: "p" })\nawait tools.Bash({ command: "b" })' }, h)
  const { id } = callOf((await step(m, h, { turnId: 't', index: 0 })).chunks)
  h.t += STALE_RUN_MS + 1
  await check(m, { tool: 'Read', tool_use_id: 'y' }, async () => ({ decision: 'allow' }), h)
  expect(m.runs.get('main')?.state).toBe('stepping')
  const out = await receipt(m, { tool_use_id: id }, async () => ({ text: 'done' }), h)
  expect([out.context?.[0], m.runs.size]).toEqual([stopped(where('before', 2, 'Bash'), reason('limit-total')), 0])
})

test('Stops: a failing hook stops only the event agent\'s run, with a debug line that names what failed', async () => {
  const h = new FakeHost()
  const m = newMemory()
  await planCall(m, { tool_use_id: 'p', script: 'await tools.Bash({ command: "a" })' }, h)
  await planCall(m, { tool_use_id: 'q', script: 'await tools.Bash({ command: "a" })', agentId: 'sub1' }, h)
  hookFailed(m, 'sub1', h, 'report', new Error('x'))
  expect([[...m.runs.keys()], h.debugs]).toEqual([['main'], ['report']])
  hookFailed(m, undefined, h, 'delivery', new Error('x'))
  expect([m.runs.size, h.debugs]).toEqual([0, ['report', 'delivery']])
  // the line: an Error, the host's HookFailure of a `.catch` (plain data), anything else by its type
  expect([
    errorLine('delivery', { kind: 'throw', message: 'boom', budget: 1000 }),
    errorLine('report', { kind: 'timeout', budget: 1000 }),
    errorLine('step', new TypeError('bad')),
    errorLine('spawn', 'text'),
  ]).toEqual(['next-steps: delivery failed: throw: boom', 'next-steps: report failed: timeout', 'next-steps: step failed: TypeError: bad', 'next-steps: spawn failed: string'])
})

test('CodeModeGate: after REPL the main agent gets PLAN_CODE_MODE, its running plan goes on; a subagent without REPL is accepted', async () => {
  const h = new FakeHost()
  const m = newMemory()
  await planCall(m, { tool_use_id: 'p', script: 'await tools.Bash({ command: "a" })\nreturn 1' }, h)
  noteRepl(m, undefined)
  expect(await planCall(m, { tool_use_id: 'q', script: 'return 2' }, h)).toEqual({ deny: PLAN_CODE_MODE })
  expect((await step(m, h, { turnId: 't', index: 0 })).model).toBe(false)
  expect(await planCall(m, { tool_use_id: 'r', script: 'await tools.Bash({ command: "a" })', agentId: 'sub1' }, h)).toEqual({ result: ACCEPTED })
})
