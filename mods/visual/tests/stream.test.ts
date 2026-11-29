// [PL_VIS_P3] The streaming parse and the partial reading of the input (§02_06): every split of the
// probe descriptions and the OpenUI examples (§05_01, §05_02), the OpenUI streaming fixtures, the rule
// that keeps a complete statement, a JSON input cut at every character.

import { expect, test } from 'claude-code/testing'
import { inputPrefix } from '../hooks/notation/jsonprefix'
import { parse } from '../hooks/notation/parse'
import { NotationStream } from '../hooks/notation/stream'
import { validate } from '../hooks/notation/validate'
import { makeVocabulary, VOCAB_V1 } from '../hooks/notation/vocab'
import { CASES, LIBRARY_ROWS } from './fixtures/openui'
import { PROBE } from './fixtures/probe'

const FIXTURE_VOCAB = makeVocabulary('fixtures', LIBRARY_ROWS)

const EXAMPLES: { name: string; text: string; chunks: string[] | null; probe: boolean }[] = [
  ...Object.entries(PROBE).map(([name, text]) => ({ name: `probe ${name}`, text, chunks: null, probe: true })),
  ...CASES.map(c => ({ name: c.name, text: c.chunks ? c.chunks.join('') : c.input ?? '', chunks: c.chunks, probe: false })),
  // Ends inside a string and a call, blanks after: the end of the stream trims them as the batch does.
  { name: 'cut short', text: 'root = Card("t", [x])\nx = Text("open \t\n\n', chunks: null, probe: true },
]

for (const example of EXAMPLES) {
  test(`stream equals batch at every split: ${example.name} [SP_VIS_05_01] [SP_VIS_05_02]`, () => {
    const { text } = example
    const batch = parse(text)
    const batchJson = JSON.stringify(batch)
    const vocab = example.probe ? VOCAB_V1 : FIXTURE_VOCAB
    const failures: string[] = []
    // Two chunks split at every character boundary: the end of the stream is the batch result.
    for (let k = 0; k <= text.length; k++) {
      const stream = new NotationStream()
      stream.push(text.slice(0, k))
      stream.program()
      stream.push(text.slice(k))
      if (JSON.stringify(stream.end()) !== batchJson) failures.push(`end after a split at ${k}`)
    }
    // One character per chunk: after each, a result the validation reads. In a fence-free text a
    // complete statement is the batch one at its offset; with fences, where the cache is dropped, the
    // result is the one a single chunk of that prefix gives.
    const stream = new NotationStream()
    const fenced = text.includes('```')
    for (let k = 1; k <= text.length; k++) {
      stream.push(text.charAt(k - 1))
      const program = stream.program()
      validate(program, vocab)
      if (fenced) {
        const fresh = new NotationStream()
        fresh.push(text.slice(0, k))
        if (JSON.stringify(program) !== JSON.stringify(fresh.program())) failures.push(`program after ${k} single characters`)
        continue
      }
      for (const statement of program.statements) {
        if (!statement.complete) continue
        const twin = batch.statements.find(s => s.offset === statement.offset)
        if (JSON.stringify(twin) !== JSON.stringify(statement)) failures.push(`complete "${statement.name}" at ${k}`)
      }
    }
    if (JSON.stringify(stream.end()) !== batchJson) failures.push('end after single characters')
    expect(failures.slice(0, 5)).toEqual([])
  })
}

test('OpenUI streaming fixtures 005 and 006: the streamed tree is the batch tree [SP_VIS_05_01]', () => {
  for (const name of ['streaming/005-fence-arrives-late', 'streaming/006-truncated-string-escape']) {
    const fixture = CASES.find(c => c.name === name)!
    const stream = new NotationStream()
    for (const chunk of fixture.chunks!) {
      stream.push(chunk)
      stream.program()
    }
    const text = fixture.chunks!.join('')
    expect(validate(stream.program(), FIXTURE_VOCAB).tree).toEqual(validate(parse(text), FIXTURE_VOCAB).tree)
    expect(stream.end()).toEqual(parse(text))
  }
})

test('a tail that needs closing keeps the complete statement of its name [SP_VIS_02_06]', () => {
  const stream = new NotationStream()
  stream.push('root = Card("t", [x])\nx = Text("done")\nx = Text("par')
  expect(stream.program().statements.map(s => [s.name, s.complete, s.value])).toEqual([
    ['root', true, expect.anything()],
    ['x', true, { kind: 'call', component: 'Text', args: [{ kind: 'str', value: 'done' }] }],
  ])
  stream.push('t")')
  const program = stream.program()
  expect(program.statements.map(s => [s.name, s.complete])).toEqual([['root', true], ['x', true], ['x', false]])
  expect(program.statements[2]!.value).toEqual({ kind: 'call', component: 'Text', args: [{ kind: 'str', value: 'part' }] })
})

test('the input read from a JSON prefix cut at every character [SP_VIS_05_01]', () => {
  const title = 'Flow "A" \\ B'
  const source = 'root = Card("t\\n", [x])\nx = Text("tab\tquote\\" é 😀 \u0001")'
  // A nested object with the same keys is not the input's; `é` and `😀` come as \u escapes.
  const json = JSON.stringify({ vocab: '1', meta: { source: 'no', title: ['no'] }, source, title })
    .replace('é', '\\u00e9')
    .replace('😀', '\\ud83d\\ude00')
  expect(JSON.parse(json)).toEqual({ vocab: '1', meta: { source: 'no', title: ['no'] }, source, title })
  const failures: string[] = []
  let previous = inputPrefix('')
  for (let k = 0; k <= json.length; k++) {
    const read = inputPrefix(json.slice(0, k))
    if (!source.startsWith(read.source) || !title.startsWith(read.title)) failures.push(`false characters at ${k}`)
    if (!read.source.startsWith(previous.source) || !read.title.startsWith(previous.title)) failures.push(`shrank at ${k}`)
    if (/[\ud800-\udbff]$/.test(read.source)) failures.push(`half of a surrogate pair at ${k}`)
    previous = read
  }
  expect(failures.slice(0, 5)).toEqual([])
  expect(inputPrefix(json)).toEqual({ title, target: '', source })
  expect(inputPrefix('{"title": 7, "source": "a", "title": "late", "source": "b"}')).toEqual({ title: '', target: '', source: 'a' })
  // [SP_VIS_02_06] `target` reads only once its string closed.
  expect(inputPrefix('{"title": "t", "target": "pa').target).toBe('')
  expect(inputPrefix('{"title": "t", "target": "pane", "sou').target).toBe('pane')
})
