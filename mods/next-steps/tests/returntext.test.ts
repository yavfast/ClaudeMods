// [PL_NEXT_P4] [SP_NEXT_02_07] [SP_NEXT_01_06] ReturnText — the row of [SP_NEXT_05_01] «обрізання й журнал» (a value
// of 30 000 characters with 300 log lines, `throw 'x'`, an UNAWAITED text of 1 000 characters) and the parts of the
// text: each header, DROPPED, LOGGED, RETURNED and RETURNED_NOTHING; the cut keeps the header and the fixed lines and
// counts what it cut, a lower bound when a part was built only to its bound; a log line's build is bounded.

import { expect, test } from 'claude-code/testing'
import { returnText, stopHeader, unawaitedLines, type ReturnInput } from '../hooks/returntext'
import { cut, cutAtLeast, MAX_RETURN_CHARS, PREVIEW_CHARS, STOP_REASONS, noTool } from '../hooks/texts'
import { codePoints, ErrorValue, logLine, ScriptObject, type Value } from '../hooks/values'

const input = (end: ReturnInput['end'], more: Partial<ReturnInput> = {}): ReturnInput => ({
  end,
  calls: 2,
  unawaited: [],
  logs: [],
  logsDropped: 0,
  ...more,
})

test('a value of 30 000 characters and 300 log lines: the value is cut first, the log and its more-lines line stay', () => {
  const logs = Array.from({ length: 200 }, (_, i) => `line ${i}`)
  const text = returnText(input({ kind: 'ended', value: 'v'.repeat(30_000) }, { logs, logsDropped: 100 }))
  const lines = text.split('\n')
  expect(lines[0]).toBe('next-steps: your plan ended after 2 call(s).')
  expect(lines[1]).toBe('Logged:')
  expect(lines.slice(2, 202)).toEqual(logs)
  expect(lines[202]).toBe('(100 more lines not shown)')
  expect(lines[203]).toBe('Returned:')
  expect(codePoints(text)).toBeLessThanOrEqual(MAX_RETURN_CHARS)
  // the count is exact: the full text less what was kept
  const full = ['next-steps: your plan ended after 2 call(s).', 'Logged:', ...logs, '(100 more lines not shown)', 'Returned:', 'v'.repeat(30_000)].join('\n')
  const kept = lines.slice(0, -1).join('\n')
  expect(lines[lines.length - 1]).toBe(cut(full.length - kept.length))
})

test('throw of a value that is no error: THREW_VALUE; an error: THREW; DROPPED lists the calls that did not run', () => {
  expect(returnText(input({ kind: 'threw', value: 'x', line: 1, dropped: [] }, { calls: 0 }))).toBe(
    'next-steps: your plan threw after 0 call(s) a value that is not an error: x (line 1).',
  )
  const err = new ErrorValue('TypeError', 'TypeError', 'a is not a function')
  expect(returnText(input({ kind: 'threw', value: err, line: 3, dropped: [{ no: 3, tool: 'Bash' }, { no: 4, tool: 'Read' }] }))).toBe(
    'next-steps: your plan threw after 2 call(s): TypeError: a is not a function (line 3).\nCall(s) 3 (Bash), 4 (Read) did not run: the plan threw first.',
  )
})

test('UNAWAITED: the text is cut to PREVIEW_CHARS; UNAWAITED_TASK names the line', () => {
  const long = new ErrorValue('ShellError', 'ShellError', 'm'.repeat(1_000))
  const [call, task] = unawaitedLines([{ no: 2, tool: 'Bash', error: long }], [{ line: 7, error: 'boom' }])
  expect(call).toBe(`Call 2 (Bash), which the plan did not await, failed: ${('ShellError: ' + 'm'.repeat(1_000)).slice(0, PREVIEW_CHARS)}…`)
  expect(task).toBe('An async call or Promise.all on line 7, which the plan did not await, failed: boom')
  expect(returnText(input({ kind: 'ended', value: undefined }, { unawaited: [task as string] }))).toBe(
    `next-steps: your plan ended after 2 call(s).\n${task}\nReturned nothing.`,
  )
})

test('headers of a stop: with a place and without; RETURNED shows a value as JSON with indent 2', () => {
  expect(stopHeader({ kind: 'denied', place: 'at', no: 3, tool: 'Bash', reason: null })).toBe(
    `next-steps: your plan stopped at call 3 (Bash): ${STOP_REASONS.get('denied')}. The rest of it did not run.`,
  )
  expect(stopHeader({ kind: 'refused', place: 'before', no: 1, tool: 'Nope', reason: noTool('Nope') })).toBe(
    'next-steps: your plan stopped before call 1 (Nope): no tool named Nope in this session. The rest of it did not run.',
  )
  expect(stopHeader({ kind: 'limit-slice', place: null, no: null, tool: null, reason: null })).toBe(
    `next-steps: your plan stopped: ${STOP_REASONS.get('limit-slice')}. The rest of it did not run.`,
  )
  // a stop shows the log but no RETURNED block
  const stop = { kind: 'stopped' as const, stop: { kind: 'person' as const, place: 'after' as const, no: 1, tool: 'Read', reason: null } }
  expect(returnText(input(stop, { logs: ['a'] }))).toBe(
    `next-steps: your plan stopped after call 1 (Read): the person sent a message. The rest of it did not run.\nLogged:\na`,
  )
  const v = new ScriptObject(new Map<string, Value>([['a', [1, 'x']]]))
  expect(returnText(input({ kind: 'ended', value: v }))).toBe('next-steps: your plan ended after 2 call(s).\nReturned:\n{\n  "a": [\n    1,\n    "x"\n  ]\n}')
})

test('a part built to its bound makes the count a lower bound; the header alone over the limit is cut too', () => {
  // a structure whose text is far longer than the limit: built to its bound only
  const big: Value[] = Array.from({ length: 5_000 }, (_, i) => `item ${i}`)
  const text = returnText(input({ kind: 'ended', value: big }))
  const last = text.split('\n').pop() as string
  expect(last.startsWith('[… at least ')).toBe(true)
  expect(codePoints(text)).toBeLessThanOrEqual(MAX_RETURN_CHARS)
  // the log is cut after the value is gone
  const logs = [logLine(['x'.repeat(30_000)])]
  const logged = returnText(input({ kind: 'ended', value: 'tail' }, { logs }))
  const l = logged.split('\n')
  expect([l[0], l[1], l[l.length - 2]]).toEqual(['next-steps: your plan ended after 2 call(s).', 'Logged:', 'Returned:'])
  expect(l[l.length - 1]?.startsWith('[… at least ')).toBe(true)
  // the header alone over the limit: its end goes too, the CUT line stays
  const huge = new ErrorValue('Error', 'Error', 'e'.repeat(25_000))
  const cutHeader = returnText(input({ kind: 'threw', value: huge, line: 1, dropped: [] }))
  expect(codePoints(cutHeader)).toBeLessThanOrEqual(MAX_RETURN_CHARS)
  expect(cutHeader.startsWith('next-steps: your plan threw after 2 call(s): Error: eee')).toBe(true)
  expect(cutHeader.endsWith(cut(codePoints('next-steps: your plan threw after 2 call(s): Error: ' + 'e'.repeat(25_000) + ' (line 1).') - codePoints(cutHeader.split('\n')[0] as string)))).toBe(true)
  expect(cutAtLeast(5)).toBe('[… at least 5 more characters cut]')
  // a line cut to exactly nothing goes with its line break
  for (const width of [101, 116, 129]) {
    const t = returnText(input({ kind: 'ended', value: undefined }, { calls: 1, logs: Array.from({ length: 200 }, () => 'y'.repeat(width)) }))
    expect([width, t.includes('\n\n'), codePoints(t) <= MAX_RETURN_CHARS]).toEqual([width, false, true])
  }
})

test('a log line is built to its bound: a value whose text would be huge (shared parts) logs at once', () => {
  let x: Value = ['leaf']
  for (let i = 0; i < 40; i++) x = [x, x]
  const line = logLine(['big:', x])
  expect(codePoints(line)).toBe(MAX_RETURN_CHARS + 1)
  expect(line.startsWith('big: [[[[')).toBe(true)
  expect(logLine(['a', undefined, 1, 'b'])).toBe('a undefined 1 b')
})
