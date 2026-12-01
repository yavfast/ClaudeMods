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
import { PlacesMemory } from '../hooks/places/port'
import { CMD_PAGE_STOPPED, CMD_PANE_OPENED, CMD_USAGE, UI_PENDING, UI_SENDING, UI_SENT } from '../hooks/places/texts'
import { show } from '../hooks/show'
import { asRecord } from '../hooks/model'
import { DIR, FakePlaces, ROOT, settle, shown } from './fakehost'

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
  expect(await paneState(io, mem)).toMatchObject({ items: [], shown: null, page: { line: 'Page: stopped', address: null } })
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
  // [SP_VIS_02_13] The selected record does not read (renamed to `.bad`): the newest that reads is shown (review of phase 8, Q2).
  io.host.files.set(`${DIR}/gallery.json`, JSON.stringify({ order: ['toolu_g1', 'toolu_g2', 'toolu_g3'], selected: 'toolu_g3' }))
  io.host.files.delete(`${DIR}/vis/toolu_g3.json`)
  const after = await paneState(io, new PlacesMemory())
  expect([after.shown, after.card?.title, after.newest]).toEqual(['toolu_g2', 'Second', false])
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
  // [SP_VIS_04_03] The first press says at once that the request goes (backlog «Відгук першого натискання форми»).
  expect(mem.cards.get(id)?.last).toBe(UI_SENDING)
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
  await settle()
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

test('/visual: the pane, page with no server here, stop, usage for anything else [SP_VIS_02_17] [SP_VIS_05_01]', async () => {
  const io = new FakePlaces()
  const mem = new PlacesMemory()
  expect(await visualCommand(io, mem, '')).toBe(CMD_PANE_OPENED)
  expect([await visualCommand(io, mem, ' page '), await visualCommand(io, mem, 'stop'), await visualCommand(io, mem, 'foo')])
    .toEqual(['page failed: this host runs no page server', CMD_PAGE_STOPPED, CMD_USAGE])
  io.placed = 'unasked below 144 columns'
  expect(await visualCommand(io, mem, '  ')).toBe('pane not opened: unasked below 144 columns')
})

test('rep: an offered kind is drawn and written with the view back to the picture; As drawn returns; a kind not offered changes nothing; save takes what is seen [SP_VIS_02_14] [SP_VIS_02_20] [SP_VIS_05_04]', async () => {
  const io = new FakePlaces()
  const mem = new PlacesMemory()
  const id = 'toolu_01REPREP1'
  await shown(io, mem, id, 'Phases', 'root = BarChart(["a", "b"], [Series("x", [1, 2])], null, ["line", "table"])')
  const props = { tool_use_id: id, input: {}, isRunning: false, isInterrupted: false }
  const agents = (await cardState(io, mem, props))
  expect([agents.views, agents.rep]).toEqual([['line', 'table'], null])
  const warnings = mem.cards.get(id)!.record.warnings
  await act(io, mem, { kind: 'view', id, view: 'data' })
  await act(io, mem, { kind: 'rep', id, rep: 'line' })
  await settle()
  expect(record(io, id).state).toMatchObject({ view: 'picture', rep: 'line' })
  const line = await cardState(io, mem, props)
  expect(line.rep).toBe('line')
  expect(line.picture!.drawing.svg).not.toBe(agents.picture!.drawing.svg)
  expect(line.picture!.tree).toBe(agents.picture!.tree)
  expect(mem.cards.get(id)!.record.warnings).toEqual(warnings)
  await act(io, mem, { kind: 'save', id })
  expect(io.host.files.get(`${ROOT}/${EXPORTS_DIR}/phases-01REPREP.svg`)).toBe(line.picture!.drawing.svg)
  // A kind the visualization does not offer: nothing changes, one debug line.
  await act(io, mem, { kind: 'rep', id, rep: 'pie' })
  expect(record(io, id).state).toMatchObject({ rep: 'line' })
  expect(io.host.debugs.some(text => text.includes('representation pie of vis:01REPREP is not offered'))).toBe(true)
  await act(io, mem, { kind: 'rep', id, rep: null })
  await settle()
  const back = await cardState(io, mem, props)
  expect([back.rep, back.picture!.drawing.svg]).toEqual([null, agents.picture!.drawing.svg])
  // [SP_VIS_05_04] A record whose rep is not offered draws the agent's picture, `As drawn` marked.
  mem.cards.set(id, { ...mem.cards.get(id)!, record: { ...mem.cards.get(id)!.record, state: { ...mem.cards.get(id)!.record.state, rep: 'pie' } } })
  const stale = await cardState(io, mem, props)
  expect([stale.rep, stale.picture!.drawing.svg]).toEqual([null, agents.picture!.drawing.svg])
  // [SP_VIS_01_01] A record without `rep` (before phase 15) or with a value that is no kind reads as null.
  const raw = JSON.parse(io.host.files.get(`${DIR}/vis/${id}.json`)!) as { state: Record<string, unknown> }
  const { rep: _gone, ...state } = raw.state
  expect(asRecord({ ...raw, state })?.state.rep).toBeNull()
  expect(asRecord({ ...raw, state: { ...state, rep: 'gantt' } })?.state.rep).toBeNull()
  expect(asRecord({ ...raw, state: { ...state, rep: 'table' } })?.state.rep).toBe('table')
})
