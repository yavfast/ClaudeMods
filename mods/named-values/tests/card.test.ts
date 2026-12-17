import { expect, test } from 'claude-code/testing'
import { cardState, outputText, valuesCard } from '../hooks/card'
import type { Pair } from '../hooks/mask'
import { refText } from '../hooks/refs'
import { CARD_LINES_MAX, CARD_VALUE_MAX, cardHidden, cardMore, MARK, READ_MAX, valuesError, written } from '../hooks/texts'

// [SP_NVAL_02_11] the card of a `values` call: the lines from its input, its answer and its state

const SP = refText('SESSION', 'sp')
const SECRET = 'tok-7f3a9c2e51b84d06aa19c3e7f2d5b801'

test('[SP_NVAL_05_01] ValuesCard: запис видимого', async () => {
  const input = { op: 'write', name: 'sp', value: 'a\nb\nc', note: 'scratch folder' }
  expect(valuesCard(input, written(SP, false, 5), 'done', false, [])).toEqual([`write ${SP}`, 'note: scratch folder', 'a', 'b', 'c'])
  // flags of the input in their order, the space the input names
  const flagged = { op: 'write', name: 'x', space: 'PROJECT', value: 'v', readonly: true, overwrite: true }
  expect(valuesCard(flagged, written(refText('PROJECT', 'x'), false, 1), 'done', false, [])[0]).toBe(`write ${refText('PROJECT', 'x')}  readonly, overwrite`)
})

test('[SP_NVAL_05_01] ValuesCard: обрізання', async () => {
  const card = (value: string, expanded: boolean): string[] =>
    valuesCard({ op: 'write', name: 'sp', value }, written(SP, false, value.length), 'done', expanded, []).slice(1)
  const short = Array.from({ length: 30 }, (_, i) => `line ${i}`).join('\n')
  const lines = card(short, false)
  expect(lines).toHaveLength(CARD_LINES_MAX + 1)
  expect(lines[CARD_LINES_MAX - 1]).toBe(`line ${CARD_LINES_MAX - 1}`)
  expect(lines[CARD_LINES_MAX]).toBe(cardMore(short.length - lines.slice(0, CARD_LINES_MAX).join('\n').length))
  const long = 'x'.repeat(5000)
  expect(card(long, false)).toEqual(['x'.repeat(CARD_VALUE_MAX), cardMore(5000 - CARD_VALUE_MAX)])
  // a final newline past the masked window is not counted either (review round 1 of PL_NVAL_P13)
  expect(card(`${'a'.repeat(CARD_VALUE_MAX + 1)}\n`, false)).toEqual(['a'.repeat(CARD_VALUE_MAX), cardMore(1)])
  // an expanded card: READ_MAX characters, lines without a limit
  expect(card(short, true)).toEqual(short.split('\n'))
  expect(card('y'.repeat(10_000), true)).toEqual(['y'.repeat(READ_MAX), cardMore(10_000 - READ_MAX)])
  // a final newline ends the last line: no empty line, nothing counted as more
  const ten = Array.from({ length: CARD_LINES_MAX }, (_, i) => `l${i}`).join('\n') + '\n'
  expect(card(ten, false)).toEqual(ten.slice(0, -1).split('\n'))
  expect(card('a\nb\n', false)).toEqual(['a', 'b'])
})

test('[SP_NVAL_05_01] ValuesCard: приховане за відповіддю', async () => {
  // a write without `hidden` into a name that is hidden already: the answer says hidden, the input does not
  const tok = refText('SESSION', 'tok')
  const lines = valuesCard({ op: 'write', name: 'tok', value: SECRET }, written(tok, true, 32), 'done', true, [])
  expect(lines).toEqual([`write ${tok}`, cardHidden(32)])
  const all = lines.join('\n')
  for (let i = 0; i + 8 <= SECRET.length; i++) expect(all.includes(SECRET.slice(i, i + 8))).toBe(false)
  // asked hidden, still running: no content either
  expect(valuesCard({ op: 'write', name: 'tok', value: SECRET, hidden: true }, null, 'running', false, [])).toEqual([`write ${tok}  hidden`])
})

test('[SP_NVAL_05_01] ValuesCard: без відповіді чи з помилкою', async () => {
  const input = { op: 'write', name: 'sp', value: 'content', note: 'n' }
  expect(cardState({ isRunning: true })).toBe('running')
  expect(cardState({ isErrored: true })).toBe('failed')
  expect(cardState({ isInterrupted: true })).toBe('failed')
  expect(cardState({})).toBe('done')
  expect(valuesCard(input, null, 'running', false, [])).toEqual([`write ${SP}`, 'note: n'])
  const refused = valuesError('write', 'NV_FOREIGN', 'written by person')
  expect(valuesCard(input, refused, 'failed', false, [])).toEqual([`write ${SP}`, 'note: n'])
  // an answer of another form: the visibility is unknown, so no content
  expect(valuesCard(input, 'something else', 'done', false, [])).toEqual([`write ${SP}`, 'note: n'])
})

test('[SP_NVAL_05_01] ValuesCard: форми відповіді', async () => {
  const answer = written(SP, false, 7)
  expect(outputText(answer)).toBe(answer)
  expect(outputText([{ type: 'text', text: answer }])).toBe(answer)
  expect(outputText({ content: [{ type: 'image' }, { type: 'text', text: answer }] })).toBe(answer)
  expect(outputText(42)).toBeNull()
  expect(outputText(undefined)).toBeNull()
  const input = { op: 'write', name: 'sp', value: 'content' }
  const want = [`write ${SP}`, 'content']
  for (const output of [answer, [{ type: 'text', text: answer }], { content: [{ type: 'text', text: answer }] }])
    expect(valuesCard(input, outputText(output), 'done', false, [])).toEqual(want)
})

test('[SP_NVAL_05_01] ValuesCard: маскування', async () => {
  const s = refText('SESSION', 's')
  const pairs: Pair[] = [[SECRET, s]]
  const write = valuesCard({ op: 'write', name: 'sp', value: `Bearer ${SECRET}\nend`, note: `for ${SECRET}` }, written(SP, false, 50), 'done', false, pairs)
  expect(write).toEqual([`write ${SP}`, `note: for ${s}`, `Bearer ${s}`, 'end'])
  const read = valuesCard({ op: 'read', name: 'log', search: SECRET }, null, 'done', false, pairs)
  expect(read).toEqual([`read ${MARK}log search "${s}"`])
  // masked before the cut: a hidden value across the limit never shows a piece of itself
  const across = 'z'.repeat(CARD_VALUE_MAX - 4) + SECRET
  const cut = valuesCard({ op: 'write', name: 'sp', value: across }, written(SP, false, across.length), 'done', false, pairs)
  expect(cut.join('\n').includes(SECRET.slice(0, 4))).toBe(false)
})

test('[SP_NVAL_05_01] ValuesCard: інші операції', async () => {
  const one = (input: unknown): string[] => valuesCard(input, 'answer', 'done', false, [])
  expect(one({ op: 'list', space: 'PROJECT', prefix: 're' })).toEqual(['list PROJECT prefix re'])
  expect(one({ op: 'list' })).toEqual(['list'])
  expect(one({ op: 'read', name: 'x', lines: '1-5' })).toEqual([`read ${MARK}x lines 1-5`])
  expect(one({ op: 'delete', name: 'x', space: 'GLOBAL', overwrite: true })).toEqual([`delete ${refText('GLOBAL', 'x')}  overwrite`])
  expect(one({ op: 'share', name: 'x', to: 'PROJECT', move: true, hidden: true, note: 'n' })).toEqual([`share ${MARK}x → PROJECT  hidden, move`, 'note: n'])
  expect(one({ op: 'guide', topic: 'reference' })).toEqual(['guide reference'])
  // an input the card cannot read: no card, only the host's row
  expect(one({ name: 'x' })).toEqual([])
  expect(one({ op: 'write', value: 'v' })).toEqual([])
  expect(one({ op: 'forget', name: 'x' })).toEqual([])
  expect(one('write sp')).toEqual([])
  // a space the tool does not know reads as absent
  expect(one({ op: 'read', name: 'x', space: 'FOO' })).toEqual([`read ${MARK}x`])
})
