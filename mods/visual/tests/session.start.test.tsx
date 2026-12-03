// [PL_SESS_P16] The strip's buttons and its closing for the session (§01_16, §02_15), the part's own start of the page
// by a sign of a surface and the address in the chat once per address (§02_28), the host's session state (§02_27).
// Keep-Test: contracts of `spec` (§05_05 «кнопки смужки», «закриття й повернення», «старт за поверхнею», «адреса в
// чаті»): when the buttons hide, when the mod starts by itself, and that an address goes to the chat once — the live
// run alone shows the rest.

import { expect, test } from 'claude-code/testing'
import { autoStartPage, resumePage, visualCommand } from '../hooks/places/actions'
import { announceText, pageRowBody, pageRowText, rowAddress } from '../hooks/places/command'
import { pageAddress, pagePath, refreshPage, startPage } from '../hooks/places/page'
import { PlacesMemory } from '../hooks/places/port'
import { UI_COPY, UI_OPEN } from '../hooks/places/texts'
import type { SessionIO } from '../hooks/session/port'
import { announceWay, type AutoStartPort, hostStateOf, loadedHostState, setStripClosed, surfaceSign } from '../hooks/session/start'
import { SessionMemory } from '../hooks/session/state'
import { buttonsWidth, fitStrip, runningAddress, stripButtons, type StripPressPort, stripPresses, stripView, textCells } from '../hooks/session/strip'
import type { StripMarks } from '../hooks/session/types'
import { stripBody } from '../hooks/session/stripbody'
import { openFolder } from '../hooks/store'
import { DIR, FakePlaces, FakeServer, HOME, ROOT, settle } from './fakehost'

const TOKEN = 'ab'.repeat(16)
const ADDRESS = pageAddress(40123, TOKEN)

type Json = Record<string, any>

/** The places with a fake server and the part bound to them, as register.tsx binds it. */
function setup() {
  const io = new FakePlaces()
  const server = new FakeServer()
  const mem = new PlacesMemory()
  io.page = server
  io.onInvalidate = () => void refreshPage(io, mem)
  const host = io.host
  const sess = new SessionMemory()
  const prepared = new Set<string>()
  const sio: SessionIO = {
    host, folder: () => openFolder(host, HOME, host.session, prepared), agents: async () => [], clients: () => sess.clients,
    root: async () => ROOT, exists: async path => host.files.has(path), mtime: async () => null,
    page: () => ({ status: mem.page.run?.record.status ?? 'none', dir: mem.page.run?.dir ?? null, address: mem.page.run?.address ?? null }),
    redraw: () => undefined, after: () => undefined,
  }
  const shown: string[] = []
  io.announce = async address => {
    shown.push(address)
    return { shown: true }
  }
  io.showStrip = () => sess.react(sio, setStripClosed(false))
  const port: AutoStartPort = { folder: () => sio.folder(), start: dir => autoStartPage(io, mem, dir), debug: text => host.debug(text) }
  const drain = async () => {
    await settle(400)
    for (let i = 0; i < 4; i++) await sess.chain(async () => {})
  }
  const record = (): Json => JSON.parse(host.files.get(pagePath(DIR)) ?? 'null') as Json
  return { io, server, mem, host, sess, sio, shown, port, drain, record }
}

test('the strip\'s buttons: open and copy while no tab is connected, copy only with a running page, close always; their marks and words; in the line when they fit [SP_SESS_05_05] [SP_SESS_01_16]', () => {
  const marks = { openFailed: false, copied: null }
  const keys = (list: { key: string }[]) => list.map(b => b.key)
  expect([
    keys(stripButtons({ clients: 0, address: ADDRESS, marks, lang: 'uk' })),
    keys(stripButtons({ clients: 0, address: null, marks, lang: 'uk' })),
    keys(stripButtons({ clients: 1, address: ADDRESS, marks, lang: 'uk' })),
  ]).toEqual([['strip-open', 'strip-copy', 'strip-close'], ['strip-open', 'strip-close'], ['strip-close']])
  const labels = (input: Parameters<typeof stripButtons>[0]) => stripButtons(input).map(b => b.label)
  expect(labels({ clients: 0, address: ADDRESS, marks, lang: 'uk' })).toEqual(['Відкрити сторінку', 'Копіювати адресу', 'Закрити'])
  expect(labels({ clients: 0, address: ADDRESS, marks: { openFailed: true, copied: ADDRESS }, lang: 'uk' })).toEqual(['Не відкрито', 'Скопійовано', 'Закрити'])
  expect(labels({ clients: 0, address: ADDRESS, marks: { openFailed: false, copied: pageAddress(40999, TOKEN) }, lang: 'en' })).toEqual(['Open page', 'Copy address', 'Close'])
  const all = stripButtons({ clients: 0, address: ADDRESS, marks, lang: 'en' })
  // Three buttons of 13, 16 and 9 cells, each after one space.
  expect(buttonsWidth(all)).toBe(14 + 17 + 10)
  // The line cut to its room: the page's state stays, the rest ends with «…»; no room for the rest — the state alone.
  expect([fitStrip('Stage 1/2: Build · 40% · page ○', 40), fitStrip('Stage 1/2: Build · 40% · page ○', 20), fitStrip('Stage 1/2: Build · 40% · page ○', 8)])
    .toEqual(['Stage 1/2: Build · 40% · page ○', 'Stage 1/2:… · page ○', 'page ○'])
  // No separator left before «…»; an emoji is never split.
  expect([fitStrip('Stage 1/2 · 40% · page ○', 22), fitStrip('🚀🚀🚀🚀🚀 · page ○', 14)]).toEqual(['Stage 1/2… · page ○', '🚀🚀🚀🚀… · page ○'])
  // The terminal draws the page's link as `page ○ (<address>)`: its address and ` ()` count; elsewhere the label only.
  const linked = `page ○`.replace('page ○', `[page ○](${ADDRESS})`)
  expect([textCells('page ○', linked, 'terminal'), textCells('page ○', linked, 'vscode'), textCells('page ○', 'page ○', 'terminal')]).toEqual([6 + ADDRESS.length + 3, 6, 6])
  expect([
    runningAddress({ status: 'running', dir: DIR, address: ADDRESS }, DIR), runningAddress({ status: 'running', dir: `${DIR}x`, address: ADDRESS }, DIR),
    runningAddress({ status: 'starting', dir: DIR, address: null }, DIR), runningAddress({ status: 'running', dir: DIR, address: ADDRESS }, null),
  ]).toEqual([ADDRESS, null, null, null])
})

test('whether the hook draws the strip: none with a survey, without a line, closed for the session; else the buttons in the line of the text, which on the terminal drops its link, then cuts itself, to leave them room [SP_SESS_05_05] [SP_SESS_01_16] [SP_SESS_02_15]', () => {
  const base: Parameters<typeof stripView>[0] = {
    hasSurvey: false, strip: 'Stage 1/2 · page ○', markdown: `Stage 1/2 · [page ○](${ADDRESS})`, closed: false, clients: 0, address: ADDRESS,
    marks: { openFailed: false, copied: null }, lang: 'en' as const, bodyColumns: 200, surface: 'vscode',
  }
  expect([stripView({ ...base, hasSurvey: true }), stripView({ ...base, markdown: '' }), stripView({ ...base, closed: true })]).toEqual([null, null, null])
  const keys = (input: Parameters<typeof stripView>[0]) => stripView(input)?.buttons.map(b => b.key)
  expect([keys(base), keys({ ...base, address: null }), keys({ ...base, clients: 2 })])
    .toEqual([['strip-open', 'strip-copy', 'strip-close'], ['strip-open', 'strip-close'], ['strip-close']])
  // 18 cells of text and 41 of buttons: elsewhere the Markdown as it is; the terminal keeps the link while it fits with
  // its address and ` ()`, then drops it, then cuts the line to the room left.
  const at = (surface: string, bodyColumns: number) => stripView({ ...base, surface, bodyColumns })?.markdown
  expect([at('vscode', 20), at('terminal', 59 + ADDRESS.length + 3), at('terminal', 59), at('terminal', 41 + 15)])
    .toEqual([base.markdown, base.markdown, 'Stage 1/2 · page ○', 'Stage… · page ○'])
})

test('the strip\'s presses: open clears and sets Open failed by the result, copy marks the address on success, close runs the closing; each failure one debug line, a thrown one too [SP_SESS_05_05] [SP_SESS_02_15]', async () => {
  const debugs: string[] = []
  let redraws = 0
  let opened: { ok: true } | { ok: false; reason: string } = { ok: false, reason: 'no opener on linux' }
  let copied: { copied: true } | { copied: false; reason: string } = { copied: true }
  let closed: boolean | Error = true
  const closes: string[] = []
  const port: StripPressPort = {
    openPage: async () => opened,
    copy: async (text, surface) => (closes.push(`copy ${text === ADDRESS} ${surface}`), copied),
    close: async () => {
      closes.push('close')
      if (closed instanceof Error) throw closed
      return closed
    },
    redraw: () => { redraws += 1 },
    debug: text => debugs.push(text),
  }
  const marks: StripMarks = { openFailed: false, copied: null }
  const on = stripPresses(port, marks, ADDRESS)
  on.open()
  expect([marks.openFailed, redraws]).toEqual([false, 1])
  await settle(20)
  expect([marks.openFailed, redraws, debugs.splice(0)]).toEqual([true, 2, ['visual: session page not opened: no opener on linux']])
  opened = { ok: true }
  on.open()
  expect(marks.openFailed).toBe(false)
  await settle(20)
  expect([marks.openFailed, redraws, debugs]).toEqual([false, 4, []])
  on.copy('terminal')
  await settle(20)
  expect([marks.copied, redraws]).toEqual([ADDRESS, 5])
  copied = { copied: false, reason: 'no clipboard' }
  marks.copied = null
  on.copy('vscode')
  await settle(20)
  expect([marks.copied, debugs.splice(0)]).toEqual([null, ['visual: page address not copied: no clipboard']])
  stripPresses(port, marks, null).copy('vscode')
  on.close()
  closed = false
  on.close()
  closed = new Error('chain broke')
  on.close()
  await settle(20)
  expect(closes).toEqual(['copy true terminal', 'copy true vscode', 'close', 'close', 'close'])
  expect(debugs.splice(0)).toEqual(['visual: strip not closed', 'visual: strip close failed: chain broke'])
  // An open that throws: one debug line, «Open failed», a redraw.
  port.openPage = async () => { throw new Error('opener gone') }
  const before = redraws
  on.open()
  await settle(20)
  expect([marks.openFailed, debugs, redraws - before]).toEqual([true, ['visual: strip open failed: opener gone'], 2])
})

test('the strip\'s tree on vscode and terminal: the text and the buttons by key, close marked to dismiss, the presses reach their actions [SP_SESS_01_16] [SP_SESS_02_15]', { timeoutMs: 20_000 }, async ($, on) => {
  const pressed: string[] = []
  on('ui.render', { component: 'AbovePrompt' }, async ($, e) => {
    const { Box, Markdown, Button } = $.ui.resolve(e)
    const buttons = stripButtons({ clients: 0, address: ADDRESS, marks: { openFailed: false, copied: null }, lang: 'en' })
    return stripBody({ Box, Markdown, Button }, 'Stage 1/2 · page ○', buttons, {
      open: () => pressed.push('open'), copy: surface => pressed.push(`copy ${surface}`), close: () => pressed.push('close'),
    })
  })
  for (const surface of ['vscode', 'terminal'] as const) {
    const props = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 6, bodyColumns: 100, scroll: { offset: 0, bodyRows: 6 }, view: {} }
    const ui = await $.ui.mount({ plugin: 'visual', surface, component: 'AbovePrompt', props })
    // The text and the buttons in one row.
    expect((await ui.find({ key: 'strip' }))?.props.flexDirection).toBe('row')
    // VS Code wraps a row Box by default: the strip and its buttons never wrap, and the buttons keep their width.
    expect([(await ui.find({ key: 'strip' }))?.props.flexWrap, (await ui.find({ key: 'strip' }))?.props.gap]).toEqual(['nowrap', undefined])
    expect([(await ui.find({ key: 'strip-actions' }))?.props.flexWrap, (await ui.find({ key: 'strip-actions' }))?.props.flexShrink]).toEqual(['nowrap', 0])
    expect((await ui.find({ key: 'strip-text' }))?.text).toBe('Stage 1/2 · page ○')
    for (const key of ['strip-open', 'strip-copy', 'strip-close']) expect(await ui.find({ key })).toBeDefined()
    expect([(await ui.find({ key: 'strip-close' }))?.props.role, (await ui.find({ key: 'strip-open' }))?.props.role]).toEqual(['dismiss', undefined])
    // The tree is the test's own hook's (its plugin is `test`), drawn with the mod's stripBody.
    await ui.press({ key: 'strip-open', plugin: 'test' })
    await ui.press({ key: 'strip-copy', plugin: 'test' })
    await ui.press({ key: 'strip-close', plugin: 'test' })
    await ui.unmount()
    expect(pressed.splice(0)).toEqual(['open', `copy ${surface}`, 'close'])
  }
})

test('the strip closed for the session: in view.json, after a reload too; /visual strip shows it again, also when it was not closed; with the part off the command says so [SP_SESS_05_05] [SP_SESS_02_15] [SP_SESS_01_06]', async () => {
  const { io, mem, host, sess, sio, drain } = setup()
  expect(await sess.react(sio, setStripClosed(true))).toBe(true)
  await drain()
  const file = () => (JSON.parse(host.files.get(`${DIR}/sess/view.json`) ?? 'null') as Json).stripClosed
  expect(file()).toBe(true)
  const reloaded = new SessionMemory()
  await reloaded.chain(() => reloaded.ready(sio, DIR))
  expect(reloaded.state.view.stripClosed).toBe(true)
  expect(await visualCommand(io, mem, 'strip')).toBe('strip shown')
  await drain()
  expect(file()).toBe(false)
  expect(await visualCommand(io, mem, 'strip')).toBe('strip shown')
  const off = new FakePlaces()
  expect(await visualCommand(off, new PlacesMemory(), 'strip')).toBe('session view is off (/config → Session view)')
})

test('the part starts the page by a sign of a surface once per session folder: none without a sign, none while the person stopped it; the address goes to the chat once [SP_SESS_05_05] [SP_SESS_02_28]', async () => {
  const { server, host, sess, shown, port, record } = setup()
  await surfaceSign(sess, null, port)
  await surfaceSign(sess, undefined, port)
  expect([sess.surface, server.argv.length]).toEqual([null, 0])

  const first = surfaceSign(sess, 'terminal', port)
  await settle(400)
  expect(server.argv.length).toBe(1)
  server.push('stdout', 'READY {"port":40123}\n')
  await first
  await settle(200)
  const address = pageAddress(40123, record().token as string)
  expect([sess.surface, sess.autoStarted, shown]).toEqual(['terminal', DIR, [address]])
  expect(record()).toMatchObject({ wanted: true, status: 'running', stopped: false, announced: address })
  expect(host.debugs.filter(d => d.includes('start by itself'))).toEqual(['visual: session page start by itself: started'])
  // A second sign (a later `AbovePrompt`) starts nothing.
  await surfaceSign(sess, 'vscode', port)
  expect([sess.surface, server.argv.length, shown.length]).toEqual(['terminal', 1, 1])

  // The person stopped the page in another session: a sign there starts nothing.
  const other = setup()
  other.host.files.set(pagePath(DIR), JSON.stringify({ port: 0, token: TOKEN, wanted: false, status: 'stopped', reason: null, startedAt: null, stopped: true }))
  await surfaceSign(other.sess, 'vscode', other.port)
  await settle(200)
  expect([other.server.argv.length, other.host.debugs.filter(d => d.includes('start by itself'))]).toEqual([0, ['visual: session page start by itself: stopped']])
})

test('the address in the chat: the terminal\'s row, a log line elsewhere; the restore with the same address shows nothing, with a new one shows it; the person\'s start only marks it; a failed showing leaves the mark [SP_SESS_05_05] [SP_SESS_02_28] [SP_VIS_01_09]', async () => {
  expect([announceWay('terminal'), announceWay('vscode'), announceWay(null)]).toEqual(['row', 'log', 'log'])
  expect([announceText(ADDRESS), pageRowText(ADDRESS)]).toEqual([`Session page: ${ADDRESS}`, `Session page:\n${ADDRESS}`])
  expect([
    rowAddress({ text: 'x', data: { address: ADDRESS } }), rowAddress({ text: announceText(ADDRESS) }),
    rowAddress({ text: 'Session page', data: { address: 'http://example.com/' } }), rowAddress({}),
  ]).toEqual([ADDRESS, ADDRESS, null, null])

  // The restore of a `wanted` page with the address already shown: nothing in the chat.
  const same = setup()
  same.host.files.set(pagePath(DIR), JSON.stringify({ port: 40123, token: TOKEN, wanted: true, status: 'running', reason: null, startedAt: 5, announced: ADDRESS }))
  const check = resumePage(same.io, same.mem)
  await settle(400)
  same.server.push('stdout', 'READY {"port":40123}\n')
  await check
  await settle(200)
  expect([same.shown, same.record().announced]).toEqual([[], ADDRESS])

  // The same restore on a new port: the new address is shown and marked.
  const moved = setup()
  moved.host.files.set(pagePath(DIR), JSON.stringify({ port: 40123, token: TOKEN, wanted: true, status: 'running', reason: null, startedAt: 5, announced: ADDRESS }))
  const again = resumePage(moved.io, moved.mem)
  await settle(400)
  moved.server.push('stdout', 'READY {"port":40999}\n')
  await again
  await settle(200)
  expect([moved.shown, moved.record().announced]).toEqual([[pageAddress(40999, TOKEN)], pageAddress(40999, TOKEN)])

  // `/visual page`: the answer shows the address; the chat gets nothing, the record marks it.
  const person = setup()
  const answer = visualCommand(person.io, person.mem, 'page')
  await settle(400)
  person.server.push('stdout', 'READY {"port":40123}\n')
  await answer
  await settle(200)
  const own = pageAddress(40123, person.record().token as string)
  expect([person.shown, person.record().announced, person.record().stopped]).toEqual([[], own, false])

  // The host refused the row: a debug line, the record keeps no mark.
  const refused = setup()
  refused.io.announce = async () => ({ shown: false, reason: 'no session is bound' })
  const start = surfaceSign(refused.sess, 'terminal', refused.port)
  await settle(400)
  refused.server.push('stdout', 'READY {"port":40123}\n')
  await start
  await settle(200)
  expect([refused.record().announced, refused.host.debugs.filter(d => d.includes('not shown'))]).toEqual([null, ['visual: page address not shown in the chat: no session is bound']])
})

test('the host\'s session state: the reason only while waiting; at the load the host\'s record fills a state no event gave [SP_SESS_02_27] [SP_SESS_DEC_32]', () => {
  expect([
    hostStateOf({ status: 'waiting', waitingFor: 'permission prompt' }, 5), hostStateOf({ status: 'busy' }, 6), hostStateOf({ status: 'waiting' }, 7),
  ]).toEqual([
    { status: 'waiting', waitingFor: 'permission prompt', at: 5 }, { status: 'busy', waitingFor: null, at: 6 }, { status: 'waiting', waitingFor: null, at: 7 },
  ])
  const event = { status: 'busy' as const, waitingFor: null, at: 3 }
  expect([loadedHostState(null, { status: 'idle' }, 8), loadedHostState(event, { status: 'idle' }, 8), loadedHostState(null, undefined, 8)])
    .toEqual([{ status: 'idle', waitingFor: null, at: 8 }, event, null])
  // The memory's load: a record no event preceded sets `host` and marks the snapshot due; after an event, neither.
  const fresh = new SessionMemory()
  fresh.loadHost({ status: 'idle' }, 8)
  const evented = new SessionMemory()
  evented.host = event
  evented.loadHost({ status: 'idle' }, 8)
  expect([fresh.host, fresh.snapshotDue, evented.host, evented.snapshotDue]).toEqual([{ status: 'idle', waitingFor: null, at: 8 }, true, event, false])
})

test('the mod\'s row visual.page on vscode and terminal: the words, the address, Open and Copy with their labels; the presses open and copy the address; a row without an address is the host\'s [SP_SESS_05_05] [SP_SESS_02_28]', { timeoutMs: 20_000 }, async ($, on) => {
  const io = new FakePlaces()
  const mem = new PlacesMemory()
  let props: { text?: unknown; data?: unknown } = { text: announceText(ADDRESS), data: { address: ADDRESS } }
  // `$.ui.mount` takes no plugin row: the test's own hook draws the row's body in a pane of its own.
  on('ui.render', { component: 'Pane', requestId: 'row' }, async ($, e, next) => {
    const { Box, Markdown, Button } = $.ui.resolve(e)
    return pageRowBody({ Box, Markdown, Button }, props, io, mem) ?? next(e)
  })
  // The labels follow the module's memory: the copy on vscode turns terminal's into `Copied`.
  for (const [surface, copy] of [['vscode', UI_COPY.idle], ['terminal', UI_COPY.copied]] as const) {
    const ui = await $.ui.mount({ plugin: 'visual', surface, component: 'Pane', requestId: 'row', props: { title: 'row', isFocused: false, bodyColumns: 80, placement: 'dock' } as never })
    expect((await ui.find({ key: 'cmd-text' }))?.text).toBe(`Session page:\n${ADDRESS}`)
    expect([(await ui.find({ key: 'cmd-open' }))?.props.label, (await ui.find({ key: 'cmd-copy' }))?.props.label]).toEqual([UI_OPEN.idle, copy])
    await ui.press({ key: 'cmd-open', plugin: 'test' })
    await ui.press({ key: 'cmd-copy', plugin: 'test' })
    await settle(50)
    await ui.unmount()
  }
  expect([io.runs.length, io.runs.every(argv => argv.includes(ADDRESS)), io.copies]).toEqual([2, true, [{ text: ADDRESS, surface: 'vscode' }, { text: ADDRESS, surface: 'terminal' }]])
  props = { text: 'Session page', data: { address: 'http://example.com/' } }
  const kit = { Box: null, Markdown: null, Button: null } as unknown as Parameters<typeof pageRowBody>[0]
  expect([pageRowBody(kit, props, io, mem), pageRowBody(kit, {}, io, mem)]).toEqual([null, null])
})

test('the part\'s own start skips a folder that is no longer the current session\'s, in the places\' start too (rule CONC-01) [SP_SESS_02_28]', async () => {
  const { io, mem, server } = setup()
  expect(await autoStartPage(io, mem, `${DIR}-left`)).toBe('another session')
  expect(await startPage(io, mem, () => undefined, 'auto', `${DIR}-left`)).toEqual({ reason: 'another session' })
  expect(server.argv.length).toBe(0)
  // A person's start that joined it starts the current session's page.
  const auto = startPage(io, mem, () => undefined, 'auto', `${DIR}-left`)
  const person = startPage(io, mem, () => undefined, 'person')
  expect(await auto).toEqual({ reason: 'another session' })
  await settle(400)
  expect(server.argv.length).toBe(1)
  server.push('stdout', 'READY {"port":40123}\n')
  const run = await person
  expect('reason' in run ? run.reason : run.record.status).toBe('running')
})
