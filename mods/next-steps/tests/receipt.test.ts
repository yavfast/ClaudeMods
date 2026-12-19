// [PL_NEXT_P5] [SP_NEXT_02_05] [SP_NEXT_DEC_18] StepReceipt — the rows of [SP_NEXT_05_01] StepReceipt «ланцюжок»,
// «відмова кроку», «режим auto, план з `judged`, правило `ask` людини», «помилка інструмента», «кінець після
// квитанції», «FileValue» (a Read error under `ask`), a person's stop after a receipt, a run another event removed
// while its step ran (CONC-03), and the invariant «a step's error reaches the script only under `current.verdict` =
// `allow`» with a result without an error under every verdict ([SP_NEXT_05_02]).

import { expect, test } from 'claude-code/testing'
import { check } from '../hooks/permission'
import { receipt } from '../hooks/receipt'
import { newMemory, planCall, stopBare } from '../hooks/run'
import { turnEnd } from '../hooks/stops'
import { ended, stopped, where } from '../hooks/texts'
import { bashExit } from './steps'
import { callOf, drive, endText, FakeHost, reason, refused, step } from './host'

const BT = '`'

test('StepReceipt: a chain — the result passes unchanged, the outcome reaches the script, the next call heads the queue', async () => {
  const m = newMemory()
  const h = new FakeHost()
  await planCall(m, { tool_use_id: 'p', script: 'const r = await tools.Bash({ command: "a" })\nlog(r.text)\nawait tools.Read({ file_path: "/x" })\nreturn "done"' }, h)
  const { id } = callOf((await step(m, h, { turnId: 't', index: 0 })).chunks)
  await check(m, { tool: 'Bash', tool_use_id: id }, async () => ({ decision: 'allow' }), h)
  const got = { text: 'out:a', result: { stdout: 'out:a', stderr: '' } }
  expect(await receipt(m, { tool_use_id: id }, async () => got, h)).toBe(got)
  const run = m.runs.get('main')
  expect([run?.state, run?.queue[0]?.no, run?.queue[0]?.tool, run?.logs]).toEqual(['waiting', 2, 'Read', ['out:a']])
  // the end after the last receipt: ENDED with the log and the value in the step's context
  const t = await drive(newMemory(), h, 'const r = await tools.Bash({ command: "a" })\nlog(r.text)\nreturn { n: 1 }')
  expect(endText(t)).toBe(`${ended(1)}\nLogged:\nout:a\nReturned:\n{\n  "n": 1\n}`)
  expect(t.model).toBe(true)
})

test('StepReceipt: a refusal — deny, an error under deny, under ask, with no verdict — stops at the call with the host\'s reason', async () => {
  const h = new FakeHost()
  const script = 'await tools.Bash({ command: "a" })\nawait tools.Bash({ command: "b" })'
  const denied = await drive(newMemory(), h, script, { respond: () => ({ deny: 'blocked by a hook' }) })
  expect(endText(denied)).toBe(`blocked by a hook\n\n${stopped(where('at', 1, 'Bash'), reason('denied'))}`)
  const byRule = await drive(newMemory(), h, script, { core: () => ({ decision: 'deny', rule: 'Bash(a)' }) })
  expect(endText(byRule)).toBe(`Permission denied\n\n${stopped(where('at', 1, 'Bash'), reason('denied'))}`)
  // ask: a refusal and a failure after the person's yes read the same
  for (const r of [refused('This command requires approval'), bashExit(1, '')]) {
    const asked = await drive(newMemory(), h, script, { core: () => ({ decision: 'ask' }), respond: () => r as never })
    expect(endText(asked)?.endsWith(stopped(where('at', 1, 'Bash'), reason('asked')))).toBe(true)
    expect(asked.steps.length).toBe(1)
  }
  // no verdict: a plugin beneath answered the call before the permission check
  const m = newMemory()
  await planCall(m, { tool_use_id: 'p', script }, h)
  const { id } = callOf((await step(m, h, { turnId: 't', index: 0 })).chunks)
  const out = await receipt(m, { tool_use_id: id }, async () => refused('no such value'), h)
  expect([out.deny, m.runs.size]).toEqual([`no such value\n\n${stopped(where('at', 1, 'Bash'), reason('unjudged'))}`, 0])
  // the tool's input check refused before the permission check (no verdict): the host's wrapper goes, the host adds it again
  const m2 = newMemory()
  await planCall(m2, { tool_use_id: 'q', script }, h)
  const c2 = callOf((await step(m2, h, { turnId: 't', index: 1 })).chunks)
  const blocked = await receipt(m2, { tool_use_id: c2.id }, async () => refused('<tool_use_error>Blocked: standalone sleep 75.</tool_use_error>'), h)
  expect(blocked.deny).toBe(`Blocked: standalone sleep 75.\n\n${stopped(where('at', 1, 'Bash'), reason('unjudged'))}`)
})

test('StepReceipt: auto mode, a judged plan, a person\'s ask rule — the check keeps ask, the refusal stops with asked past catch', async () => {
  const h = new FakeHost()
  h.mode = 'auto'
  const t = await drive(newMemory(), h, 'try { await tools.Bash({ command: "echo X" }) } catch (e) { log("caught") }\nreturn 1', {
    planVerdict: { decision: 'ask' },
    core: () => ({ decision: 'ask', rule: 'Bash(echo X*)' }),
    respond: () => refused("Claude requested permissions to use Bash, but you haven't granted it yet."),
  })
  expect(t.steps[0]?.verdict.decision).toBe('ask')
  expect(endText(t)).toBe(`Claude requested permissions to use Bash, but you haven't granted it yet.\n\n${stopped(where('at', 1, 'Bash'), reason('asked'))}`)
})

test('StepReceipt: a tool\'s own error under allow is the call\'s outcome — a Receipt with isError, a ShellError to catch', async () => {
  const h = new FakeHost()
  const t = await drive(
    newMemory(),
    h,
    `const r = await tools.Write({ file_path: "/x", content: "" })\nlog(r.isError, r.text)\ntry { await $${BT}false${BT} } catch (e) { log(e.name, e.exitCode) }\nreturn "on"`,
    { respond: tool => (tool === 'Write' ? refused('File has not been read yet') : (bashExit(1, '') as never)) },
  )
  expect(endText(t)).toBe(`${ended(2)}\nLogged:\ntrue File has not been read yet\nShellError 1\nReturned:\non`)
})

test('StepReceipt: a Read error of FileValue under ask stops with asked; a person\'s message stops after the call', async () => {
  const h = new FakeHost()
  const t = await drive(newMemory(), h, 'return await file("a.txt").text()', { core: () => ({ decision: 'ask' }), respond: () => refused('File does not exist.') })
  expect(endText(t)).toBe(`File does not exist.\n\n${stopped(where('at', 1, 'Read'), reason('asked'))}`)
  const m = newMemory()
  const p = await drive(m, h, 'await tools.Bash({ command: "a" })\nawait tools.Bash({ command: "b" })', {
    respond: () => {
      const run = m.runs.get('main')
      if (run !== undefined) run.stop = stopBare('person')
      return { text: 'ok', result: { stdout: 'ok', stderr: '' } }
    },
  })
  expect([endText(p), p.steps.length, p.model]).toEqual([stopped(where('after', 1, 'Bash'), reason('person')), 1, true])
})

test('Invariant: an error result reaches the script only under the verdict allow', async () => {
  const h = new FakeHost()
  for (const verdict of ['allow', 'ask', 'deny', null] as const) {
    const m = newMemory()
    await planCall(m, { tool_use_id: 'p', script: 'const r = await tools.Write({ file_path: "/x", content: "" })\nreturn r.isError' }, h)
    const { id } = callOf((await step(m, h, { turnId: 't', index: 0 })).chunks)
    if (verdict !== null) await check(m, { tool: 'Write', tool_use_id: id }, async () => ({ decision: verdict }), h)
    const out = await receipt(m, { tool_use_id: id }, async () => refused('failed'), h)
    if (verdict === 'allow') expect(out.context?.[0]).toBe(`${ended(1)}\nReturned:\ntrue`)
    else expect(out.deny?.startsWith('failed\n\nnext-steps: your plan stopped at call 1 (Write)')).toBe(true)
    // a result without an error reaches the script under every verdict: the person said yes, or the tool ran
    const m2 = newMemory()
    await planCall(m2, { tool_use_id: 'p', script: 'const r = await tools.Write({ file_path: "/x", content: "" })\nreturn r.isError' }, h)
    const s2 = callOf((await step(m2, h, { turnId: 't', index: 0 })).chunks)
    if (verdict !== null) await check(m2, { tool: 'Write', tool_use_id: s2.id }, async () => ({ decision: verdict }), h)
    const ok = await receipt(m2, { tool_use_id: s2.id }, async () => ({ text: 'ok', result: { ok: true } }), h)
    expect(ok.context?.[0]).toBe(`${ended(1)}\nReturned:\nfalse`)
  }
})

test('StepReceipt: a run another event removed while the step ran is not moved on; its result passes unchanged', async () => {
  const h = new FakeHost()
  const m = newMemory()
  await planCall(m, { tool_use_id: 'p', script: 'await tools.Bash({ command: "a" })\nawait tools.Bash({ command: "b" })' }, h)
  const { id } = callOf((await step(m, h, { turnId: 't', index: 0 })).chunks)
  const result = { text: 'ok', result: { stdout: 'ok', stderr: '' } }
  const out = await receipt(m, { tool_use_id: id }, async () => {
    turnEnd(m, undefined)
    return result
  }, h)
  expect([out, m.runs.size]).toEqual([result, 0])
})
