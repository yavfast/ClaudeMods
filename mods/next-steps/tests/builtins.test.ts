// [PL_NEXT_P3] [SP_NEXT_01_02] [SP_NEXT_03_02] Every global name and every method of SP_NEXT_01_02 evaluates as in
// JavaScript (`matchAll`, `keys`, `values`, `entries` give arrays); a name outside the language is
// `<name> is not in the plan language`; MAX_STRING_CHARS and MAX_ITEMS give a RangeError the script catches, for
// every string and collection the script makes.

import { expect, test } from 'claude-code/testing'
import { errText, run } from './run'
import { METHOD_TABLES, GLOBALS } from '../hooks/builtins'
import { MAX_ITEMS, PREVIEW_CHARS, PREVIEW_COUNT, STRING_TOO_LONG, TOO_MANY_ITEMS } from '../hooks/texts'
import { type Cx, MapValue, type NativeImpl, represent, SetValue } from '../hooks/values'

function value(script: string): string {
  const r = run(script).result
  if (r.kind === 'ended') return represent(r.value, 0)
  if (r.kind === 'threw') return `threw ${errText(r.value)}`
  return r.kind
}

function check(cases: readonly (readonly [string, string])[]): void {
  for (const [src, want] of cases) expect([src, value(src)]).toEqual([src, want])
}

/** Every name a table below exercises, to compare with the tables of builtins.ts. */
const covered = new Set<string>()
const cover = (kind: string, names: string): void => {
  for (const n of names.split(' ')) covered.add(`${kind}.${n}`)
}

test('global names: JSON, Math, Object, Array, Number, String, Boolean, parse and check functions', () => {
  check([
    ['JSON.parse(\'{"a":[1,"x",null,true],"b":{"c":2}}\')', '{"a":[1,"x",null,true],"b":{"c":2}}'],
    ['JSON.parse(\'[1,2,{"k":3}]\', (k, v) => typeof v === "number" ? v * 10 : v)', '[10,20,{"k":30}]'],
    ['JSON.parse(\'{"a":1,"b":2}\', (k, v) => k === "a" ? undefined : v)', '{"b":2}'],
    ["try { JSON.parse('{x}') } catch (e) { return e.name }", 'SyntaxError'],
    ['JSON.stringify({ a: [1, "x", undefined, () => 1], b: undefined, c: null, d: 0/0 })', '{"a":[1,"x",null,null],"c":null,"d":null}'],
    ['JSON.stringify({ a: 1, b: [2] }, null, 2)', '{\n  "a": 1,\n  "b": [\n    2\n  ]\n}'],
    ['JSON.stringify({ a: 1, b: 2, c: 3 }, ["a", "c"])', '{"a":1,"c":3}'],
    ['JSON.stringify({ a: 1, b: "s" }, (k, v) => typeof v === "number" ? v + 1 : v)', '{"a":2,"b":"s"}'],
    ['JSON.stringify([new Map([[1, 2]]), new Set([1]), new Error("e"), /r/])', '[{},{},{},{}]'],
    ['JSON.stringify(undefined)', 'undefined'],
    ['const o = {}; o.self = o; JSON.stringify(o)', 'threw TypeError: Converting circular structure to JSON'],
    ['[Math.abs(-2), Math.ceil(1.2), Math.floor(1.8), Math.round(2.5), Math.trunc(-1.7), Math.sign(-3)]', '[2,2,1,3,-1,-1]'],
    ['[Math.min(3, 1, 2), Math.max(...[3, 9]), Math.pow(2, 10), Math.sqrt(16), Math.log(1), Math.exp(0)]', '[1,9,1024,4,0,1]'],
    ['const r = Math.random(); r >= 0 && r < 1', 'true'],
    ['const o = { b: 1, a: 2, 1: 3 }; [Object.keys(o), Object.values(o), Object.entries(o)]', '[["1","b","a"],[3,1,2],[["1",3],["b",1],["a",2]]]'],
    ['[Object.keys([5, 6]), Object.keys("ab"), Object.keys(new Map())]', '[["0","1"],["0","1"],[]]'],
    ['Object.keys(null)', 'threw TypeError: Cannot convert undefined or null to object'],
    ['Object.fromEntries([["a", 1], ["b", 2]])', '{"a":1,"b":2}'],
    ['Object.fromEntries(new Map([["m", 1]]))', '{"m":1}'],
    ['const t = { a: 1 }; const r = Object.assign(t, { b: 2 }, null, { a: 3 }); [r === t, t]', '[true,{"a":3,"b":2}]'],
    ['[Array.isArray([]), Array.isArray({}), Array.isArray("a")]', '[true,false,false]'],
    ['[Array.from("ab"), Array.from(new Set([1, 1, 2])), Array.from({ length: 3 }, (_, i) => i * 2), Array.from([1, 2], x => x + 1)]', '[["a","b"],[1,2],[0,2,4],[2,3]]'],
    ['[Number("12"), Number(""), Number("x"), Number(), String(12), String(), String(null), Boolean(""), Boolean("a")]', '[12,0,"NaN",0,"12","","null",false,true]'],
    ['[parseInt("42px"), parseInt("ff", 16), parseFloat("3.5e1x"), isNaN("x"), isNaN("1"), isFinite("1"), isFinite(1 / 0)]', '[42,255,35,true,false,true,false]'],
    ['[Number.isInteger(2), Number.isInteger(2.5), Number.isInteger("2"), Number.isFinite(1), Number.isFinite("1")]', '[true,false,false,true,false]'],
    ['Number.isNaN(1)', 'threw TypeError: Number.isNaN is not in the plan language'],
  ])
  cover('global', 'JSON.parse JSON.stringify Math.abs Math.ceil Math.floor Math.round Math.trunc Math.sign Math.min Math.max Math.pow Math.sqrt Math.log Math.exp Math.random Object.keys Object.values Object.entries Object.fromEntries Object.assign Array.isArray Array.from Number String Boolean parseInt parseFloat isNaN isFinite Number.isInteger Number.isFinite')
})

test('global names: Promise.all, the constructors, log, console.log, preview', () => {
  check([
    ['await Promise.all([1, "a"])', '[1,"a"]'],
    ['Promise.all("ab")', 'threw TypeError: Promise.all takes an array'],
    ['const e = new Error("m"); [e.name, e.message, e instanceof Error, String(e)]', '["Error","m",true,"Error: m"]'],
    ['[new TypeError("t"), new RangeError("r"), new SyntaxError("s"), new ReferenceError("f"), Error("no new")]', '["TypeError: t","RangeError: r","SyntaxError: s","ReferenceError: f","Error: no new"]'],
    ['const e = new TypeError("t"); e.message = "u"; e.name = "N"; [e.name, e.message, e instanceof TypeError]', '["N","u",true]'],
    ['const m = new Map([["a", 1]]); const s = new Set("aab"); const r = new RegExp("a+", "g"); [m.get("a"), s.size, r.source, r.flags, new RegExp(/x/i).flags, RegExp("y").source]', '[1,2,"a+","g","i","y"]'],
    ['new RegExp("a", "d")', 'threw TypeError: the regular expression flag d is not in the plan language'],
    ['try { new RegExp("(") } catch (e) { return e.name }', 'SyntaxError'],
    ['new Map([1])', 'threw TypeError: Iterator value number is not an entry object'],
    ["preview('abcdef', 3) + '|' + preview({ a: 'b' }) + '|' + preview(undefined) + '|' + preview('x'.repeat(300)).length", `abc…|{"a":"b"}|undefined|${PREVIEW_CHARS + 1}`],
    ['preview("a", -1)', `threw RangeError: ${PREVIEW_COUNT}`],
  ])
  const logs = run("log('a', 1, [2], { b: undefined, c: 'd' }, undefined, null); console.log(new Map([[1, 2]]), new Set([3]), new Error('e'))").logs
  expect(logs).toEqual(['a 1 [2] {"c":"d"} undefined null', '[[1,2]] [3] Error: e'])
  cover('global', 'Promise.all Error TypeError RangeError SyntaxError ReferenceError Map Set RegExp log console.log preview')
})

test('string methods', () => {
  check([
    ['const s = "Hello"; [s.length, s.at(-1), s.charAt(1), s.concat("!", 1), s.includes("ell"), s.startsWith("He"), s.endsWith("lo")]', '[5,"o","e","Hello!1",true,true,true]'],
    ['const s = "abcabc"; [s.indexOf("c"), s.lastIndexOf("c"), s.slice(-2), s.substring(1, 3), s[0], s[10]]', '[2,5,"bc","bc","a",null]'],
    ['["a,b,,c".split(","), "a1b2".split(/\\d/), "abc".split(""), "a,b,c".split(",", 2)]', '[["a","b","","c"],["a","b",""],["a","b","c"],["a","b"]]'],
    ['[" x ".trim(), " x ".trimStart(), " x ".trimEnd(), "5".padStart(3, "0"), "5".padEnd(3), "ab".repeat(2)]', '["x","x "," x","005","5  ","abab"]'],
    ['["a-b-c".replace("-", "+"), "a-b-c".replace(/-/g, "+"), "a-b-c".replaceAll("-", "+"), "a1b2".replace(/\\d/g, d => d * 2), "x=1".replace(/(?<k>\\w)=(\\d)/, (m, k, v, off, str, g) => g.k + v + off)]', '["a+b-c","a+b+c","a+b+c","a2b4","x10"]'],
    ['["ab12cd".match(/\\d+/)[0], "ab12cd".match(/\\d+/).index, "a1b2".match(/\\d/g), "abc".match(/z/), "k=v".match(/(?<key>\\w)=/).groups.key]', '["12",2,["1","2"],null,"k"]'],
    ['"a1b22".matchAll(/\\d+/g).map(m => [m[0], m.index])', '[["1",1],["22",3]]'],
    ['try { "a1".matchAll(/\\d/) } catch (e) { return e.name }', 'TypeError'],
    ['["abc".search(/c/), "AbC".toLowerCase(), "abc".toUpperCase(), "a".localeCompare("b"), "b".localeCompare("a")]', '[2,"abc","ABC",-1,1]'],
    ['try { "abc".includes(/a/) } catch (e) { return e.name }', 'TypeError'],
  ])
  cover('string', 'at charAt concat includes startsWith endsWith indexOf lastIndexOf slice substring split trim trimStart trimEnd padStart padEnd repeat replace replaceAll match matchAll search toLowerCase toUpperCase localeCompare')
})

test('array methods', () => {
  check([
    ['const a = [1, 2]; const n = a.push(3, 4); const p = a.pop(); const s = a.shift(); const u = a.unshift(0); [n, p, s, u, a, a.length, a.at(-1)]', '[4,4,1,3,[0,2,3],3,3]'],
    ['const a = [1, 2, 3, 4]; const r = a.splice(1, 2, "x"); [r, a, a.slice(1), a.concat([5], 6), a.join("-"), [1, [2, 3]].join()]', '[[2,3],[1,"x",4],["x",4],[1,"x",4,5,6],"1-x-4","1,2,3"]'],
    ['[[1, 2, 3].reverse(), [3, 1, 10, 2].sort(), [3, 1, 10, 2].sort((a, b) => a - b), ["b", undefined, "a"].sort()]', '[[3,2,1],[1,10,2,3],[1,2,3,10],["a","b",null]]'],
    ['const a = [1, 2, 3, 2]; [a.indexOf(2), a.lastIndexOf(2), a.includes(3), a.includes(9), [0/0].includes(0/0), [0/0].indexOf(0/0)]', '[1,3,true,false,true,-1]'],
    ['const a = [5, 12, 8, 130]; [a.find(x => x > 10), a.findIndex(x => x > 10), a.findLast(x => x > 10), a.findLastIndex(x => x > 10), a.find(x => x > 999)]', '[12,1,130,3,null]'],
    ['const a = [1, 2, 3]; [a.filter(x => x % 2), a.map((x, i) => x * i), a.flatMap(x => [x, x]), [1, [2, [3, [4]]]].flat(), [1, [2, [3]]].flat(2)]', '[[1,3],[0,2,6],[1,1,2,2,3,3],[1,2,[3,[4]]],[1,2,3]]'],
    ['let s = 0; [1, 2].forEach((x, i, arr) => { s += x * arr.length + i }); s', '7'],
    ['[[1, 2].some(x => x > 1), [1, 2].every(x => x > 1), [1, 2, 3].reduce((a, b) => a + b), [1, 2].reduce((a, b) => a + b, 10), [].reduce((a, b) => a, "init")]', '[true,false,6,13,"init"]'],
    ['try { [].reduce((a, b) => a) } catch (e) { return e.name }', 'TypeError'],
    ['[["a", "b"].keys(), ["a", "b"].entries()]', '[[0,1],[[0,"a"],[1,"b"]]]'],
    ['[1].map(5)', 'threw TypeError: 5 passed to map is not a function'.replace('5 passed', 'number passed')],
    ['const a = [1, 2, 3]; a.length = 1; a[3] = 9; [a, a.length]', '[[1,null,null,9],4]'],
    ['[].values()', 'threw TypeError: values is not in the plan language'],
  ])
  cover('array', 'at push pop shift unshift splice slice concat join reverse sort indexOf lastIndexOf includes find findIndex findLast findLastIndex filter map flatMap flat forEach some every reduce keys entries')
})

test('RegExp, Map, Set and error methods', () => {
  check([
    ['const r = /a(\\d)/g; const t = r.test("xa1"); const li = r.lastIndex; r.lastIndex = 0; const e = r.exec("a2a3"); [t, li, e[0], e[1], e.index, e.input, r.lastIndex, r.source, r.flags]', '[true,3,"a2","2",0,"a2a3",2,"a(\\\\d)","g"]'],
    ['/z/.exec("abc")', 'null'],
    ['const m = new Map(); const same = m.set("a", 1) === m; m.set("b", 2); const r = [same, m.get("a"), m.has("b"), m.size, m.delete("a"), m.delete("zz"), m.keys(), m.values(), m.entries()]; m.clear(); r.push(m.size); r', '[true,1,true,2,true,false,["b"],[2],[["b",2]],0]'],
    ['const m = new Map([["k", 1], ["j", 2]]); const out = []; m.forEach((v, k, map) => out.push(k + v + (map === m))); out', '["k1true","j2true"]'],
    ['const s = new Set(); const same = s.add(1) === s; s.add(2).add(2); const r = [same, s.has(1), s.size, s.delete(1), s.keys(), s.values(), s.entries()]; s.clear(); r.push(s.size); r', '[true,true,2,true,[2],[2],[[2,2]],0]'],
    ['const s = new Set(["x"]); const out = []; s.forEach((v, k, set) => out.push(v + k + (set === s))); out', '["xxtrue"]'],
    ['const k = {}; const m = new Map([[k, "obj"], [0/0, "nan"]]); [m.get(k), m.get({}), m.get(0/0)]', '["obj",null,"nan"]'],
    ['new Set([1]).get(1)', 'threw TypeError: get is not in the plan language'],
    ['new Map().add(1)', 'threw TypeError: add is not in the plan language'],
    ['const e = new RangeError("r"); [e.name, e.message]', '["RangeError","r"]'],
  ])
  cover('RegExp', 'test exec')
  cover('Map', 'get set has delete clear keys values entries forEach')
  cover('Set', 'add has delete clear keys values entries forEach')
})

test('every method of the tables and every global name has a case above', () => {
  const kinds: Record<string, string> = { string: 'string', array: 'array', Map: 'Map', Set: 'Set', RegExp: 'RegExp' }
  const missing: string[] = []
  for (const [kind, table] of METHOD_TABLES) for (const name of table.keys()) if (!covered.has(`${kinds[kind]}.${name}`)) missing.push(`${kind}.${name}`)
  const plain = new Set(['undefined', 'JSON', 'Math', 'Object', 'Array', 'Promise', 'console'])
  for (const name of GLOBALS.keys()) if (!plain.has(name) && !covered.has(`global.${name}`)) missing.push(name)
  expect(missing).toEqual([])
})

test('MAX_STRING_CHARS gives a RangeError the script catches, for every string the script makes', () => {
  check([
    ["try { 'x'.repeat(9000000) } catch (e) { return e.name + ': ' + e.message }", `RangeError: ${STRING_TOO_LONG}`],
    ["const a = 'x'.repeat(5000000); try { a + a } catch (e) { return e.message }", STRING_TOO_LONG],
    ["const a = 'x'.repeat(5000000); try { `${a}${a}` } catch (e) { return e.message }", STRING_TOO_LONG],
    ["try { 'y'.padStart(17000000) } catch (e) { return e.message }", STRING_TOO_LONG],
    ["const a = 'x'.repeat(5000000); try { [a, a].join('') } catch (e) { return e.message }", STRING_TOO_LONG],
  ])
  const made = run(
    [
      "const big = Array.from({ length: 2000 }, () => 'x'.repeat(5000))",
      'const r = []',
      'try { String(big) } catch (e) { r.push(e.message) }',
      'try { new Error(big) } catch (e) { r.push(e.message) }',
      "const e = new Error('m'); try { e.message = big } catch (x) { r.push(x.message) }",
      'const o = {}; try { o[big] = 1 } catch (x) { r.push(x.message) }',
      'try { Object.fromEntries([[big, 1]]) } catch (x) { r.push(x.message) }',
      'return r',
    ].join('\n'),
  ).result
  expect(made).toEqual({ kind: 'ended', value: [STRING_TOO_LONG, STRING_TOO_LONG, STRING_TOO_LONG, STRING_TOO_LONG, STRING_TOO_LONG] })
})

test('MAX_ITEMS gives a RangeError the script catches', () => {
  check([
    [`try { Array.from({ length: ${MAX_ITEMS + 1} }) } catch (e) { return e.name + ': ' + e.message }`, `RangeError: ${TOO_MANY_ITEMS}`],
    [`const a = Array.from({ length: ${MAX_ITEMS} }); try { a.push(1) } catch (e) { return [e.message, a.length] }`, `["${TOO_MANY_ITEMS}",${MAX_ITEMS}]`],
    [`const a = []; try { a[${MAX_ITEMS}] = 1 } catch (e) { return e.message }`, TOO_MANY_ITEMS],
    [`const a = Array.from({ length: ${MAX_ITEMS} }); try { [...a, 1] } catch (e) { return e.message }`, TOO_MANY_ITEMS],
  ])
})

test('a Map or a Set of MAX_ITEMS items refuses one more item, not a known key', () => {
  const cx = { fail: (kind: string, message: string) => new Error(`${kind}: ${message}`) } as unknown as Cx
  const thrown = (f: () => unknown): string => {
    try {
      f()
      return 'none'
    } catch (e) {
      return (e as Error).message
    }
  }
  const m = new MapValue()
  const st = new SetValue()
  for (let i = 0; i < MAX_ITEMS; i++) {
    m.map.set(i, i)
    st.set.add(i)
  }
  const set = METHOD_TABLES.get('Map')?.get('set') as NativeImpl
  const add = METHOD_TABLES.get('Set')?.get('add') as NativeImpl
  expect([thrown(() => set(['x', 1], cx, m, 1)), thrown(() => set([0, 2], cx, m, 1)), m.map.size]).toEqual([`RangeError: ${TOO_MANY_ITEMS}`, 'none', MAX_ITEMS])
  expect([thrown(() => add(['x'], cx, st, 1)), thrown(() => add([0], cx, st, 1)), st.set.size]).toEqual([`RangeError: ${TOO_MANY_ITEMS}`, 'none', MAX_ITEMS])
})
