// [PL_VIS_P8] The actions over a fake port (§02_13, §02_14, §02_16, §02_17, §04_03): the gallery's moves
// and the shown visualization, `save` with its slug and `.gitignore`, `ask`, `input` with its throttled
// writes, a form's request with `pending`, `to-pane`, `/visual`; and the card's side of a call (F5, a row
// without output).
// Keep-Test: the actions are the only way the person acts on a visualization; their state lives in the
// module's memory and the session folder, which no live run inspects.

import { expect, test } from 'claude-code/testing'
import { INPUT_SAVE_MS } from '../hooks/constants'
import { act, EXPORTS_DIR, slugOf, visualCommand } from '../hooks/places/actions'
import { cardState, settleShow } from '../hooks/places/cards'
import { fieldKey } from '../hooks/places/forms'
import { paneState } from '../hooks/places/gallery'
import { type PlacesIO, PlacesMemory } from '../hooks/places/port'
import { CMD_PAGE_LATER, CMD_PANE_OPENED, CMD_USAGE, UI_PENDING, UI_SENT } from '../hooks/places/texts'
import { show } from '../hooks/show'
import type { ToolContext } from '../hooks/show'
import { contextOf, DIR, FakeHost, ROOT, Shared } from './fakehost'

/** The places' port over the fake host: what it opened, submitted and filled, its timers. */
class FakePlaces implements PlacesIO {
  readonly host = new FakeHost()
  readonly shared = new Shared()
  root_: string | undefined = ROOT
  placed: true | string = true
  submits: string[] = []
  /** The next submits wait for `release`; else they resolve at once with `drop`. */
  hold = false
  drop: string | undefined
  private held: (() => void)[] = []
  fills: string[] = []
  filled: true | string = true
  opens = 0
  timers: { at: number; fn: () => void }[] = []

  context(): ToolContext {
    return contextOf(this.host, false, this.shared)
  }
  async root() {
    return this.root_
  }
  invalidate() {}
  async openPane() {
    this.opens++
    return this.placed === true ? { placed: true as const } : { placed: false as const, reason: this.placed }
  }
  async submit(text: string) {
    this.submits.push(text)
    if (this.hold) await new Promise<void>(resolve => this.held.push(resolve))
    return this.drop === undefined ? {} : { drop: this.drop }
  }
  release() {
    for (const resolve of this.held.splice(0)) resolve()
  }
  async fill(text: string) {
    this.fills.push(text)
    return this.filled === true ? { filled: true as const } : { filled: false as const, reason: this.filled }
  }
  later(ms: number, fn: () => void) {
    this.timers.push({ at: this.host.clock + ms, fn })
  }
  /** Moves the clock and runs the timers due by then. */
  advance(ms: number) {
    this.host.clock += ms
    const due = this.timers.filter(t => t.at <= this.host.clock)
    this.timers = this.timers.filter(t => t.at > this.host.clock)
    for (const t of due) t.fn()
  }
  now() {
    return this.host.clock
  }
  debug(text: string) {
    this.host.debugs.push(text)
  }
}

/** A `show` call that settles its card in memory, as the tool's hook does. */
async function shown(io: FakePlaces, mem: PlacesMemory, id: string, title: string, source: string) {
  const input = { title, source }
  const out = await show({ id, input }, io.context())
  settleShow(io, mem, id, input, out, false)
  io.host.clock += 60_000
  return out
}

/** Lets the writes started without waiting settle. */
async function settle(): Promise<void> {
  for (let i = 0; i < 20; i++) await Promise.resolve()
}

function record(io: FakePlaces, id: string) {
  return JSON.parse(io.host.files.get(`${DIR}/vis/${id}.json`) ?? 'null') as { state: { view: string; values: Record<string, string>; sent: Record<string, number> } }
}

function selected(io: FakePlaces): string | null {
  return (JSON.parse(io.host.files.get(`${DIR}/gallery.json`) ?? '{"selected":null}') as { selected: string | null }).selected
}

const CARD = 'root = Card("C", [Text("x")])'

test('the pane shows the newest by default, steps Previous/Next in the order of creation with no wrap, and a selection that is gone falls back to the newest [SP_VIS_02_13] [SP_VIS_02_14] [SP_VIS_05_03]', async () => {
  const io = new FakePlaces()
  const mem = new PlacesMemory()
  expect(await paneState(io, mem)).toMatchObject({ items: [], shown: null, page: 'Page: stopped' })
  for (const [id, title] of [['toolu_g1', 'First'], ['toolu_g2', 'Second'], ['toolu_g3', 'Third']] as const) await shown(io, mem, id, title, CARD)

  const first = await paneState(io, mem)
  expect([first.items.map(i => i.title), first.shown, first.oldest, first.newest, first.card?.title]).toEqual([['Third', 'Second', 'First'], 'toolu_g3', false, true, 'Third'])
  await act(io, mem, { kind: 'next' })
  expect(selected(io)).toBeNull()
  // «To pane» in the first one, then «Next»: the second (§05_03 «Галерея»).
  await act(io, mem, { kind: 'to-pane', id: 'toolu_g1' })
  expect([selected(io), io.opens]).toEqual(['toolu_g1', 1])
  expect((await paneState(io, mem)).oldest).toBe(true)
  await act(io, mem, { kind: 'previous' })
  expect(selected(io)).toBe('toolu_g1')
  await act(io, mem, { kind: 'next' })
  expect((await paneState(io, mem)).shown).toBe('toolu_g2')
  await act(io, mem, { kind: 'select', id: 'toolu_g3' })
  expect(selected(io)).toBe('toolu_g3')
  await act(io, mem, { kind: 'select', id: 'toolu_nope' })
  expect(selected(io)).toBe('toolu_g3')

  // A selection no longer in the gallery: the newest is shown; the file changes only by an action.
  io.host.files.set(`${DIR}/gallery.json`, JSON.stringify({ order: ['toolu_g1', 'toolu_g2'], selected: null }))
  expect((await paneState(io, mem)).shown).toBe('toolu_g2')
  // A record that does not read: its label is `vis:<id8>`.
  io.host.files.delete(`${DIR}/vis/toolu_g1.json`)
  const fresh = new PlacesMemory()
  expect((await paneState(io, fresh)).items.map(i => i.title)).toEqual(['Second', 'vis:g1'])
})

test('save writes the card picture into exports with a .gitignore of *; the slug; no root and an empty picture fail with a line [SP_VIS_02_14] [SP_VIS_05_01]', async () => {
  expect([slugOf('Hello, World!'), slugOf('Схема мода → 2'), slugOf('→ ← ↑'), slugOf(`${'a'.repeat(39)} b`)])
    .toEqual(['hello-world', 'схема-мода-2', 'vis', 'a'.repeat(39)])
  const io = new FakePlaces()
  const mem = new PlacesMemory()
  await shown(io, mem, 'toolu_01SAVEME1', 'My Flow!', CARD)
  await act(io, mem, { kind: 'save', id: 'toolu_01SAVEME1' })
  const rel = `${EXPORTS_DIR}/my-flow-01SAVEME.svg`
  expect(io.host.files.get(`${ROOT}/${rel}`)).toStartWith('<svg')
  expect(io.host.files.get(`${ROOT}/${EXPORTS_DIR}/.gitignore`)).toBe('*\n')
  expect(mem.cards.get('toolu_01SAVEME1')?.last).toBe(`Saved: ${rel}`)
  io.host.files.set(`${ROOT}/${EXPORTS_DIR}/.gitignore`, 'kept')
  await act(io, mem, { kind: 'save', id: 'toolu_01SAVEME1' })
  expect(io.host.files.get(`${ROOT}/${EXPORTS_DIR}/.gitignore`)).toBe('kept')

  io.root_ = undefined
  await act(io, mem, { kind: 'save', id: 'toolu_01SAVEME1' })
  expect(mem.cards.get('toolu_01SAVEME1')?.last).toBe('Save failed: this session has no project root')
  await shown(io, mem, 'toolu_01FORMONLY', 'Only', 'root = Choices("c", ["a"])')
  io.root_ = ROOT
  await act(io, mem, { kind: 'save', id: 'toolu_01FORMONLY' })
  expect(mem.cards.get('toolu_01FORMONLY')?.last).toBe('Save failed: the picture is empty')
})

test('ask appends the draft [vis:<id8> «<title>»]; a box that does not take it gives a line; to-pane not placed gives a line [SP_VIS_02_14]', async () => {
  const io = new FakePlaces()
  const mem = new PlacesMemory()
  await shown(io, mem, 'toolu_01ASKME00', 'Plan', CARD)
  await act(io, mem, { kind: 'ask', id: 'toolu_01ASKME00' })
  expect([io.fills, mem.cards.get('toolu_01ASKME00')?.last]).toEqual([['[vis:01ASKME0 «Plan»] '], undefined])
  io.filled = 'dialog'
  await act(io, mem, { kind: 'ask', id: 'toolu_01ASKME00' })
  expect(mem.cards.get('toolu_01ASKME00')?.last).toBe('Ask failed: dialog')
  io.placed = 'no-surface'
  await act(io, mem, { kind: 'to-pane', id: 'toolu_01ASKME00' })
  expect(mem.cards.get('toolu_01ASKME00')?.last).toBe('To pane failed: no-surface')
})

test('input keeps the cut value, writes at most every INPUT_SAVE_MS with one deferred write; a form request with pending, sent and Enter in a field [SP_VIS_02_14] [SP_VIS_02_16] [SP_VIS_04_03]', async () => {
  const io = new FakePlaces()
  const mem = new PlacesMemory()
  const id = 'toolu_01FORMACT'
  await shown(io, mem, id, 'Ask me', 'root = Form("Q", [Field("a", "A"), Field("b", "B")])')
  const control = 'form:/'
  const keyA = fieldKey(control, 'a')
  const keyB = fieldKey(control, 'b')
  await act(io, mem, { kind: 'input', id, key: keyA, value: 'one' })
  await settle()
  expect(record(io, id).state.values).toEqual({ [keyA]: 'one' })
  // Within INPUT_SAVE_MS: memory only, one write due when the gap ends, with the values of then.
  io.host.clock += 100
  await act(io, mem, { kind: 'input', id, key: keyA, value: 'two' })
  await act(io, mem, { kind: 'input', id, key: keyA, value: 'three' })
  await settle()
  expect([record(io, id).state.values[keyA], mem.cards.get(id)?.record.state.values[keyA], io.timers.length]).toEqual(['one', 'three', 1])
  io.advance(INPUT_SAVE_MS)
  await settle()
  expect(record(io, id).state.values[keyA]).toBe('three')

  // A request: pending, a second press says UI_PENDING; Enter in a field sends its text.
  io.hold = true
  const first = act(io, mem, { kind: 'submit', id, control, place: 'card', field: { key: keyB, value: 'typed' } })
  await settle()
  await act(io, mem, { kind: 'submit', id, control, place: 'card' })
  expect([io.submits.length, mem.cards.get(id)?.last, (await cardState(io, mem, { tool_use_id: id, input: {}, output: 'x', isRunning: false, isInterrupted: false })).controls[0]?.enabled])
    .toEqual([1, UI_PENDING, false])
  io.release()
  await first
  await settle()
  expect(io.submits).toEqual(['[visual] Form «Q» in «Ask me» (vis:01FORMAC; place: card):\n- A: three\n- B: typed'])
  expect([mem.cards.get(id)?.last, record(io, id).state.sent, record(io, id).state.values[keyB]]).toEqual([UI_SENT, { [control]: 1 }, 'typed'])
  io.hold = false
  io.drop = 'a Stop stands'
  await act(io, mem, { kind: 'submit', id, control, place: 'pane' })
  expect([mem.cards.get(id)?.last, record(io, id).state.sent]).toEqual(['Not sent: a Stop stands', { [control]: 2 }])
})

test('a choice sends its option once per press; actions on a stage other than shown, and options not in the control, are ignored [SP_VIS_02_14] [SP_VIS_02_16]', async () => {
  const io = new FakePlaces()
  const mem = new PlacesMemory()
  await shown(io, mem, 'toolu_01CHOICE0', 'Pick', 'root = Choices("color", ["red", "blue"])')
  await act(io, mem, { kind: 'choice', id: 'toolu_01CHOICE0', control: 'choices:/', option: 'blue', place: 'card' })
  await act(io, mem, { kind: 'choice', id: 'toolu_01CHOICE0', control: 'choices:/', option: 'green', place: 'card' })
  expect(io.submits).toEqual(['[visual] Choice «blue» for «color» in «Pick» (vis:01CHOICE; place: card)'])
  await shown(io, mem, 'toolu_01FAILED0', 'Bad', 'hello')
  await act(io, mem, { kind: 'save', id: 'toolu_01FAILED0' })
  expect(mem.cards.get('toolu_01FAILED0')?.last).toBeUndefined()
})

test('a view picked while the call runs wins over the record and is written; a row with no output, no file and an input show refuses is a refused card [SP_VIS_02_14] [SP_VIS_02_18]', async () => {
  const io = new FakePlaces()
  const mem = new PlacesMemory()
  const id = 'toolu_01VIEWRUN'
  mem.streams.chunk(new Map(), { kind: 'tool', id, name: 'mcp__visual__show', index: 0 }, io.now())
  await act(io, mem, { kind: 'view', id, view: 'source' })
  const input = { title: 'V', source: CARD }
  const out = await show({ id, input, view: 'picture' }, io.context())
  expect(record(io, id).state.view).toBe('picture')
  settleShow(io, mem, id, input, out, false)
  await settle()
  expect([mem.cards.get(id)?.record.state.view, record(io, id).state.view]).toEqual(['source', 'source'])

  // A description still written whose picture has a form: UI_FORM_WAIT in place of the controls (§02_16).
  const open = new Map()
  mem.streams.chunk(open, { kind: 'tool', id: 'toolu_01WRITING', name: 'mcp__visual__show', index: 1 }, io.now())
  mem.streams.chunk(open, { kind: 'input', index: 1, json: '{"title":"W","source":"root = Form(\\"Q\\", [Field(\\"a\\", \\"A\\")])' }, io.now())
  const writing = await cardState(io, mem, { tool_use_id: 'toolu_01WRITING', input: {}, isRunning: true, isInterrupted: false })
  expect([writing.stage, writing.formWait, writing.controls]).toEqual(['writing', true, []])

  const refused = await cardState(io, mem, { tool_use_id: 'toolu_01NOOUT00', input: { title: ' ', source: CARD }, isRunning: false, isInterrupted: false })
  expect([refused.stage, refused.status[0]]).toEqual(['refused', 'Nothing drawn: title-missing: title is missing or empty'])
  const waiting = await cardState(io, mem, { tool_use_id: 'toolu_01NOOUT01', input: { title: 'T', source: CARD }, isRunning: false, isInterrupted: false })
  expect(waiting.status).toEqual(['Drawing…'])
})

test('/visual: the pane, page and stop until phase 9, usage for anything else [SP_VIS_02_17] [SP_VIS_05_01]', async () => {
  const io = new FakePlaces()
  expect(await visualCommand(io, '')).toBe(CMD_PANE_OPENED)
  expect([await visualCommand(io, ' page '), await visualCommand(io, 'stop'), await visualCommand(io, 'foo')]).toEqual([CMD_PAGE_LATER, CMD_PAGE_LATER, CMD_USAGE])
  io.placed = 'unasked below 144 columns'
  expect(await visualCommand(io, '  ')).toBe('pane not opened: unasked below 144 columns')
})
