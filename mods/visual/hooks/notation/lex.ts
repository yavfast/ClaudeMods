// [SP_VIS_02_03] Text preparation (fences, comments, trimming) and lexing of the notation:
// OpenUI 1.0 §1.2–1.3 within the subset. Lexing never fails.
//
// `extractFences` and its helpers port `stripFences` of packages/lang-core/src/parser/parser.ts of
// https://github.com/thesysdev/openui, commit bb01b38f (clone in ext_repos/openui), under its license:
//
// The MIT License (MIT)
//
// Copyright (c) 2011-2024 Thesys Inc.
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in
// all copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
// THE SOFTWARE.

/** A token of the notation subset; `offset` is its start in the prepared text. */
export type Token =
  | { kind: 'name'; text: string; offset: number }
  | { kind: 'str'; value: string; closed: boolean; offset: number }
  | { kind: 'num'; value: number; offset: number }
  | { kind: 'punct'; text: string; offset: number }
  | { kind: 'other'; text: string; offset: number }
  | { kind: 'newline'; offset: number }
  /** [SP_SESS_01_12] A path of the session layout, only in the mode `layout`: `$/a/b` (`abs`) or `$a/b`. */
  | { kind: 'path'; abs: boolean; segments: string[]; offset: number }

/**
 * [SP_SESS_02_07] The mode of the notation: `show` is C_VIS; `layout` is the session layout, whose lexing
 * also reads paths `$/…` and `$…` (any other `$` form stays outside the subset).
 */
export type NotationMode = 'show' | 'layout'

const FENCE = '```'

/** Quote state carried across lines: no string, a double-quoted one, a single-quoted one. */
type Quote = 'none' | 'double' | 'single'

/** Text that starts a statement (`name =` or `$name =`). */
const STATEMENT_START = /^\s*\$?[A-Za-z_]\w*\s*=(?!=)/

/** A fence line's tag (letters, digits, `_ . + -`) and the rest of the line, trimmed. */
type Fence = { tag: string; rest: string }

/**
 * [SP_VIS_02_03] A fence line: blanks, three backticks, an optional tag, the rest of the line. Decides
 * what the reference's regex `^[ \t]*```[ \t]*([\w.+-]*)[ \t]*(.*?)[ \t]*\r?$` decides, in one pass:
 * that regex backtracks for ages on a line whose CR, U+2028 or U+2029 follows a long run of blanks.
 * As in it, one CR at the end is dropped and any other line terminator makes the line no fence line.
 */
export function fenceLine(line: string): Fence | null {
  let start = 0
  while (isBlank(line.charAt(start))) start++
  if (!line.startsWith(FENCE, start)) return null
  start += FENCE.length
  let end = line.endsWith('\r') ? line.length - 1 : line.length
  for (let i = start; i < end; i++) {
    const c = line.charAt(i)
    if (c === '\n' || c === '\r' || c === '\u2028' || c === '\u2029') return null
  }
  while (isBlank(line.charAt(start))) start++
  let tagEnd = start
  while (tagEnd < end && /[\w.+-]/.test(line.charAt(tagEnd))) tagEnd++
  let restStart = tagEnd
  while (isBlank(line.charAt(restStart))) restStart++
  while (end > restStart && isBlank(line.charAt(end - 1))) end--
  return { tag: line.slice(start, tagEnd), rest: line.slice(restStart, end) }
}

function isBlank(c: string): boolean {
  return c === ' ' || c === '\t'
}

/**
 * [SP_VIS_02_03] Prepared text of a description: the program out of its fences, comments stripped,
 * whitespace trimmed from both ends.
 */
export function prepare(source: string): string {
  return prepareStart(source).trimEnd()
}

/**
 * [SP_VIS_02_06] Prepared text of a description still being written: as `prepare`, trimmed at the start
 * only, so offsets in it are offsets in the prepared text of the whole description.
 */
export function prepareStart(source: string): string {
  return stripComments(extractFences(source)).trimStart()
}

/**
 * [SP_VIS_02_03] Step 1, OpenUI 1.0 §1.2: the program out of markdown code fences. A fence line opens a
 * block and the next one closes it (an unclosed block runs to the end); code may follow the tag on the
 * opening line; three backticks closed again on that line are inline code; a block tagged `openui-js`
 * is skipped. When a block's first code line starts a statement, the program is every block joined;
 * otherwise text outside the blocks that holds a statement is the program. A fence line inside a
 * double-quoted string is part of it; outside blocks only a statement line and its continuation lines
 * can open a string. A port of `stripFences` of OpenUI lang-core (license at the top of this file).
 */
function extractFences(text: string): string {
  if (!text.includes(FENCE)) return text
  const blocks: string[] = []
  const outside: string[] = []
  let body: string[] | null = null
  let script = false
  const scan: CodeScan = { open: false, depth: 0 }
  for (const line of text.split('\n')) {
    const fence = scan.open ? null : fenceLine(line)
    if (!fence) {
      if (script) continue
      ;(body ?? outside).push(line)
      if (scan.open || scan.depth > 0 || body !== null || STATEMENT_START.test(line)) scanCode(line, scan)
      continue
    }
    scan.depth = 0
    const { tag, rest } = fence
    if (body !== null) {
      // Any fence line closes an open block; what follows it on that line is ignored.
      if (!script) blocks.push(body.join('\n'))
      body = null
      script = false
      continue
    }
    if (rest.includes(FENCE)) continue
    const code = openerCode(tag, rest)
    script = tag.toLowerCase() === 'openui-js'
    body = code === null ? [] : [code]
  }
  if (body !== null && !script) blocks.push(body.join('\n'))
  if (blocks.some(startsProgram)) return blocks.join('\n')
  const unfenced = outside.some(line => STATEMENT_START.test(line))
  return unfenced || blocks.every(block => block.trim() === '') ? outside.join('\n') : blocks.join('\n')
}

/** Code on a fence opener's line (```` ```openui root = … ```` or ```` ```root = … ````), or null. */
function openerCode(tag: string, rest: string): string | null {
  if (STATEMENT_START.test(rest)) return rest
  if (tag && /^=(?!=)/.test(rest)) return `${tag} ${rest}`
  return null
}

/** Whether a block's first code line, after blank and comment lines, starts a statement. */
function startsProgram(block: string): boolean {
  return STATEMENT_START.test(block.replace(/^(\s*(\/\/|#)[^\n]*\n)+/, ''))
}

/** String and bracket state after lines of code: an open double-quoted string, the bracket depth. */
type CodeScan = { open: boolean; depth: number }

function scanCode(line: string, scan: CodeScan): void {
  for (let i = 0; i < line.length; i++) {
    const c = line.charAt(i)
    if (scan.open) {
      if (c === '\\') i++
      else if (c === '"') scan.open = false
    } else if (c === '"') scan.open = true
    else if (c === '(' || c === '[' || c === '{') scan.depth++
    else if ((c === ')' || c === ']' || c === '}') && scan.depth > 0) scan.depth--
  }
}

/** [SP_VIS_02_03] Step 2. `//` and `#` outside quoted strings start a comment to the end of the line. */
function stripComments(text: string): string {
  let out = ''
  let quote: Quote = 'none'
  let i = 0
  while (i < text.length) {
    const c = text.charAt(i)
    if (quote !== 'none') {
      if (c === '\\' && i + 1 < text.length) {
        out += c + text.charAt(i + 1)
        i += 2
        continue
      }
      if ((quote === 'double' && c === '"') || (quote === 'single' && c === "'")) quote = 'none'
      out += c
      i++
      continue
    }
    if (c === '#' || (c === '/' && text.charAt(i + 1) === '/')) {
      const end = text.indexOf('\n', i)
      i = end < 0 ? text.length : end
      continue
    }
    if (c === '"') quote = 'double'
    else if (c === "'") quote = 'single'
    out += c
    i++
  }
  return out
}

const PUNCT = '=()[],:'
/** Operators of two characters outside the subset. */
const OTHER_PAIRS = new Set(['==', '!=', '<=', '>=', '&&', '||'])
/** Operators and signs outside the subset; any other unmatched character is skipped. */
const OTHER_CHARS = '{}.?!+-*/%&|<>$@'
const NUMBER = /-?[0-9]+(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/y
/** [SP_SESS_01_12] A segment of a path: a name or an index (digits not run into a name). */
const SEGMENT = /[A-Za-z_][A-Za-z0-9_]*|[0-9]+(?![A-Za-z0-9_])/y

/**
 * [SP_VIS_02_03] Tokens of the prepared text from `from` on, which must be a token boundary; offsets
 * are offsets in `text`. [SP_SESS_02_07] The mode `layout` reads a path where `$` starts one.
 */
export function lex(text: string, from = 0, mode: NotationMode = 'show'): Token[] {
  const tokens: Token[] = []
  let i = from
  while (i < text.length) {
    const c = text.charAt(i)
    if (c === '\n') {
      tokens.push({ kind: 'newline', offset: i })
      i++
      continue
    }
    if (c === ' ' || c === '\t' || c === '\r') {
      i++
      continue
    }
    if (c === '$' && mode === 'layout') {
      const path = readPath(text, i)
      if (path) {
        tokens.push(path.token)
        i = path.end
        continue
      }
    }
    if (isNameStart(c)) {
      let end = i + 1
      while (end < text.length && isNamePart(text.charAt(end))) end++
      tokens.push({ kind: 'name', text: text.slice(i, end), offset: i })
      i = end
      continue
    }
    if (c === '"' || c === "'") {
      const read = readString(text, i)
      tokens.push(read.token)
      i = read.end
      continue
    }
    if (isDigit(c) || (c === '-' && isDigit(text.charAt(i + 1)))) {
      NUMBER.lastIndex = i
      const match = NUMBER.exec(text)
      if (match) {
        tokens.push({ kind: 'num', value: Number(match[0]), offset: i })
        i += match[0].length
        continue
      }
    }
    const pair = text.slice(i, i + 2)
    if (OTHER_PAIRS.has(pair)) {
      tokens.push({ kind: 'other', text: pair, offset: i })
      i += 2
      continue
    }
    if (PUNCT.includes(c)) tokens.push({ kind: 'punct', text: c, offset: i })
    else if (OTHER_CHARS.includes(c)) tokens.push({ kind: 'other', text: c, offset: i })
    i++
  }
  return tokens
}

/**
 * Escapes of a double-quoted string, which are those of JSON (§02_03), besides `\uXXXX`; the partial
 * reading of the tool's JSON input (`jsonprefix.ts`, §02_06) decodes with them too.
 */
export const JSON_ESCAPES: Record<string, string> = { n: '\n', t: '\t', '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', r: '\r' }
/** Escapes of a single-quoted string, besides `\uXXXX`. */
const SINGLE_ESCAPES: Record<string, string> = { "'": "'", '\\': '\\', n: '\n', t: '\t' }
/** The four hex digits of a `\uXXXX` escape. */
export const HEX4 = /^[0-9a-fA-F]{4}$/

/**
 * One quoted string from `start`. A string may hold raw newlines. An unterminated one ends at the end
 * of the text (`closed: false`); a backslash that ends the text stays a backslash (OpenUI 1.0 §4,
 * rule 2). In a double-quoted string an unknown escape and an incomplete `\u` are kept as written;
 * in a single-quoted one an unknown escape keeps the escaped character.
 */
function readString(text: string, start: number): { token: Token; end: number } {
  const quote = text.charAt(start)
  let value = ''
  let i = start + 1
  while (i < text.length) {
    const c = text.charAt(i)
    if (c === quote) return { token: { kind: 'str', value, closed: true, offset: start }, end: i + 1 }
    if (c !== '\\') {
      value += c
      i++
      continue
    }
    if (i + 1 >= text.length) {
      value += '\\'
      i++
      break
    }
    const e = text.charAt(i + 1)
    if (quote === '"') {
      if (e === 'u') {
        const hex = text.slice(i + 2, i + 6)
        if (HEX4.test(hex)) {
          value += String.fromCharCode(parseInt(hex, 16))
          i += 6
        } else {
          value += '\\u'
          i += 2
        }
        continue
      }
      value += JSON_ESCAPES[e] ?? '\\' + e
    } else {
      value += SINGLE_ESCAPES[e] ?? e
    }
    i += 2
  }
  return { token: { kind: 'str', value, closed: false, offset: start }, end: i }
}

/**
 * [SP_SESS_01_12] A path from the `$` at `start`: `$/` then segments, or segments right after `$`, split
 * by `/`; a `/` not followed by a segment ends the path before it. Null: no segment, not a path.
 */
function readPath(text: string, start: number): { token: Token; end: number } | null {
  const abs = text.charAt(start + 1) === '/'
  let i = start + (abs ? 2 : 1)
  const segments: string[] = []
  for (;;) {
    SEGMENT.lastIndex = i
    const match = SEGMENT.exec(text)
    if (!match) break
    segments.push(match[0])
    i += match[0].length
    if (text.charAt(i) !== '/') break
    SEGMENT.lastIndex = i + 1
    if (!SEGMENT.test(text)) break
    i++
  }
  if (segments.length === 0) return null
  return { token: { kind: 'path', abs, segments, offset: start }, end: i }
}

function isNameStart(c: string): boolean {
  return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c === '_'
}

function isNamePart(c: string): boolean {
  return isNameStart(c) || isDigit(c)
}

function isDigit(c: string): boolean {
  return c >= '0' && c <= '9'
}
