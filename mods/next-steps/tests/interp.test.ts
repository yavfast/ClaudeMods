// [PL_NEXT_P3] [SP_NEXT_02_06] [SP_NEXT_01_03] [SP_NEXT_03_02] The interpreter over a fake call port: the rows of
// [SP_NEXT_05_01] Advance — the queue and Promise.all, a call without await, async functions, a returned pending
// value and Promise.all as a value, the top level adopting and unawaited values, the order of tasks and tasks that
// wait on each other, the limits (limit-slice before the first call, in try/finally too; limit-calls before call 51),
// a throw with a queue (DROPPED), errors the script catches — and of [SP_NEXT_05_04]: a long host operation, an empty
// Promise.all; the constructs of SP_NEXT_01_02 evaluate as in JavaScript; the line a throw names; MAX_DEPTH; how many
// nodes a slice evaluates; long chains of dependents; host errors of the script's code reach its catch.

import { expect, test } from 'claude-code/testing'
import { errText, obj, run, type FakeCall } from './run'
import { parse } from '../hooks/parser'
import { advance, start } from '../hooks/interp'
import { MAX_CALLS, NEST_DEEPER, SLICE_MS, SLICE_OPS, WAIT_CYCLE } from '../hooks/texts'
import { ErrorValue, NativeFn, type Outcome, represent, type Value } from '../hooks/values'

/** The script's end in one line: `ended <value>`, `threw <error> line <n> dropped <calls>`, or the limit. */
function end(script: string, respond?: (c: FakeCall) => Outcome): string {
  const r = run(script, respond === undefined ? {} : { respond }).result
  switch (r.kind) {
    case 'ended':
      return `ended ${represent(r.value, 0)}`
    case 'threw':
      return `threw ${errText(r.value)} line ${r.line} dropped ${r.dropped.map(c => (c as FakeCall).no).join(',')}`
    case 'limit-calls':
      return `limit-calls ${r.no}`
    default:
      return r.kind
  }
}

const unawaitedLines = (script: string): string[] => {
  const u = run(script).unawaited
  return [...u.calls.map(c => `call ${c.no}: ${errText(c.error)}`), ...u.tasks.map(t => `line ${t.line}: ${errText(t.error)}`)]
}

test('the queue and Promise.all: three calls without await run in order, Promise.all gives their results', () => {
  const r = run('const a = tools.A({}); const b = tools.B({}); const c = tools.C({}); const all = await Promise.all([a, b, c]); return all.map(x => x.text)')
  expect(r.steps).toEqual(['A', 'B', 'C'])
  expect(r.result).toEqual({ kind: 'ended', value: ['A ok', 'B ok', 'C ok'] })
})

test('a call without await runs, and the end waits for its receipt', () => {
  const r = run("tools.Write({ file_path: 'x' }); log('queued')")
  expect(r.steps).toEqual(['Write'])
  expect(r.logs).toEqual(['queued'])
  expect(r.result).toEqual({ kind: 'ended', value: undefined })
  // a tool's own error stays in its Receipt: the fake gives a Receipt with isError, no throw
  const failing = run("const r = await tools.Write({}); return r.isError", {
    respond: () => ({ ok: true, value: obj({ text: 'Error: no', isError: true, result: 'Error: no' }) }),
  })
  expect(failing.result).toEqual({ kind: 'ended', value: true })
})

test('async functions: calls in order, the end waits for a task, an unawaited throw is UNAWAITED_TASK', () => {
  const r = run("await Promise.all(['a', 'b'].map(async f => (await tools.Read({ file_path: f })).text.length))")
  expect(r.steps).toEqual(['Read', 'Read'])
  expect(r.calls.map(c => represent(c.input, 0))).toEqual(['{"file_path":"a"}', '{"file_path":"b"}'])
  expect(r.result).toEqual({ kind: 'ended', value: [12, 12] })
  expect(unawaitedLines("async function f() { throw new Error('x') }\nf()\nreturn 1")).toEqual(['line 2: Error: x'])
  // the task that runs on after the top level ended still makes its call before the end
  expect(run('const t = (async () => { await 0; await 0; tools.Late({}) })(); return 1').steps).toEqual(['Late'])
})

test('a returned pending value is adopted; Promise.all is a value; a rejection comes right after its receipt', () => {
  const r = run("const xs = ['a', 'b']; return (await Promise.all(xs.map(async f => tools.Read({ file_path: f })))).map(x => x.text)")
  expect(r.result).toEqual({ kind: 'ended', value: ['content of a', 'content of b'] })
  const later = run("const all = Promise.all([tools.A({}), tools.B({})]); log('between'); const [a, b] = await all; return a.text + b.text")
  expect(later.logs).toEqual(['between'])
  expect(later.result).toEqual({ kind: 'ended', value: 'A okB ok' })
  const rejected = run('await Promise.all([$`echo 1`, $`exit 2`, $`echo 3`])')
  expect(rejected.steps).toEqual(['Bash:echo 1', 'Bash:exit 2'])
  expect(end('await Promise.all([$`echo 1`, $`exit 2`, $`echo 3`])')).toBe('threw ShellError: command failed with exit code 2 line 1 dropped 3')
  // already rejected items: the first by list order
  expect(end('const a = $`exit 3`; const b = $`exit 4`; try { await b } catch {} try { await a } catch {}\nawait Promise.all([b, a])')).toBe(
    'threw ShellError: command failed with exit code 4 line 2 dropped ',
  )
})

test('the top level adopts what it returns; unawaited calls and tasks are named, awaited ones are not', () => {
  expect(end('return tools.X({})')).toBe('ended {"text":"X ok","isError":false,"result":null}')
  expect(end('const y = 1\ntools.X({})\nconst z = 2')).toBe('ended {"text":"X ok","isError":false,"result":null}')
  // a statement other than a declaration after the last expression statement takes its value away
  const loop = run('$`false`; for (let i = 0; i < 2; i++) tools.A({})')
  expect([loop.result, loop.steps]).toEqual([{ kind: 'ended', value: undefined }, ['Bash:false', 'A', 'A']])
  expect(unawaitedLines("$`false`; if (true) { log('a') }")).toEqual(['call 1: ShellError: command failed with exit code 1'])
  expect(end('$`false`\nreturn 1')).toBe('ended 1')
  expect(unawaitedLines('$`false`\nreturn 1')).toEqual(['call 1: ShellError: command failed with exit code 1'])
  expect(unawaitedLines('const x = 1\n\nPromise.all([$`false`])\nreturn 1')).toEqual(['line 3: ShellError: command failed with exit code 1'])
  expect(end('await Promise.all([1, 2].map(async f => $`exit ${f}`))')).toBe('threw ShellError: command failed with exit code 1 line 1 dropped 2')
  expect(unawaitedLines('await Promise.all([1, 2].map(async f => $`exit ${f}`))')).toEqual([])
  expect(unawaitedLines('try { await Promise.all([1, 2].map(async f => $`exit ${f}`)) } catch (e) { log(e.message) }')).toEqual([])
  expect(end('const a = 1\nreturn Promise.all([$`false`, $`echo`])')).toBe('threw ShellError: command failed with exit code 1 line 2 dropped 2')
  expect(end('const a = 1\n$`false`')).toBe('threw ShellError: command failed with exit code 1 line 2 dropped ')
  // an adopted value still pending when the script ends returns undefined
  expect(end('const t1 = (async () => { await 0; await t2 })(); const t2 = (async () => { await t1 })(); return t1')).toBe('ended undefined')
})

test('the order of tasks: B before A; tasks that wait on each other throw WAIT_CYCLE at the top-level await', () => {
  const r = run("const p = (async () => { await 0; tools.Bash({ command: 'echo A' }) })(); tools.Bash({ command: 'echo B' }); await p")
  expect(r.calls.map(c => represent(c.input, 0))).toEqual(['{"command":"echo B"}', '{"command":"echo A"}'])
  expect(
    end('const t1 = (async () => { await 0; await t2 })(); const t2 = (async () => { await t1 })(); try { await t1 } catch (e) { return `${e.name}: ${e.message}` }'),
  ).toBe(`ended Error: ${WAIT_CYCLE}`)
  expect(end('const t1 = (async () => { await 0; await t2 })(); const t2 = (async () => { await t1 })()\nawait t1')).toBe(
    `threw Error: ${WAIT_CYCLE} line 2 dropped `,
  )
})

test('limits: limit-slice before the first call (try/finally too, finally not run); limit-calls before call 51', () => {
  expect(end('for (;;) {}')).toBe('limit-slice')
  const fin = run("try { while (true) {} } finally { log('finally ran') }")
  expect(fin.result.kind).toBe('limit-slice')
  expect(fin.logs).toEqual([])
  expect(run("try { for (;;) {} } catch (e) { log('caught') }").logs).toEqual([])
  const many = run('for (let i = 0; i < 60; i++) tools.A({})')
  expect(many.result).toEqual({ kind: 'limit-calls', no: MAX_CALLS + 1 })
  expect(many.maxQueue).toBe(MAX_CALLS)
  // the time limit counts a long host operation: the limit comes right after it
  let now = 0
  const slow = new NativeFn('slow', () => {
    now += SLICE_MS + 1
    return 1
  })
  const timed = run("slow(); log('after')", { now: () => now, globals: new Map<string, Value>([['slow', slow]]) })
  expect(timed.result.kind).toBe('limit-slice')
  expect(timed.logs).toEqual([])
  // a slice restarts at each advance: a call between two long stretches resets it
  let t = 0
  const tick = new NativeFn('tick', () => {
    t += SLICE_MS / 2 + 1
    return 1
  })
  const split = run('tick(); await tools.A({}); tick(); return 2', { now: () => t, globals: new Map<string, Value>([['tick', tick]]) })
  expect(split.result).toEqual({ kind: 'ended', value: 2 })
})

test('a throw with a non-empty queue: THREW and DROPPED with calls 1 and 2, no step', () => {
  const r = run("tools.A({}); tools.B({}); throw new Error('x')")
  expect(r.steps).toEqual([])
  expect(end("tools.A({}); tools.B({}); throw new Error('x')")).toBe('threw Error: x line 1 dropped 1,2')
})

test('errors the script catches: SyntaxError of JSON.parse, a TypeError, a thrown value, a ShellError', () => {
  expect(end("try { JSON.parse('x') } catch (e) { return [e.name, e instanceof SyntaxError, e instanceof Error] }")).toBe('ended ["SyntaxError",true,true]')
  expect(end('try { null.x } catch (e) { return e.message }')).toBe("ended Cannot read properties of null (reading 'x')")
  expect(end("try { throw 'raw' } catch (e) { return typeof e }")).toBe('ended string')
  expect(end('try { await $`exit 5` } catch (e) { return [e.name, e.exitCode, e instanceof Error] }')).toBe('ended ["ShellError",5,true]')
  expect(end("throw 'raw'")).toBe('threw raw line 1 dropped ')
  expect(end('const x = 1\n\nnull.y')).toBe("threw TypeError: Cannot read properties of null (reading 'y') line 3 dropped ")
  expect(end('function f() {\n  throw new RangeError("deep")\n}\nf()')).toBe('threw RangeError: deep line 2 dropped ')
  expect(end('const r = 1\nawait $`exit 2`')).toBe('threw ShellError: command failed with exit code 2 line 2 dropped ')
  // the test of a loop after its body ran names the loop's line, not the body's
  expect(end('const o = {}\nlet n = 0\nfor (;\n  n < 1 || o.nope.x;\n  n++) {\n  log(n)\n}')).toBe(
    "threw TypeError: Cannot read properties of undefined (reading 'x') line 3 dropped ",
  )
})

test('an empty Promise.all is [] without a step', () => {
  const r = run('return await Promise.all([])')
  expect(r.steps).toEqual([])
  expect(r.result).toEqual({ kind: 'ended', value: [] })
})

test('MAX_DEPTH: nested calls deeper than the limit throw a RangeError the script catches', () => {
  expect(end('function f(n) { return n ? f(n - 1) : "done" } return f(150)')).toBe('ended done')
  expect(end('function f(n) { return f(n + 1) } try { f(0) } catch (e) { return [e.name, e.message] }')).toBe(`ended ["RangeError","${NEST_DEEPER}"]`)
  expect(end('async function g(n) { return n > 0 ? 1 + await g(n - 1) : 0 } try { return await g(500) } catch (e) { return e.message }')).toBe(
    `ended ${NEST_DEEPER}`,
  )
  expect(end('async function g(n) { await 0; return n > 0 ? 1 + await g(n - 1) : 0 } return await g(1000)')).toBe('ended 1000')
})

test('every construct of the language evaluates as in JavaScript', () => {
  const cases: [string, string][] = [
    ["1 + 2 * 3 ** 2 - 4 / 2 % 3; [7 % 3, (-2) ** 2 === 4, 2 ** -1, '3' * '4', 1 + '2', [] + {}]", '[1,true,0.5,12,"12","[object Object]"]'],
    ['[1 == "1", 1 === "1", null == undefined, null === undefined, NaNx !== 1]'.replace('NaNx', '0/0'), '[true,false,true,false,true]'],
    ['[1 < 2, "a" < "b", 2 >= 2, "10" > "9", 10 > 9]', '[true,true,true,false,true]'],
    ['[!0, !!"a", typeof 1, typeof "s", typeof {}, typeof null, typeof undefined, typeof (() => 1), typeof log, typeof nope, typeof []]', '[true,true,"number","string","object","object","undefined","function","function","undefined","object"]'],
    ['[0 || "a", 1 && 2, null ?? "d", 0 ?? "z", false || null]', '["a",2,"d",0,null]'],
    ['let a = 1; a += 2; a *= 3; a -= 1; a /= 2; a %= 3; a **= 3; let b = null; b ??= 5; let c = 0; c ||= 7; let d = 1; d &&= 9; [a, b, c, d]', '[1,5,7,9]'],
    ['let i = 0; const r = [i++, i, ++i, i--, --i]; r', '[0,1,2,2,0]'],
    ['const o = { n: 1 }; o.n++; ++o.n; o["n"] += 10; o.n', '13'],
    ['const x = 5, s = "k"; ({ x, [s + 1]: 2, "q r": 3, 4: 4, ...{ y: 6 }, ...null, ...[7] })', '{"0":7,"4":4,"x":5,"k1":2,"q r":3,"y":6}'],
    ['const a = [1, , 3]; [a.length, a[1], 1 in a, 0 in a, [...a], [..."ab"], [...new Set([1, 1, 2])]]', '[3,null,false,true,[1,null,3],["a","b"],[1,2]]'],
    ['const { a, b: { c = 3 } = {}, ...rest } = { a: 1, d: 4, e: 5 }; const [x, , y = 9, ...zs] = [1, 2, undefined, 4, 5]; [a, c, rest, x, y, zs]', '[1,3,{"d":4,"e":5},1,9,[4,5]]'],
    ['let p, q; [p, q] = [1, 2]; [p, q] = [q, p]; ({ p, q = 7 } = { p: 3 }); [p, q]', '[3,7]'],
    ['const o = {}; [o.a, o["b"]] = [1, 2]; o', '{"a":1,"b":2}'],
    ['function f(a, b = a + 1, { c } = { c: 3 }, ...r) { return [a, b, c, r] } f(1)', '[1,2,3,[]]'],
    ['const f = (a, ...r) => r.length; const g = x => ({ x }); const h = function self(n) { return n ? self(n - 1) : "s" }; [f(1, 2, 3), g(1), h(3)]', '[2,{"x":1},"s"]'],
    ['hoisted(); function hoisted() { return 1 } const fs = []; for (let i = 0; i < 3; i++) fs.push(() => i); fs.map(f => f())', '[0,1,2]'],
    ['let n = 0; const inc = () => ++n; inc(); inc(); n', '2'],
    ['let s = ""; for (const x of [1, 2, 3]) { if (x === 2) continue; s += x } for (const k in { a: 1, b: 2 }) s += k; for (const [k, v] of new Map([["m", 1]])) s += k + v; s', '13abm1'],
    ['let s = 0; let i = 0; while (true) { if (++i > 5) break; s += i } do { s += 100 } while (false); s', '115'],
    ['const a = []; for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) { if (j > i) break; a.push(`${i}${j}`) } } a.join()', '00,10,11,20,21,22'],
    ['let o = { x: 1 }; let k; for (k in o) {} let t; for (t of [4]) {} const q = {}; for (q.v of [8]) {} [k, t, q.v]', '["x",4,8]'],
    ['if (0) 1; else if ("") 2; else { "else" }; const v = 1 ? "y" : "n"; v', 'y'],
    ['const r = []; try { r.push(1); throw new TypeError("t") } catch ({ name, message }) { r.push(name, message) } finally { r.push("f") } try {} finally { r.push("g") } r', '[1,"TypeError","t","f","g"]'],
    ['function f() { try { return "try" } finally { log("fin") } } function g() { try { throw 1 } finally { return "fin wins" } } [f(), g()]', '["try","fin wins"]'],
    ['const o = { a: { b: null }, f: null }; [o?.a?.b?.c, o.x?.y.z, o.f?.(), o.a.b?.[0], (o.missing)?.q]', '[null,null,null,null,null]'],
    ['const o = { a: 1 }; const r = [delete o.a, "a" in o, "length" in [], 0 in [5]]; r', '[true,false,true,true]'],
    ['[[] instanceof Array, {} instanceof Object, new Map() instanceof Map, new Set() instanceof Set, /a/ instanceof RegExp, new TypeError() instanceof Error, new Error() instanceof TypeError, 1 instanceof Object]', '[true,true,true,true,true,true,false,false]'],
    ['const s = `a${1 + 1}b${"c"}`; const t = `multi\nline`; [s, t.length]', '["a2bc",10]'],
    ['const tag = $; typeof tag', 'function'],
    ['let x = 1; { let x = 2; x = 3 } x', '1'],
    ['const re = /(\\d+)-(\\d+)/g; const out = []; let m; while ((m = re.exec("1-2 3-4")) !== null) out.push(m[1] + m[2]); out', '["12","34"]'],
    ['async function f(x) { return x * 2 } const v = await f(2); const w = await (async () => 3)(); [v, w, await 5]', '[4,3,5]'],
  ]
  for (const [src, want] of cases) expect([src, end(src)]).toEqual([src, `ended ${want}`])
  const throws: [string, string][] = [
    ['const c = 1; c = 2', 'TypeError: Assignment to constant variable.'],
    ['x; let x = 1', "ReferenceError: Cannot access 'x' before initialization"],
    ['nope = 1', 'ReferenceError: nope is not in the plan language'],
    ['Date.now()', 'ReferenceError: Date is not in the plan language'],
    ['"s".foo()', 'TypeError: foo is not in the plan language'],
    ['({}).toString()', 'TypeError: toString is not in the plan language'],
    ['({ f: 1 }).f()', 'TypeError: ({…}).f is not a function'.replace('({…})', 'the expression')],
    ['const o = {}; o.f()', 'TypeError: o.f is not a function'],
    ['undefined.x', "TypeError: Cannot read properties of undefined (reading 'x')"],
    ['const u = undefined; u.x = 1', "TypeError: Cannot set properties of undefined (setting 'x')"],
    ['[].foo = 1', 'TypeError: foo is not in the plan language'],
    ['new Map().nope', 'TypeError: nope is not in the plan language'],
    ['Math.cbrt(8)', 'TypeError: Math.cbrt is not in the plan language'],
    ['for (const x of 5) {}', 'TypeError: number is not iterable'],
    ['const [a] = null', 'TypeError: null is not iterable'],
    ['const { a } = null', 'TypeError: Cannot destructure null'],
    ['{ const Map = log; new Map() }', 'TypeError: Map is not a constructor'],
    ['1 instanceof log', 'TypeError: instanceof with this right side is not in the plan language'],
    ['"a" in "abc"', "TypeError: Cannot use 'in' operator to search for 'a' in abc"],
    ['Map()', "TypeError: Constructor Map requires 'new'"],
    ['Object(1)', 'TypeError: Object() is not in the plan language'],
    ['new Error("x").stack', 'TypeError: stack is not in the plan language'],
  ]
  for (const [src, want] of throws) expect([src, end(src)]).toEqual([src, `threw ${want} line 1 dropped `])
})

test('the tagged $ template gets the cooked pieces and the raw ones, as JavaScript gives them', () => {
  const seen: Value[] = []
  const tag = new NativeFn('$', args => {
    seen.push(args[0] as Value)
    seen.push((args[0] as unknown as { raw: Value }).raw)
    seen.push(args.slice(1))
    return 1
  })
  run("$`grep -E '\\d+' ${'f'}\\1`", { globals: new Map<string, Value>([['$', tag]]) })
  expect(seen.map(v => represent(v, 0))).toEqual(['["grep -E \'d+\' ",null]', '["grep -E \'\\\\d+\' ","\\\\1"]', '["f"]'])
})

test('a slice evaluates at least 100 000 nodes within SLICE_MS (measured on the developer machine: 1 000 001 in ≈340 ms)', () => {
  const parsed = parse('let i = 0; for (;;) { i = i + 1 }')
  if (!parsed.ok) throw new Error(parsed.text)
  // real time: the criterion is the interpreter's speed on the host clock
  const st = start(parsed.program, { now: () => Date.now(), enqueue: () => ({ ok: false, no: 1 }), log: () => {} })
  const t0 = Date.now() // real time: speed criterion
  expect(advance(st).kind).toBe('limit-slice')
  const ms = Math.max(1, Date.now() - t0) // real time: speed criterion
  const ops = (st as unknown as { ops: number }).ops
  const perSlice = ops >= SLICE_OPS ? (ops * SLICE_MS) / ms : ops
  expect(perSlice).toBeGreaterThanOrEqual(100_000)
})

test('long chains of dependents settle without running out of the host stack', () => {
  expect(end('let p = tools.X({}); for (let i = 0; i < 20000; i++) { const q = p; p = (async () => q)() } return (await p).text')).toBe('ended X ok')
  expect(end('let p = tools.X({}); for (let i = 0; i < 20000; i++) p = Promise.all([p]); let v = await p; for (let i = 0; i < 20000; i++) v = v[0]; return v.text')).toBe(
    'ended X ok',
  )
})

test('a host error of the script\'s own code (a conversion, a stack it ran out of) is a script error, caught or THREW', () => {
  const deep = 'let a = []; for (let i = 0; i < 10000; i++) a = [[[[[[[[[[a]]]]]]]]]]'
  expect(end(`${deep}; try { '' + a } catch (e) { return e.name }`)).toBe('ended RangeError')
  expect(end(`${deep}\nconst s = '' + a`).startsWith('threw RangeError: ')).toBe(true)
  expect(end(`${deep}\nconst s = '' + a`).endsWith(' line 2 dropped ')).toBe(true)
  // raised in a function body, the error names the body's line, not the call's
  expect(end(`${deep}\nfunction f() {\n  const s = '' + a\n  return s\n}\nf()`).endsWith(' line 3 dropped ')).toBe(true)
})

test('settle walks dependents at once and in order; a second outcome of a call is ignored', () => {
  const r = run('const a = tools.A({}); const order = []; const t1 = (async () => { await a; order.push(1) })(); const t2 = (async () => { await a; order.push(2) })(); await t1; await t2; return order')
  expect(r.result).toEqual({ kind: 'ended', value: [1, 2] })
  const e = new ErrorValue('Error', 'Error', 'x')
  expect(end('await tools.A({})', () => ({ ok: false, error: e }))).toBe('threw Error: x line 1 dropped ')
})
