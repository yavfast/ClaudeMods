// [SP_NVAL_02_07] OnAgentSpawn, OnAgentReport, OnReceive, OnAppend and OnSubmit: the OnAgentReport, OnReceive,
// OnAppend and OnSubmit rows of [SP_NVAL_05_01], the rows «Рядок промпту від субагента» and «Повідомлення
// субагента посеред ходу» of [SP_NVAL_05_04] and SPAWN_LINE.

import { expect, test } from 'claude-code/testing'
import {
  type AgentDeps,
  type AppendEvent,
  appendWithheld,
  onAgentReport,
  onAgentSpawn,
  onAppend,
  onReceive,
  onSubmit,
  type ReceiveEvent,
  receiveWithheld,
  reportWithheld,
  type SpawnEvent,
  type SubmitEvent,
  submitWithheld,
} from '../hooks/agents'
import { constantValue, DELIVERY_WITHHELD, REPORT_WITHHELD, spawnLine, spawnName, spawnPart } from '../hooks/texts'
import { refText } from '../hooks/refs'
import { APP, failing, OWN, SECRET, withIo, World } from './hook-fixtures'

function capture<E>() {
  const seen: E[] = []
  return { seen, next: async (e: E) => (seen.push(e), { ok: true }) }
}

test('[SP_NVAL_02_07] OnAgentSpawn: SPAWN_LINE with the constants, then the names, the shadowed and built-in left out, the rest counted', async () => {
  const w = new World()
  w.sessionValue('dir', '/tmp/x')
  w.sessionValue('tok', SECRET, { hidden: true })
  w.person('PROJECT', "[dir]\nvalue = '/p'\n[repo]\nvalue = '/r'\n")
  const e: SpawnEvent = { prompt: 'Use ※dir.', description: 'd', subagentType: 'general-purpose' }
  const s = capture<SpawnEvent>()
  await onAgentSpawn(w.agents(), e, s.next)
  const root = refText('RUNTIME', 'project_root') + constantValue(JSON.stringify(APP)) // the built-in constant
  const names = [spawnName('SESSION', 'dir', false), spawnName('SESSION', 'tok', true), spawnName('PROJECT', 'repo', false)]
  expect(s.seen[0]).toEqual({ ...e, prompt: `Use ※dir.\n\n${spawnLine(OWN, spawnPart([root], 0), null, spawnPart(names, 0))}` }) // the reference stays as written
  // past SPAWN_NAMES_MAX positions (the constant and 29 names) only the count of the rest; no other value — `none`
  const many = new World()
  many.person('GLOBAL', Array.from({ length: 35 }, (_, i) => `[v${String(i).padStart(2, '0')}]\nvalue = 'x'\n`).join(''))
  await onAgentSpawn(many.agents(), e, s.next)
  expect(s.seen[1]!.prompt.includes('GLOBAL::v28, +6 more. ')).toBe(true)
  await onAgentSpawn(new World().agents(), e, s.next)
  expect(s.seen[2]!.prompt.includes('Other values: none. ')).toBe(true)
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

test("[SP_NVAL_02_07] Deps whose ids throw (the binding could not read the session, the root or the home folder): the prompt as it came, the report and a peer's row withheld, the person's rows untouched", async () => {
  const w = new World()
  const d: AgentDeps = {
    ...w.agents(),
    ids: () => {
      throw new Error('no session')
    },
  }
  const s = capture<SpawnEvent>()
  const spawn: SpawnEvent = { prompt: 'do it' }
  await onAgentSpawn(d, spawn, s.next)
  expect(s.seen[0]).toBe(spawn)
  expect(await onAgentReport(d, { agentId: 'a1', text: 'raw' }, async () => ({ text: 'report' }))).toEqual({ text: REPORT_WITHHELD })
  const r = capture<ReceiveEvent>()
  const delivery: ReceiveEvent = { origin: { kind: 'peer' }, text: 'output' }
  await onReceive(d, delivery, r.next)
  const bridge: ReceiveEvent = { origin: { kind: 'bridge' }, text: 'mine' }
  await onReceive(d, bridge, r.next)
  expect([r.seen[0], r.seen[1]]).toEqual([{ ...delivery, text: DELIVERY_WITHHELD }, bridge])
  const a = capture<AppendEvent>()
  const row = (kind: string): AppendEvent => ({ door: 'prompt', origin: { kind }, message: { content: [{ type: 'text', text: 'msg' }] } })
  const peer = row('peer')
  const person = row('composer')
  await onAppend(d, peer, a.next)
  await onAppend(d, person, a.next)
  expect(a.seen[0]).toEqual({ ...peer, message: { content: [{ type: 'text', text: DELIVERY_WITHHELD }] } })
  expect(a.seen[1]).toBe(person)
  // the same answers the binding's `.catch` gives when a hook throws
  const consumed = { consumed: 'taken' }
  expect([reportWithheld({ text: 'r' }), reportWithheld(consumed)]).toEqual([{ text: REPORT_WITHHELD }, consumed])
  expect([receiveWithheld(bridge), receiveWithheld(delivery)]).toEqual([bridge, { ...delivery, text: DELIVERY_WITHHELD }])
  expect([appendWithheld(person) === person, appendWithheld(peer)]).toEqual([true, { ...peer, message: { content: [{ type: 'text', text: DELIVERY_WITHHELD }] } }])
  const result: AppendEvent = { ...peer, door: 'tool-result' }
  expect(appendWithheld(result)).toBe(result) // only a peer's row (F6, round 21)
})

test('[SP_NVAL_05_01] OnAppend at the door `delivery`, OnSubmit; [SP_NVAL_05_04] Повідомлення субагента посеред ходу (live run of phase 7)', async () => {
  const w = new World()
  w.person('GLOBAL', `[s]\nvalue = '${SECRET}'\nhidden = true\n`) // never used by the session: masked all the same (DEC_03)
  const delivery = (kind: string, name = 'queued_command'): AppendEvent => ({
    door: 'delivery',
    origin: { kind },
    uuid: 'u2',
    message: { type: 'attachment', name, content: [{ type: 'text', text: `out: ${SECRET}` }] },
  })
  const a = capture<AppendEvent>()
  const peer = delivery('peer')
  await onAppend(w.agents(), peer, a.next)
  expect(a.seen[0]).toEqual({ ...peer, message: { ...peer.message, content: [{ type: 'text', text: 'out: ※GLOBAL::s' }] } })
  const typed = delivery('composer') // the person's own message typed during the turn
  await onAppend(w.agents(), typed, a.next)
  expect(a.seen[1]).toBe(typed)
  const other = delivery('peer', 'nested_memory')
  await onAppend(w.agents(), other, a.next)
  expect(a.seen[2]).toBe(other)
  expect([appendWithheld(other) === other, appendWithheld(peer).message.content]).toEqual([true, [{ type: 'text', text: DELIVERY_WITHHELD }]])

  const s = capture<SubmitEvent>()
  const mid: SubmitEvent = { text: `out: ${SECRET}`, turnId: 't1', origin: { kind: 'peer' }, isMeta: true, wait: false }
  await onSubmit(w.agents(), mid, s.next)
  expect(s.seen[0]).toEqual({ ...mid, text: 'out: ※GLOBAL::s' })
  const { turnId: _t, ...starts } = mid // a prompt that starts a turn takes no rewrite: OnAppend masks its row
  await onSubmit(w.agents(), starts, s.next)
  expect(s.seen[1]).toBe(starts)
  const person: SubmitEvent = { ...mid, origin: { kind: 'composer' } }
  await onSubmit(w.agents(), person, s.next)
  expect(s.seen[2]).toBe(person)
  const plain: SubmitEvent = { ...mid, text: 'nothing hidden' }
  await onSubmit(w.agents(), plain, s.next)
  expect(s.seen[3]).toBe(plain)
  await onSubmit({ ...w.agents(), st: withIo(w.st, { list: failing('list') }) }, mid, s.next)
  expect(s.seen[4]).toEqual({ ...mid, text: DELIVERY_WITHHELD })
  expect([submitWithheld(person) === person, submitWithheld(starts) === starts, submitWithheld(mid)]).toEqual([true, true, { ...mid, text: DELIVERY_WITHHELD }])
})
