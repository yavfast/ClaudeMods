// [PL_VIS_P6] The tools over a fake host (§02_01, §02_02, §02_09, §01_03, §01_04): the result text, the
// record and the gallery, refusals, the session folder's broken files, export by reference byte for byte,
// the converters' cache, missing programs, failures and budget, the handler's own time.

import { expect, test } from 'claude-code/testing'
import { GALLERY_MAX, MAX_REPORTED, MAX_SOURCE_CHARS } from '../hooks/constants'
import { CACHE_MISS_REASON, Programs, sha256Hex, Slots } from '../hooks/converters'
import { exportPicture, type ExportContext } from '../hooks/export'
import { withShown } from '../hooks/model'
import { loadCard } from '../hooks/places/cards'
import { show } from '../hooks/show'
import { Chains, galleryPlace, readOrMissing } from '../hooks/store'
import { SHOW_NAME, type StreamEntry, Streams, writtenInput } from '../hooks/streams'
import { SHOW_TOOL } from '../hooks/tools'
import { contextOf, DIR, FakeHost, gallery, HOME, ROOT, settle, SMALL_SVG } from './fakehost'
import { PROBE, PROBE_RUNS } from './fixtures/probe'

test('show answers by the format of §02_01, saves a record without a drawing and adds it to the gallery; target pane, a pane not placed, a bad target [SP_VIS_02_01] [SP_VIS_05_01] [SP_VIS_05_02]', async () => {
  const host = new FakeHost()
  const ctx = contextOf(host)
  const id = 'toolu_01ABCDEFGHIJ'
  const out = await show({ id, input: { title: 'A\nsmall  card ', source: 'root = Card("T", [Text("a"), Metric("m", 1)])', alt: 'three parts' } }, ctx)
  expect(out.text).toBe('visual: shown vis:01ABCDEF «A small  card» — 3 components')
  const saved = JSON.parse(host.files.get(`${DIR}/vis/${id}.json`)!) as Record<string, unknown>
  expect(Object.keys(saved).sort()).toEqual(['alt', 'createdAt', 'errors', 'id', 'source', 'stage', 'state', 'target', 'title', 'updatedAt', 'vocab', 'warnings'])
  expect(JSON.stringify(saved).includes('<svg')).toBe(false)
  expect([saved.stage, saved.alt, saved.vocab]).toEqual(['shown', 'three parts', '1'])
  expect(gallery(host)).toEqual([id])

  // Over MAX_REPORTED errors: the first ones and `… and <n> more`; a tool's warning has no statement or component.
  const names = Array.from({ length: MAX_REPORTED + 5 }, (_, i) => `a${i}`)
  const source = [`root = Column([t, ${names.join(', ')}])`, 't = Text("ok")', ...names.map(n => `${n} = Foo("x")`)].join('\n')
  const many = await show({ id: 'toolu_02MANY', input: { title: 'x'.repeat(130), source } }, ctx)
  const lines = many.text.split('\n')
  expect(lines[0]).toBe(`visual: shown vis:02MANY «${'x'.repeat(119)}…» — 2 components; alt generated`)
  expect(lines[1]).toBe(`errors (${MAX_REPORTED + 5}):`)
  expect(lines[2]!.startsWith('- unknown-component a0.Foo: ')).toBe(true)
  expect(lines[MAX_REPORTED + 2]).toBe('- … and 5 more')
  expect(lines.slice(MAX_REPORTED + 3)).toEqual(['warnings (1):', '- limit-exceeded /title: title has 130 characters; cut to 120'])
  expect((JSON.parse(host.files.get(`${DIR}/vis/toolu_02MANY.json`)!) as { errors: unknown[] }).errors.length).toBe(MAX_REPORTED + 5)
  expect(gallery(host)).toEqual([id, 'toolu_02MANY'])

  // [SP_VIS_02_01] The schema order: the title and the place come before the description (§02_06).
  expect(Object.keys(SHOW_TOOL.inputSchema.properties as Record<string, unknown>)).toEqual(['title', 'target', 'source', 'alt'])
  // [SP_VIS_02_01] `target: pane` selects the record in the gallery and opens the pane; a pane the host did
  // not place shows it in the chat; another target is `chat` with `bad-target`.
  const pane = await show({ id: 'toolu_03PANE', input: { title: 'P', target: 'pane', source: 'root = Text("p")' }, openPane: async () => ({ placed: true }) }, ctx)
  expect([pane.text, pane.record?.target]).toEqual(['visual: shown vis:03PANE «P» — 1 component; alt generated; on the pane', 'pane'])
  expect(JSON.parse(host.files.get(`${DIR}/gallery.json`)!)).toEqual({ order: [id, 'toolu_02MANY', 'toolu_03PANE'], selected: 'toolu_03PANE' })
  const narrow = await show({
    id: 'toolu_04NARROW', input: { title: 'N', target: 'pane', source: 'root = Text("n")' },
    openPane: async () => ({ placed: false, reason: 'unasked below 144 columns' }),
  }, ctx)
  expect(narrow.text).toBe('visual: shown vis:04NARROW «N» — 1 component; alt generated; pane not placed: unasked below 144 columns; shown in the chat')
  expect([narrow.record?.target, (JSON.parse(host.files.get(`${DIR}/vis/toolu_04NARROW.json`)!) as { target: string }).target]).toEqual(['chat', 'chat'])
  const odd = await show({ id: 'toolu_05ODD', input: { title: 'O', target: 'side', source: 'root = Text("o")' } }, ctx)
  expect(odd.text.split('\n')).toEqual(['visual: shown vis:05ODD «O» — 1 component; alt generated', 'warnings (1):', '- bad-target /target: target is neither chat nor pane; shown in the chat'])
  expect(odd.record?.target).toBe('chat')
})

test('a reference of named-values left in the text gives a warning; an input a mod above changed gives none, its literal marks included [SP_VIS_02_01]', async () => {
  const ctx = contextOf(new FakeHost())
  const mark = '\u203B'
  const codes = async (id: string, input: Record<string, unknown>, written?: Record<string, unknown> | null) =>
    (await show({ id, input, written }, ctx)).record!.warnings.map(w => `${w.code} ${w.path}`)
  const left = { title: 'T', source: `root = Text("a ${mark}SESSION::pic b")` }
  const out = await show({ id: 'toolu_0REF', input: left, written: { ...left } }, ctx)
  expect(out.text.split('\n').slice(1)).toEqual(['warnings (1):',
    `- reference-left /source: ${mark}SESSION::pic is drawn as written: no mod put a value in its place — a named value gets here only when named-values stands before visual in enabledPlugins; a literal mark needs nothing`])
  // The description is nothing but a reference: refused by the parse, and the warning says why.
  const only = await show({ id: 'toolu_6REF', input: { title: 'T', source: `${mark}pic` }, written: { title: 'T', source: `${mark}pic` } }, ctx)
  expect([only.record!.stage, only.record!.warnings.map(w => w.code).includes('reference-left')]).toEqual(['failed', true])
  // The input the model wrote is unknown (a subagent's call): the mark alone decides.
  expect(await codes('toolu_1REF', left)).toEqual(['reference-left /source'])
  expect(await codes('toolu_2REF', { title: `${mark}name`, source: 'root = Text("a")' })).toEqual(['reference-left /title'])
  // The doubled mark a mod above turned into a literal one; a mark with no name after it.
  expect(await codes('toolu_3REF', left, { title: 'T', source: `root = Text("a ${mark}${mark}SESSION::pic b")` })).toEqual([])
  expect(await codes('toolu_4REF', { title: 'T', source: `root = Text("${mark} 5")` })).toEqual([])

  // The input as written comes from the call's stream.
  const streams = new Streams()
  const open = new Map<number, StreamEntry>()
  streams.chunk(open, { kind: 'tool', index: 0, id: 'toolu_5REF', name: SHOW_NAME }, 0)
  streams.chunk(open, { kind: 'input', index: 0, json: '{"title":"T","sour' }, 1)
  expect(writtenInput(streams.get('toolu_5REF'))).toBe(null)
  streams.chunk(open, { kind: 'input', index: 0, json: 'ce":"x"}' }, 2)
  expect(writtenInput(streams.get('toolu_5REF'))).toEqual({ title: 'T', source: 'x' })
})

test('a refusal leaves no record; a fatal description is a failed record outside the gallery; MAX_SOURCE_CHARS is the last size shown [SP_VIS_02_01] [SP_VIS_05_04]', async () => {
  const host = new FakeHost()
  const ctx = contextOf(host)
  const refused = [
    [{ title: ' \n ', source: 'root = Text("a")' }, 'visual: nothing drawn — title-missing: title is missing or empty'],
    [{ title: 'T', source: '' }, 'visual: nothing drawn — bad-args: source is missing or empty'],
    [{ title: 'T', source: 7 }, 'visual: nothing drawn — bad-args: source is missing or empty'],
    [{ title: 'T', source: 'x'.repeat(MAX_SOURCE_CHARS + 1) },
      `visual: nothing drawn — source-too-large: source has ${MAX_SOURCE_CHARS + 1} characters, over the limit of ${MAX_SOURCE_CHARS} — split the picture into several visualizations`],
  ] as const
  for (const [input, text] of refused) {
    const out = await show({ id: 'toolu_0REFUSED', input }, ctx)
    expect([out.text, out.record]).toEqual([text, null])
  }
  expect(await host.list(`${DIR}/vis`)).toEqual([])

  const fatal = await show({ id: 'toolu_0FATAL', input: { title: 'T', source: 'hello' } }, ctx)
  expect(/^visual: nothing drawn — (parse-failed|no-root): /.test(fatal.text)).toBe(true)
  expect(fatal.record?.stage).toBe('failed')
  expect(host.files.has(`${DIR}/vis/toolu_0FATAL.json`)).toBe(true)
  expect(gallery(host)).toEqual([])

  const head = 'root = Text("'
  const exact = `${head}${'a'.repeat(MAX_SOURCE_CHARS - head.length - 2)}")`
  expect(exact.length).toBe(MAX_SOURCE_CHARS)
  const shown = await show({ id: 'toolu_0EXACT', input: { title: 'T', source: exact } }, ctx)
  expect(shown.record?.stage).toBe('shown')
  expect(gallery(host)).toEqual(['toolu_0EXACT'])

  // An abandoned call writes neither its record nor the gallery (rule CONC-02).
  await show({ id: 'toolu_0ABANDONED', input: { title: 'T', source: 'root = Text("a")' } }, contextOf(host, true))
  expect([host.files.has(`${DIR}/vis/toolu_0ABANDONED.json`), gallery(host)]).toEqual([false, ['toolu_0EXACT']])
})

test('parallel show calls lose no gallery entry: the gallery is one read-modify-write chain [SP_VIS_01_03] [SP_VIS_05_04]', async () => {
  const host = new FakeHost()
  const ctx = contextOf(host)
  const ids = ['toolu_0P1', 'toolu_0P2', 'toolu_0P3']
  await Promise.all(ids.map(id => show({ id, input: { title: 'T', source: 'root = Text("a")' } }, ctx)))
  expect(gallery(host)).toEqual(ids)
})

test('a broken file of the session folder goes to .bad and a new one is written; the gallery evicts its oldest [SP_VIS_01_04] [SP_VIS_01_03] [SP_VIS_05_04]', async () => {
  const host = new FakeHost()
  host.files.set(`${DIR}/gallery.json`, '{broken')
  await show({ id: 'toolu_0ONE', input: { title: 'T', source: 'root = Text("a")' } }, contextOf(host))
  expect(host.files.get(`${DIR}/gallery.json.bad`)).toBe('{broken')
  expect(gallery(host)).toEqual(['toolu_0ONE'])
  expect([...host.files.keys()].some(p => p.endsWith('.tmp'))).toBe(false)

  const full = Array.from({ length: GALLERY_MAX }, (_, i) => `id${i}`)
  expect(withShown({ order: full, selected: 'id0' }, 'new')).toEqual({ order: [...full.slice(1), 'new'], selected: null })
  expect(withShown({ order: ['a', 'b'], selected: 'a' }, 'a')).toEqual({ order: ['a', 'b'], selected: 'a' })
})

test('export by ref writes the card\'s drawing byte for byte; outside the root, not svg and unknown refs are refused [SP_VIS_02_02] [SP_VIS_05_01]', async () => {
  const host = new FakeHost()
  const ctx = contextOf(host)
  const id = 'toolu_01CHARTxyz'
  const card = await show({ id, input: { title: 'Chart', source: PROBE.chart! } }, ctx)
  const svg = card.drawing!.svg
  const bytes = new TextEncoder().encode(svg).length
  for (const ref of ['vis:01CHARTx', '01CHARTx', id]) {
    host.files.delete(`${ROOT}/docs/pic.svg`)
    const out = await exportPicture({ id: 'toolu_0EXP', input: { path: 'docs/./pic.svg', ref } }, ctx)
    expect(out.text).toBe(`visual: exported docs/pic.svg (${bytes} bytes)`)
    expect(host.files.get(`${ROOT}/docs/pic.svg`)).toBe(svg)
  }
  const byText = await exportPicture({ id: 'toolu_0EXP', input: { path: `${ROOT}/a/../b.SVG`, source: PROBE.chart! } }, ctx)
  expect([byText.text, host.files.get(`${ROOT}/b.SVG`)]).toEqual([`visual: exported b.SVG (${bytes} bytes)`, svg])

  const refused = [
    [{ path: '../x.svg', source: 'root = Text("a")' }, 'visual: nothing exported — path-outside-project: ../x.svg is outside the project root'],
    [{ path: 'x.png', ref: id }, 'visual: nothing exported — path-not-svg: x.png does not end with .svg'],
    [{ path: 'x.svg', ref: id, source: 'root = Text("a")' }, 'visual: nothing exported — bad-args: pass exactly one of ref and source'],
    [{ path: 'x.svg', ref: 'vis:zzzzzzzz' }, 'visual: nothing exported — ref-unknown: no shown visualization vis:zzzzzzzz in this session — latest: vis:01CHARTx'],
  ] as const
  for (const [input, text] of refused) {
    const out = await exportPicture({ id: 'toolu_0EXP', input }, ctx)
    expect([out.text, out.written]).toEqual([text, null])
  }
  await show({ id: 'toolu_0FAILED1', input: { title: 'T', source: 'hello' } }, ctx)
  const failed = await exportPicture({ id: 'toolu_0EXP', input: { path: 'x.svg', ref: 'toolu_0FAILED1' } }, ctx)
  expect(failed.text.startsWith('visual: nothing exported — ref-unknown: vis:0FAILED1 was not shown (stage failed)')).toBe(true)
  // Export makes no record and leaves the gallery as it was.
  expect([(await host.list(`${DIR}/vis`)).length, gallery(host)]).toEqual([2, [id]])
  expect([...host.files.keys()].some(p => p.startsWith('/x') || p === `${ROOT}/x.svg`)).toBe(false)
})

test('converters: the output is cached and reused, a card\'s restore takes the cache alone, a missing program and a failure leave the source as code, a slow one stops at the budget [SP_VIS_02_09] [SP_VIS_02_18]', async () => {
  const host = new FakeHost()
  const ctx = contextOf(host)
  host.installed.add('dot').add('d2')
  host.behaviour.dot = { output: SMALL_SVG }
  const dot = 'root = Diagram("dot", "digraph { a -> b }")'
  const first = await show({ id: 'toolu_0DOT1', input: { title: 'T', source: dot } }, ctx)
  expect(first.text).toBe('visual: shown vis:0DOT1 «T» — 1 component; alt generated')
  expect(first.drawing!.svg.includes('data:image/svg+xml;base64,')).toBe(true)
  expect(host.files.get(`${DIR}/conv/${await sha256Hex('dot\ndigraph { a -> b }')}.svg`)).toBe(SMALL_SVG)
  expect([...host.files.keys()].filter(p => p.startsWith(`${DIR}/tmp/`))).toEqual([])
  const again = await show({ id: 'toolu_0DOT2', input: { title: 'T', source: dot } }, ctx)
  expect([again.drawing!.svg, host.count('dot')]).toEqual([first.drawing!.svg, 1])

  const missing = await show({ id: 'toolu_0MMD', input: { title: 'T', source: 'root = Diagram("mermaid", "graph TD; a-->b")' } }, ctx)
  expect(missing.text.split('\n').slice(1)).toEqual(['warnings (1):', '- converter-missing root.Diagram: mmdc is not installed; the source is shown as code'])
  expect(missing.drawing!.svg.includes('mermaid needs mmdc: not installed')).toBe(true)

  host.behaviour.dot = { exitCode: 1, stderr: 'Error: syntax error in line 1\nnear "{"' }
  const failed = await show({ id: 'toolu_0BAD', input: { title: 'T', source: 'root = Diagram("dot", "digraph {")' } }, ctx)
  expect(failed.text.split('\n').slice(1)).toEqual(['errors (1):', '- converter-failed root.Diagram: dot failed: Error: syntax error in line 1'])
  expect(failed.record?.stage).toBe('shown')

  // A card's restore takes the cache alone: the cached copy is drawn, a missing one stays code; no program runs.
  const runs = host.count('dot')
  const restored = await loadCard(ctx, 'toolu_0DOT1', {}, false)
  const uncached = await loadCard(ctx, 'toolu_0BAD', {}, false)
  expect([restored.picture?.drawing.svg === first.drawing!.svg, uncached.picture?.drawing.svg.includes(`dot needs dot: ${CACHE_MISS_REASON}`), host.count('dot')])
    .toEqual([true, true, runs])

  host.behaviour.d2 = { output: SMALL_SVG, takesMs: 7_000 }
  const startedAt = host.clock
  const slow = await show({ id: 'toolu_0SLOW', input: { title: 'T', source: 'root = Diagram("d2", "a -> b")' } }, ctx)
  expect(slow.text.split('\n').slice(1)).toEqual(['warnings (1):', '- converter-timeout root.Diagram: d2 did not finish within 6000 ms; the source is shown as code'])
  expect(host.clock - startedAt).toBe(6_000)
  expect([...host.files.keys()].filter(p => p.startsWith(`${DIR}/tmp/`))).toEqual([])

  // The budget counts from the start of the call: 4 s spent on the folder leave 2 s, so a 3 s program times out.
  const late = new FakeHost()
  late.installed.add('d2')
  late.folderMs = 4_000
  late.behaviour.d2 = { output: SMALL_SVG, takesMs: 3_000 }
  const lateOut = await show({ id: 'toolu_0LATE', input: { title: 'T', source: 'root = Diagram("d2", "x -> y")' } }, contextOf(late))
  expect([late.limits, lateOut.text.split('\n')[2]]).toEqual([[2_000], '- converter-timeout root.Diagram: d2 did not finish within 6000 ms; the source is shown as code'])

  // An input file that cannot be written is the converter's failure, not the call's.
  host.refuseWrites = `${DIR}/tmp/`
  const unwritable = await show({ id: 'toolu_0NOWRITE', input: { title: 'T', source: 'root = Diagram("dot", "digraph { c -> d }")' } }, ctx)
  expect(unwritable.record?.stage).toBe('shown')
  expect(unwritable.text.split('\n')[2]!.startsWith('- converter-failed root.Diagram: dot cannot run: EACCES: permission denied')).toBe(true)
})

test('the handler of show takes under a second on the largest probe description, with no converter [SP_VIS_02_01]', async () => {
  const largest = [...Object.values(PROBE), ...Object.values(PROBE_RUNS)].reduce((a, b) => (b.length > a.length ? b : a))
  const host = new FakeHost()
  const t0 = performance.now()
  const out = await show({ id: 'toolu_0LARGEST', input: { title: 'T', source: largest } }, contextOf(host))
  const ms = performance.now() - t0
  expect(out.record?.stage).toBe('shown')
  expect(ms < 1_000).toBe(true)
})

test('phase 10: an unreadable gallery is not written over; export of controls only is refused; a cut converter output is not cached; at most CONVERTER_PARALLEL programs run; additions keep the order of the places [SP_VIS_01_04] [SP_VIS_02_01] [SP_VIS_02_02] [SP_VIS_02_09] [SP_VIS_05_04]', async () => {
  // [SP_VIS_01_04] A gallery there but unreadable (not ENOENT): the record is saved, the gallery stays, `write-failed`.
  const host = new FakeHost()
  const ctx = contextOf(host)
  await show({ id: 'toolu_0G1', input: { title: 'A', source: 'root = Text("a")' } }, ctx)
  const before = host.files.get(`${DIR}/gallery.json`)
  host.unreadable.add(`${DIR}/gallery.json`)
  const out = await show({ id: 'toolu_0G2', input: { title: 'B', source: 'root = Text("b")' } }, ctx)
  expect([out.record?.stage, host.files.has(`${DIR}/vis/toolu_0G2.json`), host.files.get(`${DIR}/gallery.json`), host.files.has(`${DIR}/gallery.json.bad`)])
    .toEqual(['shown', true, before, false])
  expect(out.text.split('\n').slice(1)).toEqual(['warnings (1):', `- write-failed: the visualization was not added to the gallery: EACCES: permission denied, open '${DIR}/gallery.json'`])

  // [SP_VIS_02_02] A description of controls only: refused, no file.
  const empty = await exportPicture({ id: 'toolu_0EMPTY', input: { path: 'docs/form.svg', source: 'root = Form("F", [Field("a", "A")])' } }, ctx)
  expect([empty.text, empty.written, host.files.has(`${ROOT}/docs/form.svg`)])
    .toEqual(['visual: nothing exported — empty-picture: the description draws no picture, only controls — show it with show: the description has only controls', null, false])

  // [SP_VIS_02_09] A cut standard output (the host caps it) is the converter's failure and is not cached.
  host.installed.add('plantuml')
  host.behaviour.plantuml = { stdout: SMALL_SVG.slice(0, -'</svg>'.length) }
  const cut = await show({ id: 'toolu_0CUT', input: { title: 'T', source: 'root = Diagram("plantuml", "a -> b")' } }, ctx)
  expect(cut.text.split('\n')[2]).toBe('- converter-failed root.Diagram: plantuml failed: its output is cut')
  expect(host.files.has(`${DIR}/conv/${await sha256Hex('plantuml\na -> b')}.svg`)).toBe(false)

  // [SP_VIS_02_09] Slots: the third run waits until one of two ends, in the order it asked.
  const slots = new Slots(2)
  const one = await slots.take()
  await slots.take()
  let third = false
  const waiting = slots.take().then(release => {
    third = true
    return release
  })
  await settle()
  expect(third).toBe(false)
  one()
  one()
  await waiting
  expect(third).toBe(true)

  // [SP_VIS_02_01] The places of the gallery's order: a later call that is ready first waits for the earlier one.
  const chains = new Chains()
  const order: string[] = []
  const first = galleryPlace(chains)
  const second = galleryPlace(chains)
  const given = galleryPlace(chains)
  const after = galleryPlace(chains)
  const late = second.add(async () => { order.push('second') })
  const last = after.add(async () => { order.push('after') })
  await settle()
  expect(order).toEqual([])
  await first.add(async () => { order.push('first') })
  given.release()
  await Promise.all([late, last])
  expect(order).toEqual(['first', 'second', 'after'])
})

test('a read is null only for a missing file: ENOENT by code or by message, else a path that is not there; a file there that cannot be read rejects [SP_VIS_01_04]', async () => {
  const fail = (e: unknown) => () => Promise.reject(e)
  const enoentCode = Object.assign(new Error('no such file'), { code: 'ENOENT' })
  expect(await readOrMissing(fail(enoentCode), async () => true)).toBeNull()
  expect(await readOrMissing(fail(new Error("ENOENT: no such file or directory, open '/x'")), async () => true)).toBeNull()
  // A wording the mod does not know: the path decides.
  expect(await readOrMissing(fail(new Error('File not found')), async () => false)).toBeNull()
  await expect(readOrMissing(fail(new Error('EACCES: permission denied')), async () => true)).rejects.toThrow('EACCES')
  expect(await readOrMissing(async () => 'text', async () => true)).toBe('text')
})
