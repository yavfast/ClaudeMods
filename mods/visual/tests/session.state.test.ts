// [PL_SESS_P1] The state files of the session view part ([SP_SESS_02_06]): a broken file goes to `.bad` and the
// state starts empty; changes on one chain see each other; a write queue carries the newest state; a failed
// write leaves no change; an unreadable file is never written over; a session switch reads the new folder.

import { expect, test } from 'claude-code/testing'
import type { SessionIO } from '../hooks/session/port'
import { asMeasure, asView, SessionMemory, statePath } from '../hooks/session/state'
import { runOp } from '../hooks/session/tool'
import { emptyMeasure, emptyView, type ViewState } from '../hooks/session/types'
import { openFolder } from '../hooks/store'
import { bare, DIR, FakeHost, HOME, NO_PAGE } from './fakehost'

const VIEW = `${DIR}/sess/view.json`
const PLAN = { op: 'plan', title: 'T', stages: [{ id: 'a', title: 'A' }] }

/** A fake host whose writes wait until `release` while `slow` is set. */
class SlowHost extends FakeHost {
  slow = false
  written: string[] = []
  private gates: (() => void)[] = []
  private watchers: (() => void)[] = []
  override async write(path: string, text: string): Promise<void> {
    if (this.slow) {
      const gate = new Promise<void>(resolve => this.gates.push(resolve))
      for (const notify of this.watchers.splice(0)) notify()
      await gate
    }
    this.written.push(text)
    return super.write(path, text)
  }
  /** Resolves once a write waits at its gate. */
  pending(): Promise<void> {
    return this.gates.length > 0 ? Promise.resolve() : new Promise<void>(resolve => this.watchers.push(resolve))
  }
  release(): void {
    for (const open of this.gates.splice(0)) open()
  }
}

function setup(host = new SlowHost()) {
  const mem = new SessionMemory()
  const prepared = new Set<string>()
  const io: SessionIO = { host, folder: () => openFolder(host, HOME, host.session, prepared), agents: async () => [], clients: () => 0, root: async () => undefined, exists: async () => false, ...NO_PAGE }
  return { host, mem, call: async (input: Record<string, unknown>) => bare(await runOp(io, mem, input)) }
}

const viewOf = (host: FakeHost, path = VIEW) => JSON.parse(host.files.get(path)!) as ViewState

test('a broken view.json goes to .bad and the keeper works from the empty state; another version too [SP_SESS_05_01] [SP_SESS_02_06] [SP_SESS_03_02]', async () => {
  const { host, call } = setup()
  host.files.set(VIEW, '{not json')
  const out = await call(PLAN)
  expect(out.text).toBe('session_view: plan ok — plan rev 1: 1 stage (0 kept from the earlier plan)')
  expect(host.files.get(`${VIEW}.bad`)).toBe('{not json')
  expect(viewOf(host).plan!.stages.map(s => s.id)).toEqual(['a'])

  const other = setup()
  other.host.files.set(VIEW, JSON.stringify({ ...emptyView(), version: 2 }))
  await other.call({ op: 'note', text: 'Started.' })
  expect(other.host.files.has(`${VIEW}.bad`)).toBe(true)
  expect(viewOf(other.host).notes.map(n => n.text)).toEqual(['Started.'])
})

test('changes on the chain see each other; a write queue writes the newest state once the one in flight ends [SP_SESS_02_06]', async () => {
  const { host, mem, call } = setup()
  // Two calls at once: the note waits for the plan and lands in the plan's first stage.
  const [plan, note] = await Promise.all([call({ ...PLAN, stages: [{ id: 'a', title: 'A' }] }), call({ op: 'note', text: 'First.', stage: 'a' })])
  expect([plan.refused, note.text]).toEqual([false, 'session_view: note ok — note n1 on a'])
  expect(viewOf(host).keeper.calls).toBe(2)

  // Three commits while the first write is in flight: the second value is replaced by the third, two writes in all.
  host.slow = true
  host.written = []
  const states = [1, 2, 3].map(n => ({ ...mem.state.view, nextSeq: 100 + n }))
  const commits = states.map(view => mem.commit(host, DIR, { view }))
  await host.pending()
  host.release()
  await host.pending()
  host.release()
  expect(await Promise.all(commits)).toEqual([{ ok: true }, { ok: true }, { ok: true }])
  expect(host.written.map(t => (JSON.parse(t) as ViewState).nextSeq)).toEqual([101, 103])
  expect([viewOf(host).nextSeq, mem.state.view.nextSeq]).toEqual([103, 103])
})

test('a failed write is a STORAGE refusal that leaves no change; an unreadable file is not written over [SP_SESS_02_06] [SP_SESS_01_09]', async () => {
  const { host, mem, call } = setup()
  await call(PLAN)
  host.refuseWrites = `${DIR}/sess/`
  const failed = await call({ op: 'stage', stage: 'a', action: 'start' })
  expect(failed.text).toBe('session_view: stage refused — STORAGE: sess/view.json not written')
  expect(mem.state.view.plan!.stages[0]!.status).toBe('planned')
  host.refuseWrites = null
  expect((await call({ op: 'stage', stage: 'a', action: 'start' })).text).toBe('session_view: stage ok — a running (attempt 1); progress 0%')

  // Two files, one fails: the one written gets its state before the change back, the change is not taken.
  const before = host.files.get(VIEW)
  host.refuseWrites = `${DIR}/sess/measure`
  const both = await mem.commit(host, DIR, { view: { ...mem.state.view, nextSeq: 99 }, measure: mem.state.measure })
  expect(both).toEqual({ ok: false, reason: 'sess/measure.json not written' })
  expect([host.files.get(VIEW), mem.state.view.nextSeq === 99]).toEqual([before, false])
  host.refuseWrites = null

  // Another session whose view.json is there but cannot be read: refused, the file stays; readable again, it works.
  host.session = 'sess2'
  const path2 = statePath(`${HOME}/.claude/visual/sess2`, 'view')
  host.files.set(path2, JSON.stringify({ ...emptyView(), nextSeq: 7 }))
  host.unreadable.add(path2)
  const locked = setup(host)
  expect((await locked.call({ op: 'note', text: 'x' })).text).toBe('session_view: note refused — STORAGE: sess/view.json cannot be read; it is not written over')
  expect(viewOf(host, path2).nextSeq).toBe(7)
  host.unreadable.delete(path2)
  expect((await locked.call({ op: 'note', text: 'x' })).text).toBe('session_view: note ok — note n7 on the plan')
})

test('a session switch reads the new folder; the old session\'s file stays as it was [SP_SESS_02_06]', async () => {
  const { host, call } = setup()
  await call(PLAN)
  const old = host.files.get(VIEW)
  host.session = 'sess2'
  const out = await call({ op: 'stage', stage: 'a', action: 'start' })
  expect(out.text).toBe('session_view: stage refused — NO_PLAN: no plan is declared\nhint: declare the plan first: op plan')
  await call({ op: 'note', text: 'New session.' })
  expect(host.files.get(VIEW)).toBe(old)
  expect(viewOf(host, statePath(`${HOME}/.claude/visual/sess2`, 'view')).notes.map(n => n.text)).toEqual(['New session.'])
})

test('the fields of phase 17: an older file without them reads; a subagent\'s note names its agent, no other note does [SP_SESS_01_06] [SP_SESS_01_07] [SP_SESS_06_01]', () => {
  // A file of before PL_SESS phase 17 has no agentPlans, openAgents, agentHints, actions or context.
  expect(asView(JSON.parse(JSON.stringify(emptyView()))) !== null).toBe(true)
  expect(asMeasure(JSON.parse(JSON.stringify(emptyMeasure()))) !== null).toBe(true)
  const note = { id: 'n1', stageId: null, attempt: null, text: 'x', at: 1, retold: null, retoldAt: null }
  const view = (n: object) => asView({ ...emptyView(), notes: [{ ...note, ...n }] })
  expect(view({ by: 'agent', agent: 'a1', agentStage: null }) !== null).toBe(true)
  expect(view({ by: 'agent' })).toBe(null)
  expect(view({ by: 'keeper', agent: 'a1' })).toBe(null)
  const stage = { id: 'a', title: 'A', goal: null, status: 'running', attempt: 1, startedAt: 1, endedAt: null, reason: null }
  const plan = { agent: 'a1', rev: 1, title: 'T', goal: null, stages: [stage], at: 1, updatedAt: 1 }
  expect(asView({ ...emptyView(), agentPlans: [plan], openAgents: ['a1'], agentHints: ['a1'] }) !== null).toBe(true)
  expect(asView({ ...emptyView(), agentPlans: [{ ...plan, stages: [] }] })).toBe(null)
  const mark = { id: 'u1', agent: 'main', tool: 'Read', text: 'Read: a.ts', from: 'mod', stageId: null, attempt: null, at: 1, endedAt: null, failed: false }
  expect(asMeasure({ ...emptyMeasure(), actions: [mark], context: { tokens: 5, window: null, at: 1 } }) !== null).toBe(true)
  expect(asMeasure({ ...emptyMeasure(), actions: [{ ...mark, from: 'host' }] })).toBe(null)
})

test('the fields of phase 21: an older file without Stage.restart and AgentStage.auto reads; a mistyped one does not [SP_SESS_01_06] [SP_SESS_06_01] [SP_SESS_DEC_48] [SP_SESS_DEC_49]', () => {
  const stage = { id: 'a', n: 1, title: 'A', goal: null, status: 'planned', attempts: [], rev: 1, earlierPlan: false, items: [], by: 'keeper' }
  const plan = { rev: 1, source: 'keeper', stages: [stage], replacedAt: null }
  expect(asView({ ...emptyView(), plan }) !== null).toBe(true)
  expect(asView({ ...emptyView(), plan: { ...plan, stages: [{ ...stage, restart: { reason: 'scope', at: 1 } }] } }) !== null).toBe(true)
  expect(asView({ ...emptyView(), plan: { ...plan, stages: [{ ...stage, restart: 'x' }] } })).toBe(null)
  const own = { id: 'b', title: 'B', goal: null, status: 'skipped', attempt: 1, startedAt: 1, endedAt: 1, reason: 'x' }
  const agentPlan = (st: object) => ({ agent: 'a1', rev: 1, title: 'T', goal: null, stages: [st], at: 1, updatedAt: 1 })
  expect(asView({ ...emptyView(), agentPlans: [agentPlan(own)] }) !== null).toBe(true)
  expect(asView({ ...emptyView(), agentPlans: [agentPlan({ ...own, auto: 'planned' })] }) !== null).toBe(true)
  expect(asView({ ...emptyView(), agentPlans: [agentPlan({ ...own, auto: 'done' })] })).toBe(null)
})
