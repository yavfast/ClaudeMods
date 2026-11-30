// [SP_VIS_01_05] Program, Statement and Expr; [SP_VIS_02_04] parsing of the prepared text.

import { MAX_NESTING, MAX_STATEMENTS } from '../constants'
import { clip, type VisError } from '../errors'
import { lex, prepare, type NotationMode, type Token } from './lex'
import { RESERVED_CALLS } from './vocab'

/** [SP_SESS_01_12] A path of the session layout: from the root of the data (`abs`) or from the element of the nearest template. */
export type PathExpr = { kind: 'path'; abs: boolean; segments: string[] }

/** [SP_SESS_01_12] The helper of the layout: `_template(path, row)`. */
export const TEMPLATE_CALL = '_template'

/** [SP_VIS_01_05] An expression of the subset. */
export type Expr =
  | { kind: 'str'; value: string }
  | { kind: 'num'; value: number }
  | { kind: 'bool'; value: boolean }
  | { kind: 'null' }
  | { kind: 'list'; items: Expr[] }
  | { kind: 'call'; component: string; args: Expr[] }
  | { kind: 'ref'; name: string }
  | { kind: 'unsupported'; what: string }
  /** Nested deeper than MAX_NESTING (§02_04): left out by the validation without an error of its own. */
  | { kind: 'cut' }
  /** [SP_SESS_01_12] Only in the mode `layout`. */
  | PathExpr
  /** [SP_SESS_01_12] Only in the mode `layout`: the statement `row` for each element of the list at `path`; `row` is a name, not a reference. */
  | { kind: 'template'; path: PathExpr; row: string }

/** [SP_VIS_01_05] One statement `name = expr`. */
export type Statement = {
  name: string
  value: Expr
  /** Complete (§02_06); always true in a batch parse. */
  complete: boolean
  /** Start of the statement in the prepared text. */
  offset: number
}

/** [SP_VIS_01_05] A parsed description. */
export type Program = {
  /** In text order; of two with one name the later one is in force (§02_04). */
  statements: Statement[]
  /** `root` when such a statement exists; the fallback entry needs the vocabulary and is chosen by Validate (§02_05). */
  entry: string | null
  /** Parse problems. */
  problems: VisError[]
}

/**
 * [SP_VIS_02_04] Program of a description (batch). A newline at bracket depth 0 outside a string ends
 * a statement; a line not of the form `name = expr` is skipped without an error. The last statement is
 * closed implicitly when the text ends inside a string or brackets (OpenUI 1.0 §4, rule 7).
 */
export function parse(source: string, mode: NotationMode = 'show'): Program {
  const prepared = prepare(source)
  const problems: VisError[] = []
  return assemble(parseFrom(prepared, 0, problems, mode), problems, prepared.length === 0)
}

/**
 * [SP_SESS_02_16] The hint of layout syntax (`$/…`, `$…`, `_template(`) met in the mode `show`. The parse
 * puts it on the problem itself; Validate keeps it only while the session view part is on.
 */
export const LAYOUT_SYNTAX_HINT = 'paths and _template work only in the session layout'

/** [SP_SESS_01_12] The text of a path as written: `$/a/b` or `$a/b`. */
export function pathText(path: PathExpr): string {
  return `$${path.abs ? '/' : ''}${path.segments.join('/')}`
}

/**
 * [SP_VIS_02_04] The statements of a prepared text from offset `from` (a statement boundary) to its end,
 * the last one closed implicitly; their problems go to `problems`. The batch parse reads from 0, the end
 * of a stream (§02_06) from its last complete statement.
 */
export function parseFrom(prepared: string, from: number, problems: VisError[], mode: NotationMode = 'show'): Statement[] {
  const statements: Statement[] = []
  for (const range of statementRanges(lex(prepared, from, mode))) {
    const statement = parseStatement(range.tokens, true, problems, mode)
    if (statement) statements.push(statement)
  }
  return statements
}

/**
 * [SP_VIS_02_04] Program of parsed statements in text order and the problems their parse reported: the
 * first MAX_STATEMENTS are read, a repeated name is reported, no statement in a non-empty text fails.
 * The batch and the streaming parse (§02_06) share it, so their results agree.
 */
export function assemble(parsed: readonly Statement[], parseProblems: readonly VisError[], empty: boolean): Program {
  const problems = [...parseProblems]
  const statements = parsed.slice(0, MAX_STATEMENTS)
  const dropped = parsed.length - statements.length
  if (dropped > 0) {
    problems.push(parserError('limit-exceeded', 'warning', null,
      `${parsed.length} statements; the first ${MAX_STATEMENTS} are read, ${dropped} dropped`))
  }
  const seen = new Set<string>()
  for (const statement of statements) {
    if (seen.has(statement.name)) {
      problems.push(parserError('duplicate-name', 'warning', statement.name,
        `"${statement.name}" is defined again; the later one is used`))
    }
    seen.add(statement.name)
  }
  if (!empty && statements.length === 0) {
    problems.push(parserError('parse-failed', 'error', null, 'no statements of the form name = Component(...)'))
  }
  return { statements, entry: seen.has('root') ? 'root' : null, problems }
}

/**
 * Tokens of one statement. `end` is the offset after the newline that ended it, or null when the end of
 * the tokens did; `open`: the tokens ended inside a string or brackets (only the last range can).
 */
export type Range = { tokens: Token[]; end: number | null; open: boolean }

/**
 * [SP_VIS_02_04] Ranges of the statements: a newline ends one at bracket depth 0 (strings are single
 * tokens). A closing bracket that does not match the open one is skipped and leaves the stack alone.
 */
export function statementRanges(tokens: Token[]): Range[] {
  const ranges: Range[] = []
  let current: Token[] = []
  const open: string[] = []
  for (const token of tokens) {
    if (token.kind === 'newline') {
      if (open.length === 0) {
        if (current.length > 0) ranges.push({ tokens: current, end: token.offset + 1, open: false })
        current = []
      }
      continue
    }
    current.push(token)
    if (token.kind !== 'punct') continue
    if (token.text === '(' || token.text === '[') open.push(token.text)
    else if ((token.text === ')' && open[open.length - 1] === '(') || (token.text === ']' && open[open.length - 1] === '[')) open.pop()
  }
  if (current.length > 0) {
    const last = current[current.length - 1]!
    ranges.push({ tokens: current, end: null, open: open.length > 0 || (last.kind === 'str' && !last.closed) })
  }
  return ranges
}

/**
 * [SP_VIS_02_04] A statement from its tokens, or null when they lack the form `name = expr`; its parse
 * problems go to `problems`. `complete` is false only for the unfinished tail of a stream (§02_06).
 */
export function parseStatement(tokens: Token[], complete: boolean, problems: VisError[], mode: NotationMode = 'show'): Statement | null {
  const [head, eq] = tokens
  if (!head || head.kind !== 'name' || !eq || eq.kind !== 'punct' || eq.text !== '=' || tokens.length < 3) return null
  const reader = new Reader(tokens, 2, head.text, problems, mode)
  const value = reader.element()
  // Tokens after a complete value are left unread (OpenUI 1.0 §1.6: implementation-defined).
  return { name: head.text, value, complete, offset: head.offset }
}

/** Recursive descent over the tokens of one statement. */
class Reader {
  private i: number
  /** Elements open around the current one: the statement value is read at 1. */
  private depth = 0
  /** `limit-exceeded` for nesting is reported once per statement. */
  private cutReported = false

  constructor(
    private readonly tokens: Token[],
    start: number,
    private readonly statement: string,
    private readonly problems: VisError[],
    private readonly mode: NotationMode,
  ) {
    this.i = start
  }

  /**
   * One element: an argument, a list item or a statement value. An element that holds syntax outside
   * the subset (an operator, member access, an object, `$`, `@`, grouping, a reserved call, a named
   * argument) becomes `unsupported` up to the next `,`, `)` or `]`, with `unsupported-syntax`. An
   * element deeper than MAX_NESTING is skipped the same way and becomes `cut`: the recursion of the
   * parse, the validation and the drawing stays within the stack.
   */
  element(): Expr {
    const start = this.peek()
    if (!start) return this.unsupported('end of text')
    if (this.depth >= MAX_NESTING) {
      this.skipElement()
      return this.tooDeep()
    }
    this.depth++
    const primary = this.primary()
    const next = this.peek()
    let value = primary
    if (primary.kind !== 'unsupported' && next && isForeign(next)) {
      this.skipElement()
      // [SP_SESS_02_16] `_template(` in `show` is layout syntax.
      value = this.unsupported(tokenText(next), primary.kind === 'ref' && primary.name === TEMPLATE_CALL && next.kind === 'punct' && next.text === '(')
    }
    this.depth--
    return value
  }

  private primary(): Expr {
    const token = this.peek()
    if (!token) return this.unsupported('end of text')
    if (token.kind === 'str') {
      this.i++
      return { kind: 'str', value: token.value }
    }
    if (token.kind === 'num') {
      this.i++
      return { kind: 'num', value: token.value }
    }
    if (token.kind === 'path') {
      this.i++
      return { kind: 'path', abs: token.abs, segments: token.segments }
    }
    if (token.kind === 'name') {
      this.i++
      if (token.text === 'true' || token.text === 'false') return { kind: 'bool', value: token.text === 'true' }
      if (token.text === 'null') return { kind: 'null' }
      const after = this.peek()
      if (this.mode === 'layout' && token.text === TEMPLATE_CALL && after?.kind === 'punct' && after.text === '(') {
        this.i++
        return this.template()
      }
      if (isUpper(token.text) && after?.kind === 'punct' && after.text === '(') {
        if (RESERVED_CALLS.includes(token.text)) {
          this.skipElement()
          return this.unsupported(`"${token.text}"`)
        }
        this.i++
        return { kind: 'call', component: token.text, args: this.items(')') }
      }
      return { kind: 'ref', name: token.text }
    }
    if (token.kind === 'punct' && token.text === '[') {
      this.i++
      return { kind: 'list', items: this.items(']') }
    }
    // [SP_SESS_02_16] `$/…` and `$…` in `show` are layout syntax.
    const layout = isLayoutStart(token, this.tokens[this.i + 1])
    this.skipElement()
    return this.unsupported(tokenText(token), layout)
  }

  /**
   * [SP_SESS_01_12] The arguments of `_template(` up to its `)`: a path and a statement name; any other
   * form is outside the notation and read as null.
   */
  private template(): Expr {
    const args = this.items(')')
    const [path, row] = args
    if (args.length === 2 && path?.kind === 'path' && row?.kind === 'ref') return { kind: 'template', path, row: row.name }
    this.problems.push(parserError('unsupported-syntax', 'error', this.statement,
      `${TEMPLATE_CALL} takes a path and a statement name, as ${TEMPLATE_CALL}($/stages, row); read as null`))
    return { kind: 'unsupported', what: TEMPLATE_CALL }
  }

  /**
   * Elements up to `close`: commas are optional and a trailing comma is ignored; a closing bracket of
   * the other kind is skipped; the end of the tokens closes the brackets implicitly.
   */
  private items(close: ')' | ']'): Expr[] {
    const items: Expr[] = []
    for (;;) {
      const token = this.peek()
      if (!token) return items
      if (token.kind === 'punct' && token.text === close) {
        this.i++
        return items
      }
      if (token.kind === 'punct' && (token.text === ',' || token.text === ')' || token.text === ']')) {
        this.i++
        continue
      }
      items.push(this.element())
    }
  }

  /**
   * Skips to the next `,`, `)` or `]` at the depth of the element, or to the end. A `}` with no `{`
   * before it is stepped over: no call or list closes with it, and stopping there would leave it
   * for `items` to read again without end.
   */
  private skipElement(): void {
    let depth = 0
    for (; this.i < this.tokens.length; this.i++) {
      const token = this.tokens[this.i]!
      const text = token.kind === 'punct' || token.kind === 'other' ? token.text : ''
      if (text === '(' || text === '[' || text === '{') depth++
      else if (text === ')' || text === ']' || text === '}') {
        if (depth > 0) depth--
        else if (text !== '}') return
      } else if (text === ',' && depth === 0) return
    }
  }

  private peek(): Token | undefined {
    return this.tokens[this.i]
  }

  private unsupported(what: string, layout = false): Expr {
    const problem = parserError('unsupported-syntax', 'error', this.statement, `${what} is outside the notation; the expression is read as null`)
    this.problems.push(layout && this.mode === 'show' ? { ...problem, hint: LAYOUT_SYNTAX_HINT } : problem)
    return { kind: 'unsupported', what }
  }

  private tooDeep(): Expr {
    if (!this.cutReported) {
      this.cutReported = true
      this.problems.push(parserError('limit-exceeded', 'warning', this.statement,
        `lists and calls nested deeper than ${MAX_NESTING} levels are left out`))
    }
    return { kind: 'cut' }
  }
}

/** [SP_SESS_02_16] `$` written right before `/`, a name or a number: a path of the layout in another mode. */
function isLayoutStart(token: Token, next: Token | undefined): boolean {
  if (token.kind !== 'other' || token.text !== '$' || !next || next.offset !== token.offset + 1) return false
  return next.kind === 'name' || next.kind === 'num' || (next.kind === 'other' && next.text === '/')
}

/** A token after a value that turns its element into an expression outside the subset. */
function isForeign(token: Token): boolean {
  return token.kind === 'other' || (token.kind === 'punct' && (token.text === '=' || token.text === ':' || token.text === '('))
}

function tokenText(token: Token): string {
  switch (token.kind) {
    case 'name':
    case 'punct':
    case 'other':
      return `"${token.text}"`
    case 'str':
      return 'a string'
    case 'num':
      return 'a number'
    case 'newline':
      return 'a line break'
    case 'path':
      return 'a path'
  }
}

function isUpper(name: string): boolean {
  return name.charAt(0) >= 'A' && name.charAt(0) <= 'Z'
}

function parserError(code: string, severity: 'error' | 'warning', statement: string | null, message: string): VisError {
  return { source: 'parser', code, severity, statement, component: null, path: null, message: clip(message), hint: null }
}
