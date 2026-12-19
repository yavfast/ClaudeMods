// [PL_NEXT_P2] [SP_NEXT_03_01] The lexer of the plan language: positions (line and column from 1, columns in code
// points), numbers, strings, template pieces, regular expressions against division, comments, bracket pairs and the
// error token that ends the list at the first lexical error (keep: the parse's line and column and the order of
// rules 3 and 4 rest on them). The fuzz case runs pieces with line terminators and long blank runs (PERF-01).

import { expect, test } from 'claude-code/testing'
import { lex, type Token } from '../hooks/lexer'

const kinds = (src: string): string[] => lex(src).map(t => `${t.kind}:${t.kind === 'template' ? `${t.part}:${t.cooked}` : t.value}`)
const last = (src: string): Token => {
  const toks = lex(src)
  return toks[toks.length - 1] as Token
}

test('positions: lines from 1, columns in code points; CRLF, CR, U+2028 and U+2029 end a line once', () => {
  const toks = lex('a\n  bc\r\nd\re\u2028f\u2029g')
  expect(toks.map(t => [t.value, t.line, t.col])).toEqual([
    ['a', 1, 1], ['bc', 2, 3], ['d', 3, 1], ['e', 4, 1], ['f', 5, 1], ['g', 6, 1], ['', 6, 2],
  ])
  const emoji = lex("'😀😀' + x")
  expect(emoji.map(t => t.col)).toEqual([1, 6, 8, 9])
})

test('nl marks a line break before a token, a block comment with a line break too', () => {
  const toks = lex('a b\nc /* x\n */ d /* y */ e')
  expect(toks.map(t => [t.value, t.nl])).toEqual([
    ['a', false], ['b', false], ['c', true], ['d', true], ['e', false], ['', false],
  ])
})

test('numbers: radixes, fractions, exponents, separators; BigInt is flagged', () => {
  const nums = lex('0x1F 0o17 0b101 1_000 .5 5. 1e3 2.5E-2 0 10n').filter(t => t.kind === 'num')
  expect(nums.map(t => t.num)).toEqual([31, 15, 5, 1000, 0.5, 5, 1000, 0.025, 0, NaN])
  expect(nums.map(t => t.bigint)).toEqual([false, false, false, false, false, false, false, false, false, true])
})

test('a malformed number is an error token at its start', () => {
  for (const src of ['x = 08', 'x = 0_1', 'x = 1__0', 'x = 1_', 'x = 3in', 'x = 0x', 'x = 1e', 'x = 5.toString']) {
    const t = last(src)
    expect([src, t.kind, t.value, t.col]).toEqual([src, 'error', 'invalid number', 5])
  }
})

test('strings: escapes and line continuation; a raw line break or an octal escape is an error', () => {
  const s = lex(String.raw`'a\n\t\x41\u0042\u{1F600}\0\'"' + "it's"`)
  expect(s[0]?.value).toBe("a\n\tAB😀\0'\"")
  expect(s[2]?.value).toBe("it's")
  expect(lex("'a\\\nb'")[0]?.value).toBe('ab')
  expect(lex("'a\\\r\nb'")[0]?.value).toBe('ab')
  const open = last("x = 'abc\ny'")
  expect([open.kind, open.value, open.line, open.col]).toEqual(['error', 'unterminated string', 1, 5])
  const octal = last("x = '\\1'")
  expect([octal.value, octal.col]).toEqual(['octal escape sequences are not allowed', 6])
  expect(last("'\\x4'").value).toBe('invalid escape sequence')
  expect(last("'\\u{110000}'").value).toBe('invalid escape sequence')
  expect(lex("'\\u{0000041}'")[0]?.value).toBe('A')
})

test('templates: pieces with nested templates and object literals in substitutions', () => {
  expect(kinds('`a${b}c${`d${e}`}f`')).toEqual([
    'template:head:a', 'name:b', 'template:middle:c', 'template:head:d', 'name:e', 'template:tail:', 'template:tail:f', 'eof:',
  ])
  expect(kinds('`x${ {a: 1}.a }y`')).toEqual([
    'template:head:x', 'punct:{', 'name:a', 'punct::', 'num:1', 'punct:}', 'punct:.', 'name:a', 'template:tail:y', 'eof:',
  ])
  const t = lex('`\\n\r\nz`')[0] as Token
  expect([t.part, t.cooked, t.raw]).toEqual(['full', '\n\nz', '\\n\nz'])
  const bad = lex('x = `a\\1b${c}d\\xe`')
  expect(bad.filter(t => t.kind === 'template').map(t => [t.part, t.cooked, t.raw, t.bad])).toEqual([
    ['head', undefined, 'a\\1b', { line: 1, col: 7, message: 'invalid escape sequence' }],
    ['tail', undefined, 'd\\xe', { line: 1, col: 15, message: 'invalid escape sequence' }],
  ])
  const open = last('x = `abc${d}')
  expect([open.kind, open.value, open.col]).toEqual(['error', 'unterminated template literal', 12])
})

test('a slash is a regular expression after an operator or a keyword, a division after a value', () => {
  expect(kinds('a / b / c')).toEqual(['name:a', 'punct:/', 'name:b', 'punct:/', 'name:c', 'eof:'])
  const re = lex('x = /ab+[/]c/gi.test(s)')[2] as Token
  expect([re.kind, re.pattern, re.flags]).toEqual(['regex', 'ab+[/]c', 'gi'])
  expect(lex('return /x/')[1]?.kind).toBe('regex')
  expect(kinds('(a) / 2')).toContain('punct:/')
  expect(kinds('[1] / 2')).toContain('punct:/')
  expect(kinds('i++ / 2')).toContain('punct:/')
  expect(kinds('x /= 2')).toContain('punct:/=')
  expect(lex('if (x) {} /y/.test(z)')[6]?.kind).toBe('regex')
  expect(lex('if (x) /re/.test(s)')[4]?.kind).toBe('regex')
  expect(lex('while (x) /re/')[4]?.kind).toBe('regex')
  expect(lex('f(x) / 2')[4]?.value).toBe('/')
  expect(kinds('x = o.return / 2')).toContain('punct:/')
  expect(kinds('x = o?.in / 2')).toContain('punct:/')
  expect(kinds('x = {} / 2')).toContain('punct:/')
  expect(kinds('f({ a: 1 } / 2)')).toContain('punct:/')
  expect(lex('try {} catch {} /r/')[6]?.kind).toBe('regex')
  expect(lex('const f = () => {} /r/.test(s)')[8]?.kind).toBe('regex')
  // A head keyword used as a property name heads no statement; a `{` on a new line after a value opens a block.
  expect(kinds('x = o.if(a) / 2')).toContain('punct:/')
  expect(kinds('x = o?.while(a) / 2')).toContain('punct:/')
  expect(lex('x = y\n{}\n/re/.test(s)')[5]?.kind).toBe('regex')
  expect(lex('x = y\n{ let z = 1 }\n/re/.test(s)')[9]?.kind).toBe('regex')
  expect(kinds('x = y {} / 2')).toContain('punct:/')
  expect(lex('return\n{}\n/re/')[3]?.kind).toBe('regex')
  expect(kinds('return {} / 2')).toContain('punct:/')
  const open = last('x = /ab\nc/')
  expect([open.value, open.col]).toEqual(['unterminated regular expression', 5])
})

test('comments are skipped; an unterminated block comment is an error at its start', () => {
  expect(kinds('a // b /* c\nd /* e */ f')).toEqual(['name:a', 'name:d', 'name:f', 'eof:'])
  const open = last('a /* b')
  expect([open.kind, open.value, open.col]).toEqual(['error', 'unterminated comment', 3])
})

test('punctuators take the longest form; ?. before a digit is ? and a number', () => {
  expect(kinds('a ?? b ??= c?.d >>>= e ** f ...g => h')).toEqual([
    'name:a', 'punct:??', 'name:b', 'punct:??=', 'name:c', 'punct:?.', 'name:d', 'punct:>>>=', 'name:e', 'punct:**', 'name:f',
    'punct:...', 'name:g', 'punct:=>', 'name:h', 'eof:',
  ])
  expect(kinds('a?.5:1')).toEqual(['name:a', 'punct:?', 'num:.5', 'punct::', 'num:1', 'eof:'])
})

test('brackets are paired by index; a mismatched closer pairs nothing', () => {
  const toks = lex('f((a), [b])')
  expect(toks.map(t => t.match)).toEqual([-1, 9, 4, -1, 2, -1, 8, -1, 6, 1, -1])
  const bad = lex('( ]')
  expect(bad.map(t => t.match)).toEqual([-1, -1, -1])
})

test('names: ASCII, $, _, Unicode letters; an escape in a name or a stray character is an error token', () => {
  expect(kinds('$ _x змінна ab9')).toEqual(['name:$', 'name:_x', 'name:змінна', 'name:ab9', 'eof:'])
  const esc = last('a\\u0062')
  expect([esc.kind, esc.value, esc.col]).toEqual(['error', 'escape sequences in names are not supported', 2])
  const hash = lex('x = 1 # y')
  expect(hash.map(t => t.kind)).toEqual(['name', 'punct', 'num', 'error'])
  expect([hash[3]?.value, hash[3]?.col]).toEqual(['unexpected character "#"', 7])
  expect(last('x\u0001').value).toBe('unexpected character U+0001')
})

test('fuzz: pieces with line terminators and long blank runs lex to tokens that end with eof or one error', () => {
  const pieces = [
    'a', '1', '"s"', "'t'", '`u${v}w`', '/r/g', '(', ')', '{', '}', '[', ']', '+', '/', '\r', '\n', '\u2028', '\u2029',
    ' '.repeat(500), '\t'.repeat(200), '// c\n', '/* c */', '"\r', '`\r\n`', '?.', '...', '=>', 'x\u2028y', '\\', '#',
  ]
  let seed = 7
  const rnd = (n: number): number => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed % n
  }
  for (let round = 0; round < 200; round++) {
    let src = ''
    while (src.length < 2000) src += pieces[rnd(pieces.length)]
    const toks = lex(src)
    const end = toks[toks.length - 1] as Token
    expect(end.kind === 'eof' || end.kind === 'error').toBe(true)
    expect(toks.slice(0, -1).every(t => t.kind !== 'eof' && t.kind !== 'error')).toBe(true)
    for (let k = 1; k < toks.length; k++) {
      const a = toks[k - 1] as Token
      const b = toks[k] as Token
      expect(b.line > a.line || (b.line === a.line && b.col >= a.col)).toBe(true)
    }
  }
})
