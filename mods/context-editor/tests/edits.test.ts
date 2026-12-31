import type { SessionMessage } from 'claude-code'
import { expect, test } from 'claude-code/testing'
import {
  applyEdits,
  collectMedia,
  dropOwnCalls,
  dropOwnCallsCounted,
  fingerprint,
  formatReport,
  indexRows,
  locate,
  locateSpan,
  snapshotOf,
  touchedBy,
  freshId,
  fullRow,
  LIST_COUNT,
  listMode,
  listRows,
  MAX_FULL_ROW,
  MAX_LIST_COUNT,
  ADVISED_TEXT,
  mergeCallRows,
  NO_REFS,
  ownerKey,
  prepare,
  producedRows,
  replacedOwners,
  resolveEditRefs,
  responses,
  responseStart,
  ROW_WINDOW,
  SUMMARIZED_OF,
  REWRITTEN,
  applyLine,
  estimate,
  kilo,
  carrierIds,
  collapsedList,
  collapsedWords,
  COLLAPSED_KEY,
  keyArg,
  MAX_SOURCE,
  sourceOf,
  type QueuedEdit,
  oneLine,
  HEAD_ROW,
  MAX_COLLAPSED_ARG,
  MAX_COLLAPSED_LIST, narrowEnd, narrowSpan, unmatchedSpan } from '../hooks/edits'
import { ASKED_HEAD, findToolResult, findToolUse, isReplacementText, MARK, pulledWords, toolRefWords } from '../hooks/rows'
import { checkPairs, DEP_MAX, dependencyHits, dependencyNote, fragments, HELPER_CALL, MAX_DEP_FRAGMENTS, MAX_TRACE, toolRefText, TRACE_OPENER, traceText } from '../hooks/edits'
import { emptyRowBetweenCalls, prompt, reply as replyRow, result, use as useRow } from './row-fixtures'

const BIG = 'x'.repeat(5000)

// A call with an input and a copy of its result (`text`), which the edited
// call must not keep; the shared `use` of row-fixtures has neither.
function use(id: string, tool: string, h: string): SessionMessage {
  return { role: 'assistant', text: '', toolUses: [{ tool_use_id: id, tool, input: { q: id }, text: 'ORIGINAL' }], handle: h }
}

function rows(): SessionMessage[] {
  return [
    { role: 'user', text: 'research task', toolUses: [], handle: 'h0' },
    { role: 'assistant', text: 'I will search.', toolUses: [], handle: 'h1' },
    use('a', 'WebSearch', 'h2'),
    result('a', BIG, 'h3'),
    use('b', 'WebFetch', 'h4'),
    result('b', BIG, 'h5'),
    { role: 'assistant', text: 'Conclusion: X is true.', toolUses: [], handle: 'h6' },
    use('c', 'Read', 'h7'),
    result('c', 'small', 'h8'),
  ]
}

// [SP_FOLD_02_04] rows() after an opening exchange (#0, #1), every index two
// higher: a collapse cannot replace row 0 of the conversation (HEAD_ROW), so
// a span that starts with the person's prompt takes the prompt of #2.
function led(): SessionMessage[] {
  return [
    { role: 'user', text: 'hello', toolUses: [], handle: 'g0' },
    { role: 'assistant', text: 'Hello.', toolUses: [], handle: 'g1' },
    ...rows(),
  ]
}

function run(edits: unknown[], archive = '/archive.json', media = new Map<string, string[]>(), owners = new Set<string>()) {
  const input = rows()
  const { queued, errors } = prepare(input, edits)
  return { errors, queued, ...applyEdits(input, queued, archive, media, owners) }
}

test('summarize rebuilds the pair under one fresh id and drops the copied result from the call', async () => {
  const { rows: out, report, errors } = run([{ op: 'summarize', tool_use_id: 'a', summary: 'found A' }])
  expect(errors).toEqual([])
  expect(out.length).toBe(9)
  const id = out[2]!.toolUses[0]!.tool_use_id
  expect(id.startsWith('a_ce')).toBe(true)
  expect(out[2]!.toolUses[0]!.text).toBeUndefined()
  expect(out[3]!.toolResults![0]!.tool_use_id).toBe(id)
  expect(out[3]!.toolResults![0]!.text.startsWith(SUMMARIZED_OF)).toBe(true)
  expect(out[3]!.toolResults![0]!.text).toContain('found A')
  expect(out[0]!.handle).toBe('h0')
  // the text row before the rebuilt call, in the same stretch, is rebuilt too
  expect(out[1]!.handle).toBeUndefined()
  expect(out[1]!.text).toBe('I will search.')
  // untouched tool_result rows without media are rebuilt, never kept by handle
  expect(out[5]!.handle).toBeUndefined()
  expect(report.charsAfter < report.charsBefore - 4000).toBe(true)
})

test('collapse keeps one tool pair as the carrier of the summary', async () => {
  const { rows: out, report } = run([{ op: 'collapse', from_index: 2, to_index: 5, summary: 'A and B say Y' }])
  expect(report.applied).toEqual(['collapse #2..#5'])
  expect(out.length).toBe(7)
  expect(out[2]!.toolUses[0]!.tool_use_id.startsWith('a_ce')).toBe(true)
  expect(out[3]!.toolResults![0]!.text).toContain('Later, your context_edit collapse call replaced these 4 rows you had read (WebSearch; WebFetch) with your own note')
  // the next row keeps its content; after the inserted carrier in the same
  // stretch it is rebuilt without its handle ([SP_CTX_02_04], pitfall 30)
  expect(out[4]!.text).toBe('Conclusion: X is true.')
  expect(out[4]!.handle).toBeUndefined()
})

// ---- [SP_CTX_02_04] one model response split by a rebuilt row (pitfall 30)

// a prompt, then one response: a text row and two Reads, then their results;
// b's result holds an image; after the next prompt, another response
function response(): SessionMessage[] {
  return [
    { role: 'user', text: 'read both', toolUses: [], handle: 'p0' },
    { role: 'assistant', text: 'Reading both files.', toolUses: [], handle: 't1' },
    use('a', 'Read', 'u2'),
    use('b', 'Read', 'u3'),
    result('a', BIG, 'r4'),
    result('b', '', 'r5'),
    { role: 'assistant', text: '', toolUses: [], handle: 'thinking6' },
    { role: 'user', text: 'next prompt', toolUses: [], handle: 'p7' },
    { role: 'assistant', text: 'Later answer.', toolUses: [], handle: 't8' },
    use('c', 'Read', 'u9'),
    result('c', 'small', 'r10'),
  ]
}

test('a split response: summarize the first Read; the second Read\'s row is rebuilt, its media result kept with handle', async () => {
  const input = response()
  const { queued } = prepare(input, [{ op: 'summarize', tool_use_id: 'a', summary: 'A says X' }])
  const out = applyEdits(input, queued, '/arch.json', new Map(), new Set(['u:b']))
  expect(out.report.applied).toEqual(['summarize a'])
  const byId = (id: string) => out.rows.find(r => r.toolUses.some(u => u.tool_use_id === id))!
  // the text row before it, of the same response, is rebuilt too (content kept)
  expect(out.rows[1]!.handle).toBeUndefined()
  expect(out.rows[1]!.text).toBe('Reading both files.')
  expect(byId('b').handle).toBeUndefined()
  // [SP_CTX_02_04] MergeCallRows: both rebuilt call rows of the response are one row, calls in order
  expect(byId('b').toolUses.map(u => u.tool)).toEqual(['Read', 'Read'])
  expect(byId('b').toolUses[0]!.tool_use_id.startsWith('a_ce')).toBe(true)
  expect(byId('b').toolUses[1]!.input).toEqual({ q: 'b' })
  expect(out.rows.find(r => (r.toolResults ?? []).some(t => t.tool_use_id === 'b'))!.handle).toBe('r5')
  // a thinking-only row after it, rebuilt, is left empty and goes
  expect(out.rows.some(r => r.handle === 'thinking6')).toBe(false)
  expect(out.rows.length).toBe(input.length - 2)
})

test('an interleaved response: summarize a and drop b; the emptied result row of b does not end the stretch', async () => {
  // host 2.1.295 writes one response interleaved: use, result, use, result
  const input: SessionMessage[] = [
    { role: 'user', text: 'read three', toolUses: [], handle: 'p0' },
    { role: 'assistant', text: 'Reading.', toolUses: [], handle: 't1' },
    use('a', 'Read', 'ua'),
    result('a', BIG, 'ra'),
    use('b', 'Read', 'ub'),
    result('b', BIG, 'rb'),
    use('c', 'Read', 'uc'),
    result('c', '', 'rc'),
  ]
  const { queued } = prepare(input, [
    { op: 'summarize', tool_use_id: 'a', summary: 'A says X' },
    { op: 'drop', tool_use_id: 'b' },
  ])
  const out = applyEdits(input, queued, '/arch.json', new Map(), new Set(['u:c']))
  const useOf = (id: string) => out.rows.find(r => r.toolUses.some(u => u.tool_use_id === id))!
  expect(out.rows.some(r => r.toolUses.some(u => u.tool_use_id === 'b'))).toBe(false)
  // c's tool_use row follows the rebuilt a in the same response: rebuilt too
  expect(useOf('c').handle).toBeUndefined()
  // c's result holds media: kept with its handle
  expect(out.rows.find(r => (r.toolResults ?? []).some(t => t.tool_use_id === 'c'))!.handle).toBe('rc')
  expect(out.rows[1]!.handle).toBeUndefined()
})

test('thinking before an edited call: the thinking-only row of the same response is rebuilt and goes', async () => {
  // a thinking model writes one response as a thinking-only row, then the
  // tool_use row; kept with its handle, the thinking row would pull the
  // original call back on --resume (plugin-hooks pitfall 36)
  const input: SessionMessage[] = [
    { role: 'user', text: 'read it', toolUses: [], handle: 'p0' },
    { role: 'assistant', text: '', toolUses: [], handle: 'th1' },
    use('a', 'Read', 'u2'),
    result('a', BIG, 'r3'),
  ]
  const { queued } = prepare(input, [{ op: 'summarize', tool_use_id: 'a', summary: 'A says X' }])
  const out = applyEdits(input, queued, '/arch.json')
  expect(out.report.applied).toEqual(['summarize a'])
  expect(out.rows.some(r => r.handle === 'th1')).toBe(false)
  expect(out.rows.filter(r => r.role === 'assistant').every(r => r.handle === undefined)).toBe(true)
  expect(out.rows.length).toBe(3)
})

test('a stretch without a rebuilt assistant row rebuilds nothing more', async () => {
  const input = response()
  // the edit lies in the second stretch: the first keeps every assistant handle
  const { queued } = prepare(input, [{ op: 'summarize', tool_use_id: 'c', summary: 'C is small' }])
  const out = applyEdits(input, queued, '/arch.json', new Map(), new Set(['u:b']))
  expect(out.rows.slice(0, 4).map(r => r.handle)).toEqual(['p0', 't1', 'u2', 'u3'])
  expect(out.rows.some(r => r.handle === 'thinking6')).toBe(true)
  // the second stretch holds the rebuilt pair of c: its text row is rebuilt too
  expect(out.rows.find(r => r.handle === 't8')).toBeUndefined()
  expect(out.rows.some(r => r.text === 'Later answer.')).toBe(true)
  // no edit at all: every assistant row keeps its handle
  const none = applyEdits(input, [], '', new Map(), new Set(['u:b']))
  expect(none.rows.filter(r => r.role === 'assistant').every(r => r.handle !== undefined)).toBe(true)
})

test('DropOwnCalls: an own call rebuilt out of a response rebuilds every assistant row of that stretch', async () => {
  const input: SessionMessage[] = [
    { role: 'user', text: 'task', toolUses: [], handle: 'p0' },
    { role: 'assistant', text: 'Listing first.', toolUses: [], handle: 't1' },
    { role: 'assistant', text: '', toolUses: [{ tool_use_id: 'z', tool: 'mcp__context-editor__context_list', input: {} }, { tool_use_id: 'd', tool: 'Read', input: {} }], handle: 'u2' },
    { role: 'user', text: '', toolUses: [], toolResults: [{ tool_use_id: 'z', text: 'listing', isError: false }, { tool_use_id: 'd', text: 'd', isError: false }], handle: 'r3' },
    { role: 'assistant', text: 'Done.', toolUses: [], handle: 't4' },
  ]
  const out = dropOwnCalls(input)
  // [SP_CTX_02_64] the trace row stands right before the row of the removed call
  expect(out.map(r => r.handle)).toEqual(['p0', undefined, undefined, undefined, undefined, undefined])
  expect(out[1]!.text).toBe('Listing first.')
  expect(out[2]!.text).toBe(`${TRACE_OPENER}; you had called mcp__context-editor__context_list.`)
  expect(out[5]!.text).toBe('Done.')
})

test('DropOwnCalls: the result row emptied by dropping an own call does not end the stretch', async () => {
  const input: SessionMessage[] = [
    { role: 'user', text: 'task', toolUses: [], handle: 'p0' },
    { role: 'assistant', text: 'Listing.', toolUses: [{ tool_use_id: 'z', tool: 'mcp__context-editor__context_list', input: {} }], handle: 'u1' },
    { role: 'user', text: '', toolUses: [], toolResults: [{ tool_use_id: 'z', text: 'listing', isError: false }], handle: 'r2' },
    use('d', 'Read', 'u3'),
    result('d', '', 'r4'),
  ]
  const out = dropOwnCalls(input, new Set(['u:d']))
  // u1 is rebuilt without z; r2 is left empty and goes; d's use row follows the
  // rebuilt row in the same response, so it is rebuilt too; the trace row
  // stands before u1, whose text stays
  expect(out.map(r => r.handle ?? '-')).toEqual(['p0', '-', '-', '-', 'r4'])
  expect(out.map(r => r.text.slice(0, 12))).toEqual(['task', TRACE_OPENER.slice(0, 12), 'Listing.', '', ''])
})

test('a collapse starting with an own call keeps its summary after the own calls are dropped', async () => {
  const input = [
    { role: 'user', text: 'task', toolUses: [], handle: 'h0' } as SessionMessage,
    use('z', 'mcp__context-editor__context_list', 'h1'),
    result('z', 'listing', 'h2'),
    use('r', 'Read', 'h3'),
    result('r', BIG, 'h4'),
  ]
  const { queued } = prepare(input, [{ op: 'collapse', from_index: 1, to_index: 4, summary: 'KEEP_ME' }])
  const out = dropOwnCalls(applyEdits(input, queued, '').rows)
  expect(out.some(r => (r.toolResults ?? []).some(t => t.text.includes('KEEP_ME')))).toBe(true)
  expect(out.some(r => r.toolUses.some(u => u.tool.startsWith('mcp__context-editor__')))).toBe(false)
})

test('a collapse of text rows only becomes one text row of the assistant, also when it starts with the person\'s prompt; one that would replace row 0 is refused HEAD_ROW', async () => {
  const input = led()
  const { queued, errors } = prepare(input, [{ op: 'collapse', from_index: 2, to_index: 3, summary: 'intro' }])
  expect(errors).toEqual([])
  const { rows: out, report } = applyEdits(input, queued, '/archive.json')
  expect(report.applied).toEqual(['collapse #2..#3'])
  expect(out[2]!.text).toContain("Later, your context_edit collapse call replaced these 2 rows you had read (1 of the person's messages; 1 of your texts) with your own note")
  expect(out[2]!.text).toContain('intro')
  // [SP_FOLD_02_04] the record is never a row of the person's role
  expect(out[2]!.role).toBe('assistant')
  expect(out[2]!.toolUses.length).toBe(0)
  expect(out[2]!.toolResults ?? []).toEqual([])
  expect(out.length).toBe(input.length - 1)
  expect(out[1]!.text).toBe('Hello.')
  expect(out[3]!.toolUses[0]!.tool).toBe('WebSearch')
  // the person's prompt is in the archive element
  expect(report.originals[0]!.rows.map(r => r.text)).toEqual(['research task', 'I will search.'])
  // [SP_FOLD_02_04] HEAD_ROW: the first folded row is row 0 of the conversation
  const head = run([{ op: 'collapse', from_index: 0, to_index: 1, summary: 'intro' }])
  expect(head.errors).toEqual([`collapse #0..#1: ${HEAD_ROW}`])
  expect(head.queued).toEqual([])
  expect(head.rows.length).toBe(9)
})

test('missing or empty required fields are refused', async () => {
  const { errors, queued } = run([
    { op: 'summarize', tool_use_id: 'a' },
    { op: 'rewrite', index: 6, text: '  ' },
    { op: 'collapse', from_index: 2, summary: 's' },
    { op: 'nope' },
  ])
  expect(queued.length).toBe(0)
  expect(errors.length).toBe(4)
  expect(errors[0]).toContain('summary is required')
  expect(errors[1]).toContain('text is required')
  expect(errors[2]).toContain('to_index is required')
  expect(errors[3]).toContain('unknown op')
})

test('prepare reports unknown ids, bad indexes, split ranges and wrong targets', async () => {
  const { errors } = run([
    { op: 'drop', tool_use_id: 'nope' },
    { op: 'collapse', from_index: 5, to_index: 99, summary: 's' },
    // a result without its call and a call without its result: nothing is left to narrow to
    { op: 'collapse', from_index: 3, to_index: 4, summary: 's' },
    { op: 'rewrite', index: 2, text: 't' },
    { op: 'describe', index: 0, description: 'd' },
  ])
  expect(errors.length).toBe(5)
  expect(errors[0]).toContain('no completed tool call')
  expect(errors[1]).toContain('out of range')
  expect(errors[2]).toContain('splits a tool call')
  expect(errors[3]).toContain('only an assistant text row')
  expect(errors[4]).toContain('no media or pasted text found')
})

test('rewrite replaces an assistant text row and marks it', async () => {
  const { rows: out } = run([{ op: 'rewrite', index: 6, text: 'X turned out false.' }])
  expect(out[6]!.text.startsWith(REWRITTEN)).toBe(true)
  expect(out[6]!.text).toContain('X turned out false.')
})

test('drop removes the call and its result rows', async () => {
  const { rows: out } = run([{ op: 'drop', tool_use_id: 'c' }])
  expect(out.length).toBe(7)
  expect(out.some(r => r.toolUses.some(u => u.tool_use_id === 'c'))).toBe(false)
})

const parallel = (): SessionMessage[] => [
  { role: 'assistant', text: '', handle: 'p0', toolUses: [
    { tool_use_id: 'p', tool: 'Read', input: {} },
    { tool_use_id: 'q', tool: 'Read', input: {} },
  ] },
  { role: 'user', text: '', toolUses: [], handle: 'p1', toolResults: [
    { tool_use_id: 'p', text: BIG, isError: false },
    { tool_use_id: 'q', text: BIG, isError: false },
  ] },
]

test('a row edit overlapping a pair edit is refused; two pair edits on shared rows both apply', async () => {
  const overlap = run([
    { op: 'summarize', tool_use_id: 'b', summary: 'b' },
    { op: 'collapse', from_index: 2, to_index: 5, summary: 'all' },
  ])
  // both end at #5; the plan keeps batch order for equal ends, so the pair edit runs first
  expect(overlap.report.applied).toEqual(['summarize b'])
  expect(overlap.report.failed).toEqual(['collapse #2..#5: overlaps another edit'])
  const input = parallel()
  const { queued } = prepare(input, [
    { op: 'summarize', tool_use_id: 'p', summary: 'P' },
    { op: 'summarize', tool_use_id: 'q', summary: 'Q' },
  ])
  const res = applyEdits(input, queued, '')
  expect(res.report.applied.length).toBe(2)
  const texts = res.rows[1]!.toolResults!.map(r => r.text)
  expect(texts[0]).toContain('P')
  expect(texts[1]).toContain('Q')
  expect(res.rows[0]!.toolUses.map(u => u.tool_use_id)).toEqual(res.rows[1]!.toolResults!.map(r => r.tool_use_id))
})

test('a pair edit is refused when its shared row holds media of another pair not replaced in the batch', async () => {
  const input = parallel()
  const owners = new Set([ownerKey({ tool_use_id: 'q' })])
  const alone = applyEdits(input, prepare(input, [{ op: 'summarize', tool_use_id: 'p', summary: 'P' }]).queued, '', new Map(), owners)
  expect(alone.report.failed[0]).toContain('row also holds media of q')
  expect(alone.rows[1]!.handle).toBe('p1')
  const both = applyEdits(
    input,
    prepare(input, [
      { op: 'summarize', tool_use_id: 'p', summary: 'P' },
      { op: 'summarize', tool_use_id: 'q', summary: 'Q' },
    ]).queued,
    '',
    new Map([[ownerKey({ tool_use_id: 'q' }), ['/m/q.png']]]),
    owners,
  )
  expect(both.report.applied.length).toBe(2)
})

test('a collapse that folds a prompt row fails while prompt media cannot be matched; with the prompt in "keep" it applies', async () => {
  const input = led()
  const { queued } = prepare(input, [{ op: 'collapse', from_index: 2, to_index: 3, summary: 's' }])
  const res = applyEdits(input, queued, '', new Map(), new Set(), { unmatchedPromptMedia: 1 })
  expect(res.report.failed).toEqual(['collapse #2..#3: the span may hold prompt media that cannot be archived, in row #2; name such a row in "keep" (a row of the person with text), or fold a span without it'])
  expect(res.report.applied).toEqual([])
  expect(res.rows[2]!.handle).toBe('h0')
  // [SP_FOLD_02_04] the check looks only at the folded rows
  const keeping = prepare(input, [{ op: 'collapse', from_index: 2, to_index: 3, keep: [2], summary: 's' }])
  expect(keeping.errors).toEqual([])
  const kept = applyEdits(input, keeping.queued, '', new Map(), new Set(), { unmatchedPromptMedia: 1 })
  expect(kept.report.failed).toEqual([])
  expect(kept.report.applied).toEqual(['collapse #2..#3'])
  expect(kept.rows.length).toBe(input.length)
  expect(kept.rows[2]!.role).toBe('user')
  expect(kept.rows[2]!.text).toBe('research task')
  expect(kept.rows[3]!.role).toBe('assistant')
  expect(kept.rows[3]!.text).toContain('(1 of your texts) with your own note: s')
  expect(kept.report.originals[0]!.rows.map(r => r.text)).toEqual(['I will search.'])
  expect([...kept.kept.values()]).toEqual([[2]])
  // [SP_CTX_02_10] UnmatchedRows: only a row where that media may lie bars the collapse
  const elsewhere = applyEdits(input, queued, '', new Map(), new Set(), { unmatchedPromptMedia: 1, unmatchedRows: new Set([0]) })
  expect(elsewhere.report.failed).toEqual([])
  expect(elsewhere.report.applied).toEqual(['collapse #2..#3'])
  const here = applyEdits(input, queued, '', new Map(), new Set(), { unmatchedPromptMedia: 1, unmatchedRows: new Set([0, 2]) })
  expect(here.report.failed).toEqual([`collapse #2..#3: ${unmatchedSpan([2])}`])
  // the same refusal when the edit is queued, once the API form was read
  expect(prepare(input, [{ op: 'collapse', from_index: 2, to_index: 3, summary: 's' }], undefined, undefined, undefined, [], [], new Set([2])).errors).toEqual([`collapse #2..#3: ${unmatchedSpan([2])}`])
  expect(prepare(input, [{ op: 'collapse', from_index: 2, to_index: 3, summary: 's' }], undefined, undefined, undefined, [], [], new Set([0])).errors).toEqual([])
  expect(prepare(input, [{ op: 'collapse', from_index: 2, to_index: 3, keep: [2], summary: 's' }], undefined, undefined, undefined, [], [], new Set([2])).errors).toEqual([])
  expect(unmatchedSpan([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])).toContain('in rows #1, #2, #3, #4, #5, #6, #7, #8 and 2 more;')
})

test('tool_result rows outside the API window keep their handle', async () => {
  const input = rows()
  const { queued } = prepare(input, [{ op: 'drop', tool_use_id: 'c' }])
  const res = applyEdits(input, queued, '', new Map(), new Set(), { knownResults: new Set(['b']) })
  expect(res.rows[3]!.handle).toBe('h3')
  expect(res.rows[5]!.handle).toBeUndefined()
})

test('collectMedia finds tool-result media, the API window and unmatched prompt media', async () => {
  const png = 'iVBORw0KGgo='
  const { found, knownResults, unmatchedPromptMedia } = collectMedia([
    { role: 'user', content: [{ type: 'text', text: 'see' }, { type: 'image', source: { type: 'base64', media_type: 'image/png', data: png } }] },
    { role: 'assistant', content: [{ type: 'tool_use', id: 'a' }] },
    { role: 'user', content: [
      { type: 'tool_result', tool_use_id: 'a', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: png } }] },
      { type: 'tool_result', tool_use_id: 'b', content: [{ type: 'document', source: { type: 'url', url: 'https://x/y.pdf' } }] },
      { type: 'tool_result', tool_use_id: 'c', content: 'plain text' },
    ] },
  ], [])
  expect(unmatchedPromptMedia).toBe(1)
  expect([...knownResults].sort()).toEqual(['a', 'b', 'c'])
  expect(found.get(ownerKey({ tool_use_id: 'a' }))![0]!.bytes).toBe(8)
  expect(found.get(ownerKey({ tool_use_id: 'a' }))![0]!.data).toBe(png)
  expect(found.get(ownerKey({ tool_use_id: 'b' }))![0]!.data).toBeUndefined()
  expect(found.has(ownerKey({ tool_use_id: 'c' }))).toBe(false)
})

test('index edits find their rows after the list shifted, or fail when the row is gone', async () => {
  const input = rows()
  const { queued } = prepare(input, [{ op: 'rewrite', index: 6, text: 'moved' }])
  const shifted = [{ role: 'user', text: 'earlier', toolUses: [], handle: 'hx' } as SessionMessage, ...input]
  const moved = applyEdits(shifted, queued, '')
  expect(moved.report.applied).toEqual(['rewrite #6'])
  expect(moved.rows[7]!.text).toContain('moved')
  const changed = input.map((r, i) => (i === 6 ? { ...r, text: 'something else' } : r))
  const gone = applyEdits(changed, queued, '')
  expect(gone.report.failed[0]).toContain('no longer there')
})

test('no archive path is written when the archive could not be saved', async () => {
  const { rows: out } = run([{ op: 'summarize', tool_use_id: 'a', summary: 's' }], '')
  expect(out[3]!.toolResults![0]!.text).not.toContain('original:')
})

test('rows with media keep their handle; media that was not archived blocks the edit', async () => {
  const owners = new Set([ownerKey({ tool_use_id: 'b' }), ownerKey({ tool_use_id: 'c' })])
  const media = new Map([[ownerKey({ tool_use_id: 'c' }), ['/m/1.png']]])
  const { rows: out, report } = run(
    [
      { op: 'summarize', tool_use_id: 'a', summary: 'A' },
      { op: 'summarize', tool_use_id: 'b', summary: 'B' },
      { op: 'summarize', tool_use_id: 'c', summary: 'C' },
    ],
    '',
    media,
    owners,
  )
  expect(report.failed).toEqual(['summarize b: media could not be archived'])
  expect(out[5]!.handle).toBe('h5')
  expect(out[8]!.toolResults![0]!.text).toContain('(media: /m/1.png)')
  expect(report.mediaFiles).toEqual(['/m/1.png'])
})

test('replacedOwners names the media owners a batch replaces', async () => {
  const input = rows()
  const { queued } = prepare(input, [
    { op: 'drop', tool_use_id: 'c' },
    { op: 'collapse', from_index: 2, to_index: 3, summary: 's' },
  ])
  const keys = replacedOwners(input, queued)
  expect(keys.has(ownerKey({ tool_use_id: 'c' }))).toBe(true)
  expect(keys.has(ownerKey({ tool_use_id: 'a' }))).toBe(true)
  expect(keys.has(ownerKey({ tool_use_id: 'b' }))).toBe(false)
})

test('freshId replaces its own suffix instead of stacking it', async () => {
  const once = freshId('toolu_01')
  const twice = freshId(once)
  expect(once.startsWith('toolu_01_ce')).toBe(true)
  expect(twice.split('_ce').length).toBe(2)
})

test('the listing pages from the oldest row and flags big, edited and media rows', async () => {
  const text = listRows(rows(), 0, 4)
  expect(text).toContain('#0 user')
  expect(text).toContain('#3! user')
  expect(text).toContain('Next page: from=4')
  const edited = run([{ op: 'summarize', tool_use_id: 'a', summary: 's' }]).rows
  expect(listRows(edited, 3, 1)).toContain('#3* user')
  const withMedia = listRows(rows(), 7, 2, new Map([[ownerKey({ tool_use_id: 'c' }), [{ mediaType: 'image/png', bytes: 2048 }]]]))
  expect(withMedia).toContain('#8@ user')
  expect(withMedia).toContain('media image/png ~2KB')
  expect(listRows([], 0, 10)).toBe('0 rows.')
  const named = listRows(rows(), 0, 4, new Map(), new Map(), new Map([['a', 'c4']]))
  expect(named).toContain('id=a (c4) input=')
})

test('own calls whose result row shares media or unknown results with another pair stay', async () => {
  const input: SessionMessage[] = [
    { role: 'assistant', text: '', handle: 'h1', toolUses: [
      { tool_use_id: 'z', tool: 'mcp__context-editor__context_list', input: {} },
      { tool_use_id: 'shot', tool: 'Read', input: {} },
    ] },
    { role: 'user', text: '', toolUses: [], handle: 'h2', toolResults: [
      { tool_use_id: 'z', text: 'listing', isError: false },
      { tool_use_id: 'shot', text: '', isError: false },
    ] },
  ]
  const withMedia = dropOwnCalls(input, new Set([ownerKey({ tool_use_id: 'shot' })]))
  expect(withMedia[1]!.handle).toBe('h2')
  expect(withMedia[1]!.toolResults!.length).toBe(2)
  const outside = dropOwnCalls(input, new Set(), new Set(['z']))
  expect(outside[1]!.handle).toBe('h2')
  const plainRow = dropOwnCalls(input, new Set(), new Set(['z', 'shot']))
  expect(plainRow[0]!.text.startsWith(TRACE_OPENER)).toBe(true)
  expect(plainRow[2]!.toolResults!.map(r => r.tool_use_id)).toEqual(['shot'])
})

const OUTSIDE = 'outside the API window; media unknown'

test('ApplyEdits — правка поза вікном: a summarize whose result row has an id outside knownResults; a collapse with such a row; a collapse that folds a prompt before the first known result when apiTruncated; the same prompt in "keep" lets it apply', async () => {
  const input = led()
  const apply = (edit: unknown, options: Parameters<typeof applyEdits>[5]) => applyEdits(input, prepare(input, [edit]).queued, '', new Map(), new Set(), options)
  const pair = apply({ op: 'summarize', tool_use_id: 'a', summary: 's' }, { knownResults: new Set(['b', 'c']) })
  expect(pair.report.failed).toEqual([`summarize a: ${OUTSIDE}`])
  const unknownRow = apply({ op: 'collapse', from_index: 4, to_index: 7, summary: 's' }, { knownResults: new Set(['b', 'c']) })
  expect(unknownRow.report.failed).toEqual([`collapse #4..#7: ${OUTSIDE}`])
  const early = apply({ op: 'collapse', from_index: 2, to_index: 3, summary: 's' }, { knownResults: new Set(['b', 'c']), apiTruncated: true })
  expect(early.report.failed).toEqual([`collapse #2..#3: ${OUTSIDE}`])
  // [SP_FOLD_02_04] the window checks look only at the folded rows
  const keeping = apply({ op: 'collapse', from_index: 2, to_index: 3, keep: [2], summary: 's' }, { knownResults: new Set(['b', 'c']), apiTruncated: true })
  expect(keeping.report.failed).toEqual([])
  expect(keeping.report.applied).toEqual(['collapse #2..#3'])
  expect(keeping.rows[2]!.text).toBe('research task')
  const inside = apply({ op: 'collapse', from_index: 8, to_index: 10, summary: 's' }, { knownResults: new Set(['a', 'b', 'c']), apiTruncated: true })
  expect(inside.report.applied.length).toBe(1)
})

test('ApplyEdits — промпт перед першою парою, повне подання: the person\'s prompt and the first pair collapse when the API form is whole', async () => {
  const input = led()
  const res = applyEdits(input, prepare(input, [{ op: 'collapse', from_index: 2, to_index: 5, summary: 's' }]).queued, '', new Map(), new Set(), {
    knownResults: new Set(['a', 'b', 'c']),
    apiTruncated: false,
  })
  expect(res.report.applied).toEqual(['collapse #2..#5'])
  expect(res.report.failed).toEqual([])
})

test('ApplyEdits — промпт перед першою парою, обрізане подання: the same collapse when the API form fills its window is refused', async () => {
  const input = led()
  const res = applyEdits(input, prepare(input, [{ op: 'collapse', from_index: 2, to_index: 5, summary: 's' }]).queued, '', new Map(), new Set(), {
    knownResults: new Set(['a', 'b', 'c']),
    apiTruncated: true,
  })
  expect(res.report.failed).toEqual([`collapse #2..#5: ${OUTSIDE}`])
  expect(res.report.applied).toEqual([])
})

test('CollectMedia — apiTruncated: 4096 / 4095 / 4094 messages of the API form give true / true / false (ROW_WINDOW − 1)', async () => {
  const of = (n: number) => collectMedia(Array.from({ length: n }, () => ({ role: 'user', content: 'x' })), []).apiTruncated
  expect(ROW_WINDOW).toBe(4096)
  expect(of(4096)).toBe(true)
  expect(of(4095)).toBe(true)
  expect(of(4094)).toBe(false)
})

test('a collapse carrier keeps no copy of the first call input; its input names what the span held', async () => {
  const { rows: out } = run([{ op: 'collapse', from_index: 2, to_index: 5, summary: 's' }])
  expect(out[2]!.toolUses[0]!.input).toEqual({ [COLLAPSED_KEY]: 'WebSearch; WebFetch' })
  expect(out[2]!.toolUses[0]!.tool).toBe('WebSearch')
  expect(COLLAPSED_KEY).toBe('collapsed')
})

// ---- [SP_CTX_02_04] [SP_CTX_DEC_29] CollapsedList and the carrier input (phase 27)

const call = (id: string, tool: string, input: Record<string, unknown>): SessionMessage => ({ role: 'assistant', text: '', toolUses: [{ tool_use_id: id, tool, input }] })

test('CollapsedList — групи і ключові аргументи: calls by tool in order of first use with their key arguments; own calls left out; the person (by PersonText) and texts counted', async () => {
  const span: SessionMessage[] = [
    prompt('read the config'),
    replyRow('Reading.'),
    call('a', 'Read', { file_path: '/w/cfg.txt' }),
    result('a', 'x'),
    call('b', 'Read', { file_path: '/w/big1.txt', offset: 10 }),
    result('b', 'x'),
    call('a2', 'Read', { file_path: '/w/cfg.txt' }),
    result('a2', 'x'),
    call('c', 'Bash', { command: 'ls -la /w' }),
    result('c', 'x'),
    call('d', 'Bash', { command: 'cd /w && LC_ALL=C wc -l big1.txt' }),
    result('d', 'x'),
    call('e', 'Grep', { pattern: 'KEY_', path: '/w' }),
    result('e', 'x'),
    call('f', 'WebFetch', { url: 'https://docs.example.com/a?b=1', prompt: 'p' }),
    result('f', 'x'),
    call('g', 'Agent', { description: 'find the parser', prompt: 'long' }),
    result('g', 'x'),
    call('z', 'mcp__context-editor__context_list', {}),
    result('z', 'listing'),
    prompt('<system-reminder>a task finished</system-reminder>'),
    prompt('context-editor: applied 1 edit(s)'),
    prompt('and the second file'),
    prompt('[context-editor] you saw the media here, then replaced it with your description: a chart\n\nwhat does it show?'),
    prompt('Later, your context_edit describe call replaced the media you had seen here with your own description: a map\n\nand this one?'),
    prompt('<ide_opened_file>The user opened /w/a.ts</ide_opened_file> look at this'),
    prompt('<command-name>/review</command-name><command-args>pr 5</command-args>'),
    { role: 'user', text: '', toolUses: [], handle: 'media-only' },
    { role: 'user', text: '', toolUses: [] },
  ]
  expect(collapsedList(span)).toBe(
    'Read ×3: cfg.txt, big1.txt; Bash ×2: ls, wc; Grep "KEY_"; WebFetch docs.example.com; Agent "find the parser"; ' +
      "7 of the person's messages; 1 of your texts",
  )
})

test('CollapsedList — межа: at most MAX_COLLAPSED_LIST chars; a group cut by its arguments ends with ", …", groups left out with "…, +n more"; the counts stay whole', async () => {
  const span: SessionMessage[] = [prompt('go')]
  for (let i = 0; i < 30; i++) span.push(call(`r${i}`, 'Read', { file_path: `/w/a-rather-long-file-name-${i}.txt` }), result(`r${i}`, 'x'))
  for (let i = 0; i < 5; i++) span.push(call(`b${i}`, 'Bash', { command: `echo ${i}` }), result(`b${i}`, 'x'))
  const list = collapsedList(span)
  expect(MAX_COLLAPSED_LIST).toBe(200)
  expect(list.length <= MAX_COLLAPSED_LIST).toBe(true)
  expect(list.startsWith('Read ×30: a-rather-long-file-name-0.txt, ')).toBe(true)
  expect(list).toContain(', …; …, +5 more; ')
  expect(list.endsWith("; 1 of the person's messages")).toBe(true)
  // many tools: whole groups while they fit, then the rest counted
  const tools: SessionMessage[] = []
  for (let i = 0; i < 40; i++) tools.push(call(`t${i}`, `mcp__server__tool_number_${i}`, {}), result(`t${i}`, 'x'))
  const many = collapsedList(tools)
  expect(many.length <= MAX_COLLAPSED_LIST).toBe(true)
  expect(/^mcp__server__tool_number_0; .*; …, \+\d+ more$/.test(many)).toBe(true)
})

test('KeyArg — at most MAX_COLLAPSED_ARG chars: file base name, quoted pattern, first word of a command, URL host, quoted description or query, path base name; none otherwise', async () => {
  expect(keyArg({ file_path: '/a/b/c.ts' })).toBe('c.ts')
  expect(keyArg({ notebook_path: '/a/n.ipynb' })).toBe('n.ipynb')
  expect(keyArg({ pattern: '**/*.md', path: '/a' })).toBe('"**/*.md"')
  expect(keyArg({ command: '/usr/bin/git log --oneline' })).toBe('git')
  expect(keyArg({ command: 'cd /x; FOO=1 make test' })).toBe('make')
  expect(keyArg({ url: 'http://host:8080/p' })).toBe('host:8080')
  // userinfo never goes into the text
  expect(keyArg({ url: 'https://user:secret@host.example/p' })).toBe('host.example')
  expect(keyArg({ command: 'cd "/a b" && ls -la' })).toBe('ls')
  expect(keyArg({ command: "cd '/a b'; wc -l f" })).toBe('wc')
  expect(keyArg({ query: 'claude code hooks' })).toBe('"claude code hooks"')
  expect(keyArg({ path: '/a/dir/' })).toBe('dir')
  expect(keyArg({ q: 'x' })).toBe('')
  expect(keyArg(undefined)).toBe('')
  expect(keyArg({ file_path: '/a/' + 'n'.repeat(100) }).length).toBe(MAX_COLLAPSED_ARG)
  expect(keyArg({ description: 'd'.repeat(100) }).length).toBe(MAX_COLLAPSED_ARG)
})

// [SP_CTX_01_28] phase 41: Source from the call's input only
test('SourceOf — джерело заміни: a file path relative to cwd inside it, absolute outside; a quoted one-line command, pattern, query or description; a URL without userinfo, query and fragment; another tool by KeyArg; at most MAX_SOURCE chars', async () => {
  const cwd = '/home/u/proj'
  expect(sourceOf('Read', { file_path: '/home/u/proj/docs/x.md' }, cwd)).toBe('Read docs/x.md')
  expect(sourceOf('Read', { file_path: '/etc/hosts' }, cwd)).toBe('Read /etc/hosts')
  expect(sourceOf('Read', { file_path: '/home/u/project2/a.md' }, cwd)).toBe('Read /home/u/project2/a.md')
  expect(sourceOf('Edit', { file_path: '/home/u/proj/a.ts' }, `${cwd}/`)).toBe('Edit a.ts')
  expect(sourceOf('Write', { file_path: '/home/u/proj/a.ts' })).toBe('Write /home/u/proj/a.ts')
  expect(sourceOf('NotebookEdit', { notebook_path: '/home/u/proj/n.ipynb' }, cwd)).toBe('NotebookEdit n.ipynb')
  expect(sourceOf('Bash', { command: 'cd x &&\n  ls  -la' })).toBe('Bash "cd x && ls -la"')
  expect(sourceOf('Grep', { pattern: 'KEY_[0-9]+', path: '/home/u/proj/hooks' }, cwd)).toBe('Grep "KEY_[0-9]+" in hooks')
  expect(sourceOf('Grep', { pattern: 'x' })).toBe('Grep "x"')
  // a trailing slash on either side; the cwd itself is "."; a cwd of "/" names no project
  expect(sourceOf('Grep', { pattern: 'x', path: '/home/u/proj/' }, cwd)).toBe('Grep "x" in .')
  expect(sourceOf('Read', { file_path: '/home/u/proj' }, `${cwd}/`)).toBe('Read .')
  expect(sourceOf('Grep', { pattern: 'x', path: '/home/u/proj/hooks/' }, cwd)).toBe('Grep "x" in hooks')
  expect(sourceOf('Read', { file_path: '/etc/hosts' }, '/')).toBe('Read /etc/hosts')
  // a collapse carrier names the rows it stands for
  expect(sourceOf('Read', { collapsed: 'Read a.md ×2; Bash ls' })).toBe('collapsed rows (Read a.md ×2; Bash ls)')
  expect(sourceOf('Glob', { pattern: '**/*.md', path: '/a' })).toBe('Glob "**/*.md"')
  expect(sourceOf('WebFetch', { url: 'https://user:secret@docs.example.com/a/b?token=t#frag' })).toBe('WebFetch docs.example.com/a/b')
  expect(sourceOf('WebFetch', { url: 'https://u:p@ss@host.example/a' })).toBe('WebFetch host.example/a')
  expect(sourceOf('WebSearch', { query: 'claude code hooks' })).toBe('WebSearch "claude code hooks"')
  expect(sourceOf('Agent', { description: 'find the bug', prompt: 'long' })).toBe('subagent "find the bug"')
  expect(sourceOf('Task', { description: 'scan' })).toBe('subagent "scan"')
  expect(sourceOf('mcp__x__fetch', { url: 'https://h.example/p' })).toBe('mcp__x__fetch h.example')
  expect(sourceOf('TodoWrite', { todos: [] })).toBe('TodoWrite')
  expect(sourceOf('Read', {})).toBe('Read')
  expect(sourceOf('Bash', undefined)).toBe('Bash')
  // the cap keeps the closing quote; a path is cut with …
  const long = sourceOf('Bash', { command: 'echo ' + 'y'.repeat(300) })
  expect(long.length).toBe(MAX_SOURCE)
  expect(long.endsWith('…"')).toBe(true)
  const deep = sourceOf('Read', { file_path: '/x/' + 'd'.repeat(300) })
  expect(deep.length).toBe(MAX_SOURCE)
  expect(deep.endsWith('…')).toBe(true)
  const grep = sourceOf('Grep', { pattern: 'p'.repeat(300), path: '/q/' + 'r'.repeat(300) })
  expect(grep.length).toBeLessThanOrEqual(MAX_SOURCE)
  expect(grep).toContain('" in /q/')
  // a short pattern leaves its room to the path
  expect(sourceOf('Grep', { pattern: 'p', path: '/q/' + 'r'.repeat(300) }).length).toBe(MAX_SOURCE)
})

// [SP_CTX_02_62] [SP_CTX_05_05] phase 41: the summarize opener with the source
test('ApplyEdits — summarize з джерелом: Read docs/x.md under cwd gives the opener of §05_05; no cwd: the absolute path', async () => {
  const input: SessionMessage[] = [
    { role: 'user', text: 'task', toolUses: [], handle: 'h0' },
    { role: 'assistant', text: '', toolUses: [{ tool_use_id: 'a', tool: 'Read', input: { file_path: '/p/docs/x.md' } }], handle: 'h1' },
    result('a', 'the file', 'h2'),
  ]
  const edits: QueuedEdit[] = [{ op: 'summarize', tool_use_id: 'a', summary: 'x holds K' }]
  const out = applyEdits(input, edits, '/s/1.json', new Map(), new Set(), { cwd: '/p' })
  expect(out.rows[2]!.toolResults![0]!.text.startsWith('Later, your context_edit summarize call replaced the full output of Read docs/x.md you had read here with your own summary (original:')).toBe(true)
  expect(applyEdits(input, edits, '/s/1.json').rows[2]!.toolResults![0]!.text).toContain('of Read /p/docs/x.md you had read here')
})

test('oneLine — a cut never splits a surrogate pair: an emoji right at the boundary goes whole, no lone surrogate stays', async () => {
  const lone = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/
  // the emoji's high surrogate is the 40th code unit
  const text = 'a'.repeat(39) + '😀' + 'tail'
  const cut = oneLine(text, 40)
  expect(cut).toBe('a'.repeat(39) + '…')
  expect(lone.test(cut)).toBe(false)
  expect(oneLine('a'.repeat(38) + '😀' + 'tail', 40)).toBe('a'.repeat(38) + '😀…')
  // through KeyArg into the carrier input and the replacement text
  const arg = keyArg({ description: 'x'.repeat(MAX_COLLAPSED_ARG - 4) + '😀😀' })
  expect(lone.test(arg)).toBe(false)
  expect(arg.length <= MAX_COLLAPSED_ARG).toBe(true)
  const input: SessionMessage[] = [prompt('go', 'p0'), call('e', 'Agent', { description: 'y'.repeat(36) + '🚀🚀' }), result('e', 'x')]
  const { queued } = prepare(input, [{ op: 'collapse', from_index: 1, to_index: 2, summary: 's' }])
  const out = applyEdits(input, queued, '').rows
  expect(lone.test(JSON.stringify(out[1]!.toolUses[0]!.input))).toBe(false)
  expect(lone.test(out[2]!.toolResults![0]!.text)).toBe(false)
})

test('collapsedWords — the list in parentheses after the row count; none without a list', async () => {
  expect(collapsedWords(12, 'Read cfg.txt')).toBe('Later, your context_edit collapse call replaced these 12 rows you had read (Read cfg.txt) with your own note')
  expect(collapsedWords(2)).toBe('Later, your context_edit collapse call replaced these 2 rows you had read with your own note')
})

test('carrierIds — a call whose input is the one collapsed field, or an empty input whose result is a collapse note (before phase 27); a real call with an empty input is none', async () => {
  const rows: SessionMessage[] = [
    call('n', 'Read', { [COLLAPSED_KEY]: 'Read a.txt' }),
    result('n', `${MARK} you read these 2 rows (Read a.txt), then collapsed them into your note: s`),
    call('o', 'Bash', {}),
    result('o', `${MARK} you read these 4 rows, then collapsed them into your note: s`),
    call('p', 'mcp__x__ping', {}),
    result('p', 'pong'),
    call('q', 'mcp__x__fold', { [COLLAPSED_KEY]: true }),
    result('q', `${MARK} you read these 2 rows, then collapsed them into your note: s`),
    call('r', 'mcp__x__fold', { [COLLAPSED_KEY]: 'all' }),
    result('r', 'folded'),
    // [SP_CTX_DEC_17] (A″) the carrier of phase 28: the note opens with the agent's call
    call('s', 'Grep', { [COLLAPSED_KEY]: 'Grep "x"' }),
    result('s', `${collapsedWords(3, 'Grep "x"')}: s`),
  ]
  expect([...carrierIds(rows)]).toEqual(['n', 'o', 's'])
  // a collapse over an earlier carrier names it as a note, not as a call
  expect(collapsedList(rows)).toBe('mcp__x__ping; mcp__x__fold ×2; 3 of your earlier notes')
})

test('listRows — a collapse carrier gets no reproducible flag', async () => {
  const { rows: out } = run([{ op: 'collapse', from_index: 7, to_index: 8, summary: 's' }])
  const page = listRows(out, 0, 20)
  expect(page).toContain('tool_use Read id=c_ce')
  expect(page).not.toContain('tool_use Read~ id=c_ce')
  expect(page).toContain('input="{"collapsed":"Read"}"')
  // the preview (70 chars) shows the opener of the agent's own call
  expect(/tool_result id=c_ce\S+ "Later, your context_edit collapse call replaced these 2 rows you/.test(page)).toBe(true)
})

test('the plugin own calls are dropped with their results', async () => {
  const input = [...rows(), use('z', 'mcp__context-editor__context_list', 'h9'), result('z', 'listing', 'h10')]
  const out = dropOwnCalls(input)
  // the pair goes; one trace row stands in its place
  expect(out.length).toBe(10)
  expect(out.filter(r => r.text.startsWith(TRACE_OPENER)).map(r => r.text)).toEqual([`${TRACE_OPENER}; you had called mcp__context-editor__context_list.`])
  expect(out.some(r => r.toolUses.some(u => u.tool_use_id === 'z'))).toBe(false)
})

test('the report names what applied, what failed and where the originals are', async () => {
  const { report } = run([
    { op: 'drop', tool_use_id: 'c' },
    { op: 'drop', tool_use_id: 'nope' },
  ])
  const text = formatReport(report, '/archive.json', 'compaction')
  expect(text).toContain('applied 1 edit(s): drop c')
  expect(text).toContain('Originals archived at /archive.json')
  expect(formatReport(report, '', 'compaction')).not.toContain('Originals archived')
})

// [SP_CTX_01_05]
test('FormatReport — форми: compaction without an applied edit / seed with nothing / an applied edit', async () => {
  const empty = { applied: [], failed: [], charsBefore: 100, charsAfter: 100, originals: [], produced: [], notesDropped: [], ownCallsRemoved: 0, mediaFiles: [] }
  const none = formatReport({ ...empty, failed: ['x'] }, '/a.json', 'compaction')
  expect(none).toBe('context-editor: no edit was applied; the conversation was not changed. Not applied: x.')
  expect(none).not.toContain('Conversation ~')
  expect(none).not.toContain('freed')
  expect(formatReport(empty, '/a.json', 'seed')).toBe('')
  expect(formatReport({ ...empty, failed: ['x'] }, '/a.json', 'seed')).toBe('context-editor: no queued edit was applied. Not applied: x.')
  const done = formatReport({ ...empty, applied: ['y'], charsAfter: 60 }, '/a.json', 'seed')
  expect(done).toBe('context-editor: applied 1 edit(s): y. Conversation ~100 -> ~60 chars (estimate: ~10 tokens (approx.) freed; context_list telemetry shows the measured change after the next response).')
  expect(formatReport({ ...empty, applied: ['y'], charsAfter: 60 }, '/a.json', 'compaction')).toContain('Conversation ~100 -> ~60 chars (estimate: ~10 tokens (approx.) freed;')
  // [SP_CTX_02_34] with the registry's calibration
  expect(formatReport({ ...empty, applied: ['y'], charsAfter: 60 }, '/a.json', 'compaction', 2)).toContain('Conversation ~100 -> ~60 chars (estimate: ~20 tokens freed;')
})

// [SP_CTX_01_05] [SP_CTX_02_04]
test('ApplyEdits — produced після DropOwnCalls: a summarize whose result row shares a context_list result: index and fingerprint of the row after the service result went', async () => {
  const input: SessionMessage[] = [
    { role: 'user', text: 'task', toolUses: [] },
    {
      role: 'assistant',
      text: '',
      toolUses: [
        { tool_use_id: 'a', tool: 'Read', input: {} },
        { tool_use_id: 'l', tool: 'mcp__context-editor__context_list', input: {} },
      ],
    },
    {
      role: 'user',
      text: '',
      toolUses: [],
      toolResults: [
        { tool_use_id: 'a', text: 'x'.repeat(300), isError: false },
        { tool_use_id: 'l', text: 'listing', isError: false },
      ],
    },
  ]
  const applied = applyEdits(input, prepare(input, [{ op: 'summarize', tool_use_id: 'a', summary: 's' }]).queued, '/s/1.json')
  const final = dropOwnCalls(applied.rows)
  const produced = producedRows(final, applied.made)
  expect(produced.length).toBe(1)
  expect(produced[0]!.edit).toBe('summarize a')
  // the trace row of the context_list call stands before the call row
  expect(produced[0]!.index).toBe(3)
  expect(produced[0]!.fingerprint).toBe(fingerprint(final[3]!))
  expect(produced[0]!.fingerprint).not.toContain('r:l')
  // a made row no longer in the final list has no entry
  expect(producedRows(final.slice(0, 3), applied.made)).toEqual([])
})

test('ApplyEdits — примітка оригіналу: the replacement says where the original is and how to open it', async () => {
  const input: SessionMessage[] = [
    { role: 'user', text: 'task', toolUses: [] },
    { role: 'assistant', text: 'wrong', toolUses: [] },
  ]
  const out = applyEdits(input, prepare(input, [{ op: 'rewrite', index: 1, text: 'right' }]).queued, '/s/1.json')
  expect(out.rows[1]!.text).toBe('Later, your context_edit rewrite call replaced the text of this row with your own rewrite (original: /s/1.json, open with Read): right')
  expect(out.report.produced).toEqual([{ edit: 'rewrite #1', index: 1, fingerprint: fingerprint(out.rows[1]!) }])
})

// [SP_CTX_02_04] MergeCallRows (live verify of phase 14, D1)
test('ApplyEdits — паралельні виклики в окремих рядках: summarize both: one assistant row with both tool_uses, the results row right after it', async () => {
  const input: SessionMessage[] = [
    { role: 'user', text: 'read X and Y', toolUses: [], handle: 'p0' },
    use('x', 'Read', 'ux'),
    use('y', 'Read', 'uy'),
    { role: 'user', text: '', toolUses: [], toolResults: [
      { tool_use_id: 'x', text: BIG, isError: false },
      { tool_use_id: 'y', text: BIG, isError: false },
    ], handle: 'rxy' },
    { role: 'assistant', text: 'Both read.', toolUses: [], handle: 'a4' },
  ]
  const edits = prepare(input, [
    { op: 'summarize', tool_use_id: 'x', summary: 'X' },
    { op: 'summarize', tool_use_id: 'y', summary: 'Y' },
  ]).queued
  const out = applyEdits(input, edits, '/s/1.json')
  expect(out.report.applied.length).toBe(2)
  expect(out.rows.length).toBe(4)
  const calls = out.rows[1]!
  expect(calls.role).toBe('assistant')
  expect(calls.handle).toBeUndefined()
  expect(calls.toolUses.map(u => u.tool_use_id.replace(/_ce.*/, ''))).toEqual(['x', 'y'])
  // every call row is followed at once by the row of its results
  expect(out.rows[2]!.toolResults!.map(t => t.tool_use_id)).toEqual(calls.toolUses.map(u => u.tool_use_id))
  // produced: both edits made the one results row
  expect(out.report.produced.map(p => p.index)).toEqual([2, 2])
})

test('MergeCallRows — змішані рядки: a text row before the calls stays apart; rows with a handle, results and prompts end a run; a text row after the calls joins them', async () => {
  const text = (role: 'user' | 'assistant', t: string, handle?: string): SessionMessage => ({ role, text: t, toolUses: [], ...(handle ? { handle } : {}) })
  const plainUse = (id: string): SessionMessage => ({ role: 'assistant', text: '', toolUses: [{ tool_use_id: id, tool: 'Read', input: {} }] })
  const rows: SessionMessage[] = [
    text('user', 'p'),
    text('assistant', 'first I read'),
    plainUse('a'),
    plainUse('b'),
    text('assistant', 'and note'),
    { role: 'user', text: '', toolUses: [], toolResults: [{ tool_use_id: 'a', text: 'A', isError: false }, { tool_use_id: 'b', text: 'B', isError: false }] },
    plainUse('c'),
    { ...plainUse('d'), handle: 'hd' },
  ]
  const out = mergeCallRows(rows)
  expect(out.map(r => r.toolUses.map(u => u.tool_use_id).join(',') || r.text)).toEqual(['p', 'first I read', 'a,b', 'A', 'c', 'd'].map((x, i) => (i === 3 ? '' : x)))
  expect(out[2]!.text).toBe('and note')
  expect(out[5]!.handle).toBe('hd')
  // nothing to merge: the same rows
  expect(mergeCallRows(rows.slice(0, 3))).toEqual(rows.slice(0, 3))
})

test('DropOwnCalls — a parallel own call between two calls of one response: the rebuilt call rows become one', async () => {
  const input: SessionMessage[] = [
    { role: 'user', text: 'p', toolUses: [], handle: 'p0' },
    use('a', 'Read', 'ua'),
    use('l', 'mcp__context-editor__context_list', 'ul'),
    use('b', 'Read', 'ub'),
    { role: 'user', text: '', toolUses: [], toolResults: [
      { tool_use_id: 'a', text: 'A', isError: false },
      { tool_use_id: 'l', text: 'listing', isError: false },
      { tool_use_id: 'b', text: 'B', isError: false },
    ], handle: 'r' },
  ]
  const out = dropOwnCalls(input)
  expect(out.length).toBe(3)
  expect(out[1]!.toolUses.map(u => u.tool_use_id)).toEqual(['a', 'b'])
  expect(out[2]!.toolResults!.map(t => t.tool_use_id)).toEqual(['a', 'b'])
})

// [SP_CTX_02_01] phase 17: one row whole
test('context_list — повний рядок: index 12 with full shows the row whole up to MAX_FULL_ROW with the tail; BAD_FULL otherwise', async () => {
  const input: SessionMessage[] = Array.from({ length: 13 }, (_, i) => ({ role: 'assistant' as const, text: i === 12 ? 'y'.repeat(30_000) : `r${i}`, toolUses: [] }))
  const text = fullRow(input, 12, new Map(), ['[pin]'], ['n1: check it'])
  expect(text.startsWith('Row #12 assistant 30000c')).toBe(true)
  expect(text.length < MAX_FULL_ROW + 200).toBe(true)
  expect(/… \(\+1\d{4} chars; the original, if this row was edited, is in the archive named in its text\)$/.test(text)).toBe(true)
  const small = fullRow([{ role: 'assistant', text: '', toolUses: [{ tool_use_id: 'a', tool: 'Read', input: { file_path: '/x' } }] }, { role: 'user', text: '', toolUses: [], toolResults: [{ tool_use_id: 'a', text: 'the whole result', isError: false }] }], 1, new Map(), [], ['n2: a note'])
  expect(small).toContain('tool_result id=a:\nthe whole result')
  expect(small).toContain('note n2: a note')
  expect(listMode({ index: 12, full: true }, 13)).toEqual({ full: 12 })
  expect(listMode({ full: true }, 13)).toEqual({ bad: '"full": true needs "index", a row of the listing (0..12) (BAD_FULL)' })
  expect(JSON.stringify(listMode({ full: true, index: 13 }, 13))).toContain('BAD_FULL')
  expect(JSON.stringify(listMode({ index: 3 }, 13))).toContain('BAD_FULL')
  expect(listMode({ from: 5, count: 0 }, 13)).toEqual({ page: { from: 5, count: 0 } })
})

// ---- phase 15

test('context_list — `~` у змішаному рядку: parallel Read and WebFetch: only the Read parts carry ~', async () => {
  const input: SessionMessage[] = [
    { role: 'user', text: 'task', toolUses: [] },
    { role: 'assistant', text: '', toolUses: [{ tool_use_id: 'r', tool: 'Read', input: {} }, { tool_use_id: 'w', tool: 'WebFetch', input: {} }] },
    { role: 'user', text: '', toolUses: [], toolResults: [{ tool_use_id: 'r', text: 'file', isError: false }, { tool_use_id: 'w', text: 'page', isError: false }] },
  ]
  const text = listRows(input, 0, 10)
  expect(text).toContain('tool_use Read~ id=r')
  expect(text).toContain('tool_use WebFetch id=w')
  expect(text).toContain('tool_result~ id=r "file"')
  expect(text).toContain('tool_result id=w "page"')
})

test('DropOwnCalls — лічильник: the context_note and context_list pairs are removed (2); the context_tag pair next to media stays and does not count', async () => {
  const input: SessionMessage[] = [
    { role: 'user', text: 'task', toolUses: [], handle: 'h0' },
    use('n', 'mcp__context-editor__context_note', 'h1'),
    result('n', 'noted', 'h2'),
    use('l', 'mcp__context-editor__context_list', 'h3'),
    result('l', 'listing', 'h4'),
    {
      role: 'assistant',
      text: '',
      handle: 'h5',
      toolUses: [
        { tool_use_id: 't', tool: 'mcp__context-editor__context_tag', input: {} },
        { tool_use_id: 'shot', tool: 'Read', input: {} },
      ],
    },
    {
      role: 'user',
      text: '',
      handle: 'h6',
      toolResults: [
        { tool_use_id: 't', text: 'tagged', isError: false },
        { tool_use_id: 'shot', text: '', isError: false },
      ],
      toolUses: [],
    },
  ]
  const out = dropOwnCallsCounted(input, new Set([ownerKey({ tool_use_id: 'shot' })]))
  expect(out.removed).toBe(2)
  expect(out.rows.some(r => r.toolUses.some(u => u.tool_use_id === 't'))).toBe(true)
  expect(dropOwnCallsCounted(rows()).removed).toBe(0)
})

// [SP_CTX_01_05] phase 18
test('FormatReport — NowIndex: applied edits with a produced entry name their row in the final list; applied stays unchanged', async () => {
  const report = {
    applied: ['rewrite #23', 'summarize a', 'drop b', 'collapse #3..#6'],
    failed: ['rewrite #40: the row it named is no longer there'],
    charsBefore: 100,
    charsAfter: 60,
    originals: [],
    produced: [
      { edit: 'rewrite #23', index: 18, fingerprint: 'f1' },
      { edit: 'summarize a', index: 9, fingerprint: 'f2' },
      { edit: 'collapse #3..#6', index: 4, fingerprint: 'f3' },
    ],
    notesDropped: [],
    ownCallsRemoved: 0,
    mediaFiles: [],
  }
  const text = formatReport(report, '', 'compaction')
  expect(text).toContain('applied 4 edit(s): rewrite #23 (now #18); summarize a (now #9); drop b; collapse #3..#6 (now #4).')
  // a failed edit made nothing: no suffix
  expect(text).toContain('Not applied: rewrite #40: the row it named is no longer there.')
  expect(report.applied).toEqual(['rewrite #23', 'summarize a', 'drop b', 'collapse #3..#6'])
  expect(formatReport(report, '', 'seed')).toContain('rewrite #23 (now #18)')
})

test('FormatReport — NowIndex без запису: no produced entry leaves the edit as it is; an unchanged index still shows', async () => {
  const base = { failed: [], charsBefore: 100, charsAfter: 60, originals: [], notesDropped: [], ownCallsRemoved: 0, mediaFiles: [] }
  expect(formatReport({ ...base, applied: ['rewrite #5'], produced: [] }, '', 'compaction')).toContain('applied 1 edit(s): rewrite #5. ')
  expect(formatReport({ ...base, applied: ['describe #0'], produced: [{ edit: 'describe #0', index: 0, fingerprint: 'f' }] }, '', 'compaction')).toContain(
    'applied 1 edit(s): describe #0 (now #0).',
  )
})

test('FormatReport — власні виклики (P13): applied with 2 removed / 0 removed / no edit applied / a seed without edits with 1 removed', async () => {
  const base = { applied: ['drop c'], failed: [], charsBefore: 100, charsAfter: 60, originals: [], produced: [], notesDropped: [], ownCallsRemoved: 2, mediaFiles: [] }
  // [SP_CTX_DEC_17] (A″) tied to the replacements the calls made
  const sentence = 'Your mcp__context-editor__context_* calls (2), including the ones that queued these replacements, were removed from the conversation; tags and notes stay — see mcp__context-editor__context_list.'
  expect(formatReport(base, '', 'compaction').endsWith(` ${sentence}`)).toBe(true)
  expect(formatReport({ ...base, ownCallsRemoved: 0 }, '', 'compaction')).not.toContain('context_* calls')
  expect(formatReport({ ...base, applied: [], failed: ['x'] }, '', 'compaction')).not.toContain('context_* calls')
  // a seed without an applied edit made no replacement
  expect(formatReport({ ...base, applied: [], ownCallsRemoved: 1 }, '', 'seed')).toBe(
    'context-editor: Your mcp__context-editor__context_* calls (1) were removed from the conversation; tags and notes stay — see mcp__context-editor__context_list.',
  )
  expect(formatReport({ ...base, ownCallsRemoved: 1 }, '', 'seed')).toContain('Your mcp__context-editor__context_* calls (1), including the ones that queued these replacements, were removed')
  // after the notes dropped
  expect(formatReport({ ...base, notesDropped: ['n2'] }, '', 'compaction')).toContain(`Notes dropped (their rows were removed): n2. ${sentence}`)
})

test('FormatReport — відкриті області: right after the own calls and before the deliveries; none open or a compaction that changed nothing: no sentence; a seed names them always', async () => {
  const base = { applied: ['drop c'], failed: [], charsBefore: 100, charsAfter: 60, originals: [], produced: [], notesDropped: [], ownCallsRemoved: 2, mediaFiles: [], deliveries: { inserted: 1, removed: 0 } }
  const open = ['the task "T"', 'the stage "S"']
  expect(formatReport({ ...base, open }, '', 'compaction')).toContain(
    'see mcp__context-editor__context_list. Still open: the task "T", the stage "S"; do not open them again. Messages delivered during your tool calls: 1 now stand as rows.',
  )
  expect(formatReport({ ...base, open: ['the stage "S"'] }, '', 'compaction')).toContain('Still open: the stage "S"; do not open it again.')
  expect(formatReport({ ...base, open: [] }, '', 'compaction')).not.toContain('Still open')
  expect(formatReport({ ...base, applied: [], failed: ['x'], open }, '', 'compaction')).not.toContain('Still open')
  const { deliveries: _, ...seed } = base
  expect(formatReport({ ...seed, applied: [], ownCallsRemoved: 0, open }, '', 'seed')).toBe('context-editor: Still open: the task "T", the stage "S"; do not open them again.')
})

// ---- [SP_CTX_02_43] ApplyLine: the person's line after an apply (phase 28)

test('ApplyLine — рядок людини: applied count, freed tokens and sizes by the calibrated ratio or PLAIN_RATIO; failures counted; "" without an applied edit', async () => {
  const base = { applied: ['summarize a', 'collapse #2..#9', 'drop c'], failed: [] as string[], charsBefore: 600_000, charsAfter: 436_000 }
  // what is measured first, then what was freed
  expect(applyLine(base, 4)).toBe('applied 3 edit(s): conversation ~150k → ~109k tokens (freed ~41k)')
  // no ratio: PLAIN_RATIO (4 chars per token) and "approx.", as the report's estimate
  expect(applyLine(base)).toBe('applied 3 edit(s): conversation ~150k → ~109k tokens (approx.; freed ~41k)')
  expect(applyLine({ ...base, failed: ['drop z: call or result not found'] }, 3)).toBe('applied 3 edit(s), 1 not applied: conversation ~200k → ~145k tokens (freed ~55k)')
  // nothing freed (a describe adds words for the media it removes)
  expect(applyLine({ ...base, applied: ['describe #0'], charsAfter: 600_400 }, 4)).toBe('applied 1 edit(s): conversation ~150k → ~150k tokens')
  expect(applyLine({ ...base, applied: ['describe #0'], charsAfter: 600_400 })).toBe('applied 1 edit(s): conversation ~150k → ~150k tokens (approx.)')
  // freed rounds as the report's Estimate does (chars / ratio), not as a difference of rounded sizes
  const r = { applied: ['drop a'], failed: [], charsBefore: 7, charsAfter: 1 }
  expect(applyLine(r, 4)).toBe('applied 1 edit(s): conversation ~2 → ~0 tokens (freed ~2)')
  expect(estimate(6, 4)).toBe('~2 tokens')
  expect(applyLine({ ...base, applied: [], failed: ['x'] }, 4)).toBe('')
  expect([kilo(0), kilo(950), kilo(4210), kilo(9960), kilo(41_000), kilo(150_400)]).toEqual(['0', '950', '4.2k', '10k', '41k', '150k'])
})

// [SP_CTX_02_43] phase 29: the size by the API form, the host's attachments included
test('ApplyLine — розмова за API-поданням: 150 000 → 50 000 row chars, ratio 2.5, 250 000 API chars: ~100k → ~60k; without the API chars by the rows', async () => {
  const r = { applied: ['summarize a'], failed: [] as string[], charsBefore: 150_000, charsAfter: 50_000 }
  expect(applyLine(r, 2.5, 250_000)).toBe('applied 1 edit(s): conversation ~100k → ~60k tokens (freed ~40k)')
  expect(applyLine(r, 2.5)).toBe('applied 1 edit(s): conversation ~60k → ~20k tokens (freed ~40k)')
})

// ---- [SP_CTX_02_04] [SP_CTX_DEC_17] (A″) who wrote a replacement, and when (phase 19; phase 28: agent-first, no MARK)

test('ApplyEdits — хто написав заміну: each replacement opens with the agent\'s own context_edit call, without MARK; the listing still flags it', async () => {
  const input: SessionMessage[] = [
    { role: 'user', text: 'task', toolUses: [], handle: 'h0' },
    { role: 'assistant', text: 'wrong', toolUses: [], handle: 'h1' },
    use('a', 'Read', 'h2'),
    result('a', 'aaa', 'h3'),
    use('b', 'Read', 'h4'),
    result('b', 'bbb', 'h5'),
    use('c', 'Read', 'h6'),
    result('c', 'ccc', 'h7'),
  ]
  const { queued } = prepare(input, [
    { op: 'rewrite', index: 1, text: 'right' },
    { op: 'summarize', tool_use_id: 'a', summary: 'A holds K' },
    { op: 'collapse', from_index: 4, to_index: 7, summary: 'B and C' },
  ])
  const out = applyEdits(input, queued, '/s/1.json')
  expect(out.report.applied.length).toBe(3)
  const note = ' (original: /s/1.json, open with Read): '
  expect(out.rows[1]!.text).toBe(`Later, your context_edit rewrite call replaced the text of this row with your own rewrite${note}right`)
  expect(out.rows[3]!.toolResults![0]!.text).toBe(`${SUMMARIZED_OF}Read you had read here with your own summary${note}A holds K`)
  expect(SUMMARIZED_OF).toBe('Later, your context_edit summarize call replaced the full output of ')
  expect(out.rows[5]!.toolResults![0]!.text).toBe(`Later, your context_edit collapse call replaced these 4 rows you had read (Read ×2) with your own note${note}B and C`)
  for (const t of [out.rows[1]!.text, out.rows[3]!.toolResults![0]!.text, out.rows[5]!.toolResults![0]!.text]) expect(t.startsWith(MARK)).toBe(false)
  // the listing still flags every replaced row (isReplacementText)
  const page = listRows(out.rows, 0, 20)
  for (const i of [1, 3, 5]) expect(page).toContain(`#${i}*`)
})

// ---- [SP_CTX_02_04] [SP_CTX_DEC_22] FrozenPrefix and ResponseStart (phase 23)

const think = (h: string): SessionMessage => ({ role: 'assistant', text: '', toolUses: [], handle: h })
const say = (text: string, h: string): SessionMessage => ({ role: 'assistant', text, toolUses: [], handle: h })
const own = (id: string, h: string): SessionMessage => use(id, 'mcp__context-editor__context_list', h)
// one assistant message of the API form per response: its call ids and texts
const reply = (ids: string[], texts: string[] = []) => ({
  role: 'assistant',
  content: [{ type: 'thinking', thinking: '', signature: 's' }, ...texts.map(text => ({ type: 'text', text })), ...ids.map(id => ({ type: 'tool_use', id, name: 'Bash', input: {} }))],
})

// a turn of four responses: R1 (thinking, Read a), R2 (thinking, own context_list l),
// R3 (thinking, Bash b), R4 (thinking, Bash c), then the final text
function turn(): { rows: SessionMessage[]; api: unknown[] } {
  const rows = [
    { role: 'user' as const, text: 'task', toolUses: [], handle: 'p' },
    think('t1'),
    use('a', 'Read', 'ua'),
    result('a', BIG, 'ra'),
    think('t2'),
    own('l', 'ul'),
    result('l', 'listing', 'rl'),
    think('t3'),
    use('b', 'Bash', 'ub'),
    result('b', BIG, 'rb'),
    think('t4'),
    use('c', 'Bash', 'uc'),
    result('c', BIG, 'rc'),
    say('done', 'f'),
  ]
  return { rows, api: [{ role: 'user', content: 'task' }, reply(['a']), reply(['l']), reply(['b']), reply(['c']), reply([], ['done'])] }
}

test('ResponseStart — відповідь: the first row of the response that holds a row; a result row counts from its call; a prompt row is its own', async () => {
  const { rows, api } = turn()
  expect(responseStart(rows, 11, api)).toBe(10)
  expect(responseStart(rows, 12, api)).toBe(10)
  expect(responseStart(rows, 13, api)).toBe(13)
  expect(responseStart(rows, 0, api)).toBe(0)
  expect(responseStart(rows, rows.length, api)).toBe(rows.length)
})

test('ResponseStart — паралельні виклики «виклик, результат, виклик»: the API message joins the calls, so the start is the first call\'s response', async () => {
  const rows: SessionMessage[] = [
    { role: 'user', text: 'task', toolUses: [], handle: 'p' },
    say('earlier', 'e'),
    think('t'),
    use('a', 'Read', 'ua'),
    result('a', 'A', 'ra'),
    use('b', 'Read', 'ub'),
    result('b', 'B', 'rb'),
  ]
  const api = [{ role: 'user', content: 'task' }, reply([], ['earlier']), reply(['a', 'b'])]
  // "earlier" is a response of its own only by the API: by the rows it runs into the thinking row
  expect(responseStart(rows, 5, [{ role: 'user', content: 'task' }, reply(['a', 'b'])])).toBe(1)
  expect(responseStart(rows, 5, api)).toBe(1)
  // without a matching API message: the start of the stretch, after the prompt
  expect(responseStart(rows, 5, [])).toBe(1)
  // a text row that the API shows in an earlier response's message
  const late: SessionMessage[] = [{ role: 'user', text: 'task', toolUses: [], handle: 'p' }, use('a', 'Read', 'ua'), result('a', 'A', 'ra'), say('and so', 's')]
  expect(responseStart(late, 3, [reply(['a'], ['and so'])])).toBe(1)
  expect(responseStart(late, 3, [reply(['a']), reply([], ['and so'])])).toBe(3)
})

test('ResponseStart — текст після викликів (PL_AUD_CTX_P8): a text the API shows in the message of earlier calls joins their response, also when the next response follows it directly', async () => {
  // call a, its result, the text of the same response, then the next response (thinking, text) with no row between
  const rows: SessionMessage[] = [{ role: 'user', text: 'task', toolUses: [], handle: 'p' }, use('a', 'Read', 'ua'), result('a', 'A', 'ra'), say('and so', 's'), think('t'), say('next', 'n')]
  const api = [{ role: 'user', content: 'task' }, reply(['a'], ['and so']), { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'a', content: 'A' }] }, reply([], ['next'])]
  // the latest message of the run alone ("next") would start at "and so" and split the response of call a
  expect(responseStart(rows, 5, api)).toBe(1)
  expect(responseStart(rows, 3, api)).toBe(1)
  expect(responses(rows, api)).toEqual({ start: [0, 1, 1, 1, 1, 1], known: [true, true, true, true, true, true], floor: [0, 1, 1, 1, 1, 1], message: [undefined, 1, undefined, 1, undefined, 3] })
})

test('ResponseStart — порожній рядок без handle (PL_AUD_CTX_P8): no prompt, so the API message joins the calls on both sides of it; the stretch goes on', async () => {
  const { rows, api, callA, callB } = emptyRowBetweenCalls()
  expect(responseStart(rows, callB, api)).toBe(callA)
  expect(responseStart(rows, 3, api)).toBe(callA)
  // without the API form: the start of the stretch, after the prompt
  expect(responseStart(rows, callB, [])).toBe(1)
  expect(responses(rows).known.slice(callB, callB + 2)).toEqual([false, false])
  // the empty row no response pulled in is not known: the stretch, so FrozenPrefix never splits the calls' response at it
  expect(responses(rows).known[3]).toBe(false)
  expect(responseStart(rows, 3, [])).toBe(1)
  // the API form cut so that the calls' message is missing: the same
  const cut = api.slice(2)
  expect(responseStart(rows, 3, cut)).toBe(1)
  expect(responseStart(rows, callB, cut)).toBe(1)
  // pulled in by the calls' response, it is known as that response is
  expect(responses(rows, api).known[3]).toBe(true)
})

test('FrozenPrefix — неглибока правка: rows before the response of the first change come back as they came, thinking, own calls and result rows with their handle', async () => {
  const { rows, api } = turn()
  const queued = prepare(rows, [{ op: 'summarize', tool_use_id: 'c', summary: 'c ok' }]).queued
  const out = applyEdits(rows, queued, '/s/1.json', new Map(), new Set(), { freeze: { api } })
  expect(out.prefix).toBe(10)
  // the same objects, handle and all: the bytes of the prompt cache
  for (let i = 0; i < 10; i++) expect(out.rows[i]).toBe(rows[i]!)
  // the response of the edit is rebuilt: its thinking row went, the pair has the fresh id
  expect(out.rows[10]!.handle).toBeUndefined()
  expect(out.rows[10]!.toolUses[0]!.tool_use_id.startsWith('c_ce')).toBe(true)
  expect(out.rows[11]!.toolResults![0]!.text.startsWith(SUMMARIZED_OF)).toBe(true)
  expect(out.rows[12]!.handle).toBeUndefined()
  expect(out.rows.length).toBe(13)
  // DropOwnCalls keeps the own pair of the frozen prefix
  const frozen = new Set(rows.slice(0, out.prefix))
  const dropped = dropOwnCallsCounted(out.rows, new Set(), undefined, frozen)
  expect(dropped.removed).toBe(0)
  expect(dropped.rows.slice(0, 10)).toEqual(rows.slice(0, 10))
  expect(dropped.rows[5]).toBe(rows[5]!)
})

test('FrozenPrefix — без заморожування: without freeze (a seed, the callers outside a compaction) the stretch is rebuilt as before', async () => {
  const { rows } = turn()
  const queued = prepare(rows, [{ op: 'summarize', tool_use_id: 'c', summary: 'c ok' }]).queued
  const out = applyEdits(rows, queued, '/s/1.json')
  expect(out.prefix).toBe(0)
  // the thinking rows of the turn went, every assistant row of the stretch is rebuilt
  expect(out.rows.filter(r => r.role === 'assistant').every(r => r.handle === undefined)).toBe(true)
  expect(out.rows.length).toBe(10)
  expect(dropOwnCallsCounted(out.rows).removed).toBe(1)
})

test('FrozenPrefix — глибока правка і кілька правок: the earliest applied edit sets the prefix; a failed one does not', async () => {
  const { rows, api } = turn()
  const queued = prepare(rows, [
    { op: 'summarize', tool_use_id: 'c', summary: 'c' },
    { op: 'summarize', tool_use_id: 'a', summary: 'a' },
  ]).queued
  const both = applyEdits(rows, queued, '', new Map(), new Set(), { freeze: { api } })
  expect(both.prefix).toBe(1)
  expect(both.rows[0]).toBe(rows[0]!)
  // the summarize of a fails (its media is not archived): only c counts
  const failedA = applyEdits(rows, queued, '', new Map(), new Set([ownerKey({ tool_use_id: 'a' })]), { freeze: { api } })
  expect(failedA.report.failed.length).toBe(1)
  expect(failedA.prefix).toBe(10)
  // nothing applied: every row stays
  const none = applyEdits(rows, [], '', new Map(), new Set(), { freeze: { api } })
  expect(none.prefix).toBe(rows.length)
  expect(none.rows).toEqual(rows)
})

test('FrozenPrefix — collapse і rewrite: the first row of a collapse span, the row of a rewrite set the first change', async () => {
  const { rows, api } = turn()
  const collapse = prepare(rows, [{ op: 'collapse', from_index: 7, to_index: 9, summary: 'b done' }]).queued
  const c = applyEdits(rows, collapse, '', new Map(), new Set(), { freeze: { api } })
  expect(c.prefix).toBe(7)
  for (let i = 0; i < 7; i++) expect(c.rows[i]).toBe(rows[i]!)
  const rewrite = prepare(rows, [{ op: 'rewrite', index: 13, text: 'finished' }]).queued
  const r = applyEdits(rows, rewrite, '', new Map(), new Set(), { freeze: { api } })
  expect(r.prefix).toBe(13)
  for (let i = 0; i < 13; i++) expect(r.rows[i]).toBe(rows[i]!)
})

// ---- [SP_CTX_02_03] [SP_CTX_02_04] thinking-only rows as anchors (audit PL_AUD_CTX_P3, CF-3)

const bare = (text: string, role: 'user' | 'assistant' = 'assistant'): SessionMessage => ({ role, text, toolUses: [] })

test('PrepareEdits — рядок лише з thinking: a rewrite of it is refused; a collapse that ends on it is narrowed to the row before (NarrowEnd) with a NARROWED line; a range of such rows alone is refused; a collapse that starts on it is queued as written', async () => {
  const list = [bare('task', 'user'), bare(''), use('a', 'Read', 'h2'), result('a', 'x', 'h3'), bare('done'), bare('')]
  const { queued, errors, notes } = prepare(list, [
    { op: 'rewrite', index: 1, text: 't' },
    { op: 'collapse', from_index: 4, to_index: 5, summary: 's' },
    { op: 'collapse', from_index: 2, to_index: 5, summary: 's' },
    { op: 'collapse', from_index: 5, to_index: 5, summary: 's' },
    { op: 'collapse', from_index: 1, to_index: 4, summary: 's' },
  ])
  expect(errors).toEqual([
    'rewrite #1: row #1 cannot be tracked (no text, no tool call); use a neighbouring row',
    'collapse #5..#5: row #5 holds only thinking and cannot end a range; end it at a row with text or a tool call',
  ])
  expect(notes).toEqual([
    'Narrowed: collapse #4..#5 to #4..#4 (a row that holds only thinking cannot end a range).',
    'Narrowed: collapse #2..#5 to #2..#4 (a row that holds only thinking cannot end a range).',
  ])
  expect(queued.map(e => (e.op === 'collapse' ? [e.from_index, e.to_index] : e.op))).toEqual([[4, 4], [2, 4], [1, 4]])
  // the end anchor is the narrowed row's
  expect(queued[0]).toEqual(expect.objectContaining({ anchors: [fingerprint(list[4]!), fingerprint(list[4]!)] }))
  expect(queued[1]).toEqual(expect.objectContaining({ anchors: [fingerprint(list[2]!), fingerprint(list[4]!)] }))
  // the narrowed edit is the edit written with that end
  expect(queued[1]).toEqual(prepare(list, [{ op: 'collapse', from_index: 2, to_index: 4, summary: 's' }]).queued[0])
})

test('PrepareEdits — звуження і інші перевірки: a later refusal names the narrowed range beside its NARROWED line; BAD_KEEP and stale indexes come first, with the range as written and no line; several thinking rows at the end go together', async () => {
  const list = [bare('task', 'user'), bare(''), use('a', 'Read', 'h2'), result('a', 'x', 'h3'), bare('done'), bare(''), bare('')]
  // the narrowed range would replace row 0 of the conversation (HEAD_ROW)
  const head = prepare(list, [{ op: 'collapse', from_index: 0, to_index: 6, summary: 's' }])
  expect(head.queued).toEqual([])
  expect(head.errors.length).toBe(1)
  expect(head.errors[0]).toContain('collapse #0..#4: ')
  expect(head.notes).toEqual(['Narrowed: collapse #0..#6 to #0..#4 (a row that holds only thinking cannot end a range).'])
  // both ends move: the result of "a" without its call, the thinking rows
  const both = prepare(list, [{ op: 'collapse', from_index: 3, to_index: 6, summary: 's' }])
  expect(both.errors).toEqual([])
  expect(both.queued).toEqual([expect.objectContaining({ from_index: 4, to_index: 4 })])
  expect(both.notes).toEqual(['Narrowed: collapse #3..#6 to #4..#4 (a range holds each tool call together with its result and cannot end on a row that holds only thinking).'])
  const keep = prepare(list, [{ op: 'collapse', from_index: 4, to_index: 6, keep: [5], summary: 's' }])
  expect(keep.errors.length).toBe(1)
  expect(keep.errors[0]).toContain('collapse #4..#6: ')
  expect(keep.notes).toEqual([])
  const stale = prepare(list, [{ op: 'collapse', from_index: 4, to_index: 6, summary: 's' }], undefined, undefined, 'stale')
  expect(stale.errors).toEqual(['collapse #4..#6: stale'])
  expect(stale.notes).toEqual([])
  // out of range: nothing to narrow
  expect(prepare(list, [{ op: 'collapse', from_index: 4, to_index: 9, summary: 's' }]).notes).toEqual([])
  expect(narrowEnd(list, 4, 6)).toBe(4)
  expect(narrowEnd(list, 5, 6)).toBe(4)
  expect(narrowEnd(list, 2, 4)).toBe(4)
})

// [SP_CTX_02_03] NarrowSpan
test('PrepareEdits — звуження до цілих пар (NarrowSpan): a call without its result goes with all after it, a result without its call with all before it, to a fixpoint; the range is never widened; nothing left is refused with the pairing text on the range as written; "keep" rows left outside go from the edit', async () => {
  // 0 task, 1 plan, 2..3 the pair a, 4 call b, 5 call c, 6 result b, 7 result c, 8 done, 9 call d (no result yet: the call that lists the rows)
  const list = [bare('task', 'user'), bare('plan'), use('a', 'Read', 'ua'), result('a', 'x', 'ra'), use('b', 'Read', 'ub'), use('c', 'Read', 'uc'), result('b', 'x', 'rb'), result('c', 'x', 'rc'), bare('done'), use('d', 'Read', 'ud')]
  const pairs = 'a range holds each tool call together with its result'
  const spans = (from: number, to: number) => {
    const out = prepare(list, [{ op: 'collapse', from_index: from, to_index: to, summary: 's' }])
    return { range: out.queued.map(e => (e.op === 'collapse' ? [e.from_index, e.to_index] : [])), errors: out.errors, notes: out.notes }
  }
  // the end on a call with no result: the most frequent refusal of the closed sessions
  expect(spans(1, 9)).toEqual({ range: [[1, 8]], errors: [], notes: [`Narrowed: collapse #1..#9 to #1..#8 (${pairs}).`] })
  // the start on a result whose call lies before the range
  expect(spans(3, 8)).toEqual({ range: [[4, 8]], errors: [], notes: [`Narrowed: collapse #3..#8 to #4..#8 (${pairs}).`] })
  // inside a group of parallel calls: c has no result in the range, then b has none in what is left
  expect(spans(1, 6)).toEqual({ range: [[1, 3]], errors: [], notes: [`Narrowed: collapse #1..#6 to #1..#3 (${pairs}).`] })
  expect(spans(6, 8)).toEqual({ range: [[8, 8]], errors: [], notes: [`Narrowed: collapse #6..#8 to #8..#8 (${pairs}).`] })
  // whole pairs: as written, no line
  expect(spans(1, 8)).toEqual({ range: [[1, 8]], errors: [], notes: [] })
  expect(spans(4, 7)).toEqual({ range: [[4, 7]], errors: [], notes: [] })
  // nothing left: the refusal names the range as written, no line
  expect(spans(9, 9)).toEqual({ range: [], errors: ['collapse #9..#9: range #9..#9 splits a tool call from its result (d); widen or narrow it'], notes: [] })
  expect(spans(4, 5)).toEqual({ range: [], errors: ['collapse #4..#5: range #4..#5 splits a tool call from its result (b, c); widen or narrow it'], notes: [] })
  // the narrowed edit is the edit written with those bounds, anchors too
  expect(prepare(list, [{ op: 'collapse', from_index: 3, to_index: 9, summary: 's' }]).queued).toEqual(prepare(list, [{ op: 'collapse', from_index: 4, to_index: 8, summary: 's' }]).queued)
  expect(narrowSpan(list, 1, 9)).toEqual({ from: 1, to: 8, pairs: true, thinking: false })
  expect(narrowSpan(list, 1, 8)).toEqual({ from: 1, to: 8, pairs: false, thinking: false })
  expect(narrowSpan(list, 9, 9)).toBeUndefined()
  expect(narrowSpan(list, 5, 4)).toBeUndefined()
  // thinking before the open call: both reasons; a range of an open call and thinking alone leaves nothing
  const open = [bare('task', 'user'), bare('plan'), bare(''), use('d', 'Read', 'ud')]
  expect(narrowSpan(open, 1, 3)).toEqual({ from: 1, to: 1, pairs: true, thinking: true })
  expect(narrowSpan(open, 2, 3)).toBeUndefined()
  expect(prepare(open, [{ op: 'collapse', from_index: 2, to_index: 3, summary: 's' }]).errors).toEqual(['collapse #2..#3: range #2..#3 splits a tool call from its result (d); widen or narrow it'])
  // "keep": checked on the range as written; a kept row left outside goes from the edit
  const kept = [bare('task', 'user'), bare('plan'), bare('wait', 'user'), use('a', 'Read', 'ua'), result('a', 'x', 'ra'), bare('done'), use('d', 'Read', 'ud'), bare('more', 'user')]
  const out = prepare(kept, [{ op: 'collapse', from_index: 1, to_index: 7, keep: [2, 7], summary: 's' }])
  expect(out.errors).toEqual([])
  expect(out.queued).toEqual([expect.objectContaining({ from_index: 1, to_index: 5, keep: [2], anchors: [fingerprint(kept[1]!), fingerprint(kept[5]!), fingerprint(kept[2]!)] })])
  const none = prepare(kept, [{ op: 'collapse', from_index: 3, to_index: 7, keep: [7], summary: 's' }])
  expect(none.errors).toEqual([])
  expect(none.queued[0]).toEqual(expect.objectContaining({ from_index: 3, to_index: 5 }))
  expect('keep' in none.queued[0]!).toBe(false)
})

test('LocateSpan — згортання з thinking-початком на зсунутих рядках: the span is found from its last row; Locate alone would take the other thinking row at the old index', async () => {
  const list = [bare('task', 'user'), bare(''), use('a', 'Read', 'h2'), result('a', 'x', 'h3'), bare('done'), bare('next', 'user')]
  const edit = prepare(list, [{ op: 'collapse', from_index: 1, to_index: 4, summary: 'S' }]).queued
  // the view the seed applies to after a summary: three rows before, one a thinking row at #1
  const shifted = [bare('summary', 'user'), bare(''), bare('copy'), ...list].map((r, i) => ({ ...r, handle: `s${i}` }))
  const out = applyEdits(shifted, edit, '/archive.json')
  expect(out.report.applied).toEqual(['collapse #1..#4'])
  // four rows become a carrier pair
  expect(out.rows.length).toBe(shifted.length - 2)
  expect(out.rows.slice(0, 4)).toEqual(shifted.slice(0, 4))
  expect(out.report.originals[0]!.rows).toEqual(shifted.slice(4, 8))
})

// ---- [PL_AUD_CTX_P6] safety tests before the refactoring (CF-10, CF-14)

const hasMark = (list: readonly SessionMessage[]) => list.some(r => isReplacementText(r.text) || (r.toolResults ?? []).some(t => isReplacementText(t.text)))

// TST-14
test('ApplyEdits — collapse, якорі зникли: a queued collapse whose first row changed since it was queued fails "the rows it named are no longer there"; nothing is spliced', async () => {
  const input = rows()
  const { queued } = prepare(input, [{ op: 'collapse', from_index: 6, to_index: 8, summary: 'S' }])
  const changed = input.map((r, i) => (i === 6 ? { ...r, text: 'Another conclusion.' } : r))
  const out = applyEdits(changed, queued, '/archive.json')
  expect(out.report.applied).toEqual([])
  expect(out.report.failed).toEqual(['collapse #6..#8: the rows it named are no longer there'])
  expect(out.rows.length).toBe(9)
  expect(hasMark(out.rows)).toBe(false)
  expect(out.made).toEqual([])
})

// TST-14
test('ApplyEdits — collapse, зсунутий проміжок розриває пару: a call without its result came inside the span since it was queued; the collapse fails with the pairing error at the new indexes', async () => {
  const input = rows()
  const { queued } = prepare(input, [{ op: 'collapse', from_index: 6, to_index: 8, summary: 'S' }])
  // a parallel call d whose result stands after the span's last row
  const shifted = [...input.slice(0, 8), use('d', 'Bash', 'hd'), input[8]!, result('d', 'out', 'hr')]
  const out = applyEdits(shifted, queued, '/archive.json')
  expect(out.report.applied).toEqual([])
  expect(out.report.failed).toEqual(['collapse #6..#8: range #6..#9 splits a tool call from its result (d); widen or narrow it'])
  expect(out.rows.flatMap(r => r.toolUses.map(u => u.tool_use_id))).toEqual(['a', 'b', 'c', 'd'])
  expect(out.rows.flatMap(r => (r.toolResults ?? []).map(t => t.tool_use_id))).toEqual(['a', 'b', 'c', 'd'])
  expect(hasMark(out.rows)).toBe(false)
})

// TST-14
test('ApplyEdits — collapse, медіа не заархівовано: a span that folds a media owner (a pair or a prompt row) without an archived file fails "media could not be archived"; with the file, or with the prompt in "keep", it applies', async () => {
  const input = led()
  const { queued } = prepare(input, [{ op: 'collapse', from_index: 8, to_index: 10, summary: 'S' }])
  const pair = applyEdits(input, queued, '/archive.json', new Map(), new Set([ownerKey({ tool_use_id: 'c' })]))
  expect(pair.report.applied).toEqual([])
  expect(pair.report.failed).toEqual(['collapse #8..#10: media could not be archived'])
  expect(pair.rows[10]!.handle).toBe('h8')
  expect(pair.report.mediaFiles).toEqual([])
  const head = prepare(input, [{ op: 'collapse', from_index: 2, to_index: 3, summary: 'S' }]).queued
  const prompt = applyEdits(input, head, '/archive.json', new Map(), new Set([ownerKey({ row: 2 })]))
  expect(prompt.report.failed).toEqual(['collapse #2..#3: media could not be archived'])
  expect(prompt.rows[2]!.handle).toBe('h0')
  // [SP_FOLD_02_04] a collapse owns the media of the rows it folds only
  const around = prepare(input, [{ op: 'collapse', from_index: 2, to_index: 3, keep: [2], summary: 'S' }]).queued
  const keeping = applyEdits(input, around, '/archive.json', new Map(), new Set([ownerKey({ row: 2 })]))
  expect(keeping.report.failed).toEqual([])
  expect(keeping.report.applied).toEqual(['collapse #2..#3'])
  expect(keeping.rows[2]!.text).toBe('research task')
  const archived = applyEdits(input, queued, '/archive.json', new Map([[ownerKey({ tool_use_id: 'c' }), ['/m/c.png']]]), new Set([ownerKey({ tool_use_id: 'c' })]))
  expect(archived.report.applied).toEqual(['collapse #8..#10'])
  expect(archived.report.mediaFiles).toEqual(['/m/c.png'])
})

// TST-15
// [SP_CTX_DEC_47] a text over ADVISED_TEXT is queued: the length is advice, not a limit
test('PrepareEdits — форма правки: a non-object, a missing tool_use_id, from_index or index and an empty description are refused; a summary or text over ADVISED_TEXT is queued', async () => {
  const { queued, errors } = prepare(rows(), [
    null,
    7,
    { op: 'summarize', summary: 's' },
    { op: 'drop' },
    { op: 'collapse', to_index: 3, summary: 's' },
    { op: 'collapse', from_index: 1.5, to_index: 3, summary: 's' },
    { op: 'rewrite', text: 't' },
    { op: 'describe', description: 'd' },
    { op: 'summarize', tool_use_id: 'a', summary: 'x'.repeat(ADVISED_TEXT * 2) },
    { op: 'describe', index: 0, description: '' },
    { op: 'rewrite', index: 1, text: 'y'.repeat(ADVISED_TEXT * 2) },
    { op: 'collapse', from_index: 6, to_index: 8, summary: 'z'.repeat(ADVISED_TEXT * 2) },
  ])
  expect(errors).toEqual([
    'edit 1: edit must be an object',
    'edit 2: edit must be an object',
    'edit 3: tool_use_id is required',
    'edit 4: tool_use_id is required',
    'edit 5: from_index is required',
    'edit 6: from_index is required',
    'edit 7: index is required',
    'edit 8: index is required',
    'edit 10: description is required',
  ])
  expect(queued.map(e => e.op)).toEqual(['summarize', 'rewrite', 'collapse'])
})

// TST-16
test('PrepareEdits — ціль правки: an index out of range for rewrite and describe, describe of a result or an assistant row, and a ref that is not a string are refused', async () => {
  const raws = [
    { op: 'rewrite', index: 99, text: 't' },
    { op: 'rewrite', index: -1, text: 't' },
    { op: 'describe', index: 99, description: 'd' },
    { op: 'describe', index: 3, description: 'd' },
    { op: 'describe', index: 1, description: 'd' },
    { op: 'summarize', ref: 5, summary: 's' },
    { op: 'drop', ref: { id: 'a' } },
    { op: 'drop', ref: 'c9' },
    { op: 'drop', ref: 'c1', tool_use_id: 'a' },
  ]
  // the way context_edit takes: refs resolved first, then PrepareEdits
  const { edits } = resolveEditRefs(raws, NO_REFS, rows())
  const { queued, errors } = prepare(rows(), edits)
  const hint = '(marked calls carry a "[context-editor] id cN" line after their result)'
  expect(errors).toEqual([
    'rewrite #99: index out of range',
    'rewrite #-1: index out of range',
    'describe #99: index out of range',
    'describe #3: describe applies to a user prompt row; use summarize for tool results',
    'describe #1: describe applies to a user prompt row; use summarize for tool results',
    `edit 6: unknown ref 5 ${hint}`,
    `edit 7: unknown ref {"id":"a"} ${hint}`,
    `edit 8: unknown ref c9 ${hint}`,
    'edit 9: ref and tool_use_id are exclusive',
  ])
  expect(queued).toEqual([])
})

// TST-8
test('context_list — межі сторінки: a negative from starts at #0, a from past the end shows the last row, a count over MAX_LIST_COUNT is cut to it, a count that is not finite gives LIST_COUNT', async () => {
  const many: SessionMessage[] = Array.from({ length: 250 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', text: `r${i}`, toolUses: [] }))
  const shown = (text: string) => text.split('\n').filter(l => /^#\d+/.test(l)).map(l => l.split(' ')[0])
  const neg = listRows(rows(), -5, 2)
  expect(neg).toContain('Showing #0..#1 (oldest first)')
  expect(shown(neg)).toEqual(['#0', '#1'])
  const past = listRows(rows(), 99, 5)
  expect(past).toContain('Showing #8..#8 (oldest first)')
  expect(past).not.toContain('Next page')
  expect(shown(listRows(rows(), 2.7, 1.9))).toEqual(['#2'])
  expect(MAX_LIST_COUNT).toBe(200)
  const cut = listRows(many, 0, 1000)
  expect(cut).toContain('Showing #0..#199 (oldest first)')
  expect(cut).toContain('Next page: from=200.')
  expect(shown(cut).length).toBe(MAX_LIST_COUNT)
  const nan = listRows(many, 0, Number.NaN)
  expect(shown(nan).length).toBe(LIST_COUNT)
  expect(nan).toContain(`Next page: from=${LIST_COUNT}.`)
  expect(listRows([], 0, 5)).toBe('0 rows.')
})

// TST-12, ARCH-20: the id factory of ApplyOptions
test('ApplyEdits — newId: a factory in the options names every edited call (summarize and the collapse carrier); made, renamed and the rows carry those ids', async () => {
  const input = rows()
  const { queued } = prepare(input, [
    { op: 'summarize', tool_use_id: 'a', summary: 'A' },
    { op: 'collapse', from_index: 6, to_index: 8, summary: 'C' },
  ])
  let n = 0
  const out = applyEdits(input, queued, '', new Map(), new Set(), { newId: id => `${id}_n${++n}` })
  expect(out.report.applied).toEqual(['collapse #6..#8', 'summarize a'])
  // the plan runs from the end: the collapse takes the first id
  expect(out.made.map(m => m.resultId)).toEqual(['c_n1', 'a_n2'])
  expect([...out.renamed]).toEqual([['a', 'a_n2']])
  const ids = out.rows.flatMap(r => r.toolUses.map(u => u.tool_use_id))
  expect(ids).toEqual(['a_n2', 'b', 'c_n1'])
  expect(out.rows.flatMap(r => (r.toolResults ?? []).map(t => t.tool_use_id))).toEqual(ids)
})

// TST-12: uniqueness without the factory
test('FreshId — унікальність: two ids made for the same base differ; every edited call of one batch gets its own id, paired with its result', async () => {
  const one = freshId('toolu_01')
  const two = freshId('toolu_01')
  expect(one === two).toBe(false)
  expect(/^toolu_01_ce[0-9a-z]+$/.test(one)).toBe(true)
  const input = [...rows(), ...parallel()]
  const { queued } = prepare(input, [
    { op: 'summarize', tool_use_id: 'a', summary: 'A' },
    { op: 'summarize', tool_use_id: 'b', summary: 'B' },
    { op: 'summarize', tool_use_id: 'p', summary: 'P' },
    { op: 'summarize', tool_use_id: 'q', summary: 'Q' },
    { op: 'collapse', from_index: 6, to_index: 8, summary: 'C' },
  ])
  const out = applyEdits(input, queued, '')
  expect(out.report.applied.length).toBe(5)
  const fresh = out.made.map(m => m.resultId!)
  expect(new Set(fresh).size).toBe(5)
  const uses = out.rows.flatMap(r => r.toolUses.map(u => u.tool_use_id))
  expect(new Set(uses).size).toBe(uses.length)
  expect([...uses].sort()).toEqual([...out.rows.flatMap(r => (r.toolResults ?? []).map(t => t.tool_use_id))].sort())
})

// ---- [SP_CTX_02_04] [PL_AUD_CTX_P11] RowIndex (CF-23)

test('RowIndex — ті самі відповіді, що й скан: Locate, LocateSpan, TouchedBy and the pair lookup give on the index what they give on the rows, repeated and thinking-only rows too', async () => {
  const think: SessionMessage = { role: 'assistant', text: '', toolUses: [] }
  const rows: SessionMessage[] = [prompt('p'), replyRow('same'), useRow('a'), result('a'), think, replyRow('same'), useRow('b'), result('b'), think, prompt('q'), result('a')]
  const ix = indexRows(rows)
  for (const id of ['a', 'b', 'zz']) {
    expect(ix.useAt(id)).toBe(findToolUse(rows, id))
    expect(ix.resultAt(id)).toBe(findToolResult(rows, id))
  }
  // the scan Locate was before the index: hint first, else the one match
  const scan = (anchor: string, hint: number) => {
    if (rows[hint] && fingerprint(rows[hint]!) === anchor) return hint
    const hits = rows.flatMap((r, i) => (fingerprint(r) === anchor ? [i] : []))
    return hits.length === 1 ? hits[0]! : -1
  }
  for (const [i, r] of rows.entries())
    for (const hint of [i, 0, 99, -1]) expect(locate(rows, fingerprint(r), hint, ix)).toBe(scan(fingerprint(r), hint))
  expect(locate(rows, 'user||gone', 3, ix)).toBe(-1)
  const span = { anchor: fingerprint(rows[4]!), hint: 4 }
  const end = { anchor: fingerprint(rows[7]!), hint: 7 }
  expect(locateSpan(rows, span, end, ix)).toEqual(locateSpan(rows, span, end))
  for (const edit of [
    { op: 'drop' as const, tool_use_id: 'a' },
    { op: 'summarize' as const, tool_use_id: 'b', summary: 's' },
    { op: 'drop' as const, tool_use_id: 'zz' },
    { op: 'collapse' as const, from_index: 4, to_index: 7, summary: 's', anchors: [span.anchor, end.anchor] },
    { op: 'rewrite' as const, index: 5, text: 't', anchors: [fingerprint(rows[5]!)] },
  ])
    expect(touchedBy(rows, edit, ix)).toEqual(touchedBy(rows, edit))
})

test('Snapshot — одне читання на подію: CurrentRows, Key() and the API form are read once for any number of steps; a failed read is not kept', async () => {
  const reads = { view: 0, api: 0 }
  let fail = true
  const snap = snapshotOf({
    view: async () => {
      reads.view++
      if (fail) throw new Error('busy')
      return { transcript: [], rows: [prompt('p')], key: 's|' }
    },
    api: async () => (reads.api++, []),
  })
  await expect(snap.rows()).rejects.toThrow('busy')
  fail = false
  const [rows, key, view] = await Promise.all([snap.rows(), snap.key(), snap.view()])
  expect(rows.length).toBe(1)
  expect(key).toBe('s|')
  expect(view.rows).toBe(rows)
  await snap.api()
  await snap.api()
  expect(reads).toEqual({ view: 2, api: 1 })
})

// ---- [SP_CTX_02_48] phase 32: ToolRefText; [SP_CTX_01_05] PULLED_TEXT

const toolSearchApi = (id: string, names: string[]) => [
  { role: 'user', content: 'go' },
  { role: 'assistant', content: [{ type: 'tool_use', id, name: 'ToolSearch', input: { query: 'select:WebFetch' } }] },
  { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: names.map(tool_name => ({ type: 'tool_reference', tool_name })) }] },
]

test('ToolRefText — ToolSearch: an empty result names the tools the API form shows; a text stays; a call outside the API form stays empty', () => {
  const { toolRefs } = collectMedia(toolSearchApi('ts', ['WebFetch']), [])
  expect([...toolRefs]).toEqual([['ts', ['WebFetch']]])
  expect(toolRefText({ tool_use_id: 'ts', text: '', isError: false }, toolRefs)).toBe(toolRefWords(['WebFetch']))
  expect(toolRefWords(['WebFetch', 'Grep'])).toBe(`${MARK} ToolSearch loaded: WebFetch, Grep. A rebuilt result cannot carry the loaded schemas: call these tools by name, or search again if a call fails.`)
  expect(toolRefText({ tool_use_id: 'ts', text: 'No tools found', isError: false }, toolRefs)).toBe('No tools found')
  expect(toolRefText({ tool_use_id: 'other', text: '', isError: false }, toolRefs)).toBe('')
})

test('ApplyEdits — результат ToolSearch: an untouched ToolSearch result rebuilt by rule SP_CTX_DEC_02 gets TOOLREF_TEXT, no edit needed', () => {
  const rows: SessionMessage[] = [
    prompt('go', 'p'),
    useRow('ts', 'ToolSearch', 'h1'),
    result('ts', '', 'h2'),
    useRow('a', 'Read', 'h3'),
    result('a', 'x'.repeat(5000), 'h4'),
  ]
  const api = [...toolSearchApi('ts', ['WebFetch']), { role: 'assistant', content: [{ type: 'tool_use', id: 'a', name: 'Read', input: {} }] }, { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'a', content: 'x' }] }]
  const { knownResults, toolRefs } = collectMedia(api, rows)
  const out = applyEdits(rows, [{ op: 'summarize', tool_use_id: 'a', summary: 's' }], '/a.json', new Map(), new Set(), { knownResults, toolRefs })
  const ts = out.rows.find(r => r.toolResults?.some(t => t.tool_use_id === 'ts'))!
  expect(ts.handle).toBeUndefined()
  expect(ts.toolResults![0]!.text).toBe(toolRefWords(['WebFetch']))
})

test('FormatReport — PULLED_TEXT: last, only when an edit applied', () => {
  const base = { applied: ['summarize a'], failed: [], charsBefore: 100, charsAfter: 50, originals: [], produced: [], notesDropped: [], ownCallsRemoved: 0, mediaFiles: [] }
  expect(formatReport({ ...base, pulledDropped: 3 }, '', 'compaction').endsWith(pulledWords(3))).toBe(true)
  expect(pulledWords(3)).toBe('3 row(s) that resuming the session had loaded a second time were dropped first.')
  expect(formatReport({ ...base, applied: [], pulledDropped: 3 }, '', 'compaction')).not.toContain('resuming')
  expect(formatReport(base, '', 'compaction')).not.toContain('resuming')
})

test('CheckPairs — ремонт: a row with a handle may be blank or hold a handle; without handles allowed, a handle refuses', () => {
  const rows = [prompt('', 'p'), useRow('a', 'Bash'), result('a', 'out')]
  expect(checkPairs(rows, true)).toBeUndefined()
  expect(checkPairs(rows, false)).toBe('row 0: holds a handle')
  expect(checkPairs([prompt('go'), useRow('a', 'Bash'), prompt('next'), result('a', 'out')], true)).toBe('row 1: call a has no result before the next prompt')
})

// ---- [SP_CTX_02_64] TraceOwnCalls (phase 42)

const ownCall = (id: string, tool: string, input: unknown, h?: string): SessionMessage => ({
  role: 'assistant',
  text: '',
  toolUses: [{ tool_use_id: id, tool: `mcp__context-editor__${tool}`, input: input as Record<string, unknown> }],
  ...(h ? { handle: h } : {}),
})

test('TraceText — §05_05: an open of a stage and a context_edit with three edits give one line; each tool by its input, in order of its first call; at most MAX_TRACE', async () => {
  const u = (tool: string, input: unknown) => ownCall('x', tool, input).toolUses[0]!
  expect(traceText([u('context_tag', { tags: [{ op: 'open', stage: 'x' }] }), u('context_edit', { edits: [{}, {}, {}] })])).toBe(
    `${TRACE_OPENER}; you had called mcp__context-editor__context_tag to open stage "x", mcp__context-editor__context_edit with 3 edit(s).`,
  )
  const all = traceText([
    u('context_list', { count: 0 }),
    u('context_tag', { tags: [{ op: 'close' }, { op: 'add', kind: 'pin' }, { op: 'add', kind: 'pin' }, { op: 'remove' }] }),
    u('context_list', {}),
    u('context_note', { notes: [{ op: 'add' }, { op: 'add' }, { op: 'remove' }] }),
    u('context_edit', { edits: [{}] }),
    u('context_edit', { edits: [{}, {}] }),
    u('context_handoff', {}),
  ])
  expect(all).toBe(
    `${TRACE_OPENER}; you had called mcp__context-editor__context_list 2 times, mcp__context-editor__context_tag to close the stage, add 2 pin tag(s), remove 1 tag(s), mcp__context-editor__context_note (2 added, 1 removed), mcp__context-editor__context_edit with 3 edit(s), mcp__context-editor__context_handoff.`,
  )
  // a refused call is named by its input too; a bad input names the tool alone
  expect(traceText([u('context_tag', 'bad'), u('context_edit', null)])).toBe(`${TRACE_OPENER}; you had called mcp__context-editor__context_tag, mcp__context-editor__context_edit with 0 edit(s).`)
  const long = traceText([u('context_tag', { tags: Array.from({ length: 30 }, (_, i) => ({ op: 'open', stage: `stage number ${i}` })) })])
  expect(long.length).toBe(MAX_TRACE)
  expect(long.endsWith('…')).toBe(true)
  // [SP_CTX_02_64] whole items only: the items past MAX_TRACE go as "…", no tool name is split
  const busy = traceText([
    u('context_list', {}), u('context_list', {}), u('context_list', {}),
    u('context_tag', { tags: [{ op: 'open', stage: 'a stage with a rather long name for the trace' }, { op: 'close' }, { op: 'add', kind: 'pin' }] }),
    u('context_edit', { edits: [{}] }),
    u('context_note', { notes: [{ op: 'add' }] }),
    u('context_recall', {}),
    u('context_helper', {}),
  ])
  expect(busy.length <= MAX_TRACE - 1).toBe(true)
  expect(busy.endsWith(', ….')).toBe(true)
  for (const part of busy.slice(busy.indexOf('you had called ') + 15, -1).split(', ').filter(p => p.startsWith('mcp__'))) expect(/^mcp__context-editor__context_(list|tag|edit|note|recall|helper)\b/.test(part)).toBe(true)
  expect(busy.includes('mcp__context-editor__context_helper')).toBe(false)
})

test('TraceOwnCalls — один рядок на відрізок: two stretches with own pairs get one trace row each, right before the first removed call; a stretch without one gets none', async () => {
  const input: SessionMessage[] = [
    { role: 'user', text: 'one', toolUses: [], handle: 'p0' },
    ownCall('l1', 'context_list', {}, 'u1'),
    result('l1', 'listing', 'r2'),
    useRow('a', 'Read'),
    result('a', 'A', 'r4'),
    ownCall('t1', 'context_tag', { tags: [{ op: 'close' }] }, 'u5'),
    result('t1', 'closed', 'r6'),
    { role: 'user', text: 'two', toolUses: [], handle: 'p7' },
    useRow('b', 'Read'),
    result('b', 'B', 'r9'),
    { role: 'user', text: 'three', toolUses: [], handle: 'p10' },
    ownCall('e1', 'context_edit', { edits: [{}, {}] }, 'u11'),
    result('e1', 'queued', 'r12'),
  ]
  const { rows: out, removed } = dropOwnCallsCounted(input)
  expect(removed).toBe(3)
  const traces = out.map((r, i) => [i, r.text] as const).filter(([, t]) => t.startsWith(TRACE_OPENER))
  expect(traces).toEqual([
    [1, `${TRACE_OPENER}; you had called mcp__context-editor__context_list, mcp__context-editor__context_tag to close the stage.`],
    [8, `${TRACE_OPENER}; you had called mcp__context-editor__context_edit with 2 edit(s).`],
  ])
  expect(out[1]!.role).toBe('assistant')
  expect(out[1]!.handle).toBeUndefined()
  expect(out[1]!.toolUses).toEqual([])
  expect(out.map(r => r.text)).toEqual(['one', traces[0]![1], '', '', 'two', '', '', 'three', traces[1]![1]])
})

test('TraceOwnCalls — збережені пари (§05_06): own pairs of the frozen prefix and beside media stay, and their stretch gets no trace row', async () => {
  const input: SessionMessage[] = [
    { role: 'user', text: 'task', toolUses: [], handle: 'p0' },
    ownCall('l1', 'context_list', {}, 'u1'),
    result('l1', 'listing', 'r2'),
    { role: 'user', text: 'next', toolUses: [], handle: 'p3' },
    { role: 'assistant', text: '', handle: 'u4', toolUses: [{ tool_use_id: 'n1', tool: 'mcp__context-editor__context_note', input: {} }, { tool_use_id: 'shot', tool: 'Read', input: {} }] },
    { role: 'user', text: '', handle: 'r5', toolUses: [], toolResults: [{ tool_use_id: 'n1', text: 'noted', isError: false }, { tool_use_id: 'shot', text: '', isError: false }] },
  ]
  const frozen = new Set(input.slice(0, 3))
  const out = dropOwnCallsCounted(input, new Set([ownerKey({ tool_use_id: 'shot' })]), undefined, frozen)
  expect(out.removed).toBe(0)
  expect(out.rows.some(r => r.text.startsWith(TRACE_OPENER))).toBe(false)
  // without the prefix the first stretch gets its trace; the media stretch still none
  const open = dropOwnCallsCounted(input, new Set([ownerKey({ tool_use_id: 'shot' })]))
  expect(open.rows.filter(r => r.text.startsWith(TRACE_OPENER)).map(r => r.text)).toEqual([`${TRACE_OPENER}; you had called mcp__context-editor__context_list.`])
})

// ---- [SP_CTX_02_63] DependencyCheck (phase 42)

test('Fragments: quoted spans, identifiers, tokens of letters and digits, paths and URLs, long or decimal numbers; distinct, in text order, DEP_MIN..DEP_MAX chars, at most MAX_DEP_FRAGMENTS', async () => {
  const text = 'Set "retry budget" in KEY_0042 and ABC123 = secret-value-9f3a2b, 1d93cde7c71be664; see docs/x.md, /etc/hosts, https://ex.com/a?b=1 and `run it`. Took 12.75 s, 1234567 rows, 45.25% hit, 42 and 2026. "ab" «довге слово тут» KEY_0042 again'
  expect(fragments(text)).toEqual(['retry budget', 'KEY_0042', 'ABC123', 'secret-value-9f3a2b', '1d93cde7c71be664', 'docs/x.md', '/etc/hosts', 'https://ex.com/a?b=1', 'run it', '1234567', '45.25%', 'довге слово тут'])
  // 12.75 is 5 chars, under DEP_MIN; a quoted span over DEP_MAX is left out
  expect(fragments(`"${'y'.repeat(DEP_MAX + 1)}" "${'z'.repeat(DEP_MAX)}"`)).toEqual(['z'.repeat(DEP_MAX)])
  expect(fragments(Array.from({ length: 150 }, (_, i) => `ID_${i}x`).join(' ')).length).toBe(MAX_DEP_FRAGMENTS)
})

function quotedLater(): SessionMessage[] {
  return [
    { role: 'user', text: 'find the key', toolUses: [] },
    { role: 'assistant', text: '', toolUses: [{ tool_use_id: 'a', tool: 'Read', input: { file_path: '/p/keys.txt' } }] },
    { role: 'user', text: '', toolUses: [], toolResults: [{ tool_use_id: 'a', text: 'KEY_0042 = 2c5f\nTOKEN_X = shared_one', isError: false }] },
    { role: 'assistant', text: '', toolUses: [{ tool_use_id: 'b', tool: 'Bash', input: { command: 'echo shared_one' } }] },
    { role: 'user', text: '', toolUses: [], toolResults: [{ tool_use_id: 'b', text: 'ok', isError: false }] },
    { role: 'assistant', text: 'The key is KEY_0042; shared_one is used too.', toolUses: [] },
  ]
}

test('DependencyCheck — §05_05: an identifier of the original only in a later text of the agent is a hit; the same fragment in another row outside the target is none', async () => {
  const rows = quotedLater()
  const hits = dependencyHits(rows, { op: 'summarize', tool_use_id: 'a', summary: 's' })
  expect(hits).toEqual({ rows: [5], examples: ['KEY_0042'] })
  // TOKEN_X is in no later text; shared_one stays in the Bash input
  expect(dependencyNote('summarize a', 'summarize', hits)).toBe(
    'Note: summarize a — facts from it are quoted in your later text #5 (e.g. "KEY_0042"); after the edit only your replacement holds their source: keep them in it.',
  )
  expect(dependencyNote('drop a', 'drop', hits)).toContain('after the edit no row holds their source: summarize it instead to keep them.')
  // the later text is itself a replacement: no hit
  const replaced = rows.map((r, i) => (i === 5 ? { ...r, text: `${REWRITTEN}: The key is KEY_0042.` } : r))
  expect(dependencyHits(replaced, { op: 'summarize', tool_use_id: 'a', summary: 's' })).toEqual({ rows: [], examples: [] })
  // the fragment stands in a prompt too: another source, no hit
  const said = rows.map((r, i) => (i === 0 ? { ...r, text: 'find KEY_0042' } : r))
  expect(dependencyHits(said, { op: 'summarize', tool_use_id: 'a', summary: 's' }).examples).toEqual([])
  // live run of phase 42: the value is quoted, the key also stands in the prompt;
  // the value sits past MAX_DEP_FRAGMENTS filler tokens of the original
  const filler = Array.from({ length: 150 }, (_, i) => `ID_${i}x = 0f${i}aa`).join('\n')
  const big: SessionMessage[] = [
    { role: 'user', text: 'the value of KEY_7781?', toolUses: [] },
    rows[1]!,
    { role: 'user', text: '', toolUses: [], toolResults: [{ tool_use_id: 'a', text: `${filler}\nKEY_7781 = secret-value-9f3a2b`, isError: false }] },
    { role: 'assistant', text: '**KEY_7781:** `secret-value-9f3a2b` (from cfg.txt, line 173).', toolUses: [] },
  ]
  expect(dependencyHits(big, { op: 'summarize', tool_use_id: 'a', summary: 'config file' })).toEqual({ rows: [3], examples: ['secret-value-9f3a2b'] })
})

// [SP_HELP_02_05] a question pair quotes from the folds' archives, as a
// recall pair holds a level: it is no other source of a fragment
test('DependencyCheck — пара питання: a verified quote in a helper pair is no other source; the later text of the agent is still a hit', () => {
  const asked: SessionMessage[] = [
    { role: 'assistant', text: '', toolUses: [{ tool_use_id: 'h', tool: HELPER_CALL, input: { op: 'ask', folds: ['f1'], question: 'which key?' } }] },
    { role: 'user', text: '', toolUses: [], toolResults: [{ tool_use_id: 'h', text: `${ASKED_HEAD}fold(s) f1 — …\nVerified quotes:\nf1 #2 [external: Read cfg]: "KEY_0042 = 2c5f"`, isError: false }] },
  ]
  const rows = [...quotedLater(), ...asked]
  expect(dependencyHits(rows, { op: 'summarize', tool_use_id: 'a', summary: 's' })).toEqual({ rows: [5], examples: ['KEY_0042'] })
  // the same text in a result of another tool is another source
  const bash = rows.map(r => ({ ...r, toolUses: r.toolUses.map(u => (u.tool_use_id === 'h' ? { ...u, tool: 'Bash' } : u)) }))
  expect(dependencyHits(bash, { op: 'summarize', tool_use_id: 'a', summary: 's' }).examples).toEqual([])
})

test('DependencyCheck — ціль за операцією: summarize keeps the call input as a source, drop takes it with the result; a collapse takes texts, inputs and results of its span', async () => {
  const rows = quotedLater()
  rows[5] = { ...rows[5]!, text: 'Read /p/keys.txt: KEY_0042.' }
  expect(dependencyHits(rows, { op: 'summarize', tool_use_id: 'a', summary: 's' }).examples).toEqual(['KEY_0042'])
  expect(dependencyHits(rows, { op: 'drop', tool_use_id: 'a' }).examples).toEqual(['/p/keys.txt', 'KEY_0042'])
  const span = { op: 'collapse' as const, from_index: 1, to_index: 4, summary: 's' }
  expect(dependencyHits(rows, span).examples).toEqual(['/p/keys.txt', 'KEY_0042'])
  // the later text inside the span is no later text
  expect(dependencyHits(rows, { ...span, to_index: 5 })).toEqual({ rows: [], examples: [] })
  // an unknown target: nothing
  expect(dependencyHits(rows, { op: 'summarize', tool_use_id: 'zz', summary: 's' })).toEqual({ rows: [], examples: [] })
})

test('ApplyEdits — quoted: a summarize and a collapse marked quoted say "which you quoted from later"; unmarked ones do not', async () => {
  const input = rows()
  const marked = applyEdits(input, [{ op: 'summarize', tool_use_id: 'a', summary: 's', quoted: true }], '/s/1.json')
  expect(marked.rows[3]!.toolResults![0]!.text.startsWith(`${SUMMARIZED_OF}WebSearch you had read here, which you quoted from later, with your own summary`)).toBe(true)
  const span = prepare(input, [{ op: 'collapse', from_index: 4, to_index: 5, summary: 's' }]).queued[0]!
  const folded = applyEdits(input, [{ ...span, quoted: true }], '/s/1.json')
  expect(folded.rows.some(r => (r.toolResults ?? []).some(t => t.text.includes('rows you had read (WebFetch), which you quoted from later, with your own note')))).toBe(true)
  const plainOut = applyEdits(input, prepare(input, [{ op: 'summarize', tool_use_id: 'a', summary: 's' }]).queued, '/s/1.json')
  expect(plainOut.rows[3]!.toolResults![0]!.text).not.toContain('quoted')
})

test('TraceOwnCalls — у відповіді з викликом, що лишається: a kept call before the removed own call in one response: the trace folds into the rebuilt call row (MergeCallRows), never between a call and its result', async () => {
  const input: SessionMessage[] = [
    { role: 'user', text: 'task', toolUses: [], handle: 'p0' },
    { role: 'assistant', text: '', toolUses: [{ tool_use_id: 'y', tool: 'Read', input: {} }], handle: 'u1' },
    ownCall('x', 'context_list', {}, 'u2'),
    result('y', 'Y', 'r3'),
    result('x', 'listing', 'r4'),
  ]
  const { rows: out } = dropOwnCallsCounted(input)
  out.forEach((r, i) => {
    for (const u of r.toolUses) expect((out[i + 1]!.toolResults ?? []).some(t => t.tool_use_id === u.tool_use_id)).toBe(true)
  })
  const traceAt = out.findIndex(r => r.text.includes(TRACE_OPENER))
  expect(out[traceAt]!.toolUses.map(u => u.tool_use_id)).toEqual(['y'])
  expect((out[traceAt + 1]!.toolResults ?? []).map(t => t.tool_use_id)).toEqual(['y'])
})

test('TraceText — open без назви: a refused open with no string stage reads "open a stage"', async () => {
  expect(traceText([ownCall('x', 'context_tag', { tags: [{ op: 'open' }] }).toolUses[0]!])).toBe(`${TRACE_OPENER}; you had called mcp__context-editor__context_tag to open a stage.`)
})

test('DependencyCheck — проза й значення входу: a trailing comma and markdown emphasis leave the fragment; a drop matches the input values, not their JSON escapes; a long hyphen run stays fast', async () => {
  expect(fragments('Saw 1234567, then **/home/u/a.ts** and **KEY_0042**.')).toEqual(['1234567', '/home/u/a.ts', 'KEY_0042'])
  const rows: SessionMessage[] = [
    { role: 'user', text: 'run it', toolUses: [] },
    { role: 'assistant', text: '', toolUses: [{ tool_use_id: 'a', tool: 'Bash', input: { command: 'type "C:\\tmp\\x_y1.txt"' } }] },
    { role: 'user', text: '', toolUses: [], toolResults: [{ tool_use_id: 'a', text: 'ok', isError: false }] },
    { role: 'assistant', text: 'I ran `type "C:\\tmp\\x_y1.txt"` on x_y1.', toolUses: [] },
  ]
  expect(dependencyHits(rows, { op: 'drop', tool_use_id: 'a' }).examples).toEqual(['type "C:\\tmp\\x_y1.txt"'])
  const started = Date.now()
  fragments('a-'.repeat(20000))
  expect(Date.now() - started).toBeLessThan(500)
})
