// [PL_NEXT_P4] [SP_NEXT_01_03] [SP_NEXT_03_02] [SP_NEXT_02_06] The calls a script makes: the shell words of a `$`
// template (a word with a quote, an array, `{ raw }`, the raw pieces), `$(command, timeoutMs)` and the options of a
// `$` promise, the input of `tools.<name>` (JSON values only, `undefined` left out, own keys), the path of
// `file(path)`, and the queue's numbers and cap.

import { expect, test } from 'claude-code/testing'
import { enqueueStep, rawPiece, StepCall } from '../hooks/calls'
import { FILE_PATH, MAX_CALLS, SHELL_ARG, shellLate, STRING_TOO_LONG, TIMEOUT_RANGE, toolsInput } from '../hooks/texts'
import { bashOk, readOk, runSteps } from './steps'

const BT = '`'
const ok = (c: StepCall) => (c.kind === 'file' ? readOk(String(c.input.file_path), 'x') : bashOk('out\n'))
const commands = (script: string): string[] => runSteps(script, ok).calls.map(c => String(c.input.command))
const caught = (body: string): unknown => {
  const r = runSteps(`try { ${body} } catch (e) { return e.name + ': ' + e.message }`, ok)
  return r.result.kind === 'ended' ? r.result.value : r.result
}

test('a $ template: each value one single-quoted word, an array a word per item, { raw } as it is', () => {
  const script = [
    `const q = "it's"`,
    `await $${BT}echo \${q} \${['a b', "c'd"]} \${5} \${[]}x \${{ raw: '| wc -l' }}${BT}`,
  ].join('\n')
  expect(commands(script)).toEqual([`echo 'it'\\''s' 'a b' 'c'\\''d' '5' x | wc -l`])
  // a value in quotes of the script's own is still one quoted word: the quotes no longer protect it, as in Code Mode
  expect(commands(`const f = 'a b'; await $${BT}cat "\${f}"${BT}`)).toEqual([`cat "'a b'"`])
})

test('the raw pieces: \\d stays for grep -E, only \\` and \\${ lose their backslash, \\\\ stays a pair', () => {
  expect(commands(`await $${BT}grep -E '\\d+\\s' f${BT}`)).toEqual([`grep -E '\\d+\\s' f`])
  expect(commands(`await $${BT}echo \\${BT}date\\${BT} \\\${HOME} \\\\n${BT}`)).toEqual([`echo ${BT}date${BT} \${HOME} \\\\n`])
  expect(rawPiece('a\\\\\\`b')).toBe('a\\\\`b')
  expect(rawPiece('x\\$y\\${z}')).toBe('x\\$y${z}')
  expect(rawPiece('end\\')).toBe('end\\')
})

test('$(command, timeoutMs) and the options of a $ promise; their checks', () => {
  const r = runSteps(`await $('ls -la', 5000); await $${BT}sleep 1${BT}.timeout(1000).quiet(); return 1`, ok)
  expect(r.inputs.map(i => JSON.parse(i) as Record<string, unknown>).map(i => [i.command, i.timeout])).toEqual([
    ['ls -la', 5000],
    ['sleep 1', 1000],
  ])
  expect(caught(`$('x', 0)`)).toBe(`RangeError: ${TIMEOUT_RANGE}`)
  expect(caught(`$('x', 1.5)`)).toBe(`RangeError: ${TIMEOUT_RANGE}`)
  expect(caught(`$${BT}x${BT}.timeout(600001)`)).toBe(`RangeError: ${TIMEOUT_RANGE}`)
  expect(caught(`$(5)`)).toBe(`TypeError: ${SHELL_ARG}`)
  expect(caught(`$(['x'])`)).toBe(`TypeError: ${SHELL_ARG}`)
  // after its step a $ call's options are fixed
  expect(caught(`const p = $${BT}a${BT}; await p; p.nothrow()`)).toBe(`TypeError: ${shellLate('nothrow')}`)
  // before its step they still apply: the call is the head of the queue but has not gone out
  const late = runSteps(`const a = $${BT}a${BT}; const b = $${BT}b${BT}; await a; return await b.text()`, ok)
  expect(late.result).toEqual({ kind: 'ended', value: 'out' })
})

test('the input of tools.<name>: JSON values only; undefined left out; a key such as __proto__ stays own', () => {
  const r = runSteps(`await tools.T({ a: [1, 'x', null, true, { b: 2 }], u: undefined, ['__proto__']: 7 }); return 1`, ok)
  expect(r.inputs).toEqual(['{"a":[1,"x",null,true,{"b":2}],"__proto__":7}'])
  const input = r.calls[0]?.input as Record<string, unknown>
  expect(Object.keys(input)).toEqual(['a', '__proto__'])
  expect(Object.getPrototypeOf(input)).toBe(Object.prototype)
  for (const bad of [`'x'`, '', '{ n: 0 / 0 }', '{ n: 1 / 0 }', '{ f: () => 1 }', '{ m: new Map() }', '{ a: [1, , 2] }', '{ a: [undefined] }', '{ r: /x/ }', '{ c: tools.X }'])
    expect(caught(`tools.T(${bad})`)).toBe(`TypeError: ${toolsInput('T')}`)
  expect(caught(`const o = {}; o.o = o; tools.T(o)`)).toBe(`TypeError: ${toolsInput('T')}`)
  expect(caught(`let o = {}; for (let i = 0; i < 300; i++) o = { o }; tools.T(o)`)).toBe(`TypeError: ${toolsInput('T')}`)
  expect(caught(`tools['mcp__x__y']('no')`)).toBe(`TypeError: ${toolsInput('mcp__x__y')}`)
  // shared parts: the walk counts every node of the JSON text it would make and stops at the string limit
  expect(caught(`let x = -1.2345678901234567e+300; for (let i = 0; i < 40; i++) x = [x, x]; tools.T({ a: x })`)).toBe(`RangeError: ${STRING_TOO_LONG}`)
})

test('file(path): no call by itself; a relative path from the project root; each method one Read call', () => {
  const r = runSteps(`const f = file('a/b.txt'); file('/abs/c'); await f.text(); await file('./d').lines(); return 1`, ok, '/root/p')
  expect(r.inputs).toEqual(['{"file_path":"/root/p/a/b.txt"}', '{"file_path":"/root/p/d"}'])
  expect(r.calls.map(c => [c.tool, c.kind, c.file])).toEqual([
    ['Read', 'file', 'text'],
    ['Read', 'file', 'lines'],
  ])
  expect(caught(`file('')`)).toBe(`TypeError: ${FILE_PATH}`)
  expect(caught(`file(3)`)).toBe(`TypeError: ${FILE_PATH}`)
})

test('the queue: numbers in creation order, the cap refuses with the number the call would have had', () => {
  const queue: StepCall[] = []
  const first = enqueueStep(queue, 3, new StepCall('T', {}, 'tool', null, null))
  expect(first).toEqual({ ok: true, handle: queue[0], no: 4 })
  const full = enqueueStep(queue, MAX_CALLS - 1, new StepCall('T', {}, 'tool', null, null))
  expect(full).toEqual({ ok: false, no: MAX_CALLS + 1 })
  expect(queue.length).toBe(1)
})
