// [PL_VIS_P7] The streams of `show` (§02_06) and the streaming mode of Validate (§02_05): which chunks
// open and feed a stream and when the cards redraw, the picture growing while a description is written
// and ending as the batch picture, the streams a turn leaves without a call (§04_01).
// Keep-Test: the streaming mode and the stream bookkeeping are the logic behind every card drawn while the
// agent writes; a live run shows only the end state, so a regression here would pass unseen.

import { expect, test } from 'claude-code/testing'
import { MAX_SOURCE_CHARS, REDRAW_MIN_MS } from '../hooks/constants'
import { draw } from '../hooks/draw/draw'
import { asRecord } from '../hooks/model'
import { parse } from '../hooks/notation/parse'
import { NotationStream } from '../hooks/notation/stream'
import { validate } from '../hooks/notation/validate'
import { VOCAB_V1 } from '../hooks/notation/vocab'
import { cardState, endTurn } from '../hooks/places/cards'
import { PlacesMemory } from '../hooks/places/port'
import { interruptedRecord, readStream, SHOW_NAME, type StreamEntry, Streams } from '../hooks/streams'
import { DIR, FakePlaces, shown } from './fakehost'

/** The streamed program of a text as the card reads it (no end of stream). */
function streamed(text: string) {
  const s = new NotationStream()
  s.push(text)
  return validate(s.program(), VOCAB_V1, { streaming: true })
}

test('the streaming mode of Validate: an unfinished enum value keeps its argument; a diagram still being written and its parts are left out without an error; no unresolved warnings [SP_VIS_02_05]', () => {
  const tone = streamed('root = Card("t", [Text("hello", "mut')
  const text = (tone.tree!.args.children as { args: Record<string, unknown> }[])[0]!
  expect(text.args.tone).toBe('mut')
  expect(tone.problems.map(p => p.code)).toEqual([])
  // The batch reads the same tail as a mismatch.
  expect(validate(parse('root = Card("t", [Text("hello", "mut")])'), VOCAB_V1).problems.map(p => p.code)).toEqual(['type-mismatch'])

  const flowTail = streamed('root = Card("t", [f, Text("x")])\nf = Flow(["a", "b"], [["a", "b"]])')
  expect((flowTail.tree!.args.children as unknown[]).length).toBe(1)
  expect(flowTail.problems).toEqual([])
  const flowDone = streamed('root = Card("t", [f, Text("x")])\nf = Flow(["a", "b"], [["a", "b"]])\n')
  expect((flowDone.tree!.args.children as { component: string }[]).map(c => c.component)).toEqual(['Flow', 'Text'])

  // A part of the diagram still being written is unresolved inside it: the required edges drop the Flow.
  const parts = 'root = Card("t", [f])\nf = Flow(n, e)\nn = ["a", "b"]\ne = [["a", "b"]'
  expect((streamed(parts).tree!.args.children as unknown[]).length).toBe(0)
  expect((streamed(`${parts}]\n`).tree!.args.children as { component: string }[])[0]!.component).toBe('Flow')

  expect(streamed('root = Card("t", [y])\n').problems.map(p => p.code)).toEqual([])
  expect(validate(parse('root = Card("t", [y])\n'), VOCAB_V1).problems.map(p => p.code)).toEqual(['unresolved-reference'])
})

/** A JSON input split into chunks of `size` characters. */
function chunks(json: string, size: number): string[] {
  const out: string[] = []
  for (let i = 0; i < json.length; i += size) out.push(json.slice(i, i + size))
  return out
}

test('a show call opens a stream; input redraws at most every REDRAW_MIN_MS, a stop always; other tools are not read; past MAX_SOURCE_CHARS a stream keeps its last picture [SP_VIS_02_06]', () => {
  const streams = new Streams()
  const open = new Map<number, StreamEntry>()
  let now = 1_000
  expect(streams.chunk(open, { kind: 'tool', index: 0, id: 'toolu_other', name: 'Read' }, now)).toBe(false)
  expect(streams.get('toolu_other')).toBeUndefined()
  expect(streams.chunk(open, { kind: 'tool', index: 1, id: 'toolu_s1', name: SHOW_NAME }, now)).toBe(true)
  expect(streams.chunk(open, { kind: 'input', index: 1, json: '{"title": "T", ' }, now + 10)).toBe(false)
  now += REDRAW_MIN_MS
  expect(streams.chunk(open, { kind: 'input', index: 1, json: '"source": "root = Card(\\"a\\", [Text(\\"b\\")])\\n' }, now)).toBe(true)
  expect(streams.chunk(open, { kind: 'input', index: 0, json: '{"file_path":' }, now + 1)).toBe(false)
  expect(streams.chunk(open, { kind: 'stop' }, now + 2)).toBe(true)
  expect(streams.chunk(open, { kind: 'stop' }, now + 3)).toBe(false)

  const entry = streams.get('toolu_s1')!
  readStream(entry)
  expect([entry.title, entry.picture !== null]).toEqual(['T', true])
  const picture = entry.picture
  entry.json += 'x'.repeat(MAX_SOURCE_CHARS)
  readStream(entry)
  expect([entry.tooLarge, entry.picture]).toEqual([true, picture])
})

test('a 15-node scheme grows on the card while it is written and ends as the batch picture, with no errors and only its over-budget [SP_VIS_05_03]', () => {
  const steps = Array.from({ length: 15 }, (_, i) => `"step ${i}"`)
  const source = [
    'root = Card("Pipeline", [intro, flow, outro])',
    'intro = Text("Fifteen steps of the build")',
    `flow = Flow(nodes, edges, "down")`,
    `nodes = [${steps.join(', ')}]`,
    `edges = [${steps.slice(1).map((s, i) => `[${steps[i]}, ${s}]`).join(', ')}]`,
    'outro = Text("done", "muted")',
    '',
  ].join('\n')
  const json = JSON.stringify({ title: 'Pipeline', source })
  const streams = new Streams()
  const open = new Map<number, StreamEntry>()
  streams.chunk(open, { kind: 'tool', index: 0, id: 'toolu_p15', name: SHOW_NAME }, 0)
  const pictures: string[] = []
  for (const part of chunks(json, 37)) {
    streams.chunk(open, { kind: 'input', index: 0, json: part }, 0)
    const entry = streams.get('toolu_p15')!
    readStream(entry)
    const svg = entry.picture?.drawing.svg
    if (svg !== undefined && svg !== pictures[pictures.length - 1]) pictures.push(svg)
  }
  const batch = validate(parse(source), VOCAB_V1)
  expect(batch.problems.map(p => p.code)).toEqual(['over-budget'])
  expect(pictures.length).toBeGreaterThan(3)
  expect(pictures[pictures.length - 1]).toBe(draw(batch.tree!).svg)
})

test('two show calls of one response are two streams; the turn end leaves the one no call took as an interrupted record with its view, none for a stream with no source [SP_VIS_05_04] [SP_VIS_04_01]', () => {
  const streams = new Streams()
  const open = new Map<number, StreamEntry>()
  streams.chunk(open, { kind: 'tool', index: 1, id: 'toolu_a', name: SHOW_NAME }, 5)
  streams.chunk(open, { kind: 'input', index: 1, json: '{"title":"A","source":"root = Text(\\"a\\")\\n"}' }, 6)
  streams.chunk(open, { kind: 'tool', index: 2, id: 'toolu_b', name: SHOW_NAME }, 7)
  streams.chunk(open, { kind: 'input', index: 2, json: '{"title":"B","source":"root = Card(\\"b\\", [Text(\\"on' }, 8)
  streams.chunk(open, { kind: 'tool', index: 3, id: 'toolu_c', name: SHOW_NAME }, 8)
  streams.chunk(open, { kind: 'stop' }, 9)
  expect([streams.get('toolu_a')!.json.length > 0, streams.get('toolu_b')!.json.length > 0]).toEqual([true, true])
  streams.get('toolu_a')!.called = true
  streams.get('toolu_b')!.view = 'source'
  const left = streams.endTurn()
  expect(left.map(entry => entry.id)).toEqual(['toolu_b', 'toolu_c'])
  expect(streams.get('toolu_a')).toBeUndefined()
  expect(interruptedRecord(left[1]!, 20)).toBeNull()
  const rec = interruptedRecord(left[0]!, 20)!
  expect(asRecord(JSON.parse(JSON.stringify(rec)))).toEqual(rec)
  expect([rec.stage, rec.title, rec.source, rec.state.view, rec.createdAt]).toEqual(['interrupted', 'B', 'root = Card("b", [Text("on', 'source', 7])
  expect(left[0]!.picture).not.toBeNull()
})

test('a call refused above show is a refused card with the error, in its turn, after it and with no stream; no interrupted record; an error over a drawn call keeps its card [SP_VIS_02_18] [SP_VIS_04_01]', async () => {
  const io = new FakePlaces()
  const input = { title: 'T', source: 'root = Text("total x")' }
  const props = (id: string) => ({ tool_use_id: id, input, output: 'Error: named-values: refused before running: x\nmore', isRunning: false, isInterrupted: false, isErrored: true })
  const refused = ['refused', ['Nothing drawn: named-values: refused before running: x'], null]
  const seen = async (mem: PlacesMemory, id: string) => {
    const s = await cardState(io, mem, props(id))
    return [s.stage, s.status, s.picture]
  }
  const written = (id: string, json: string) => {
    const mem = new PlacesMemory()
    const open = new Map<number, StreamEntry>()
    mem.streams.chunk(open, { kind: 'tool', index: 0, id, name: SHOW_NAME }, 0)
    mem.streams.chunk(open, { kind: 'input', index: 0, json }, 1)
    return mem
  }
  const during = written('toolu_0ABOVE', JSON.stringify(input))
  expect(await seen(during, 'toolu_0ABOVE')).toEqual(refused)
  await endTurn(io, during)
  expect(await seen(during, 'toolu_0ABOVE')).toEqual(refused)

  // The turn ends before the row is drawn: no file; an input cut in the middle still leaves its record.
  const after = written('toolu_1ABOVE', JSON.stringify(input))
  await endTurn(io, after)
  expect(io.host.files.has(`${DIR}/vis/toolu_1ABOVE.json`)).toBe(false)
  expect(await seen(after, 'toolu_1ABOVE')).toEqual(refused)
  await endTurn(io, written('toolu_2CUT', JSON.stringify(input).slice(0, -4)))
  expect(io.host.files.has(`${DIR}/vis/toolu_2CUT.json`)).toBe(true)
  expect(await seen(new PlacesMemory(), 'toolu_3ABOVE')).toEqual(refused)

  // The error comes while the queued row (no output yet) still reads the record's file.
  const both = new PlacesMemory()
  const queued = cardState(io, both, { ...props('toolu_5RACE'), output: undefined, isErrored: false })
  const errored = seen(both, 'toolu_5RACE')
  expect((await queued).stage).toBe('writing')
  expect(await errored).toEqual(refused)
  expect(await seen(both, 'toolu_5RACE')).toEqual(refused)

  // A hook above withheld the result of a call that drew: the record's file stands.
  await shown(io, new PlacesMemory(), 'toolu_4DRAWN', 'D', 'root = Text("d")')
  expect((await cardState(io, new PlacesMemory(), props('toolu_4DRAWN'))).stage).toBe('shown')
})
