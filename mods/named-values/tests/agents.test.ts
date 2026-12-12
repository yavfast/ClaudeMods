// [SP_NVAL_02_07] OnAgentSpawn, OnAgentReport, OnReceive and OnAppend: the OnAgentReport, OnReceive and
// OnAppend rows of [SP_NVAL_05_01], the row «Рядок промпту від субагента» of [SP_NVAL_05_04] and SPAWN_LINE.

import { expect, test } from 'claude-code/testing'
import { type AppendEvent, onAgentReport, onAgentSpawn, onAppend, onReceive, type ReceiveEvent, type SpawnEvent } from '../hooks/agents'
import { DELIVERY_WITHHELD, REPORT_WITHHELD, SPAWN_NAMES_MAX, spawnLine } from '../hooks/texts'
import { failing, OWN, SECRET, withIo, World } from './hook-fixtures'

function capture<E>() {
  const seen: E[] = []
  return { seen, next: async (e: E) => (seen.push(e), { ok: true }) }
}

test('[SP_NVAL_02_07] OnAgentSpawn: SPAWN_LINE with the names, the shadowed and built-in left out, the rest counted', async () => {
  const w = new World()
  w.sessionValue('dir', '/tmp/x')
  w.sessionValue('tok', SECRET, { hidden: true })
  w.person('PROJECT', "[dir]\nvalue = '/p'\n[repo]\nvalue = '/r'\n")
  const e: SpawnEvent = { prompt: 'Use ※dir.', description: 'd', subagentType: 'general-purpose' }
  const s = capture<SpawnEvent>()
  await onAgentSpawn(w.agents(), e, s.next)
  const names = [
    { space: 'SESSION' as const, name: 'dir', hidden: false },
    { space: 'SESSION' as const, name: 'tok', hidden: true },
    { space: 'PROJECT' as const, name: 'repo', hidden: false },
  ]
  expect(s.seen[0]).toEqual({ ...e, prompt: `Use ※dir.\n\n${spawnLine(OWN, names, 0)}` }) // the reference stays as written
  // past SPAWN_NAMES_MAX only the count of the rest; no value at all — `Available: none.`
  const many = new World()
  many.person('GLOBAL', Array.from({ length: SPAWN_NAMES_MAX + 5 }, (_, i) => `[v${String(i).padStart(2, '0')}]\nvalue = 'x'\n`).join(''))
  await onAgentSpawn(many.agents(), e, s.next)
  expect(s.seen[1]!.prompt.endsWith(`GLOBAL::v${SPAWN_NAMES_MAX - 1}, +5 more.`)).toBe(true)
  await onAgentSpawn(new World().agents(), e, s.next)
  expect(s.seen[2]!.prompt.endsWith('Available: none.')).toBe(true)
  // a failure to build the line: the prompt as it came
  await onAgentSpawn({ ...w.agents(), st: withIo(w.st, { stat: failing('stat') }) }, e, s.next)
  expect(s.seen[3]).toBe(e)
})

test('[SP_NVAL_05_01] OnAgentReport: збій маскування; the report masked, an untouched or consumed one passes as it came', async () => {
  const w = new World()
  w.sessionValue('tok', SECRET, { hidden: true })
  const e = { agentId: 'a1', text: 'raw', subagentType: 'general-purpose', status: 'completed' }
  expect(await onAgentReport(w.agents(), e, async () => ({ text: `found ${SECRET}`, warning: 'w' }))).toEqual({ text: 'found ※SESSION::tok' })
  const plain = { text: 'nothing hidden' }
  expect(await onAgentReport(w.agents(), e, async () => plain)).toBe(plain)
  const consumed = { consumed: 'taken' }
  expect(await onAgentReport(w.agents(), e, async () => consumed)).toBe(consumed)
  expect(await onAgentReport({ ...w.agents(), st: withIo(w.st, { list: failing('list') }) }, e, async () => ({ text: 'x' }))).toEqual({ text: REPORT_WITHHELD })
})

test('[SP_NVAL_05_01] OnReceive: доставка тімейта з прихованим, збій маскування, промпт людини з Remote Control', async () => {
  const w = new World()
  w.person('GLOBAL', `[s]\nvalue = '${SECRET}'\nhidden = true\n`)
  w.st.mem.used.add('※GLOBAL::s') // the session resolved it
  const e: ReceiveEvent = { origin: { kind: 'peer', teammate: 'tm', isVerified: true }, text: `output: ${SECRET}`, agentId: 'lead' }
  const r = capture<ReceiveEvent>()
  await onReceive(w.agents(), e, r.next)
  expect(r.seen[0]).toEqual({ ...e, text: 'output: ※GLOBAL::s' })
  const plain: ReceiveEvent = { ...e, text: 'nothing hidden' }
  await onReceive(w.agents(), plain, r.next)
  expect(r.seen[1]).toBe(plain)
  await onReceive({ ...w.agents(), st: withIo(w.st, { list: failing('list') }) }, e, r.next)
  expect(r.seen[2]).toEqual({ ...e, text: DELIVERY_WITHHELD })
  const bridge: ReceiveEvent = { origin: { kind: 'bridge' }, text: `my ${SECRET}` }
  await onReceive(w.agents(), bridge, r.next)
  expect(r.seen[3]).toBe(bridge)
})

test('[SP_NVAL_05_01] OnAppend: повідомлення субагента головній розмові, промпт людини й збій маскування; [SP_NVAL_05_04] Рядок промпту від субагента', async () => {
  const w = new World()
  w.person('GLOBAL', `[s]\nvalue = '${SECRET}'\nhidden = true\n`)
  w.st.mem.used.add('※GLOBAL::s')
  const row = (kind: string, door = 'prompt'): AppendEvent => ({
    door,
    origin: { kind },
    uuid: 'u1',
    message: { type: 'user', role: 'user', isMeta: true, content: [{ type: 'text', text: `file says ${SECRET}` }, { type: 'image', source: {} }] },
  })
  const a = capture<AppendEvent>()
  const peer = row('peer')
  await onAppend(w.agents(), peer, a.next)
  expect(a.seen[0]).toEqual({ ...peer, message: { ...peer.message, content: [{ type: 'text', text: 'file says ※GLOBAL::s' }, { type: 'image', source: {} }] } })
  const person = row('composer')
  await onAppend(w.agents(), person, a.next)
  expect(a.seen[1]).toBe(person)
  const result = row('peer', 'tool-result')
  await onAppend(w.agents(), result, a.next)
  expect(a.seen[2]).toBe(result)
  const plain: AppendEvent = { ...peer, message: { ...peer.message, content: [{ type: 'text', text: 'nothing hidden' }] } }
  await onAppend(w.agents(), plain, a.next)
  expect(a.seen[3]).toBe(plain)
  await onAppend({ ...w.agents(), st: withIo(w.st, { list: failing('list') }) }, peer, a.next)
  expect(a.seen[4]).toEqual({ ...peer, message: { ...peer.message, content: [{ type: 'text', text: DELIVERY_WITHHELD }] } })
})
