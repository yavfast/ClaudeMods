// [PL_NEXT_P3] [SP_NEXT_02_07] [SP_NEXT_01_02] The representation of a value (RETURNED with indent 2, a log line and
// preview in one line): a string as is, special values by their string form, Map as pairs, Set as items, undefined
// left out of objects and null in arrays, a structure that holds itself, a level deeper than MAX_NESTING; preview
// cuts by code points with `…`.

import { expect, test } from 'claude-code/testing'
import { MAX_NESTING, MAX_STRING_CHARS } from '../hooks/texts'
import {
  CallValue,
  Closure,
  ErrorValue,
  logLine,
  MapValue,
  overStringLimit,
  NativeFn,
  preview,
  RegExpValue,
  represent,
  ScriptObject,
  SetValue,
  StaticHost,
  TaskValue,
  type Value,
} from '../hooks/values'
import type { FunctionNode } from '../hooks/parser'

const obj = (e: Record<string, Value>): ScriptObject => new ScriptObject(new Map(Object.entries(e)))

test('top-level values: a string as is, undefined as undefined, special values by their string form', () => {
  const fnNode = { type: 'Function', name: 'f', params: [], rest: null, async: false, arrow: false, line: 1, col: 1, awaits: false } as unknown as FunctionNode
  const values: Value[] = [
    'text "q"',
    undefined,
    null,
    true,
    3.5,
    0 / 0,
    -1 / 0,
    new Closure(fnNode, null, 'f'),
    new NativeFn('n', () => 1),
    new ErrorValue('TypeError', 'TypeError', 'bad'),
    new CallValue({}, 7, null),
    new TaskValue(1),
    new RegExpValue(/a+/gi),
    new StaticHost('tools', new Map()),
  ]
  expect(values.map(v => represent(v, 2))).toEqual([
    'text "q"',
    'undefined',
    'null',
    'true',
    '3.5',
    'NaN',
    '-Infinity',
    '[function]',
    '[function]',
    'TypeError: bad',
    '[call 7]',
    '[async value]',
    '/a+/gi',
    '[tools]',
  ])
})

test('structures: JSON with indent 2 or one line; Map as pairs, Set as items, special values as JSON strings', () => {
  const m = new MapValue()
  m.map.set('k', [1, undefined])
  const s = new SetValue()
  s.set.add(2)
  s.set.add(new ErrorValue('Error', 'Error', 'e'))
  const sparse: Value[] = [1]
  sparse[2] = 3
  const v = obj({ a: 'x', skip: undefined, m, s, n: 0 / 0, sparse, empty: [], none: obj({}) })
  expect(represent(v, 0)).toBe('{"a":"x","m":[["k",[1,null]]],"s":[2,"Error: e"],"n":"NaN","sparse":[1,null,3],"empty":[],"none":{}}')
  expect(represent(obj({ a: [1, obj({ b: 2 })] }), 2)).toBe('{\n  "a": [\n    1,\n    {\n      "b": 2\n    }\n  ]\n}')
  const keys = new ScriptObject()
  keys.props.set('b', 1)
  keys.props.set('2', 2)
  keys.props.set('1', 3)
  expect(represent(keys, 0)).toBe('{"1":3,"2":2,"b":1}')
})

test('a structure that holds itself shows "[circular]"; a level deeper than MAX_NESTING "[…]"', () => {
  const o = obj({})
  o.props.set('self', o)
  o.props.set('list', [o])
  expect(represent(o, 0)).toBe('{"self":"[circular]","list":["[circular]"]}')
  const shared = [1]
  expect(represent([shared, shared], 0)).toBe('[[1],[1]]')
  let deep: Value = []
  for (let i = 0; i < MAX_NESTING + 5; i++) deep = [deep]
  const text = represent(deep, 0)
  expect(text.startsWith('['.repeat(MAX_NESTING) + '"[…]"')).toBe(true)
})

test('a log line joins its arguments by a space; preview cuts by code points with …', () => {
  expect(logLine(['a', 1, undefined, null, obj({ b: [2] })])).toBe('a 1 undefined null {"b":[2]}')
  expect(preview('abcdef', 3)).toBe('abc…')
  expect(preview('abc', 3)).toBe('abc')
  expect(preview('😀😀😀', 2)).toBe('😀😀…')
  expect(preview(obj({ a: 'b' }), 200)).toBe('{"a":"b"}')
  expect(preview(undefined, 20)).toBe('undefined')
  expect(preview(undefined, 5)).toBe('undef…')
  expect(preview('x', 0)).toBe('…')
  expect(represent(Array.from({ length: 1000 }, (_, i) => i), 0, 20).length).toBeLessThan(40)
})

test('MAX_STRING_CHARS counts code points: a surrogate pair is one character', () => {
  expect(overStringLimit('x'.repeat(MAX_STRING_CHARS))).toBe(false)
  expect(overStringLimit('x'.repeat(MAX_STRING_CHARS) + 'y')).toBe(true)
  expect(overStringLimit('x'.repeat(MAX_STRING_CHARS - 1) + '😀')).toBe(false)
  expect(overStringLimit('x'.repeat(MAX_STRING_CHARS) + '😀')).toBe(true)
  expect(overStringLimit('😀'.repeat(MAX_STRING_CHARS / 2 + 10))).toBe(false)
  expect(overStringLimit('x'.repeat(2 * MAX_STRING_CHARS + 1))).toBe(true)
})
