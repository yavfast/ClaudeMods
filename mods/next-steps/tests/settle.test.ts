// [PL_NEXT_P4] [SP_NEXT_02_05] [SP_NEXT_01_03] SettledValue — the row of [SP_NEXT_05_01] StepReceipt «ShellOutput»
// (a non-zero exit, nothrow(), grep's exit 1 without an error, returnCodeInterpretation with no value, a result with it
// for a command outside the exception), each command of the exit-1 exception, ExitStatus, `as` and the methods of a
// ShellOutput; the content of a file (structured, numbered text, a part, an error); a Receipt.

import { expect, test } from 'claude-code/testing'
import { exitOneIsOutcome, exitStatus, lastCommand, settledValue, withoutNumbers } from '../hooks/settle'
import { StepCall } from '../hooks/calls'
import { FILE_PART, MAX_ITEMS, MAX_STRING_CHARS, STRING_TOO_LONG, TOO_MANY_ITEMS } from '../hooks/texts'
import { ErrorValue } from '../hooks/values'
import { bashExit, bashOk, readOk, runSteps } from './steps'

const BT = '`'
const value = (r: ReturnType<typeof runSteps>): unknown => (r.result.kind === 'ended' ? r.result.value : r.result)
const shell = (script: string, respond: Parameters<typeof runSteps>[1]): unknown => value(runSteps(script, respond))

test('ShellOutput: a non-zero exit, nothrow(), grep exit 1, returnCodeInterpretation with and without a value', () => {
  const ls = bashExit(2, "ls: cannot access 'x': No such file or directory")
  expect(shell(`try { await $${BT}ls x${BT} } catch (e) { return [e.name, e.message, e.exitCode, e.stdout, e instanceof Error] }`, () => ls)).toEqual([
    'ShellError',
    'command failed with exit code 2',
    2,
    "ls: cannot access 'x': No such file or directory",
    true,
  ])
  expect(shell(`const o = await $${BT}ls x${BT}.nothrow(); return [o.exitCode, o.stdout]`, () => ls)).toEqual([2, "ls: cannot access 'x': No such file or directory"])
  // grep without a match: the host gives no error and returnCodeInterpretation
  expect(shell(`const o = await $${BT}grep zzz f${BT}; return [o.exitCode, o.stdout]`, () => bashOk('', 'No matches found'))).toEqual([1, ''])
  // the key with no value, as every successful result carries it (probe P12)
  expect(shell(`return (await $${BT}echo a${BT}).exitCode`, () => bashOk('a\n'))).toBe(0)
  // a result without an error never gives ShellError, even a command outside the exception with an interpretation
  expect(shell(`return (await $${BT}ls${BT}).exitCode`, () => bashOk('', 'Some interpretation'))).toBe(1)
  // an error result without the status line: exitCode null
  expect(shell(`try { await $${BT}x${BT} } catch (e) { return [e.message, e.exitCode, e.stdout] }`, () => ({ text: 'Killed', isError: true }))).toEqual([
    'command failed',
    null,
    'Killed',
  ])
})

test('the exit-1 exception: each command, as the last simple command of the line; others throw', () => {
  for (const cmd of ['grep x f', 'egrep x f', 'fgrep x f', 'rg x', 'find . -name x', 'diff a b', 'test -f x', '[ -f x ]', 'git diff --quiet', 'git grep x'])
    expect([cmd, shell(`return (await $(${JSON.stringify(cmd)})).exitCode`, () => bashExit(1, ''))]).toEqual([cmd, 1])
  for (const cmd of ['ls x', 'git status', 'grep x f; ls', 'grep x f && false'])
    expect([cmd, shell(`try { await $(${JSON.stringify(cmd)}) } catch (e) { return e.name }`, () => bashExit(1, ''))]).toEqual([cmd, 'ShellError'])
  // exit 2 of grep is a failure
  expect(shell(`try { await $${BT}grep x f${BT} } catch (e) { return e.exitCode }`, () => bashExit(2, 'grep: f: No such file'))).toBe(2)
  expect(exitOneIsOutcome('cat f | grep -c x')).toBe(true)
  expect(exitOneIsOutcome('grep x f 2>&1')).toBe(true)
  expect(exitOneIsOutcome('LANG=C FOO=1 grep x f')).toBe(true)
  expect(exitOneIsOutcome('echo "a;b|c" | diff - f')).toBe(true)
  expect(exitOneIsOutcome("cd d && grep 'x;y' f # done; ls")).toBe(true)
  expect(exitOneIsOutcome('(cd d; grep x f)')).toBe(true)
  expect(exitOneIsOutcome('! test -d x')).toBe(true)
  expect(exitOneIsOutcome('echo $(grep x f)')).toBe(false)
  expect(exitOneIsOutcome('grep x f &> out.txt')).toBe(true)
  expect(exitOneIsOutcome('grep x f | wc -l')).toBe(false)
  expect(exitOneIsOutcome('diff <(sort a) <(sort b)')).toBe(true)
  expect(exitOneIsOutcome('grep x <(cat f) >(tee g)')).toBe(true)
  expect(exitOneIsOutcome('{ grep x f; }')).toBe(true)
  expect(exitOneIsOutcome('{ ls; grep x f; } 2>/dev/null')).toBe(true)
  expect(lastCommand("a; 'git' \"diff\" --stat")).toEqual(['git', 'diff'])
})

test('ExitStatus: the first line Exit code <n>, the output after it', () => {
  expect(exitStatus('Exit code 4\no1\ne1')).toEqual({ code: 4, rest: 'o1\ne1' })
  expect(exitStatus('Exit code 127')).toEqual({ code: 127, rest: '' })
  expect(exitStatus('Exit code 4x\n')).toBe(null)
  expect(exitStatus('Exit codes\n')).toBe(null)
  expect(exitStatus('out\nExit code 1')).toBe(null)
})

test('as text, lines, json; the ShellOutput methods read its stdout; its JSON shows stdout and exitCode', () => {
  expect(shell(`return await $${BT}echo hi${BT}.text()`, () => bashOk('hi\n\n'))).toBe('hi')
  expect(shell(`return await $${BT}ls${BT}.lines()`, () => bashOk('a\nb\n'))).toEqual(['a', 'b'])
  expect(shell(`return await $${BT}ls${BT}.lines()`, () => bashOk('\n'))).toEqual([])
  expect(shell(`return (await $${BT}cat j${BT}.json()).a`, () => bashOk('{"a": [1, 2]}\n'))).toEqual([1, 2])
  expect(shell(`try { await $${BT}cat j${BT}.json() } catch (e) { return e.name }`, () => bashOk('nope'))).toBe('SyntaxError')
  expect(shell(`const o = await $${BT}ls${BT}; o.stdout = 'x\\ny\\n'; return [o.text(), o.lines(), Object.keys(o), JSON.stringify({ ...o })]`, () => bashOk('a\n'))).toEqual([
    'x\ny',
    ['x', 'y'],
    ['stdout', 'exitCode'],
    '{"stdout":"x\\ny\\n","exitCode":0}',
  ])
  expect(shell(`const o = await $${BT}ls${BT}; return JSON.stringify(o)`, () => bashOk('a\r\nb\r\n'))).toBe('{"stdout":"a\\nb\\n","exitCode":0}')
  // a stderr the host did not merge follows stdout
  const both = { text: 'o', isError: false, result: { stdout: 'o', stderr: 'e\n' } }
  expect(shell(`return (await $${BT}x${BT}).stdout`, () => both)).toBe('o\ne\n')
})

test('a file: the structured content, the numbered text, a part, an error under allow', () => {
  const content = 'l1\r\nl2\n'
  expect(shell(`return await file('a').text()`, c => readOk(String(c.input.file_path), content))).toBe('l1\nl2\n')
  expect(shell(`return await file('a').lines()`, c => readOk(String(c.input.file_path), 'l1\nl2\n'))).toEqual(['l1', 'l2'])
  expect(shell(`return (await file('a.json').json()).k`, c => readOk(String(c.input.file_path), '{"k": true}'))).toBe(true)
  expect(shell(`try { await file('a').text() } catch (e) { return [e.name, e.message] }`, c => readOk(String(c.input.file_path), 'x\ny', { startLine: 2, numLines: 1 }))).toEqual([
    'RangeError',
    FILE_PART,
  ])
  expect(shell(`try { await file('a').text() } catch (e) { return [e.name, e.message] }`, () => ({ text: 'File does not exist.', isError: true, result: 'Error: File does not exist.' }))).toEqual([
    'Error',
    'File does not exist.',
  ])
  // without the structured result: the text without its line numbers
  expect(shell(`return await file('a').text()`, () => ({ text: '1\tline 01\n2\tline 02\n3\t', isError: false }))).toBe('line 01\nline 02\n')
  expect(withoutNumbers('     9\tnine\n    10→ten\nplain\n12 no tab')).toBe('nine\nten\nplain\n12 no tab')
})

test('a Receipt: text, else result as a string, else its JSON; isError under allow does not throw', () => {
  const edit = { text: 'The file was edited.', isError: false, result: { filePath: '/p/a', structuredPatch: [{ lines: ['-a', '+b'] }] } }
  expect(shell(`const r = await tools.Edit({}); return [r.text, r.isError, r.result.filePath, r.result.structuredPatch[0].lines]`, () => edit)).toEqual([
    'The file was edited.',
    false,
    '/p/a',
    ['-a', '+b'],
  ])
  expect(shell(`return (await tools.X({})).text`, () => ({ result: 'plain' }))).toBe('plain')
  expect(shell(`return (await tools.X({})).text`, () => ({ result: { a: 1 } }))).toBe('{"a":1}')
  expect(shell(`const r = await tools.X({}); return [r.text, r.result]`, () => ({ text: 'nothing' }))).toEqual(['nothing', null])
  expect(shell(`const r = await tools.X({}); return [r.isError, r.text]`, () => ({ text: 'bad input', isError: true, result: 'Error: bad input' }))).toEqual([true, 'bad input'])
  // a shared or cyclic object of the host gives one value; a string over the limit cannot enter the plan
  const shared: Record<string, unknown> = { n: 1 }
  shared.self = shared
  const c = new StepCall('X', {}, 'tool', null, null)
  const o = settledValue(c, { text: 't', result: { a: shared, b: shared } })
  expect(o.ok).toBe(true)
  const long = settledValue(c, { text: 'a'.repeat(MAX_STRING_CHARS + 1) })
  expect(long.ok ? null : [(long.error as ErrorValue).name, (long.error as ErrorValue).message]).toEqual(['RangeError', STRING_TOO_LONG])
  // lines are an array of the plan: over MAX_ITEMS they cannot enter it
  const many = settledValue(new StepCall('Bash', { command: 'seq' }, 'shell', { nothrow: false, as: 'lines' }, null), bashOk('a\n'.repeat(MAX_ITEMS + 1)))
  expect(many.ok ? null : [(many.error as ErrorValue).name, (many.error as ErrorValue).message]).toEqual(['RangeError', TOO_MANY_ITEMS])
})
