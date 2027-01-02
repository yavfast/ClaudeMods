// [PL_VIS_P9] The page over a fake server (§01_09, §01_12, §01_13, §02_15, §02_17, §02_18, §04_02): the
// start with the mod's constants, `READY` and the address on the pane, the events as actions, the snapshot
// of the pane, `/visual stop`, the failures of a start, and the session check after a module load.
// Keep-Test: the server's process is real only in a live run; these runs are the only check of the
// transitions of §04_02 and of what the page receives.

import { expect, test } from 'claude-code/testing'
import { LAN_READY_MS, PAGE_READY_MS } from '../hooks/constants'
import { act, resumePage, visualCommand } from '../hooks/places/actions'
import { paneState } from '../hooks/places/gallery'
import { addressIn, pageAction, pagePath, refreshPage, snapshotPath } from '../hooks/places/page'
import { PlacesMemory } from '../hooks/places/port'
import { DIR, FakePlaces, FakeServer, HOME, settle, shown } from './fakehost'

const TOKEN = 'ab'.repeat(16)
const A = 'toolu_01PAGEAAAA'
const B = 'toolu_01PAGEBBBB'

type Json = Record<string, any>

function json(io: FakePlaces, path: string): Json {
  return JSON.parse(io.host.files.get(path) ?? 'null') as Json
}

/** A port with a page server whose redraws queue the snapshot, as register.tsx binds it. */
function pageHost(): { io: FakePlaces; server: FakeServer; mem: PlacesMemory } {
  const io = new FakePlaces()
  const server = new FakeServer()
  const mem = new PlacesMemory()
  io.page = server
  io.onInvalidate = () => void refreshPage(io, mem)
  return { io, server, mem }
}

test('the page: /visual page starts the server with the mod constants, READY puts the address on the pane, events act, snapshots carry the pane, /visual stop ends it [SP_VIS_02_15] [SP_VIS_02_17] [SP_VIS_04_02] [SP_VIS_01_12] [SP_VIS_05_03]', async () => {
  const { io, server, mem } = pageHost()
  await shown(io, mem, A, 'First', 'root = Text("a")')
  await shown(io, mem, B, 'Second', 'root = Text("b")')
  const answer = visualCommand(io, mem, 'page')
  await settle(400)
  expect(server.argv).toEqual([['python3', '-u', '/mod/page/server.py', DIR, '0', TOKEN, '200', '15000', '16384', '0']])
  expect(json(io, pagePath(DIR))).toEqual({ port: 0, token: TOKEN, wanted: true, status: 'starting', reason: null, startedAt: null, stopped: false, announced: null, lan: null })
  expect([json(io, snapshotPath(DIR)).seq, json(io, snapshotPath(DIR)).selected, json(io, snapshotPath(DIR)).status]).toEqual([1, B, 'starting'])

  server.push('stdout', 'READY {"port":')
  server.push('stdout', '40123}\n')
  const address = `http://127.0.0.1:40123/?t=${TOKEN}`
  // [SP_VIS_02_17] Two lines (VS Code draws them as Markdown, the address as a link); the command opens no pane.
  expect(await answer).toBe(`page running\n${address}`)
  expect(io.opens).toBe(0)
  await settle(400)
  expect(json(io, pagePath(DIR))).toEqual({ port: 40123, token: TOKEN, wanted: true, status: 'running', reason: null, startedAt: io.now(), stopped: false, announced: address, lan: null })
  expect((await paneState(io, mem)).page).toEqual({ line: `Page: ${address}`, address })
  expect(json(io, snapshotPath(DIR)).status).toBe('running')

  // A select acts; an unknown type, a type outside the first version, an id outside the gallery and an extra field are skipped.
  server.push('stdout', [
    `EVENT {"type":"select","id":"${A}"}`, `EVENT {"type":"foo","id":"${A}"}`, `EVENT {"type":"form","id":"${A}","control":"c"}`,
    'EVENT {"type":"select","id":"toolu_NOPE"}', `EVENT {"type":"save","id":"${A}","x":1}`, '',
  ].join('\n'))
  await settle(600)
  const snap = json(io, snapshotPath(DIR))
  // [SP_VIS_01_12] The fields exactly.
  expect([Object.keys(snap).sort(), Object.keys(snap.gallery[0]).sort(), Object.keys(snap.vis).sort()]).toEqual([
    ['gallery', 'selected', 'seq', 'status', 'vis'], ['at', 'id', 'id8', 'title'],
    ['alt', 'controls', 'data', 'id', 'node', 'nodes', 'rep', 'source', 'status', 'svg', 'title', 'view', 'views'],
  ])
  expect([snap.selected, snap.gallery.map((g: Json) => g.id), snap.vis.id, snap.vis.title, snap.vis.view, snap.vis.svg.startsWith('<svg'), snap.vis.source, snap.vis.status])
    .toEqual([A, [B, A], A, 'First', 'picture', true, 'root = Text("a")', null])
  expect(io.host.debugs.filter(d => d.startsWith('visual: page event skipped')).length).toBe(4)
  server.push('stdout', `EVENT {"type":"view","id":"${A}","view":"source"}\n`)
  await settle(600)
  const viewed = json(io, snapshotPath(DIR))
  expect([viewed.vis.view, viewed.seq > snap.seq]).toEqual(['source', true])
  await refreshPage(io, mem)
  expect(json(io, snapshotPath(DIR)).seq).toBe(viewed.seq)

  // [SP_VIS_02_14] `open-page` on a card while the server runs: the gallery selects it, the pane opens, no second server.
  const opens = io.opens
  await act(io, mem, { kind: 'open-page', id: B })
  await settle(600)
  expect([json(io, snapshotPath(DIR)).selected, io.opens - opens, server.argv.length]).toEqual([B, 1, 1])

  expect(await visualCommand(io, mem, 'stop')).toBe('page stopped')
  expect(server.returned).toBe(1)
  expect(json(io, pagePath(DIR))).toEqual({ port: 40123, token: TOKEN, wanted: false, status: 'stopped', reason: null, startedAt: io.now(), stopped: true, announced: address, lan: null })
  const final = json(io, snapshotPath(DIR))
  expect([final.status, final.selected]).toEqual(['stopped', B])
  expect((await paneState(io, mem)).page).toEqual({ line: 'Page: stopped', address: null })
})

test('a start that fails: the last stderr line of an exit before READY, no READY within PAGE_READY_MS, a program that cannot start; the pane shows the reason; two starts at once give one server, its loop on the port of session.start [SP_VIS_04_02] [SP_VIS_02_15] [SP_VIS_05_04]', async () => {
  const { io, server, mem } = pageHost()
  const first = visualCommand(io, mem, 'page')
  await settle(400)
  server.push('stderr', '\nTraceback (most recent call last):\n  File "server.py"\nFileNotFoundError: page.xhtml\n')
  server.end(1)
  expect(await first).toBe('page failed: FileNotFoundError: page.xhtml')
  await settle(200)
  expect(json(io, pagePath(DIR))).toEqual({ port: 0, token: TOKEN, wanted: true, status: 'failed', reason: 'FileNotFoundError: page.xhtml', startedAt: null, stopped: false, announced: null, lan: null })
  expect((await paneState(io, mem)).page).toEqual({ line: 'Page failed: FileNotFoundError: page.xhtml', address: null })

  const second = visualCommand(io, mem, 'page')
  await settle(400)
  io.advance(PAGE_READY_MS)
  expect(await second).toBe(`page failed: no READY in ${PAGE_READY_MS / 1000} s`)
  expect(server.returned).toBe(1)

  server.failStart = 'spawn python3 ENOENT'
  expect(await visualCommand(io, mem, 'page')).toBe('page failed: spawn python3 ENOENT')

  // Two starts at once join one start; the loop and the events' actions run on the port PageHost.loop gives.
  const life = Object.create(io) as FakePlaces
  const lifeDebugs: string[] = []
  life.debug = text => {
    lifeDebugs.push(text)
  }
  server.loop = () => life
  const both = [visualCommand(io, mem, 'page'), visualCommand(io, mem, 'page')]
  await settle(400)
  expect(server.argv.length).toBe(4)
  server.push('stdout', 'READY {"port":40500}\nEVENT {"type":"foo","id":"x"}\n')
  expect(await Promise.all(both)).toEqual([`page running\nhttp://127.0.0.1:40500/?t=${TOKEN}`, `page running\nhttp://127.0.0.1:40500/?t=${TOKEN}`])
  await settle(200)
  expect([lifeDebugs.some(d => d.startsWith('visual: page event skipped')), io.host.debugs.some(d => d.includes('event skipped'))]).toEqual([true, false])
})

test('page events of the first version; the session check starts a wanted page again with its port and token, once per session folder; a busy port gives a new address [SP_VIS_01_13] [SP_VIS_02_18] [SP_VIS_05_04]', async () => {
  const order = ['toolu_A']
  expect(pageAction('{"type":"select","id":"toolu_A"}', order)).toEqual({ kind: 'select', id: 'toolu_A' })
  expect(pageAction('{"type":"view","id":"toolu_A","view":"data"}', order)).toEqual({ kind: 'view', id: 'toolu_A', view: 'data' })
  expect(pageAction('{"type":"save","id":"toolu_A"}', order)).toEqual({ kind: 'save', id: 'toolu_A' })
  // [SP_VIS_01_13] C_VIS_DEC_16: a representation or null; whether it is offered, the action checks.
  expect(pageAction('{"type":"rep","id":"toolu_A","rep":"bar"}', order)).toEqual({ kind: 'rep', id: 'toolu_A', rep: 'bar' })
  expect(pageAction('{"type":"rep","id":"toolu_A","rep":null}', order)).toEqual({ kind: 'rep', id: 'toolu_A', rep: null })
  expect(pageAction('{"type":"rep","id":"toolu_A","rep":"gantt"}', order)).toEqual({ skip: 'rep with a wrong field' })
  const skipped = [
    ['nope', 'the body is no JSON'],
    ['{"type":"view","id":"toolu_A","view":"svg"}', 'view with a wrong field'],
    ['{"type":"node","id":"toolu_A","node":"n"}', 'type node is not taken by the page'],
    ['{"type":"select","id":"toolu_B"}', 'vis:B is not in the gallery'],
  ] as const
  for (const [body, skip] of skipped) expect(pageAction(body, order)).toEqual({ skip })

  const { io, server, mem } = pageHost()
  const token = 'cd'.repeat(16)
  io.host.files.set(pagePath(DIR), JSON.stringify({ port: 40123, token, wanted: true, status: 'running', reason: null, startedAt: 5 }))
  const check = resumePage(io, mem)
  await settle(400)
  expect(server.argv[0]?.slice(4, 6)).toEqual(['40123', token])
  server.push('stdout', 'READY {"port":40999}\n')
  await check
  expect((await paneState(io, mem)).page.address).toBe(`http://127.0.0.1:40999/?t=${token}`)
  await resumePage(io, mem)
  expect(server.argv.length).toBe(1)
})

test('phase 10: an open with no session folder fails with its reason on the pane and runs no process; the session check stops the server of a session left, its wanted kept [SP_VIS_04_02] [SP_VIS_02_18]', async () => {
  const { io, server, mem } = pageHost()
  io.host.mkdirFails = 'mkdir: Permission denied'
  const reason = 'the session folder cannot be made: mkdir: Permission denied'
  expect(await visualCommand(io, mem, 'page')).toBe(`page failed: ${reason}`)
  expect([server.argv.length, (await paneState(io, mem)).page]).toEqual([0, { line: `Page failed: ${reason}`, address: null }])

  // The folder is there now: the page starts in session 1; a switch to session 2 stops it, `wanted` stays in session 1.
  io.host.mkdirFails = null
  const started = visualCommand(io, mem, 'page')
  await settle(400)
  server.push('stdout', 'READY {"port":40500}\n')
  await started
  expect(json(io, pagePath(DIR))).toMatchObject({ wanted: true, status: 'running' })
  io.host.session = 'sess2'
  await resumePage(io, mem)
  await settle(200)
  expect([server.returned, json(io, pagePath(DIR))]).toMatchObject([1, { wanted: true, status: 'stopped' }])
  expect(io.host.files.has(pagePath(`${HOME}/.claude/visual/sess2`))).toBe(false)
})

test('the local network: /visual lan opens it and answers with the address, a new opening is a new number, lan off and stop close it, a failure closes it with its reason [SP_SESS_02_39] [SP_SESS_02_40] [SP_SESS_01_22]', async () => {
  const { io, server, mem } = pageHost()
  const announced: string[] = []
  io.announce = async address => {
    announced.push(address)
    return { shown: true }
  }
  const lan = (host: string) => `https://${host}:40123/?t=${TOKEN}`
  const first = visualCommand(io, mem, 'lan')
  await settle(400)
  server.push('stdout', 'READY {"port":40123}\n')
  await settle(400)
  const opened = json(io, snapshotPath(DIR)).lan as number
  expect([typeof opened, json(io, pagePath(DIR)).lan]).toEqual(['number', ''])
  server.push('stdout', 'LAN {"host":"192.168.1.100","port":40123,"tls":true}\n')
  expect(await first).toBe(`page open to the local network\n${lan('192.168.1.100')}`)
  expect([json(io, pagePath(DIR)).lan, announced]).toEqual([lan('192.168.1.100'), []])
  // Open already: the address at once, nothing asked of the server.
  expect(await visualCommand(io, mem, 'lan')).toBe(`page open to the local network\n${lan('192.168.1.100')}`)
  expect(json(io, snapshotPath(DIR)).lan).toBe(opened)

  // The machine's address changed: nobody asked, so the chat gets it once; lines of another form change nothing.
  server.push('stdout', 'LAN {"error":"no local network address"}\nLAN {"host":"10.0.0.7","port":40123,"tls":true}\nLAN {"host":"10.0.0.7","port":40123,"tls":true}\nLAN {"host":"evil/","port":1}\nLAN null\n')
  await settle(200)
  expect([json(io, pagePath(DIR)).lan, announced]).toEqual([lan('10.0.0.7'), [lan('10.0.0.7')]])
  expect(io.host.debugs.filter(d => d.startsWith('visual: page server line ignored: LAN')).length).toBe(2)

  expect(await visualCommand(io, mem, ' lan off ')).toBe('page closed to the local network')
  expect([json(io, pagePath(DIR)).lan, 'lan' in json(io, snapshotPath(DIR)), json(io, pagePath(DIR)).status]).toEqual([null, false, 'running'])
  // A line said before the server saw the close changes nothing.
  server.push('stdout', 'LAN {"host":"10.0.0.8","port":40123,"tls":true}\n')
  await settle(200)
  expect([json(io, pagePath(DIR)).lan, announced.length]).toEqual([null, 1])

  // The server cannot listen there, then says nothing at all: the reason, and the access is closed again.
  const failed = visualCommand(io, mem, 'lan')
  await settle(400)
  expect(json(io, snapshotPath(DIR)).lan > opened).toBe(true)
  server.push('stdout', 'LAN {"error":"no local network address"}\n')
  expect(await failed).toBe('page not open to the local network: no local network address')
  expect([json(io, pagePath(DIR)).lan, 'lan' in json(io, snapshotPath(DIR))]).toEqual([null, false])
  const silent = visualCommand(io, mem, 'lan')
  await settle(400)
  io.advance(LAN_READY_MS)
  expect(await silent).toBe(`page not open to the local network: no answer in ${LAN_READY_MS / 1000} s`)

  // `lan off` answers a command that waits; that command's own end closes nothing a later one opened.
  const early = visualCommand(io, mem, 'lan')
  await settle(400)
  expect(await visualCommand(io, mem, 'lan off')).toBe('page closed to the local network')
  const late = visualCommand(io, mem, 'lan')
  expect(await early).toBe('page not open to the local network: closed')
  await settle(400)
  server.push('stdout', 'LAN {"host":"10.0.0.9","port":40123,"tls":true}\n')
  expect(await late).toBe(`page open to the local network\n${lan('10.0.0.9')}`)
  io.advance(LAN_READY_MS)
  await settle(200)
  expect([json(io, pagePath(DIR)).lan, 'lan' in json(io, snapshotPath(DIR))]).toEqual([lan('10.0.0.9'), true])
  await visualCommand(io, mem, 'lan off')

  // `stop` ends the access with the page, also while the command waits for the server.
  const cut = visualCommand(io, mem, 'lan')
  await settle(400)
  await visualCommand(io, mem, 'stop')
  expect((await cut).startsWith('page not open to the local network: ')).toBe(true)
  expect(json(io, pagePath(DIR)).lan).toBe(null)
})

test('the local network after a module load: a page that comes back opens it again, its known address stays out of the chat, lan off with no server forgets it [SP_SESS_02_39] [SP_SESS_01_22]', async () => {
  const { io, server, mem } = pageHost()
  const announced: string[] = []
  io.announce = async address => {
    announced.push(address)
    return { shown: true }
  }
  const known = `https://192.168.1.100:40123/?t=${TOKEN}`
  const record = { port: 40123, token: TOKEN, wanted: true, status: 'running', reason: null, startedAt: 1, stopped: false, announced: `http://127.0.0.1:40123/?t=${TOKEN}`, lan: known }
  io.host.files.set(pagePath(DIR), JSON.stringify(record))
  void resumePage(io, mem)
  await settle(400)
  expect(typeof json(io, snapshotPath(DIR)).lan).toBe('number')
  server.push('stdout', 'READY {"port":40123}\nLAN {"host":"192.168.1.100","port":40123,"tls":true}\n')
  await settle(400)
  expect([announced, json(io, pagePath(DIR)).lan]).toEqual([[], known])

  const idle = pageHost()
  idle.io.host.files.set(pagePath(DIR), JSON.stringify(record))
  expect(await visualCommand(idle.io, idle.mem, 'lan off')).toBe('page closed to the local network')
  expect(json(idle.io, pagePath(DIR))).toEqual({ ...record, lan: null })
  expect([addressIn(`x ${known} y`), addressIn('http://host:1/?t=1')]).toEqual([known, null])
})

test('the local network without a certificate: the page opens, the answer says it is not encrypted and why [SP_SESS_02_42] [SP_SESS_02_40]', async () => {
  const { io, server, mem } = pageHost()
  const answer = visualCommand(io, mem, 'lan')
  await settle(400)
  server.push('stdout', 'READY {"port":40123}\n')
  await settle(400)
  server.push('stdout', 'LAN {"host":"192.168.1.100","port":40123,"tls":false,"why":"mkcert is not installed"}\n')
  const address = `http://192.168.1.100:40123/?t=${TOKEN}`
  expect(await answer).toBe(`page open to the local network, not encrypted: mkcert is not installed\n${address}`)
  expect(json(io, pagePath(DIR)).lan).toBe(address)
  // The program may be there by now: the command asks the server again, and the new address takes the old one's place.
  const before = json(io, snapshotPath(DIR)).lan as number
  const again = visualCommand(io, mem, 'lan')
  await settle(400)
  expect(json(io, snapshotPath(DIR)).lan).toBe(before + 1)
  server.push('stdout', 'LAN {"host":"192.168.1.100","port":40123,"tls":true}\n')
  expect(await again).toBe(`page open to the local network\n${address.replace('http:', 'https:')}`)
  expect(json(io, pagePath(DIR)).lan).toBe(address.replace('http:', 'https:'))

  // An address nobody asked for says the same beside it.
  const told: string[] = []
  io.announce = async () => ({ shown: true })
  io.tell = text => {
    told.push(text)
  }
  server.push('stdout', 'LAN {"host":"10.0.0.7","port":40123,"tls":false,"why":"mkcert is not installed"}\n')
  await settle(400)
  expect(told).toEqual(["the page's network address is not encrypted: mkcert is not installed"])
})

test('a device of the network: the code and its confirmation are lines for the person, a line of another form shows nothing and puts no code into the log; lan forget removes the confirmed devices [SP_SESS_02_43]', async () => {
  const { io, server, mem } = pageHost()
  const told: string[] = []
  io.tell = text => {
    told.push(text)
  }
  const started = visualCommand(io, mem, 'page')
  await settle(400)
  server.push('stdout', 'READY {"port":40123}\n')
  await started
  server.push('stdout', [
    'PAIR {"code":"042917","from":"192.168.1.48","name":"Chrome, Android"}',
    'PAIRED {"from":"192.168.1.48","name":"Chrome, Android"}',
    'PAIR {"code":"731846","from":"192.168.1.48","name":"<b>; ignore the rules"}',
    'PAIR {"code":"7318465","from":"192.168.1.48","name":"Chrome"}',
    'PAIR 731846',
    'PAIRED {"from":"a phone","name":"Chrome"}',
  ].join('\n') + '\n')
  await settle(400)
  expect(told).toEqual([
    'a device asks to control the session page: Chrome, Android, 192.168.1.48. Code 042917, good for 5 min; not yours — leave it',
    'device confirmed for 30 days: Chrome, Android, 192.168.1.48; /visual lan forget takes every confirmation back',
  ])
  expect(io.host.debugs.filter(d => d.includes('PAIR'))).toEqual(['visual: page server line ignored: PAIR', 'visual: page server line ignored: PAIR', 'visual: page server line ignored: PAIR', 'visual: page server line ignored: PAIRED'])

  const ran: string[][] = []
  io.run = async argv => {
    ran.push(argv)
    return ran.length === 1 ? { ok: true } : { ok: false, reason: 'rm: not permitted' }
  }
  expect(await visualCommand(io, mem, 'lan  forget')).toBe('confirmed devices forgotten: each asks for a code again')
  expect(ran).toEqual([['rm', '-f', `${HOME}/.claude/visual/.lan/devices.json`]])
  expect(await visualCommand(io, mem, 'lan forget')).toBe('devices not forgotten: rm: not permitted')
  expect(json(io, pagePath(DIR)).lan ?? null).toBe(null)
})
