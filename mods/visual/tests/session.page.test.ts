// [PL_SESS_P8] The page of the session view over a fake server: its `CLIENTS` lines and `sess.*` events reach the part
// through the places' port (bound as register.tsx binds it), their forms ([SP_SESS_02_18], [SP_VIS_01_13]), and the two
// rows of [SP_SESS_05_02] that phase 8 owns: a server that fails changes neither the keeper's state nor the
// measurement, and the mod writes nothing under `.session-view/`.
// Keep-Test: spec — the rows of SP_SESS_05_02; the server's process is real only in a live run, so this run is the only
// check of what its lines and the page's events do to the part.

import { expect, test } from 'claude-code/testing'
import { visualCommand } from '../hooks/places/actions'
import { refreshPage } from '../hooks/places/page'
import { PlacesMemory } from '../hooks/places/port'
import { pageClients, sessionEvent } from '../hooks/session/events'
import type { NarratorPort, SessionIO } from '../hooks/session/port'
import { render, sessionSnapshotPath } from '../hooks/session/render'
import { SessionMemory } from '../hooks/session/state'
import { runOp } from '../hooks/session/tool'
import { openFolder } from '../hooks/store'
import { DIR, FakePlaces, FakeServer, HOME, ROOT, settle } from './fakehost'

type Json = Record<string, any>

function setup() {
  const io = new FakePlaces()
  const server = new FakeServer()
  const mem = new PlacesMemory()
  io.page = server
  io.onInvalidate = () => void refreshPage(io, mem)
  const host = io.host
  const sess = new SessionMemory()
  const prepared = new Set<string>()
  const written: string[] = []
  const write = host.write.bind(host)
  host.write = async (path: string, text: string) => {
    written.push(path)
    return write(path, text)
  }
  const sio: SessionIO = {
    host, folder: () => openFolder(host, HOME, host.session, prepared), agents: async () => [], clients: () => sess.clients,
    root: async () => ROOT, exists: async path => host.files.has(path), mtime: async path => (host.files.has(path) ? 1 : null),
    page: () => ({ status: mem.page.run?.record.status ?? 'none', dir: mem.page.run?.dir ?? null, address: mem.page.run?.address ?? null }),
    redraw: () => undefined, after: () => undefined,
  }
  const calls: string[] = []
  const narrator: NarratorPort = {
    host, after: () => undefined,
    complete: async prompt => {
      calls.push(prompt)
      return { failed: 'no model here' }
    },
  }
  const counts: number[] = []
  // As register.tsx binds the part to the places.
  io.onClients = count => {
    counts.push(count)
    pageClients(narrator, sess, count)
  }
  io.session = event => sessionEvent(sio, sess, event)
  const drain = async () => {
    await settle(400)
    for (let i = 0; i < 4; i++) await sess.chain(async () => {})
  }
  return { io, server, mem, host, sess, sio, written, counts, drain }
}

function json(text: string | undefined): Json {
  return JSON.parse(text ?? 'null') as Json
}

test('the page server feeds the part: CLIENTS lines set the count, sess.mode and sess.level change only the view, a request is checked and held without a delivery port, a failed server leaves the keeper and the measurement, nothing is written under .session-view/ [SP_SESS_02_16] [SP_SESS_02_18] [SP_SESS_05_02] [SP_VIS_01_13]', async () => {
  const { io, server, mem, host, sess, sio, written, counts, drain } = setup()
  host.files.set(`${ROOT}/.session-view/layout.vis`, 'root = Page([s])\ns = Section("s", [TaskHeader()])')
  const plan = await runOp(sio, sess, { op: 'plan', title: 'Page', stages: [{ id: 'a', title: 'Read' }, { id: 'b', title: 'Write' }] })
  expect([plan.refused, plan.text.startsWith('session_view: plan ok')]).toEqual([false, true])
  expect((await runOp(sio, sess, { op: 'stage', stage: 'a', action: 'start' })).refused).toBe(false)
  const view = `${DIR}/sess/view.json`
  const measure = `${DIR}/sess/measure.json`

  void visualCommand(io, mem, 'page')
  await settle(400)
  server.push('stdout', 'READY {"port":40123}\nCLIENTS 1\nCLIENTS x\n')
  await drain()
  expect([counts, sess.clients]).toEqual([[1], 1])
  expect(host.debugs.some(d => d === 'visual: page server line ignored: CLIENTS x')).toBe(true)

  // The page's events: a mode and a level change the view; wrong forms are skipped with a debug line; a request is
  // checked and logged (no delivery port here: it waits in the mod's queue).
  server.push('stdout', [
    'EVENT {"type":"sess.mode","id":"session","mode":"presentation"}',
    // [SP_SESS_02_24] The map view the person chose; an unknown view is skipped.
    'EVENT {"type":"sess.mapview","id":"session","view":"tiles"}',
    'EVENT {"type":"sess.mapview","id":"session","view":"list"}',
    'EVENT {"type":"sess.level","id":"session","level":"full"}',
    'EVENT {"type":"sess.level","id":"session","level":"all"}',
    'EVENT {"type":"sess.mode","id":"session","mode":"working","x":1}',
    'EVENT {"type":"sess.request","id":"session","cid":"c1","kind":"message","text":"hi"}',
    'EVENT {"type":"sess.request","id":"session","kind":"message"}',
    'EVENT {"type":"sess.foo","id":"session"}', '',
  ].join('\n'))
  await drain()
  const after = json(host.files.get(view))
  expect([after.mode, after.mapView, after.level, after.plan.stages.map((s: Json) => s.status)]).toEqual(['presentation', 'tiles', 'full', ['running', 'planned']])
  expect(host.debugs.filter(d => d.startsWith('visual: page event skipped:'))).toEqual([
    'visual: page event skipped: sess.mapview with a wrong field',
    'visual: page event skipped: sess.level with a wrong field', 'visual: page event skipped: sess.mode with a wrong field',
    'visual: page event skipped: sess.request with a wrong cid', 'visual: page event skipped: type sess.foo is not taken by the page',
  ])
  const log = json(host.files.get(`${DIR}/sess/requests.json`))
  expect(log.requests.map((r: Json) => [r.cid, r.kind, r.state, r.fixed])).toEqual([['c1', 'message', 'queued', { text: 'hi' }]])
  // The same value again changes nothing.
  const before = host.files.get(view)
  await sessionEvent(sio, sess, { type: 'sess.level', id: 'session', level: 'full' })
  await drain()
  expect(host.files.get(view)).toBe(before)

  // [SP_SESS_02_12] The snapshot carries the mode, the level and the page's own words.
  await render(sio, sess)
  await drain()
  const snap = json(host.files.get(sessionSnapshotPath(DIR)))
  expect([snap.mode, snap.level, snap.labels.send, snap.labels.needFull, snap.labels.session]).toEqual(['presentation', 'full', 'Send', 'available at the level «full»', 'Session'])

  // [SP_SESS_05_02] The server fails: the count goes to 0; the keeper's state and the measurement stay as they were.
  const viewText = host.files.get(view)
  const measureText = host.files.get(measure)
  server.push('stdout', 'CLIENTS 0\nCLIENTS 1\n')
  server.end(1)
  await drain()
  expect([counts, sess.clients]).toEqual([[1, 0, 1, 0], 0])
  expect([host.files.get(view), host.files.get(measure)]).toEqual([viewText, measureText])
  expect((await runOp(sio, sess, { op: 'note', text: 'still kept' })).refused).toBe(false)

  // With the part off the places skip its types as unknown.
  io.session = undefined
  void visualCommand(io, mem, 'page')
  await settle(400)
  server.push('stdout', 'READY {"port":40124}\nEVENT {"type":"sess.mode","id":"session","mode":"working"}\n')
  await drain()
  expect(host.debugs.includes('visual: page event skipped: type sess.mode is not taken by the page')).toBe(true)
  expect(json(host.files.get(view)).mode).toBe('presentation')

  // [SP_SESS_05_02] Every write went to the session folders, none under the project's .session-view/.
  expect(written.length > 0 && written.every(p => p.startsWith(`${HOME}/.claude/visual/`) && !p.includes('.session-view'))).toBe(true)
  expect(host.files.get(`${ROOT}/.session-view/layout.vis`)).toBe('root = Page([s])\ns = Section("s", [TaskHeader()])')
})

test('sess.stageopen unfolds and folds a stage of the current plan: the list holds the plan\'s stages in its order; an unknown stage and a wrong form change nothing [SP_SESS_02_26] [SP_SESS_05_05]', async () => {
  // Keep-Test: spec — SP_SESS_05_05 «02_26 стан розгорнутих етапів»: the list is rebuilt from the current plan's
  // stages on every event, so a replaced plan leaves no id of a stage that is gone.
  const { host, sess, sio, drain } = setup()
  expect((await runOp(sio, sess, { op: 'plan', title: 'Page', stages: [{ id: 'a', title: 'Read' }, { id: 'b', title: 'Write' }] })).refused).toBe(false)
  const open = async (event: Json): Promise<string[] | null> => {
    await sessionEvent(sio, sess, { type: 'sess.stageopen', id: 'session', ...event })
    await drain()
    return sess.state.view.openStages ?? null
  }
  expect(await open({ stage: 'b', open: true })).toEqual(['b'])
  expect(await open({ stage: 'a', open: true })).toEqual(['a', 'b'])
  // A stage that is not in the plan, and a stage already open: nothing changes.
  const written = host.files.get(`${DIR}/sess/view.json`)
  expect([await open({ stage: 'nope', open: true }), await open({ stage: 'a', open: true }), host.files.get(`${DIR}/sess/view.json`) === written]).toEqual([['a', 'b'], ['a', 'b'], true])
  // The plan replaced without `a`: the stage with the same id stays unfolded, the gone id leaves with the next action.
  expect((await runOp(sio, sess, { op: 'plan', title: 'Page', stages: [{ id: 'b', title: 'Write' }, { id: 'c', title: 'Check' }] })).refused).toBe(false)
  expect(sess.state.view.openStages).toEqual(['a', 'b'])
  expect(await open({ stage: 'c', open: true })).toEqual(['b', 'c'])
  expect(await open({ stage: 'b', open: false })).toEqual(['c'])
  expect(await open({ stage: 'c', open: false })).toEqual([])
  expect(json(host.files.get(`${DIR}/sess/view.json`)).openStages).toEqual([])
  // Wrong forms are skipped with a debug line: no `open`, a value that is no bool, an id that is no stage id, a field more.
  for (const bad of [{ stage: 'c' }, { stage: 'c', open: 'yes' }, { stage: 'C!', open: true }, { stage: 'c', open: true, x: 1 }]) {
    expect(await sessionEvent(sio, sess, { type: 'sess.stageopen', id: 'session', ...bad })).toBe(false)
  }
  expect(host.debugs.filter(line => line === 'visual: page event skipped: sess.stageopen with a wrong field')).toHaveLength(4)
  expect(sess.state.view.openStages).toEqual([])
})
