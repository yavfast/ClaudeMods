// [PL_NEXT_P5] [SP_NEXT_05_02] The invariant «with no PlanRun every hook of the mod passes the event unchanged»: a
// foreign check, a step, a receipt, a delivery, a turn's end and a report with an empty memory. The other invariants
// of SP_NEXT_05_02 stand in the tests of their contracts (run, permission, step, receipt).

import { expect, test } from 'claude-code/testing'
import { check } from '../hooks/permission'
import { receipt } from '../hooks/receipt'
import { newMemory } from '../hooks/run'
import { agentEnd, noteDelivery, noteSpawn, turnEnd } from '../hooks/stops'
import { FakeHost, MODEL_RESULT, step } from './host'

test('Invariant: with no PlanRun every hook passes the event unchanged', async () => {
  const m = newMemory()
  const h = new FakeHost()
  const v = { decision: 'ask' as const, reason: 'mode' }
  expect(await check(m, { tool: 'Bash', tool_use_id: 'x' }, async () => v, h)).toBe(v)
  expect(await check(m, { tool: 'Bash' }, async () => v, h)).toBe(v)
  const s = await step(m, h, { turnId: 't', index: 0 })
  expect([s.model, s.chunks.length, s.result]).toEqual([true, 0, MODEL_RESULT])
  const r = { text: 'ok', result: { ok: true } }
  expect(await receipt(m, { tool_use_id: 'x' }, async () => r, h)).toBe(r)
  noteDelivery(m, { door: 'delivery', message: { type: 'attachment', name: 'queued_command', content: '<system-reminder>\nThe user sent a new message while you were working:\nhi' } })
  turnEnd(m, undefined)
  agentEnd(m, 'sub1')
  noteSpawn(m, undefined, 'auto')
  expect([m.runs.size, m.judgedPlans.size, m.agentModes.size, m.codeModeAgents.size, h.debugs]).toEqual([0, 0, 0, 0, []])
})
