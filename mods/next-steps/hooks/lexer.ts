// [PL_NEXT_P2] [SP_NEXT_01_02] [SP_NEXT_03_01] The lexer of the plan language: one index scan over the script
// (PERF-01: no regular expression runs over the script's text, only a one-character class test for non-ASCII names).
// A lexical error does not throw: it becomes an `error` token at its place and ends the token list, so the parse
// reports it only when it reaches it, and an earlier construct outside the language wins (SP_NEXT_03_01, rules 3–4).

import { SYNTAX } from './texts'

export type TokenKind = 'name' | 'num' | 'str' | 'template' | 'regex' | 'punct' | 'eof' | 'error'

/** A piece of a template literal: `…` whole, `…${ head, }…${ middle, }…` tail. */
export type TemplatePart = 'full' | 'head' | 'middle' | 'tail'

export interface Token {
  readonly kind: TokenKind
  /** name and punct: their text; num: its source text; str: its value; error: the PLAN_SYNTAX message; eof: '' */
  readonly value: string
  /** UTF-16 offsets of the token in the script. */
  readonly start: number
  readonly end: number
  /** Line and column of the token's start, from 1; the column counts code points. */
  readonly line: number
  readonly col: number
  /** A line terminator stands between the previous token and this one (semicolon insertion, restricted forms). */
  readonly nl: boolean
  /** num: its value (NaN for a BigInt literal) and whether it carries the suffix `n`. */
  readonly num?: number
  readonly bigint?: boolean
  /** template: the piece, its cooked and raw texts (line ends as `\n`, as JavaScript reads them). */
  readonly part?: TemplatePart
  readonly cooked?: string
  readonly raw?: string
  /** template: the first escape of the piece that only a tagged template allows (JavaScript keeps its raw text and
   *  gives no cooked one); `cooked` is undefined then, and the parse refuses it where the template has no tag. */
  readonly bad?: { readonly line: number; readonly col: number; readonly message: string }
  /** regex: the body between the slashes and the flags. */
  readonly pattern?: string
  readonly flags?: string
  /** `(` `[` `{` and their closers: the index of the matching bracket token, -1 when there is none. */
  match: number
}

const ID_START = /\p{ID_Start}/u
const ID_CONTINUE = /\p{ID_Continue}/u

/** Names after which a `/` starts a regular expression, not a division (unless the name follows `.` or `?.`). */
const BEFORE_EXPRESSION: ReadonlySet<string> = new Set([
  'return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'await', 'yield',
])

/** Names whose `( … )` head a statement. */
const HEADS: ReadonlySet<string> = new Set(['if', 'while', 'for'])
/** Tokens after which a `{` opens a block, so a `/` after its `}` starts a regular expression. */
const BLOCK_AFTER: ReadonlySet<string> = new Set([';', '{', '}', ')', '=>'])
const BLOCK_AFTER_NAMES: ReadonlySet<string> = new Set(['else', 'do', 'try', 'finally', 'catch'])

/** Punctuators by their first character, longest first. */
const PUNCT: ReadonlyMap<string, readonly string[]> = new Map<string, readonly string[]>([
  ['{', ['{']], ['}', ['}']], ['(', ['(']], [')', [')']], ['[', ['[']], [']', [']']],
  [';', [';']], [',', [',']], ['~', ['~']], [':', [':']],
  ['.', ['...', '.']],
  ['?', ['??=', '??', '?.', '?']],
  ['<', ['<<=', '<<', '<=', '<']],
  ['>', ['>>>=', '>>>', '>>=', '>>', '>=', '>']],
  ['=', ['===', '==', '=>', '=']],
  ['!', ['!==', '!=', '!']],
  ['+', ['++', '+=', '+']],
  ['-', ['--', '-=', '-']],
  ['*', ['**=', '**', '*=', '*']],
  ['/', ['/=', '/']],
  ['%', ['%=', '%']],
  ['&', ['&&=', '&&', '&=', '&']],
  ['|', ['||=', '||', '|=', '|']],
  ['^', ['^=', '^']],
])

const isDigit = (c: number): boolean => c >= 48 && c <= 57
const isHex = (c: number): boolean => isDigit(c) || (c >= 97 && c <= 102) || (c >= 65 && c <= 70)
const isOctal = (c: number): boolean => c >= 48 && c <= 55
const isBinary = (c: number): boolean => c === 48 || c === 49
const isLineEnd = (c: number): boolean => c === 10 || c === 13 || c === 0x2028 || c === 0x2029

function isSpace(c: number): boolean {
  if (c === 32 || c === 9 || c === 11 || c === 12 || c === 0xa0 || c === 0xfeff) return true
  if (c < 0x1680) return false
  return c === 0x1680 || (c >= 0x2000 && c <= 0x200a) || c === 0x202f || c === 0x205f || c === 0x3000
}

function isIdStart(cp: number): boolean {
  if (cp < 128) return (cp >= 97 && cp <= 122) || (cp >= 65 && cp <= 90) || cp === 36 || cp === 95
  return ID_START.test(String.fromCodePoint(cp))
}

function isIdPart(cp: number): boolean {
  if (cp < 128) return (cp >= 97 && cp <= 122) || (cp >= 65 && cp <= 90) || cp === 36 || cp === 95 || isDigit(cp)
  return cp === 0x200c || cp === 0x200d || ID_CONTINUE.test(String.fromCodePoint(cp))
}

/** How a token is named in a PLAN_SYNTAX message. */
export function describe(t: Token): string {
  switch (t.kind) {
    case 'eof':
      return SYNTAX.end
    case 'name':
    case 'punct':
      return `"${t.value}"`
    case 'num':
      return SYNTAX.tokenNumber(t.value)
    case 'str':
      return SYNTAX.tokenString
    case 'template':
      return SYNTAX.tokenTemplate
    case 'regex':
      return SYNTAX.tokenRegex
    case 'error':
      return t.value
  }
}

interface Open {
  readonly kind: '(' | '[' | '{' | '${'
  readonly at: number
}

class Scanner {
  readonly toks: Token[] = []
  private readonly stack: Open[] = []
  // the walker: line and column at wPos; positions are asked in increasing order
  private wPos = 0
  private wLine = 1
  private wCol = 1
  private prevEnd = 0

  constructor(private readonly src: string) {}

  private walkTo(pos: number): void {
    const s = this.src
    while (this.wPos < pos) {
      const c = s.charCodeAt(this.wPos)
      if (c === 10 || c === 0x2028 || c === 0x2029) {
        this.wLine++
        this.wCol = 1
        this.wPos++
      } else if (c === 13) {
        this.wLine++
        this.wCol = 1
        this.wPos += s.charCodeAt(this.wPos + 1) === 10 ? 2 : 1
      } else if (c >= 0xd800 && c <= 0xdbff && this.wPos + 1 < s.length) {
        const d = s.charCodeAt(this.wPos + 1)
        this.wCol++
        this.wPos += d >= 0xdc00 && d <= 0xdfff ? 2 : 1
      } else {
        this.wCol++
        this.wPos++
      }
    }
  }

  private push(fields: Omit<Token, 'line' | 'col' | 'nl' | 'match' | 'bad'>, bad?: { readonly at: number; readonly message: string }): Token {
    this.walkTo(this.prevEnd)
    const endLine = this.wLine
    this.walkTo(fields.start)
    const line = this.wLine
    const col = this.wCol
    let badAt: Token['bad']
    if (bad !== undefined) {
      this.walkTo(bad.at)
      badAt = { line: this.wLine, col: this.wCol, message: bad.message }
    }
    const tok: Token = { ...fields, line, col, nl: this.toks.length > 0 && line > endLine, match: -1, ...(badAt === undefined ? {} : { bad: badAt }) }
    this.toks.push(tok)
    this.prevEnd = fields.end
    return tok
  }

  private error(at: number, message: string): void {
    this.push({ kind: 'error', value: message, start: at, end: at })
  }

  private cp(i: number): number {
    return this.src.codePointAt(i) ?? 0
  }

  /** Whether a `/` at this point starts a regular expression: by the token before it. */
  private regexAllowed(): boolean {
    const last = this.toks[this.toks.length - 1]
    if (last === undefined) return true
    switch (last.kind) {
      case 'num':
      case 'str':
      case 'regex':
        return false
      case 'template':
        return last.part === 'head' || last.part === 'middle'
      case 'name':
        return !this.propertyName(this.toks.length - 1) && BEFORE_EXPRESSION.has(last.value)
      case 'punct':
        if (last.value === ')') return this.closesHead(last)
        if (last.value === '}') return this.closesBlock(last)
        return !(last.value === ']' || last.value === '++' || last.value === '--')
      default:
        return true
    }
  }

  /** Whether the name token at `i` follows `.` or `?.`: a property name, never a keyword. */
  private propertyName(i: number): boolean {
    const before = this.toks[i - 1]
    return before !== undefined && before.kind === 'punct' && (before.value === '.' || before.value === '?.')
  }

  /** A `)` that closes the head of `if`, `while` or `for`: a statement follows it, so a `/` starts a regex. */
  private closesHead(close: Token): boolean {
    const at = close.match - 1
    const name = at >= 0 ? this.toks[at] : undefined
    return name !== undefined && name.kind === 'name' && HEADS.has(name.value) && !this.propertyName(at)
  }

  /** A `}` that closes a block (not an object literal): by the token before its `{`, or a `{` on a new line after
   *  a token that ends an expression or after `return`, where the line end ends the statement. */
  private closesBlock(close: Token): boolean {
    if (close.match < 0) return true
    const before = this.toks[close.match - 1]
    if (before === undefined) return true
    if (this.toks[close.match]?.nl === true) {
      const bare = before.kind === 'name' && before.value === 'return' && !this.propertyName(close.match - 1)
      if (bare || this.endsExpression(close.match - 1)) return true
    }
    if (before.kind === 'punct') return BLOCK_AFTER.has(before.value)
    return before.kind === 'name' && BLOCK_AFTER_NAMES.has(before.value)
  }

  /** Whether the token at `i` can end an expression: a `{` after it cannot continue that expression. */
  private endsExpression(i: number): boolean {
    const tok = this.toks[i]
    if (tok === undefined) return false
    switch (tok.kind) {
      case 'num':
      case 'str':
      case 'regex':
        return true
      case 'template':
        return tok.part === 'tail' || tok.part === 'full'
      case 'name':
        return this.propertyName(i) || !BEFORE_EXPRESSION.has(tok.value)
      case 'punct':
        return tok.value === ')' || tok.value === ']' || tok.value === '}' || tok.value === '++' || tok.value === '--'
      default:
        return false
    }
  }

  /** Skips spaces, line ends and comments; -1 after an unterminated comment (its error token is pushed). */
  private skip(i: number): number {
    const s = this.src
    const n = s.length
    while (i < n) {
      const c = s.charCodeAt(i)
      if (isSpace(c) || isLineEnd(c)) {
        i++
      } else if (c === 47 && s.charCodeAt(i + 1) === 47) {
        i += 2
        while (i < n && !isLineEnd(s.charCodeAt(i))) i++
      } else if (c === 47 && s.charCodeAt(i + 1) === 42) {
        const close = s.indexOf('*/', i + 2)
        if (close < 0) {
          this.error(i, SYNTAX.unterminatedComment)
          return -1
        }
        i = close + 2
      } else {
        break
      }
    }
    return i
  }

  run(): Token[] {
    const s = this.src
    const n = s.length
    let i = 0
    for (;;) {
      i = this.skip(i)
      if (i < 0) return this.toks
      if (i >= n) {
        this.push({ kind: 'eof', value: '', start: n, end: n })
        return this.toks
      }
      const c = s.charCodeAt(i)
      const cp = this.cp(i)
      let next: number
      if (isIdStart(cp)) next = this.name(i)
      else if (c === 92) next = (this.error(i, SYNTAX.nameEscape), -1)
      else if (isDigit(c) || (c === 46 && isDigit(s.charCodeAt(i + 1)))) next = this.number(i)
      else if (c === 39 || c === 34) next = this.string(i, c)
      else if (c === 96) next = this.template(i + 1, i, '`')
      else if (c === 125 && this.stack[this.stack.length - 1]?.kind === '${') {
        this.stack.pop()
        next = this.template(i + 1, i, '}')
      } else if (c === 47 && this.regexAllowed()) next = this.regex(i)
      else next = this.punct(i)
      if (next < 0) return this.toks
      i = next
    }
  }

  private name(i: number): number {
    const s = this.src
    const start = i
    i += this.cp(i) > 0xffff ? 2 : 1
    for (;;) {
      if (i >= s.length) break
      const cp = this.cp(i)
      if (cp === 92) {
        this.error(i, SYNTAX.nameEscape)
        return -1
      }
      if (!isIdPart(cp)) break
      i += cp > 0xffff ? 2 : 1
    }
    this.push({ kind: 'name', value: s.slice(start, i), start, end: i })
    return i
  }

  /** Digits of one radix with `_` between two digits; the index after them. */
  private digits(i: number, ok: (c: number) => boolean): number {
    const s = this.src
    while (i < s.length) {
      const c = s.charCodeAt(i)
      if (ok(c)) i++
      else if (c === 95 && i > 0 && ok(s.charCodeAt(i - 1)) && ok(s.charCodeAt(i + 1))) i++
      else break
    }
    return i
  }

  private number(i: number): number {
    const s = this.src
    const start = i
    let integer = true
    const c0 = s.charCodeAt(i)
    const c1 = s.charCodeAt(i + 1) | 32
    if (c0 === 48 && (c1 === 120 || c1 === 111 || c1 === 98)) {
      const ok = c1 === 120 ? isHex : c1 === 111 ? isOctal : isBinary
      const from = i + 2
      i = this.digits(from, ok)
      if (i === from) return (this.error(start, SYNTAX.badNumber), -1)
    } else {
      if (c0 !== 46) {
        i = this.digits(i, isDigit)
        if (c0 === 48 && i - start > 1) return (this.error(start, SYNTAX.badNumber), -1)
      }
      if (s.charCodeAt(i) === 46) {
        integer = false
        const from = i + 1
        i = this.digits(from, isDigit)
        if (c0 === 46 && i === from) return (this.error(start, SYNTAX.badNumber), -1)
      }
      if ((s.charCodeAt(i) | 32) === 101) {
        integer = false
        i++
        if (s.charCodeAt(i) === 43 || s.charCodeAt(i) === 45) i++
        const from = i
        i = this.digits(from, isDigit)
        if (i === from) return (this.error(start, SYNTAX.badNumber), -1)
      }
    }
    let bigint = false
    if (s.charCodeAt(i) === 110 && integer) {
      bigint = true
      i++
    }
    if (i < s.length && (isIdStart(this.cp(i)) || isDigit(s.charCodeAt(i)) || s.charCodeAt(i) === 92)) {
      return (this.error(start, SYNTAX.badNumber), -1)
    }
    const text = s.slice(start, i)
    let plain = ''
    for (const ch of bigint ? text.slice(0, -1) : text) if (ch !== '_') plain += ch
    this.push({ kind: 'num', value: text, start, end: i, num: bigint ? NaN : Number(plain), bigint })
    return i
  }

  /** One escape after a backslash at `i`: the text it stands for and the index after it, or the message of an escape
   *  only a tagged template allows (`end` then passes the backslash and the character after it). */
  private escape(i: number, template: boolean): { readonly ok: true; readonly text: string; readonly end: number } | { readonly ok: false; readonly message: string; readonly end: number } {
    const s = this.src
    const c = s.charCodeAt(i + 1)
    const bad = (message: string): { readonly ok: false; readonly message: string; readonly end: number } => {
      const cp = this.cp(i + 1)
      return { ok: false, message, end: i + 1 >= s.length ? i + 1 : i + 1 + (cp > 0xffff ? 2 : 1) }
    }
    const ok = (text: string, end: number): { readonly ok: true; readonly text: string; readonly end: number } => ({ ok: true, text, end })
    switch (c) {
      case 110:
        return ok('\n', i + 2)
      case 116:
        return ok('\t', i + 2)
      case 114:
        return ok('\r', i + 2)
      case 98:
        return ok('\b', i + 2)
      case 102:
        return ok('\f', i + 2)
      case 118:
        return ok('\v', i + 2)
      case 13:
        return ok('', s.charCodeAt(i + 2) === 10 ? i + 3 : i + 2)
      case 10:
      case 0x2028:
      case 0x2029:
        return ok('', i + 2)
      case 120:
        if (!isHex(s.charCodeAt(i + 2)) || !isHex(s.charCodeAt(i + 3))) return bad(SYNTAX.badEscape)
        return ok(String.fromCharCode(parseInt(s.slice(i + 2, i + 4), 16)), i + 4)
      case 117: {
        if (s.charCodeAt(i + 2) === 123) {
          let k = i + 3
          let v = 0
          while (k < s.length && isHex(s.charCodeAt(k))) {
            v = v * 16 + parseInt(s.charAt(k), 16)
            if (v > 0x10ffff) return bad(SYNTAX.badEscape)
            k++
          }
          if (k === i + 3 || s.charCodeAt(k) !== 125) return bad(SYNTAX.badEscape)
          return ok(String.fromCodePoint(v), k + 1)
        }
        for (let k = i + 2; k < i + 6; k++) if (!isHex(s.charCodeAt(k))) return bad(SYNTAX.badEscape)
        return ok(String.fromCharCode(parseInt(s.slice(i + 2, i + 6), 16)), i + 6)
      }
      default: {
        if (c === 48 && !isDigit(s.charCodeAt(i + 2))) return ok('\0', i + 2)
        if (isDigit(c)) return bad(template ? SYNTAX.badEscape : SYNTAX.octalEscape)
        if (i + 1 >= s.length) return bad(SYNTAX.badEscape)
        const cp = this.cp(i + 1)
        return ok(String.fromCodePoint(cp), i + 1 + (cp > 0xffff ? 2 : 1))
      }
    }
  }

  private string(i: number, quote: number): number {
    const s = this.src
    const start = i
    let value = ''
    let from = ++i
    while (i < s.length) {
      const c = s.charCodeAt(i)
      if (c === quote) {
        value += s.slice(from, i)
        this.push({ kind: 'str', value, start, end: i + 1 })
        return i + 1
      }
      if (c === 10 || c === 13) break
      if (c === 92) {
        value += s.slice(from, i)
        const e = this.escape(i, false)
        if (!e.ok) {
          this.error(i, e.message)
          return -1
        }
        value += e.text
        i = from = e.end
        continue
      }
      i++
    }
    this.error(start, SYNTAX.unterminatedString)
    return -1
  }

  /** A template piece from `i` (after the backtick or the `}` at `at`) to the closing backtick or the next `${`. */
  private template(i: number, at: number, opener: '`' | '}'): number {
    const s = this.src
    let cooked = ''
    let raw = ''
    let from = i
    let bad: { at: number; message: string } | undefined
    const lineEnds = (text: string): string => {
      let out = ''
      for (let k = 0; k < text.length; k++) {
        const c = text.charCodeAt(k)
        if (c === 13) {
          out += '\n'
          if (text.charCodeAt(k + 1) === 10) k++
        } else out += text.charAt(k)
      }
      return out
    }
    while (i < s.length) {
      const c = s.charCodeAt(i)
      if (c === 96 || (c === 36 && s.charCodeAt(i + 1) === 123)) {
        const piece = s.slice(from, i)
        cooked += lineEnds(piece)
        raw += lineEnds(piece)
        const closes = c === 96
        const part: TemplatePart = opener === '`' ? (closes ? 'full' : 'head') : closes ? 'tail' : 'middle'
        const end = closes ? i + 1 : i + 2
        this.push({ kind: 'template', value: '', start: at, end, part, cooked: bad === undefined ? cooked : undefined, raw }, bad)
        if (!closes) this.stack.push({ kind: '${', at: this.toks.length - 1 })
        return end
      }
      if (c === 92) {
        const piece = s.slice(from, i)
        cooked += lineEnds(piece)
        raw += lineEnds(piece)
        const e = this.escape(i, true)
        if (e.ok) cooked += e.text
        else bad ??= { at: i, message: e.message }
        raw += lineEnds(s.slice(i, e.end))
        i = from = e.end
        continue
      }
      i++
    }
    this.error(at, SYNTAX.unterminatedTemplate)
    return -1
  }

  private regex(i: number): number {
    const s = this.src
    const start = i
    let inClass = false
    i++
    while (i < s.length) {
      const c = s.charCodeAt(i)
      if (isLineEnd(c)) break
      if (c === 92) {
        if (i + 1 >= s.length || isLineEnd(s.charCodeAt(i + 1))) break
        i += 2
        continue
      }
      if (c === 91) inClass = true
      else if (c === 93) inClass = false
      else if (c === 47 && !inClass) {
        const pattern = s.slice(start + 1, i)
        let j = i + 1
        while (j < s.length && isIdPart(this.cp(j))) j += this.cp(j) > 0xffff ? 2 : 1
        if (s.charCodeAt(j) === 92) return (this.error(j, SYNTAX.nameEscape), -1)
        this.push({ kind: 'regex', value: s.slice(start, j), start, end: j, pattern, flags: s.slice(i + 1, j) })
        return j
      }
      i++
    }
    this.error(start, SYNTAX.unterminatedRegex)
    return -1
  }

  private punct(i: number): number {
    const s = this.src
    const ch = s.charAt(i)
    const forms = PUNCT.get(ch)
    let value: string | undefined
    if (forms !== undefined) {
      for (const f of forms) {
        if (!s.startsWith(f, i)) continue
        if (f === '?.' && isDigit(s.charCodeAt(i + 2))) continue
        value = f
        break
      }
    }
    if (value === undefined) {
      const cp = this.cp(i)
      const shown = cp < 32 || cp === 127 ? `U+${cp.toString(16).toUpperCase().padStart(4, '0')}` : `"${String.fromCodePoint(cp)}"`
      this.error(i, SYNTAX.badChar(shown))
      return -1
    }
    const tok = this.push({ kind: 'punct', value, start: i, end: i + value.length })
    this.bracket(tok)
    return i + value.length
  }

  /** Pairs brackets: an opener goes on the stack, a closer that matches the top takes it off; a mismatch pairs nothing. */
  private bracket(tok: Token): void {
    const v = tok.value
    const at = this.toks.length - 1
    if (v === '(' || v === '[' || v === '{') {
      this.stack.push({ kind: v, at })
      return
    }
    const want = v === ')' ? '(' : v === ']' ? '[' : v === '}' ? '{' : null
    if (want === null) return
    const top = this.stack[this.stack.length - 1]
    if (top === undefined || top.kind !== want) return
    this.stack.pop()
    tok.match = top.at
    const open = this.toks[top.at]
    if (open !== undefined) open.match = at
  }
}

/** The tokens of a script, ending with `eof`, or with an `error` token at the first lexical error. */
export function lex(src: string): Token[] {
  return new Scanner(src).run()
}
