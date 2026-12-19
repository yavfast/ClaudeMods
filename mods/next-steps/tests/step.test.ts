// [PL_NEXT_P5] [SP_NEXT_02_04] ModStep — the rows of [SP_NEXT_05_01] ModStep (a `waiting` run: the chunks, the id,
// no usage, the description field only for DESC_TOOLS; a `stepping` run whose receipt never reached the mod: a row
// without an error, with one, none) and the invariants «each step carries STEP_MARK and its id is in `stepIds`»,
// «the mod never gives thinking» ([SP_NEXT_05_02]); a failure inside the hook.

import type { TurnStepChunk, TurnStepResult } from 'claude-code'
import { expect, test } from 'claude-code/testing'
import { newMemory, planCall } from '../hooks/run'
import { turnEnd } from '../hooks/stops'
import { caughtStep, modStep } from '../hooks/step'
import { descDefault, descOwn, stepMark } from '../hooks/texts'
import { callOf, drive, FakeHost, MODEL_RESULT, step } from './host'

test('ModStep: a waiting run gives text, tool, input and stop with no usage; the id has the host form; no thinking', async () => {
  const m = newMemory()
  const h = new FakeHost()
  await planCall(m, { tool_use_id: 'p', script: 'await tools.Bash({ command: "ls" })' }, h)
  const s = await step(m, h, { turnId: 't1', index: 3 })
  const { id } = callOf(s.chunks)
  expect(id).toMatch(/^toolu_01[A-Za-z0-9]{22}$/)
  expect(s.chunks).toEqual([
    { kind: 'text', index: 0, text: stepMark(1) },
    { kind: 'tool', index: 1, id, name: 'Bash' },
    { kind: 'input', index: 1, json: JSON.stringify({ command: 'ls', description: descDefault(1) }) },
    { kind: 'stop', stopReason: 'tool_use', usage: null },
  ])
  expect(s.result).toEqual({
    turnId: 't1',
    index: 3,
    answer: stepMark(1),
    toolUses: [{ name: 'Bash', input: { command: 'ls', description: descDefault(1) } }],
    stopReason: 'tool_use',
    usage: null,
  })
  const run = m.runs.get('main')
  expect([s.model, run?.state, run?.calls, run?.stepIds.has(id), run?.current?.id]).toEqual([false, 'stepping', 1, true, id])
})

test('ModStep: the description field is the mod\'s for DESC_TOOLS only; other inputs stay as the script made them', async () => {
  const t = await drive(newMemory(), new FakeHost(), 'await tools.Bash({ command: "ls", description: "list" })\nawait tools.TaskCreate({ subject: "s", description: "d" })\nawait tools.Agent({ prompt: "p" })')
  expect(t.steps.map(s => s.input)).toEqual([
    { command: 'ls', description: descOwn(1, 'list') },
    { subject: 's', description: 'd' },
    { prompt: 'p', description: descDefault(3) },
  ])
})

test('ModStep: a receipt that never reached the mod is read from the rows; an error row or no row is lost, with a debug line; a run gone meanwhile stays gone', async () => {
  const script = 'const a = await tools.Bash({ command: "a" })\nawait tools.Bash({ command: "b " + a.text })'
  const m = newMemory()
  const h = new FakeHost()
  await planCall(m, { tool_use_id: 'p', script }, h)
  const first = callOf((await step(m, h, { turnId: 't', index: 0 })).chunks)
  h.lastRows = [
    { role: 'assistant', toolUses: [] },
    { role: 'user', toolResults: [{ tool_use_id: first.id, text: 'out', isError: false, result: { stdout: 'out', stderr: '' } }] },
  ]
  const second = await step(m, h, { turnId: 't', index: 1 })
  expect([second.model, callOf(second.chunks).input.command, m.runs.get('main')?.calls]).toEqual([false, 'b out', 2])

  for (const rows of [[{ role: 'user', toolResults: [{ tool_use_id: 'x', text: 'Error: denied', isError: true }] }], []]) {
    const m2 = newMemory()
    await planCall(m2, { tool_use_id: 'p', script }, h)
    const c = callOf((await step(m2, h, { turnId: 't', index: 0 })).chunks)
    h.lastRows = rows.length > 0 ? [{ role: 'user', toolResults: [{ tool_use_id: c.id, text: 'Error: denied', isError: true }] }] : []
    h.debugs = []
    const s = await step(m2, h, { turnId: 't', index: 1 })
    expect([s.model, s.chunks.length, m2.runs.size, h.debugs]).toEqual([true, 0, 0, ['step receipt']])
  }
  // the turn ends while the rows are read: the run stays gone, the step goes to the model (CONC-03)
  const m3 = newMemory()
  const h3 = new FakeHost()
  await planCall(m3, { tool_use_id: 'p', script }, h3)
  await step(m3, h3, { turnId: 't', index: 0 })
  ;(h3 as { rows: unknown }).rows = async () => {
    turnEnd(m3, undefined)
    return []
  }
  const gone = await step(m3, h3, { turnId: 't', index: 1 })
  expect([gone.model, gone.chunks.length, m3.runs.size, h3.debugs]).toEqual([true, 0, 0, []])
})

test('ModStep: a failure inside the hook stops the plan and lets the step go to the model; CaughtStep ends a given step per agent with the chunks not given and its result', async () => {
  const m = newMemory()
  const h = new FakeHost()
  await planCall(m, { tool_use_id: 'p', script: 'await tools.Bash({ command: "a" })\nawait tools.Bash({ command: "b" })' }, h)
  await step(m, h, { turnId: 't', index: 0 })
  ;(h as { rows: unknown }).rows = async () => {
    throw new Error('rows failed')
  }
  const s = await step(m, h, { turnId: 't', index: 1 })
  expect([s.model, m.runs.size, h.debugs]).toEqual([true, 0, ['step']])
  // the .catch: a step the mod gave a chunk of does not go to the model again
  await planCall(m, { tool_use_id: 'q', script: 'await tools.Bash({ command: "a" })' }, h)
  await step(m, h, { turnId: 't', index: 2 })
  // a subagent that steps meanwhile does not take the main agent's mark
  await planCall(m, { tool_use_id: 's', script: 'await tools.Bash({ command: "a" })', agentId: 'sub1' }, h)
  await step(m, h, { turnId: 'u', index: 0, agentId: 'sub1' })
  // CaughtStep: a step the mod gave ends as given — no chunk left, its result, no model request, no PlanRun
  const drain = async (g: AsyncGenerator<TurnStepChunk, TurnStepResult, unknown>) => {
    const out: TurnStepChunk[] = []
    let r = await g.next()
    while (r.done !== true) {
      out.push(r.value)
      r = await g.next()
    }
    return { out, result: r.value }
  }
  let model = false
  const toModel = async function* (): AsyncGenerator<TurnStepChunk, TurnStepResult, unknown> {
    model = true
    return MODEL_RESULT
  }
  const full = await drain(caughtStep(m, { turnId: 't', index: 2 }, toModel, h, new Error('overrun')))
  expect([full.out, full.result.stopReason, full.result.toolUses, model, m.runs.has('main')]).toEqual([
    [], 'tool_use', [{ name: 'Bash', input: { command: 'a', description: descDefault(1) } }], false, false,
  ])
  // a step the mod gave no chunk of goes to the model
  const none = await drain(caughtStep(m, { turnId: 't', index: 3 }, toModel, h, new Error('overrun')))
  expect([none.result, model]).toEqual([MODEL_RESULT, true])
  // the hook threw after two chunks: the .catch gives the other two and the result
  model = false
  await planCall(m, { tool_use_id: 'r', script: 'await tools.Bash({ command: "c" })' }, h)
  const g = modStep(m, { turnId: 'v', index: 0 }, toModel, h)
  await g.next()
  await g.next()
  const half = await drain(caughtStep(m, { turnId: 'v', index: 0 }, toModel, h, new Error('overrun')))
  expect([half.out.map(c => c.kind), half.result.toolUses, model, m.runs.has('main')]).toEqual([
    ['input', 'stop'], [{ name: 'Bash', input: { command: 'c', description: descDefault(1) } }], false, false,
  ])
})
