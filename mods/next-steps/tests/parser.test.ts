// [PL_NEXT_P2] [SP_NEXT_03_01] [SP_NEXT_01_02] The parse of the plan language and CheckScript: the rows of
// [SP_NEXT_05_01] PlanCall «відмови» (PLAN_EMPTY, PLAN_TOO_LONG, PLAN_SYNTAX with line and column, PLAN_UNSUPPORTED,
// the order of rules 3 and 4), «async-функції» (`await` in a function without `async` — PLAN_SYNTAX), «вкладеність»
// (MAX_NESTING) and «області й теговані шаблони» (a repeated declaration — PLAN_SYNTAX; an escape only a tagged
// template allows, in $`…` — a null cooked piece); every construct of §01_02 parses, every one outside it refuses on
// its line and column; the `awaits` mark and the line of a node that the interpreter and the returned text read (keep).

import { expect, test } from 'claude-code/testing'
import { checkScript, parse, type Program } from '../hooks/parser'
import { MAX_NESTING, MAX_SCRIPT_CHARS, PLAN_EMPTY } from '../hooks/texts'

const tree = (src: string): Program => {
  const r = parse(src)
  if (!r.ok) throw new Error(`${src}: ${r.text}`)
  return r.program
}

const refusal = (src: string): [string, number | undefined, number | undefined, string] => {
  const r = parse(src)
  return r.ok ? ['ok', undefined, undefined, ''] : [r.code, r.line, r.col, r.text]
}

test('every construct of the language parses', () => {
  const ok = [
    // literals
    "1; 2.5; 0x10; 'a'; \"b\"; `t${1}u`; true; false; null; undefined",
    '[1, , ...xs]; ({ a, [k]: 1, "s": 2, 3: 4, ...o, if: 5 })',
    '/ab+c/gimsuy.test(s)',
    // declarations
    'const a = 1, b = 2; let c; let [d = 1, , ...e] = xs; const { f, g: { h = 2 }, ...i } = o',
    'function j(a, b = 1, { c }, [d], ...rest) { return a } async function k() { await x }',
    'const l = function () {}; const m = async function named() {}',
    // statements
    'if (a) b(); else { c() }',
    'if (a) { } else if (b) { } else c()',
    'for (let i = 0; i < 3; i++) {} for (;;) { break } for (i = 0; i < 1; i++) continue',
    'for (const x of xs) {} for (let k in o) {} for ([k, v] of pairs) {} for (x of xs) {} for (o.p of xs) {}',
    'while (a) { break } do { continue } while (a); do x(); while (b)',
    'try { f() } catch (e) { g() } finally { h() } try { f() } catch { g() } try { f() } finally { h() }',
    "try { } catch ({ message }) { log(message) }",
    "throw new Error('x')",
    'return 1',
    'return',
    // functions
    'const f = (a, b = 1, ...r) => a; const g = async x => await x; const h = async (a) => { return a }',
    'const id = x => x; const pair = (a, b) => ({ a, b }); const none = () => {}',
    'function fact(n) { return n <= 1 ? 1 : n * fact(n - 1) }',
    // operators
    'a + b - c * d / e % f ** g',
    '+a; -b; !c; typeof d; delete o.k; delete o?.k; delete o[k]',
    'a === b; a !== b; a == b; a != b; a < b; a <= b; a > b; a >= b',
    'a && b || c; a ?? b; (a && b) ?? c; a ? b : c; a?.b; a?.[b]; a?.(b); a?.b.c()',
    "'k' in o; e instanceof Error; m instanceof Map",
    'a = 1; a += 1; a -= 1; a *= 2; a /= 2; a %= 2; a **= 2; a &&= b; a ||= b; a ??= b; o.p = 1; o[k] = 2',
    'a++; --a; o.n++; ++o[k]',
    'await x; f(...xs); (-x) ** 2; 2 ** -x',
    '[a, b] = [b, a]; ({ a, b: { c } = {} } = o); [o.x, arr[0] = 1, ...rest] = xs',
    // new
    "new Error('x'); new TypeError(); new RangeError(); new SyntaxError(); new ReferenceError()",
    "new Map(); new Set([1]); new RegExp('a', 'g'); new Map; new Map().set(1, 2)",
    // tools, wrappers, output
    "await tools.Bash({ command: 'ls' }); tools['Read']({ file_path: 'a' })",
    'await $`ls ${dir}`.nothrow().timeout(5000); $`echo`.text(); await $(cmd, 1000)',
    "await file('a').text(); file(p).lines(); log(1, 'a'); console.log(x); preview(v, 10)",
    "await Promise.all(files.map(async f => (await tools.Read({ file_path: f })).text.length))",
    // names
    'const змінна = 1; const $x = 2, _y = 3; let of = 1, get = 2, set = 3, async = 4',
    // semicolons inserted
    'const a = 1\nconst b = a + 1\nlog(b)\nreturn b',
  ]
  for (const src of ok) expect([src, refusal(src)[0], refusal(src)[3]]).toEqual([src, 'ok', ''])
})

test('every construct outside the language refuses with PLAN_UNSUPPORTED on its own line and column', () => {
  const rows: [string, string, number][] = [
    ['class A {}', '`class`', 3],
    ['function* g() {}', 'a generator function (`function*`)', 3],
    ['yield 1', '`yield`', 3],
    ["import x from 'y'", '`import`', 3],
    ['export const a = 1', '`export`', 3],
    ['var a = 1', '`var`', 3],
    ['with (o) {}', '`with`', 3],
    ['this.x', '`this`', 3],
    ['super.x', '`super`', 3],
    ['void 0', '`void`', 3],
    ['foo: while (a) {}', 'a label', 3],
    ['while (a) { break foo }', 'a label', 21],
    ['({ get a() { return 1 } })', 'a getter', 6],
    ['({ set a(v) {} })', 'a setter', 6],
    ['a & b', 'the bitwise operator `&`', 5],
    ['a | b', 'the bitwise operator `|`', 5],
    ['a ^ b', 'the bitwise operator `^`', 5],
    ['~a', 'the bitwise operator `~`', 3],
    ['a |= 1', 'the bitwise operator `|=`', 5],
    ['a << 1', 'the shift operator `<<`', 5],
    ['a >> 1', 'the shift operator `>>`', 5],
    ['a >>> 1', 'the shift operator `>>>`', 5],
    ['a <<= 1', 'the shift operator `<<=`', 5],
    ['a, b', 'the comma operator', 4],
    ['for (i = 0, j = 0; i < 1; i++) {}', 'the comma operator', 13],
    ['new Date()', '`new Date`', 3],
    ['new foo.Bar()', '`new foo`', 3],
    ['new (Map)()', '`new` with anything but a listed name', 3],
    // the rest of what lies outside SP_NEXT_01_02
    ['switch (a) {}', '`switch`', 3],
    ['debugger', '`debugger`', 3],
    ['({ f() {} })', 'a method in an object literal', 6],
    ['({ async f() {} })', 'a method in an object literal', 6],
    ['String.raw`x`', 'a tagged template other than', 3],
    ['for await (const x of xs) {}', '`for await`', 7],
    ['10n', 'a BigInt literal', 3],
    ['/a/d', 'the regular expression flag `d`', 3],
    ['new.target', '`new.target`', 3],
    ['import.meta', '`import.meta`', 3],
    ['import("x")', '`import`', 3],
    ['({ async *g() {} })', 'a method in an object literal', 6],
    ['/a/v', 'the regular expression flag `v`', 3],
    ['a &= 1', 'the bitwise operator `&=`', 5],
    ['a ^= 1', 'the bitwise operator `^=`', 5],
    ['a >>= 1', 'the shift operator `>>=`', 5],
    ['a >>>= 1', 'the shift operator `>>>=`', 5],
  ]
  for (const [src, construct, col] of rows) {
    const [code, line, at, text] = refusal(`x = 1;\n  ${src}`)
    expect([src, code, line, at]).toEqual([src, 'PLAN_UNSUPPORTED', 2, col])
    expect(text).toContain(`next-steps: line 2: ${construct}`)
    expect(text).toContain('is not in the plan language (see the skill next-steps:writing-plans).')
  }
})

test('rules 3 and 4 come from one pass: the first failure by the text wins', () => {
  expect(refusal('class A {}\nlet x = ;').slice(0, 3)).toEqual(['PLAN_UNSUPPORTED', 1, 1])
  expect(refusal('let x = ;\nclass A {}').slice(0, 3)).toEqual(['PLAN_SYNTAX', 1, 9])
  expect(refusal("a & b; x = 'open").slice(0, 3)).toEqual(['PLAN_UNSUPPORTED', 1, 3])
  expect(refusal("x = 'open\na & b").slice(0, 3)).toEqual(['PLAN_SYNTAX', 1, 5])
  expect(refusal('class A {}\nx = 1 #').slice(0, 3)).toEqual(['PLAN_UNSUPPORTED', 1, 1])
  expect(refusal('a ?? b || this.x').slice(0, 3)).toEqual(['PLAN_SYNTAX', 1, 8])
  expect(refusal('a ?? b && this.x').slice(0, 3)).toEqual(['PLAN_SYNTAX', 1, 8])
  expect(refusal('`\\1${this.x}`').slice(0, 3)).toEqual(['PLAN_SYNTAX', 1, 2])
  expect(refusal('let a; let [b, a = this] = c').slice(0, 3)).toEqual(['PLAN_SYNTAX', 1, 16])
  // A head keyword as a property name and a block after a line end leave `/` as JavaScript reads it.
  expect(refusal('x = o.for(a) / 2; class A {}').slice(0, 3)).toEqual(['PLAN_UNSUPPORTED', 1, 19])
  expect(refusal('x = o.if(a) / 2')[0]).toBe('ok')
  expect(refusal('x = y\n{}\n/re/.test(s)')[0]).toBe('ok')
})

test('PLAN_EMPTY: no script, not a string, or blank after trimming', () => {
  const inputs: unknown[] = [{}, { script: 1 }, { script: '' }, { script: ' \n\t\u2028' }, null, 'return 1', Object.create({ script: 'x' })]
  for (const input of inputs) {
    const r = checkScript(input)
    expect(r.ok ? 'ok' : [r.code, r.text]).toEqual(['PLAN_EMPTY', PLAN_EMPTY])
  }
})

test('PLAN_TOO_LONG counts code points; the limit itself is accepted', () => {
  const long = checkScript({ script: 'x'.repeat(MAX_SCRIPT_CHARS + 1) })
  expect(long.ok ? 'ok' : [long.code, long.text]).toEqual([
    'PLAN_TOO_LONG',
    `next-steps: the script has ${MAX_SCRIPT_CHARS + 1} characters; the limit is ${MAX_SCRIPT_CHARS}.`,
  ])
  expect(checkScript({ script: 'x'.repeat(MAX_SCRIPT_CHARS) }).ok).toBe(true)
  expect(checkScript({ script: `"${'😀'.repeat(MAX_SCRIPT_CHARS - 2)}"` }).ok).toBe(true)
  const emoji = checkScript({ script: `"${'😀'.repeat(MAX_SCRIPT_CHARS - 1)}"` })
  expect(emoji.ok ? 'ok' : emoji.code).toBe('PLAN_TOO_LONG')
})

test('PLAN_SYNTAX names the line, the column and the message', () => {
  expect(refusal('let x = ;')).toEqual(['PLAN_SYNTAX', 1, 9, 'next-steps: syntax error at line 1, column 9: unexpected ";".'])
  const rows: [string, number, number, string][] = [
    ['f(1,\n  2', 2, 4, 'expected "," but found end of script'],
    ['function f() { await g() }', 1, 16, 'await is only valid at the top level of the script and in async functions'],
    ['const f = () => await g()', 1, 17, 'await is only valid'],
    ['async function f() { const g = () => await h() }', 1, 38, 'await is only valid'],
    ['const x', 1, 8, 'a const declaration needs a value'],
    ['let [a]', 1, 8, 'a destructuring declaration needs a value'],
    ['break', 1, 1, 'break outside a loop'],
    ['while (a) { const f = () => { continue } }', 1, 31, 'continue outside a loop'],
    ['throw\nx', 1, 1, 'a line break cannot follow throw'],
    ['if (a) let b = 1', 1, 8, 'a declaration cannot be the body of if, else or a loop'],
    ['-x ** 2', 1, 4, 'parenthesize a unary operator before **'],
    ['a ?? b || c', 1, 8, 'parenthesize ?? when it stands beside && or ||'],
    ['a || b ?? c', 1, 8, 'parenthesize ??'],
    ['a ?? b && c', 1, 8, 'parenthesize ??'],
    ['a && b ?? c', 1, 8, 'parenthesize ??'],
    ['/(/', 1, 1, 'invalid regular expression'],
    ['/a/gg', 1, 1, 'the flag g is repeated'],
    ['x = 1 y = 2', 1, 7, 'expected ";" but found "y"'],
    ['a?.b = 1', 1, 1, 'invalid assignment target'],
    ['1 = 2', 1, 1, 'invalid assignment target'],
    ['f() = 2', 1, 1, 'invalid assignment target'],
    ['delete x', 1, 1, 'delete needs a property'],
    ['try { }', 1, 8, 'try needs catch or finally'],
    ['({ a = 1 })', 1, 6, 'expected "," but found "="'],
    ['`a${}b`', 1, 5, 'expected an expression but found "}"'],
    ['const if = 1', 1, 7, 'if is a reserved word'],
    ['let await = 1', 1, 5, 'await is a reserved word'],
    ['(a, b)\n=> a', 2, 1, 'a line break cannot stand before =>'],
    ['[...a, b] = c', 1, 6, 'a rest element must be the last one'],
    ['function f(...a = 1) {}', 1, 17, 'a rest element cannot have a default value'],
    ['x = 1 @', 1, 7, 'unexpected character "@"'],
    ['(', 1, 2, 'unexpected end of script'],
    ['{', 1, 2, 'expected "}" but found end of script'],
    ['a?.`x`', 1, 4, 'expected a property name but found template literal'],
    ['while (a) if (b) break else c()', 1, 24, 'expected ";" but found "else"'],
    ['`a\\1`', 1, 3, 'invalid escape sequence'],
    ['`a${b}c\\x`', 1, 8, 'invalid escape sequence'],
    ['let a = 1; let a = 2', 1, 16, 'a is already declared in this scope'],
    ['const f = (a, a) => a', 1, 15, 'a is already declared in this scope'],
    ['const g = b => { let b }', 1, 22, 'b is already declared in this scope'],
    ['function f(a) { let a }', 1, 21, 'a is already declared in this scope'],
    ['function f(a, a) {}', 1, 15, 'a is already declared in this scope'],
    ['{ function h() {} function h() {} }', 1, 28, 'h is already declared in this scope'],
    ['let k; function k() {}', 1, 17, 'k is already declared in this scope'],
    ['function k() {} const k = 1', 1, 23, 'k is already declared in this scope'],
    ['try {} catch (e) { let e }', 1, 24, 'e is already declared in this scope'],
    ['const [m, { n: m }] = x', 1, 16, 'm is already declared in this scope'],
    ['for (const [i, i] of xs) {}', 1, 16, 'i is already declared in this scope'],
  ]
  for (const [src, line, col, message] of rows) {
    const [code, l, c, text] = refusal(src)
    expect([src, code, l, c]).toEqual([src, 'PLAN_SYNTAX', line, col])
    expect(text).toContain(`next-steps: syntax error at line ${line}, column ${col}: ${message}`)
  }
  expect(refusal('/a/x')[3]).not.toContain('..')
})

test('scopes: a name may repeat across scopes, and a function declaration may repeat at a top level', () => {
  const ok = [
    '{ let a } let a',
    'for (let i = 0; i < 1; i++) { let i = 2 }',
    'for (const x of xs) { const x = 1 }',
    'function g() {} function g() {}',
    'function f(a) { function a() {} }',
    'const f = a => { { let a } }',
    'try {} catch (e) { { let e } }',
    'let a; const f = () => { let a }',
    'const h = function h() { let h }',
  ]
  for (const src of ok) expect([src, refusal(src)[0], refusal(src)[3]]).toEqual([src, 'ok', ''])
})

test('a tagged template keeps an escape only a tagged template allows; its cooked piece is null', () => {
  const sed = tree("await $`sed -E 's/(a)/\\1/' f`").body[0]
  expect(sed).toMatchObject({ expr: { type: 'Await', argument: { type: 'TaggedTemplate', quasi: { quasis: [null], raws: ["sed -E 's/(a)/\\1/' f"] } } } })
  for (const src of ['$`dir C:\\users`', '$`printf \\x`', '$`echo \\0123`', '$`a ${b} \\u{110000}`']) expect([src, parse(src).ok]).toEqual([src, true])
  expect(tree('$`a\\n${b}`').body[0]).toMatchObject({ expr: { quasi: { quasis: ['a\n', ''] } } })
})
test('semicolons are inserted at line breaks; return and postfix ++ stop at a line break', () => {
  const ret = tree('return\nx')
  expect(ret.body.map(s => s.type)).toEqual(['Return', 'Expr'])
  expect(ret.body[0]).toMatchObject({ type: 'Return', argument: null })
  const inc = tree('a\n++b')
  expect(inc.body).toMatchObject([
    { type: 'Expr', expr: { type: 'Identifier', name: 'a' } },
    { type: 'Expr', expr: { type: 'Update', op: '++', prefix: true } },
  ])
  expect(tree('a = b\n(c)').body).toHaveLength(1)
})

test('MAX_NESTING bounds the parse: deep scripts refuse with PLAN_SYNTAX instead of exhausting the stack', () => {
  const ok = MAX_NESTING - 50
  expect(parse(`${'('.repeat(ok)}1${')'.repeat(ok)}`).ok).toBe(true)
  const message = `the script nests deeper than ${MAX_NESTING} levels`
  for (const src of [
    `${'('.repeat(MAX_NESTING + 50)}1${')'.repeat(MAX_NESTING + 50)}`,
    `${'('.repeat(9000)}1`,
    `${'!'.repeat(19000)}x`,
    `${'2 ** '.repeat(3000)}2`,
    `${'a = '.repeat(4000)}1`,
    `${'a ? b : '.repeat(2000)}c`,
    `x = ${'['.repeat(MAX_NESTING + 50)}`,
    `${'{'.repeat(MAX_NESTING + 50)}${'}'.repeat(MAX_NESTING + 50)}`,
    `${'if (a) '.repeat(MAX_NESTING + 50)}b()`,
    `${'f(() => '.repeat(MAX_NESTING)}1`,
  ]) {
    const [code, , , text] = refusal(src)
    expect([src.slice(0, 20), code]).toEqual([src.slice(0, 20), 'PLAN_SYNTAX'])
    expect(text).toContain(message)
  }
  // left-nested chains parse in a loop, yet each link is a level of the tree the interpreter walks
  expect(parse(`${'1 + '.repeat(ok)}1`).ok).toBe(true)
  expect(parse(`x${'.y'.repeat(ok)}`).ok).toBe(true)
  for (const src of [`${'1 + '.repeat(5000)}1`, `x${'.y'.repeat(5000)}`, `f${'()'.repeat(5000)}`, `a${' && a'.repeat(MAX_NESTING + 10)}`]) {
    const [code, , , text] = refusal(src)
    expect([src.slice(0, 12), code]).toEqual([src.slice(0, 12), 'PLAN_SYNTAX'])
    expect(text).toContain(message)
  }
})

test('awaits marks the nodes whose evaluation can suspend their own function', () => {
  const p = tree('const a = await f()\ng()\nasync function h() { await y; z() }\nconst k = async () => await w\nif (c) { await d }')
  expect(p.awaits).toBe(true)
  expect(p.body.map(s => s.awaits)).toEqual([true, false, false, false, true])
  const h = p.body[2]
  if (h?.type !== 'FunctionDecl' || h.fn.body.type !== 'Block') throw new Error('no function')
  expect(h.fn.body.body.map(s => s.awaits)).toEqual([true, false])
  const iff = p.body[4]
  if (iff?.type !== 'If') throw new Error('no if')
  expect([iff.test.awaits, iff.consequent.awaits]).toEqual([false, true])
  const k = p.body[3]
  if (k?.type !== 'Var') throw new Error('no var')
  expect(k.decls[0]?.init).toMatchObject({ type: 'Function', async: true, arrow: true, awaits: false, body: { type: 'Await', awaits: true } })
  // an await in a declarator's target counts for the declarator
  const d = tree('const { a = await f() } = o, b = 1\nlet [x = await g()] = []').body
  if (d[0]?.type !== 'Var' || d[1]?.type !== 'Var') throw new Error('no var')
  expect([d[0].awaits, d[0].decls[0]?.awaits, d[0].decls[1]?.awaits, d[1].decls[0]?.awaits]).toEqual([true, true, false, true])
  const loop = tree('for (let [y = await h()] = [], i = 0; i < 1; i++) {}').body[0]
  if (loop?.type !== 'For' || loop.init?.type !== 'Var') throw new Error('no for')
  expect(loop.init.decls.map(x => x.awaits)).toEqual([true, false])
})

test('nodes carry the line and column of their first token', () => {
  const p = tree('x = 1\n\n  if (a) {\n    throw new Error("e")\n  }')
  expect(p.body.map(s => [s.type, s.line, s.col])).toEqual([
    ['Expr', 1, 1],
    ['If', 3, 3],
  ])
  const iff = p.body[1]
  if (iff?.type !== 'If' || iff.consequent.type !== 'Block') throw new Error('no if')
  expect(iff.consequent.body[0]).toMatchObject({ type: 'Throw', line: 4, col: 5, argument: { type: 'New', callee: 'Error', line: 4, col: 11 } })
})

test('the tree: precedence, chains, templates, $ tag, objects, patterns and loops', () => {
  const expr = (src: string): unknown => {
    const s = tree(src).body[0]
    return s?.type === 'Expr' ? s.expr : s
  }
  expect(expr('1 + 2 * 3 ** 2 ** 2')).toMatchObject({
    type: 'Binary', op: '+', left: { value: 1 },
    right: { op: '*', left: { value: 2 }, right: { op: '**', left: { value: 3 }, right: { op: '**', left: { value: 2 }, right: { value: 2 } } } },
  })
  expect(expr('a?.b.c')).toMatchObject({
    type: 'Chain', expression: { type: 'Member', property: 'c', optional: false, object: { type: 'Member', property: 'b', optional: true } },
  })
  expect(expr('`a${b}c`')).toMatchObject({ type: 'Template', quasis: ['a', 'c'], exprs: [{ type: 'Identifier', name: 'b' }] })
  expect(expr('$`ls ${d}\\n`')).toMatchObject({
    type: 'TaggedTemplate', tag: { name: '$' }, quasi: { quasis: ['ls ', '\n'], raws: ['ls ', '\\n'], exprs: [{ name: 'd' }] },
  })
  expect(expr('({ a, [k]: 1, "b c": 2, 3: 4, ...o })')).toMatchObject({
    type: 'Object',
    properties: [
      { computed: false, key: 'a', shorthand: true, value: { type: 'Identifier', name: 'a' } },
      { computed: true, key: { name: 'k' }, value: { value: 1 } },
      { computed: false, key: 'b c' },
      { computed: false, key: '3' },
      { type: 'Spread', argument: { name: 'o' } },
    ],
  })
  expect(expr('new Map([[1, 2]])')).toMatchObject({ type: 'New', callee: 'Map', args: [{ type: 'Array' }] })
  expect(expr('[a, b] = [b, a]')).toMatchObject({ type: 'Assign', op: '=', target: { type: 'ArrayPattern', elements: [{ target: { name: 'a' } }, { target: { name: 'b' } }] } })
  expect(tree('const { a, b: [c = 1], ...r } = o').body[0]).toMatchObject({
    type: 'Var', kind: 'const',
    decls: [{
      target: {
        type: 'ObjectPattern',
        properties: [{ key: 'a', item: { target: { name: 'a' } } }, { key: 'b', item: { target: { type: 'ArrayPattern', elements: [{ target: { name: 'c' }, init: { value: 1 } }] } } }],
        rest: { name: 'r' },
      },
      init: { name: 'o' },
    }],
  })
  expect(tree('for (const [k, v] of Object.entries(o)) {}').body[0]).toMatchObject({ type: 'ForOf', kind: 'const', target: { type: 'ArrayPattern' } })
  expect(tree('for ([a, b] of pairs) {}').body[0]).toMatchObject({ type: 'ForOf', kind: null, target: { type: 'ArrayPattern' } })
  expect(tree('for (k in o) {}').body[0]).toMatchObject({ type: 'ForIn', kind: null, target: { name: 'k' } })
  expect(tree('for (let i = 0, n = 2; i < n; i++) {}').body[0]).toMatchObject({ type: 'For', init: { type: 'Var', decls: [{}, {}] }, test: { op: '<' }, update: { type: 'Update' } })
  expect(expr('async x => x')).toMatchObject({ type: 'Function', async: true, arrow: true, params: [{ target: { name: 'x' } }], body: { name: 'x' } })
  expect(expr('async(x)')).toMatchObject({ type: 'Call', callee: { name: 'async' } })
  expect(expr("'a' in o")).toMatchObject({ type: 'Binary', op: 'in' })
  expect(tree('for (const x of a ? b : c) {}').body[0]).toMatchObject({ type: 'ForOf', right: { type: 'Conditional' } })
})
