// [PL_LIM_P4] [SP_LIM_05_01] The permission of the mod's own tool, and the signal to subagents: once each, and none after
// the person wrote mid-turn.

import { expect, test } from 'claude-code/testing'
import { agentResult, begins, mainResult, measured, newMemory, promptComes, storeOf, toolIO, turnBegins, turnEnds } from '../hooks/events'
import { SUB_STOP } from '../hooks/texts'
import { ownVerdict, runCall } from '../hooks/tool'
import { five, HOUR, T0 } from './fixtures'
import { FakeHost } from './host'

test('Permission: a bare ask of the mode is allowed; an ask with an owner and a denial stay', () => {
  expect(ownVerdict({ decision: 'ask' }).decision).toBe('allow')
  for (const owner of [{ rule: 'mcp__usage-limits__limits' }, { setting: 's' }, { hook: 'h' }, { plugin: 'p' }, { ceiling: 'ask' as const }]) {
    expect(ownVerdict({ decision: 'ask', ...owner }).decision).toBe('ask')
  }
  expect(ownVerdict({ decision: 'deny' }).decision).toBe('deny')
})

test('Signal: each subagent once while the window is on `stop`; none after the person wrote mid-turn', async () => {
  const mem = newMemory(true)
  const host = new FakeHost()
  host.list = [{ id: 'a', name: null, description: 'one', working: true }]
  await measured(mem, host, await storeOf(mem, host), [five(100, T0 + HOUR)])
  expect(await mainResult(mem, host)).toContain('a (one)')
  expect([await agentResult(mem, host, 'a'), await agentResult(mem, host, 'a')]).toEqual([SUB_STOP, null])
  await promptComes(mem, host, { origin: 'composer', text: 'go on', starts: false })
  expect(await agentResult(mem, host, 'b')).toBeNull()
})

const FULL = [five(100, T0 + HOUR)]

test('STOP goes to one of several parallel results, with the subagents that are still being read', async () => {
  const mem = newMemory(true)
  const host = new FakeHost()
  host.list = [{ id: 'a', name: null, description: 'one', working: true }]
  const measuring = measured(mem, host, await storeOf(mem, host), FULL)
  const told = await Promise.all([mainResult(mem, host), mainResult(mem, host), mainResult(mem, host)])
  await measuring
  expect(told.filter(t => t !== null).length).toBe(1)
  expect(told.find(t => t !== null)).toContain('a (one)')
})

test('After a reload of the module a request that stands has its subagents again', async () => {
  const host = new FakeHost()
  const mem = newMemory(true)
  host.windows = FULL
  await measured(mem, host, await storeOf(mem, host), FULL)
  await mainResult(mem, host)
  host.list = [{ id: 'a', name: null, description: 'one', working: true }]
  const anew = newMemory(true)
  await begins(anew, host)
  expect(anew.limits.windows.length).toBe(1)
  expect(await runCall(await toolIO(anew, host), await storeOf(anew, host), { op: 'wait' }, () => false)).toContain('Still running: a')
})

test('A closed request outlives a turn the person did not start, though they wrote over the turn before', async () => {
  const mem = newMemory(true)
  const host = new FakeHost()
  host.windows = FULL
  await turnBegins(mem, host, 'work')
  await promptComes(mem, host, { origin: 'composer', text: 'be quick', starts: false })
  await measured(mem, host, await storeOf(mem, host), FULL)
  await mainResult(mem, host)
  await turnEnds(mem, host, 'answer')
  await turnBegins(mem, host, 'a subagent has reported')
  expect((await (await storeOf(mem, host)).state()).request?.closed).toBe(true)
  await turnEnds(mem, host, 'answer')
  await promptComes(mem, host, { origin: 'composer', text: 'later', starts: false })
  await turnBegins(mem, host, 'later')
  expect((await (await storeOf(mem, host)).state()).request).toBeNull()
})

test('A prompt’s marks stand before its turn does anything, even when the host answers after the turn’s end', async () => {
  const mem = newMemory(true)
  const host = new FakeHost()
  host.windows = FULL
  const coming = await promptComes(mem, host, { origin: 'composer', text: 'go', starts: true })
  expect(coming.context.length).toBe(1)
  await turnBegins(mem, host, 'go')
  await turnEnds(mem, host, 'error')
  await coming.answered(true)
  const { request, record } = await (await storeOf(mem, host)).state()
  expect([request?.closed, record?.why]).toEqual([true, 'cut'])
})

test('A step that hangs holds the others for a while, and they still go one at a time', async () => {
  const mem = newMemory(true)
  const host = new FakeHost()
  const store = await storeOf(mem, host)
  host.agents = () => new Promise(() => undefined)
  void measured(mem, host, store, FULL)
  const told: (string | null)[] = []
  for (let i = 0; i < 3; i++) void mainResult(mem, host).then(t => told.push(t))
  for (let i = 0; i < 80; i++) await Promise.resolve()
  expect(told.length).toBe(0)
  await host.until(T0 + 60_000)
  expect([told.length, told.filter(t => t !== null).length]).toEqual([3, 1])
})

test('Two prompts in one turn: each one’s marks stand before the agent’s answer', async () => {
  const mem = newMemory(true)
  const host = new FakeHost()
  host.windows = FULL
  const a = await promptComes(mem, host, { origin: 'task-notification', text: 'A', starts: true })
  const b = await promptComes(mem, host, { origin: 'task-notification', text: 'B', starts: true })
  await turnBegins(mem, host, 'A\nB')
  await runCall(await toolIO(mem, host), await storeOf(mem, host), { op: 'clear' }, () => false)
  await a.answered(true)
  await b.answered(true)
  await turnEnds(mem, host, 'answer')
  expect((await (await storeOf(mem, host)).state()).record).toBeNull()
})
