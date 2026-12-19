// [PL_NEXT_P2] [SP_NEXT_01_02] [SP_NEXT_03_01] [PL_NEXT_DEC_02] The parse of the plan language: recursive descent with
// precedence climbing for binary operators, over the tokens of lexer.ts. The script is the body of an async
// function: `await` and `return` stand at its top level. CheckScript gives the first failed rule of SP_NEXT_03_01;
// rules 3 and 4 come from one pass, so the first failure by the text wins, a syntax error or a construct outside the
// language. Each node carries the line and column of its first token and `awaits`: whether evaluating it can
// suspend the function it runs in (an `await` of that very function stands in it), so the interpreter evaluates the
// rest synchronously (PL_NEXT_DEC_03). The parse recurses along the script's nesting, bounded by MAX_NESTING.

import { describe, lex, type Token } from './lexer'
import {
  CONSTRUCT,
  MAX_NESTING,
  MAX_SCRIPT_CHARS,
  NEW_NAMES,
  PLAN_EMPTY,
  planSyntax,
  planTooLong,
  planUnsupported,
  type RefusalCode,
  REGEX_FLAGS,
  SYNTAX,
} from './texts'

// ---------------------------------------------------------------------------------------------------------------
// The tree
// ---------------------------------------------------------------------------------------------------------------

export interface NodeBase {
  /** Line and column of the node's first token, from 1 (the column counts code points). */
  readonly line: number
  readonly col: number
  /** An `await` of the function this node runs in stands in it: evaluating it can suspend that function. */
  readonly awaits: boolean
}

export type Expr =
  | Literal
  | Identifier
  | TemplateLiteral
  | TaggedTemplate
  | RegexLiteral
  | ArrayLiteral
  | ObjectLiteral
  | FunctionNode
  | UnaryExpr
  | UpdateExpr
  | BinaryExpr
  | LogicalExpr
  | ConditionalExpr
  | AssignExpr
  | MemberExpr
  | CallExpr
  | ChainExpr
  | NewExpr
  | AwaitExpr

export interface Literal extends NodeBase {
  readonly type: 'Literal'
  readonly value: number | string | boolean | null
}

export interface Identifier extends NodeBase {
  readonly type: 'Identifier'
  readonly name: string
}

/** A template literal: `quasis` and `raws` hold one piece more than `exprs`. A cooked piece is null only in the
 *  template of $`…`, for a piece with an escape JavaScript allows only in a tagged template (its raw text stays). */
export interface TemplateLiteral extends NodeBase {
  readonly type: 'Template'
  readonly quasis: readonly (string | null)[]
  readonly raws: readonly string[]
  readonly exprs: readonly Expr[]
}

/** The only tagged template of the language: $`…` (SP_NEXT_01_03). */
export interface TaggedTemplate extends NodeBase {
  readonly type: 'TaggedTemplate'
  readonly tag: Identifier
  readonly quasi: TemplateLiteral
}

export interface RegexLiteral extends NodeBase {
  readonly type: 'Regex'
  readonly pattern: string
  readonly flags: string
}

export interface Spread extends NodeBase {
  readonly type: 'Spread'
  readonly argument: Expr
}

/** `null` is a hole: `[a, , b]`. */
export interface ArrayLiteral extends NodeBase {
  readonly type: 'Array'
  readonly elements: readonly (Expr | Spread | null)[]
}

export interface StaticProperty extends NodeBase {
  readonly type: 'Property'
  readonly computed: false
  readonly key: string
  readonly value: Expr
  readonly shorthand: boolean
}

export interface ComputedProperty extends NodeBase {
  readonly type: 'Property'
  readonly computed: true
  readonly key: Expr
  readonly value: Expr
  readonly shorthand: false
}

export type Property = StaticProperty | ComputedProperty

export interface ObjectLiteral extends NodeBase {
  readonly type: 'Object'
  readonly properties: readonly (Property | Spread)[]
}

/** A function, an arrow or an async one; `body` is an expression for an arrow with a concise body. */
export interface FunctionNode extends NodeBase {
  readonly type: 'Function'
  readonly name: string | null
  readonly params: readonly PatternItem[]
  readonly rest: Target | null
  readonly body: Block | Expr
  readonly async: boolean
  readonly arrow: boolean
}

export interface UnaryExpr extends NodeBase {
  readonly type: 'Unary'
  readonly op: '+' | '-' | '!' | 'typeof' | 'delete'
  readonly argument: Expr
}

export interface UpdateExpr extends NodeBase {
  readonly type: 'Update'
  readonly op: '++' | '--'
  readonly prefix: boolean
  readonly argument: SimpleTarget
}

export type BinaryOp = '+' | '-' | '*' | '/' | '%' | '**' | '===' | '!==' | '==' | '!=' | '<' | '<=' | '>' | '>=' | 'in' | 'instanceof'

export interface BinaryExpr extends NodeBase {
  readonly type: 'Binary'
  readonly op: BinaryOp
  readonly left: Expr
  readonly right: Expr
}

export interface LogicalExpr extends NodeBase {
  readonly type: 'Logical'
  readonly op: '&&' | '||' | '??'
  readonly left: Expr
  readonly right: Expr
}

export interface ConditionalExpr extends NodeBase {
  readonly type: 'Conditional'
  readonly test: Expr
  readonly consequent: Expr
  readonly alternate: Expr
}

export type AssignOp = '=' | '+=' | '-=' | '*=' | '/=' | '%=' | '**=' | '&&=' | '||=' | '??='

/** `target` is a pattern only for `=`; every other operator takes an identifier or a member. */
export interface AssignExpr extends NodeBase {
  readonly type: 'Assign'
  readonly op: AssignOp
  readonly target: Target
  readonly value: Expr
}

/** `property` is a name for `a.b` and an expression for `a[b]`; `optional` marks the link `?.`. */
export interface MemberExpr extends NodeBase {
  readonly type: 'Member'
  readonly object: Expr
  readonly property: string | Expr
  readonly computed: boolean
  readonly optional: boolean
}

export interface CallExpr extends NodeBase {
  readonly type: 'Call'
  readonly callee: Expr
  readonly args: readonly (Expr | Spread)[]
  readonly optional: boolean
}

/** A member and call chain with at least one `?.` link: a nullish value before a link gives `undefined` for all. */
export interface ChainExpr extends NodeBase {
  readonly type: 'Chain'
  readonly expression: MemberExpr | CallExpr
}

/** `new` with one of NEW_NAMES. */
export interface NewExpr extends NodeBase {
  readonly type: 'New'
  readonly callee: string
  readonly args: readonly (Expr | Spread)[]
}

export interface AwaitExpr extends NodeBase {
  readonly type: 'Await'
  readonly argument: Expr
}

/** What an assignment or a binding writes to. */
export type SimpleTarget = Identifier | MemberExpr
export type Target = SimpleTarget | ObjectPattern | ArrayPattern

/** One target with its default value. */
export interface PatternItem extends NodeBase {
  readonly type: 'Item'
  readonly target: Target
  readonly init: Expr | null
}

export interface ArrayPattern extends NodeBase {
  readonly type: 'ArrayPattern'
  readonly elements: readonly (PatternItem | null)[]
  readonly rest: Target | null
}

export interface StaticPatternProp extends NodeBase {
  readonly type: 'PatternProp'
  readonly computed: false
  readonly key: string
  readonly item: PatternItem
}

export interface ComputedPatternProp extends NodeBase {
  readonly type: 'PatternProp'
  readonly computed: true
  readonly key: Expr
  readonly item: PatternItem
}

export type PatternProp = StaticPatternProp | ComputedPatternProp

export interface ObjectPattern extends NodeBase {
  readonly type: 'ObjectPattern'
  readonly properties: readonly PatternProp[]
  readonly rest: SimpleTarget | null
}

export type Stmt =
  | VarDecl
  | FunctionDecl
  | ExprStmt
  | Block
  | IfStmt
  | ForStmt
  | ForEachStmt
  | WhileStmt
  | DoWhileStmt
  | BreakStmt
  | ContinueStmt
  | ReturnStmt
  | ThrowStmt
  | TryStmt
  | EmptyStmt

export interface Declarator extends NodeBase {
  readonly type: 'Declarator'
  readonly target: Target
  readonly init: Expr | null
}

export interface VarDecl extends NodeBase {
  readonly type: 'Var'
  readonly kind: 'const' | 'let'
  readonly decls: readonly Declarator[]
}

export interface FunctionDecl extends NodeBase {
  readonly type: 'FunctionDecl'
  readonly name: string
  readonly fn: FunctionNode
}

export interface ExprStmt extends NodeBase {
  readonly type: 'Expr'
  readonly expr: Expr
}

export interface Block extends NodeBase {
  readonly type: 'Block'
  readonly body: readonly Stmt[]
}

export interface IfStmt extends NodeBase {
  readonly type: 'If'
  readonly test: Expr
  readonly consequent: Stmt
  readonly alternate: Stmt | null
}

export interface ForStmt extends NodeBase {
  readonly type: 'For'
  readonly init: VarDecl | Expr | null
  readonly test: Expr | null
  readonly update: Expr | null
  readonly body: Stmt
}

/** `for…of` and `for…in`; `kind` is null when the head assigns to an existing target. */
export interface ForEachStmt extends NodeBase {
  readonly type: 'ForOf' | 'ForIn'
  readonly kind: 'const' | 'let' | null
  readonly target: Target
  readonly right: Expr
  readonly body: Stmt
}

export interface WhileStmt extends NodeBase {
  readonly type: 'While'
  readonly test: Expr
  readonly body: Stmt
}

export interface DoWhileStmt extends NodeBase {
  readonly type: 'DoWhile'
  readonly body: Stmt
  readonly test: Expr
}

export interface BreakStmt extends NodeBase {
  readonly type: 'Break'
}

export interface ContinueStmt extends NodeBase {
  readonly type: 'Continue'
}

export interface ReturnStmt extends NodeBase {
  readonly type: 'Return'
  readonly argument: Expr | null
}

export interface ThrowStmt extends NodeBase {
  readonly type: 'Throw'
  readonly argument: Expr
}

/** `param` is null for `catch` without a parameter and for a `try` without `catch`. */
export interface TryStmt extends NodeBase {
  readonly type: 'Try'
  readonly block: Block
  readonly param: Target | null
  readonly handler: Block | null
  readonly finalizer: Block | null
}

export interface EmptyStmt extends NodeBase {
  readonly type: 'Empty'
}

/** The script: the body of an async function. */
export interface Program extends NodeBase {
  readonly type: 'Program'
  readonly body: readonly Stmt[]
}

// ---------------------------------------------------------------------------------------------------------------
// Grammar tables
// ---------------------------------------------------------------------------------------------------------------

/** Words that never name a binding or a variable in the language. */
const RESERVED: ReadonlySet<string> = new Set([
  'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete', 'do', 'else', 'enum',
  'export', 'extends', 'false', 'finally', 'for', 'function', 'if', 'import', 'in', 'instanceof', 'new', 'null',
  'return', 'super', 'switch', 'this', 'throw', 'true', 'try', 'typeof', 'var', 'void', 'while', 'with', 'yield',
  'let', 'static', 'implements', 'interface', 'package', 'private', 'protected', 'public', 'await',
])

/** Binary operators by precedence; `??` mixes with `&&` and `||` only in parentheses. */
const PRECEDENCE: ReadonlyMap<string, number> = new Map([
  ['??', 1], ['||', 1], ['&&', 2],
  ['|', 3], ['^', 4], ['&', 5],
  ['==', 6], ['!=', 6], ['===', 6], ['!==', 6],
  ['<', 7], ['>', 7], ['<=', 7], ['>=', 7], ['instanceof', 7], ['in', 7],
  ['<<', 8], ['>>', 8], ['>>>', 8],
  ['+', 9], ['-', 9],
  ['*', 10], ['/', 10], ['%', 10],
  ['**', 11],
])

const BITWISE: ReadonlySet<string> = new Set(['|', '^', '&'])
const SHIFT: ReadonlySet<string> = new Set(['<<', '>>', '>>>'])
const ASSIGN_OPS: ReadonlySet<string> = new Set(['=', '+=', '-=', '*=', '/=', '%=', '**=', '&&=', '||=', '??='])
const BITWISE_ASSIGN: ReadonlySet<string> = new Set(['|=', '&=', '^='])
const SHIFT_ASSIGN: ReadonlySet<string> = new Set(['<<=', '>>=', '>>>='])

// ---------------------------------------------------------------------------------------------------------------
// The parser
// ---------------------------------------------------------------------------------------------------------------

/** A failed rule 3 (`syntax`, its message) or rule 4 (`unsupported`, the construct's name) at a line and column. */
class ParseFail {
  constructor(
    readonly kind: 'syntax' | 'unsupported',
    readonly text: string,
    readonly line: number,
    readonly col: number,
  ) {}
}

interface At {
  readonly line: number
  readonly col: number
}

type NodeFields<N extends NodeBase> = Omit<N, keyof NodeBase>

/** How a name was declared in a scope: `let`/`const`, a function declaration, a parameter (of a catch clause too). */
type BindKind = 'lexical' | 'function' | 'param'

/** The names declared in one scope; `top`: the top level of the script or of a function, where function
 *  declarations may repeat each other and a parameter, as in JavaScript. */
interface Scope {
  readonly names: Map<string, BindKind>
  readonly top: boolean
}

const scopeOf = (top: boolean): Scope => ({ names: new Map(), top })

class Parser {
  private i = 0
  /** Awaits of the function being parsed so far; a node awaits when the count grew while it was parsed. */
  private awaitCount = 0
  private depth = 0
  /** The top level is the body of an async function. */
  private inAsync = true
  private loops = 0
  private readonly paren = new WeakSet<object>()
  /** The height of each node made by `mk`: a node one level above its deepest child. */
  private readonly heights = new WeakMap<object, number>()
  private readonly scopes: Scope[] = []
  /** What a name met in a binding pattern declares; null outside a declaration, a parameter list or a catch clause. */
  private bindKind: 'lexical' | 'param' | null = null

  constructor(private readonly toks: readonly Token[]) {}

  // --- tokens ---

  private get t(): Token {
    return this.toks[this.i] as Token
  }

  private peek(k = 1): Token {
    return this.toks[Math.min(this.i + k, this.toks.length - 1)] as Token
  }

  private next(): Token {
    const t = this.t
    if (this.i < this.toks.length - 1) this.i++
    return t
  }

  private isP(v: string, t: Token = this.t): boolean {
    return t.kind === 'punct' && t.value === v
  }

  private isName(v: string, t: Token = this.t): boolean {
    return t.kind === 'name' && t.value === v
  }

  private fail(t: At & { readonly kind?: string; readonly value?: string }, message: string): never {
    throw new ParseFail('syntax', t.kind === 'error' && t.value !== undefined ? t.value : message, t.line, t.col)
  }

  private unsupported(at: At, construct: string): never {
    throw new ParseFail('unsupported', construct, at.line, at.col)
  }

  private unexpected(t: Token = this.t): never {
    return this.fail(t, SYNTAX.unexpected(describe(t)))
  }

  private expect(v: string): Token {
    if (this.isP(v)) return this.next()
    return this.fail(this.t, SYNTAX.expected(`"${v}"`, describe(this.t)))
  }

  /** A node at `at`; past MAX_NESTING levels of the tree the script is refused, so the interpreter's walk of the
   *  tree stays as shallow as the parse (SP_NEXT_01_07). */
  private mk<N extends NodeBase>(at: At, before: number, fields: NodeFields<N>): N {
    let h = 0
    for (const v of Object.values(fields)) h = Math.max(h, this.heightOf(v))
    h++
    if (h > MAX_NESTING) this.fail(at, SYNTAX.nesting)
    const node = { ...fields, line: at.line, col: at.col, awaits: this.awaitCount > before } as N
    this.heights.set(node, h)
    return node
  }

  private heightOf(v: unknown): number {
    if (!Array.isArray(v)) return v !== null && typeof v === 'object' ? (this.heights.get(v) ?? 1) : 0
    let m = 0
    for (const x of v) if (x !== null && typeof x === 'object') m = Math.max(m, this.heights.get(x) ?? 1)
    return m
  }

  // --- scopes ---

  private get scope(): Scope {
    return this.scopes[this.scopes.length - 1] as Scope
  }

  /** [SP_NEXT_03_01] rule 3: a name declared twice in one scope, as JavaScript refuses it. */
  private declare(name: string, kind: BindKind, at: At): void {
    const scope = this.scope
    const was = scope.names.get(name)
    if (was === undefined) {
      scope.names.set(name, kind)
      return
    }
    const repeats = scope.top && kind !== 'lexical' && was !== 'lexical' && !(kind === 'param' && was === 'param')
    if (!repeats) this.fail(at, SYNTAX.redeclared(name))
  }

  /** A binding target whose names `kind` declares in the current scope. */
  private boundTarget(kind: 'lexical' | 'param'): Target {
    const saved = this.bindKind
    this.bindKind = kind
    const target = this.bindingTarget()
    this.bindKind = saved
    return target
  }

  /** One more level of nesting; past MAX_NESTING the script is refused before the host's stack runs out. */
  private nested<T>(parse: () => T): T {
    if (++this.depth > MAX_NESTING) this.fail(this.t, SYNTAX.nesting)
    const r = parse()
    this.depth--
    return r
  }

  // --- statements ---

  program(): Program {
    const before = this.awaitCount
    this.scopes.push(scopeOf(true))
    const body: Stmt[] = []
    while (this.t.kind !== 'eof') body.push(this.statement(false))
    return this.mk<Program>({ line: 1, col: 1 }, before, { type: 'Program', body })
  }

  /** `sub`: the body of `if`, `else` or a loop, where a declaration cannot stand. */
  private statement(sub: boolean): Stmt {
    return this.nested(() => this.statementInner(sub))
  }

  private statementInner(sub: boolean): Stmt {
    const t = this.t
    const before = this.awaitCount
    if (this.isP('{')) return this.block()
    if (this.isP(';')) {
      this.next()
      return this.mk<EmptyStmt>(t, before, { type: 'Empty' })
    }
    if (t.kind === 'name') {
      switch (t.value) {
        case 'if':
          return this.ifStmt()
        case 'for':
          return this.forStmt()
        case 'while':
          return this.whileStmt()
        case 'do':
          return this.doWhileStmt()
        case 'return':
          return this.returnStmt()
        case 'throw':
          return this.throwStmt()
        case 'try':
          return this.tryStmt()
        case 'break':
        case 'continue':
          return this.jumpStmt()
        case 'const':
        case 'let': {
          if (sub) this.fail(t, SYNTAX.declarationBody)
          const decl = this.varDecl(false)
          this.semicolon()
          return decl
        }
        case 'function':
          if (sub) this.fail(t, SYNTAX.declarationBody)
          return this.functionDecl(t, false)
        case 'async':
          if (this.isName('function', this.peek()) && !this.peek().nl) {
            if (sub) this.fail(t, SYNTAX.declarationBody)
            this.next()
            return this.functionDecl(t, true)
          }
          break
        case 'var':
          return this.unsupported(t, CONSTRUCT.var)
        case 'class':
          return this.unsupported(t, CONSTRUCT.class)
        case 'import':
          return this.importConstruct(t)
        case 'export':
          return this.unsupported(t, CONSTRUCT.export)
        case 'with':
          return this.unsupported(t, CONSTRUCT.with)
        case 'switch':
          return this.unsupported(t, CONSTRUCT.switch)
        case 'debugger':
          return this.unsupported(t, CONSTRUCT.debugger)
      }
      if (!RESERVED.has(t.value) && this.isP(':', this.peek())) this.unsupported(t, CONSTRUCT.label)
    }
    const expr = this.expression(false)
    this.semicolon()
    return this.mk<ExprStmt>(t, before, { type: 'Expr', expr })
  }

  /** A statement ends with `;`, before `}`, at the end, or where a line break stands before the next token. */
  private semicolon(): void {
    const t = this.t
    if (this.isP(';')) {
      this.next()
      return
    }
    if (this.isP('}') || t.kind === 'eof' || t.nl) return
    this.fail(t, SYNTAX.expected('";"', describe(t)))
  }

  /** A block in its own scope, or in `scope` (a function's body, a catch clause's handler). */
  private block(scope?: Scope): Block {
    const at = this.t
    const before = this.awaitCount
    this.expect('{')
    this.scopes.push(scope ?? scopeOf(false))
    const body: Stmt[] = []
    while (!this.isP('}')) {
      if (this.t.kind === 'eof') this.fail(this.t, SYNTAX.expected('"}"', describe(this.t)))
      body.push(this.statement(false))
    }
    this.next()
    this.scopes.pop()
    return this.mk<Block>(at, before, { type: 'Block', body })
  }

  private condition(): Expr {
    this.expect('(')
    const test = this.expression(false)
    this.expect(')')
    return test
  }

  private ifStmt(): IfStmt {
    const at = this.next()
    const before = this.awaitCount
    const test = this.condition()
    const consequent = this.statement(true)
    let alternate: Stmt | null = null
    if (this.isName('else')) {
      this.next()
      alternate = this.statement(true)
    }
    return this.mk<IfStmt>(at, before, { type: 'If', test, consequent, alternate })
  }

  private loopBody(): Stmt {
    this.loops++
    const body = this.statement(true)
    this.loops--
    return body
  }

  private whileStmt(): WhileStmt {
    const at = this.next()
    const before = this.awaitCount
    const test = this.condition()
    const body = this.loopBody()
    return this.mk<WhileStmt>(at, before, { type: 'While', test, body })
  }

  private doWhileStmt(): DoWhileStmt {
    const at = this.next()
    const before = this.awaitCount
    const body = this.loopBody()
    if (!this.isName('while')) this.fail(this.t, SYNTAX.expected('"while"', describe(this.t)))
    this.next()
    const test = this.condition()
    if (this.isP(';')) this.next()
    return this.mk<DoWhileStmt>(at, before, { type: 'DoWhile', body, test })
  }

  private forStmt(): Stmt {
    const at = this.next()
    const before = this.awaitCount
    if (this.isName('await')) this.unsupported(this.t, CONSTRUCT.forAwait)
    this.expect('(')
    this.scopes.push(scopeOf(false)) // the head's `let` and `const`
    const loop = this.forRest(at, before)
    this.scopes.pop()
    return loop
  }

  private forRest(at: Token, before: number): Stmt {
    let init: VarDecl | Expr | null = null
    if (this.isName('const') || this.isName('let')) {
      const dAt = this.t
      const dBefore = this.awaitCount
      const kind = this.next().value as 'const' | 'let'
      const target = this.boundTarget('lexical')
      if (this.isName('of') || this.isName('in')) return this.forEach(at, before, kind, target)
      init = this.declaratorsFrom(dAt, dBefore, kind, target, true)
    } else if (this.isName('var')) {
      this.unsupported(this.t, CONSTRUCT.var)
    } else if (!this.isP(';')) {
      const t = this.t
      if ((this.isP('[') || this.isP('{')) && t.match >= 0) {
        const after = this.toks[t.match + 1]
        if (after !== undefined && (this.isName('of', after) || this.isName('in', after))) {
          const target = this.isP('[') ? this.arrayPattern('assign') : this.objectPattern('assign')
          return this.forEach(at, before, null, target)
        }
      }
      const e = this.expression(true)
      if (this.isName('of') || this.isName('in')) return this.forEach(at, before, null, this.simpleTarget(e, t))
      init = e
    }
    this.expect(';')
    const test = this.isP(';') ? null : this.expression(false)
    this.expect(';')
    const update = this.isP(')') ? null : this.expression(false)
    this.expect(')')
    const body = this.loopBody()
    return this.mk<ForStmt>(at, before, { type: 'For', init, test, update, body })
  }

  private forEach(at: At, before: number, kind: 'const' | 'let' | null, target: Target): ForEachStmt {
    const of = this.next().value === 'of'
    const right = of ? this.assign(false) : this.expression(false)
    this.expect(')')
    const body = this.loopBody()
    return this.mk<ForEachStmt>(at, before, { type: of ? 'ForOf' : 'ForIn', kind, target, right, body })
  }

  private returnStmt(): ReturnStmt {
    const at = this.next()
    const before = this.awaitCount
    const t = this.t
    const argument = this.isP(';') || this.isP('}') || t.kind === 'eof' || t.nl ? null : this.expression(false)
    this.semicolon()
    return this.mk<ReturnStmt>(at, before, { type: 'Return', argument })
  }

  private throwStmt(): ThrowStmt {
    const at = this.next()
    const before = this.awaitCount
    if (this.t.nl) this.fail(at, SYNTAX.throwNewline)
    const argument = this.expression(false)
    this.semicolon()
    return this.mk<ThrowStmt>(at, before, { type: 'Throw', argument })
  }

  private tryStmt(): TryStmt {
    const at = this.next()
    const before = this.awaitCount
    const block = this.block()
    let param: Target | null = null
    let handler: Block | null = null
    let finalizer: Block | null = null
    if (this.isName('catch')) {
      this.next()
      const scope = scopeOf(false)
      this.scopes.push(scope)
      if (this.isP('(')) {
        this.next()
        param = this.boundTarget('param')
        this.expect(')')
      }
      this.scopes.pop()
      handler = this.block(scope)
    }
    if (this.isName('finally')) {
      this.next()
      finalizer = this.block()
    }
    if (handler === null && finalizer === null) this.fail(this.t, SYNTAX.tryWithout)
    return this.mk<TryStmt>(at, before, { type: 'Try', block, param, handler, finalizer })
  }

  private jumpStmt(): BreakStmt | ContinueStmt {
    const at = this.next()
    const before = this.awaitCount
    const isBreak = at.value === 'break'
    if (this.loops === 0) this.fail(at, isBreak ? SYNTAX.breakOutside : SYNTAX.continueOutside)
    if (this.t.kind === 'name' && !this.t.nl && !RESERVED.has(this.t.value)) this.unsupported(this.t, CONSTRUCT.label)
    this.semicolon()
    return isBreak ? this.mk<BreakStmt>(at, before, { type: 'Break' }) : this.mk<ContinueStmt>(at, before, { type: 'Continue' })
  }

  /** `const` or `let` and its declarators, the current token being the keyword. */
  private varDecl(noIn: boolean): VarDecl {
    const at = this.t
    const before = this.awaitCount
    const kind = this.next().value as 'const' | 'let'
    return this.declaratorsFrom(at, before, kind, this.boundTarget('lexical'), noIn)
  }

  /** The declarators after the first target, which was parsed from `before` (the declaration's own start). */
  private declaratorsFrom(at: At, before: number, kind: 'const' | 'let', first: Target, noIn: boolean): VarDecl {
    const decls: Declarator[] = [this.declarator(kind, first, noIn, before)]
    while (this.isP(',')) {
      this.next()
      const from = this.awaitCount
      decls.push(this.declarator(kind, this.boundTarget('lexical'), noIn, from))
    }
    return this.mk<VarDecl>(at, before, { type: 'Var', kind, decls })
  }

  /** A declarator whose target was parsed from `before`: an `await` in the target counts for it too. */
  private declarator(kind: 'const' | 'let', target: Target, noIn: boolean, before: number): Declarator {
    let init: Expr | null = null
    if (this.isP('=')) {
      this.next()
      init = this.assign(noIn)
    } else if (kind === 'const') {
      this.fail(this.t, SYNTAX.constInit)
    } else if (target.type !== 'Identifier') {
      this.fail(this.t, SYNTAX.patternInit)
    }
    return this.mk<Declarator>(target, before, { type: 'Declarator', target, init })
  }

  private functionDecl(at: Token, isAsync: boolean): FunctionDecl {
    const before = this.awaitCount
    const fn = this.functionRest(at, isAsync, true)
    return this.mk<FunctionDecl>(at, before, { type: 'FunctionDecl', name: fn.name as string, fn })
  }

  // --- functions ---

  /** From the keyword `function` on: an optional `*` (refused), the name, the parameters and the body. */
  private functionRest(at: Token, isAsync: boolean, needsName: boolean): FunctionNode {
    const kw = this.next()
    const before = this.awaitCount
    if (this.isP('*')) this.unsupported(kw, CONSTRUCT.generator)
    let name: string | null = null
    if (this.t.kind === 'name') {
      const nameAt = this.t
      name = this.bindingName()
      if (needsName) this.declare(name, 'function', nameAt)
    } else if (needsName) {
      this.fail(this.t, SYNTAX.expected(SYNTAX.aFunctionName, describe(this.t)))
    }
    return this.functionTail(at, before, name, isAsync, false)
  }

  /** The parameters and the body of a function, in its own context: its awaits, its loops, its `async`. */
  private functionTail(at: At, before: number, name: string | null, isAsync: boolean, arrow: boolean, single?: Identifier): FunctionNode {
    const outer = { awaitCount: this.awaitCount, inAsync: this.inAsync, loops: this.loops, bindKind: this.bindKind }
    this.awaitCount = 0
    this.loops = 0
    this.inAsync = false // an await in a parameter is refused, as in JavaScript
    const scope = scopeOf(true)
    this.scopes.push(scope)
    let params: PatternItem[]
    let rest: Target | null = null
    if (single !== undefined) {
      this.declare(single.name, 'param', single)
      params = [{ type: 'Item', target: single, init: null, line: single.line, col: single.col, awaits: false }]
    } else {
      this.bindKind = 'param'
      const p = this.params()
      params = p.params
      rest = p.rest
    }
    this.bindKind = null
    if (arrow) {
      const arrowTok = this.t
      if (!this.isP('=>')) this.fail(arrowTok, SYNTAX.expected('"=>"', describe(arrowTok)))
      if (arrowTok.nl) this.fail(arrowTok, SYNTAX.newLineBeforeArrow)
      this.next()
    }
    this.inAsync = isAsync
    const body = arrow && !this.isP('{') ? this.assign(false) : this.block(scope)
    this.scopes.pop()
    this.awaitCount = outer.awaitCount
    this.inAsync = outer.inAsync
    this.loops = outer.loops
    this.bindKind = outer.bindKind
    return this.mk<FunctionNode>(at, before, { type: 'Function', name, params, rest, body, async: isAsync, arrow })
  }

  private params(): { params: PatternItem[]; rest: Target | null } {
    this.expect('(')
    const params: PatternItem[] = []
    let rest: Target | null = null
    while (!this.isP(')')) {
      if (this.isP('...')) {
        this.next()
        rest = this.bindingTarget()
        if (this.isP('=')) this.fail(this.t, SYNTAX.restDefault)
        if (!this.isP(')')) this.fail(this.t, SYNTAX.restLast)
        break
      }
      params.push(this.patternItem('bind'))
      if (!this.isP(')')) this.expect(',')
    }
    this.next()
    return { params, rest }
  }

  /** An arrow function at the current token, or null: decided by the token after the parameters (`=>`). */
  private tryArrow(): FunctionNode | null {
    const t = this.t
    const before = this.awaitCount
    if (t.kind === 'name' && !RESERVED.has(t.value) && this.isP('=>', this.peek())) {
      return this.functionTail(t, before, null, false, true, this.identifier())
    }
    if (this.isName('async')) {
      const p = this.peek()
      if (p.nl) return null
      if (p.kind === 'name' && !RESERVED.has(p.value) && this.isP('=>', this.peek(2))) {
        this.next()
        return this.functionTail(t, before, null, true, true, this.identifier())
      }
      if (this.isP('(', p) && p.match >= 0 && this.isP('=>', this.toks[p.match + 1] as Token)) {
        this.next()
        return this.functionTail(t, before, null, true, true)
      }
      return null
    }
    if (this.isP('(') && t.match >= 0 && this.isP('=>', this.toks[t.match + 1] as Token)) {
      return this.functionTail(t, before, null, false, true)
    }
    return null
  }

  // --- patterns ---

  private bindingName(): string {
    const t = this.t
    if (t.kind !== 'name') return this.unexpected()
    if (RESERVED.has(t.value)) this.fail(t, SYNTAX.reserved(t.value))
    this.next()
    return t.value
  }

  /** A name that is not a reserved word, as an Identifier node. */
  private identifier(): Identifier {
    const t = this.t
    const name = this.bindingName()
    return { type: 'Identifier', name, line: t.line, col: t.col, awaits: false }
  }

  /** A name, an array pattern or an object pattern of a declaration, a parameter or a catch clause; each name it
   *  binds is declared as `bindKind` says. */
  private bindingTarget(): Target {
    if (this.isP('[')) return this.arrayPattern('bind')
    if (this.isP('{')) return this.objectPattern('bind')
    return this.boundIdentifier()
  }

  private boundIdentifier(): Identifier {
    const id = this.identifier()
    if (this.bindKind !== null) this.declare(id.name, this.bindKind, id)
    return id
  }

  /** `bind`: a declaration or a parameter, names only; `assign`: an assignment, where a member may stand too. */
  private patternTarget(mode: 'bind' | 'assign'): Target {
    if (mode === 'bind') return this.bindingTarget()
    const t = this.t
    if ((this.isP('[') || this.isP('{')) && t.match >= 0) {
      const after = this.toks[t.match + 1] as Token
      if (this.isP(',', after) || this.isP('=', after) || this.isP(']', after) || this.isP('}', after)) {
        return this.isP('[') ? this.arrayPattern(mode) : this.objectPattern(mode)
      }
    }
    return this.simpleTarget(this.lhs(), t)
  }

  private patternItem(mode: 'bind' | 'assign'): PatternItem {
    const at = this.t
    const before = this.awaitCount
    const target = this.patternTarget(mode)
    let init: Expr | null = null
    if (this.isP('=')) {
      this.next()
      init = this.assign(false)
    }
    return this.mk<PatternItem>(at, before, { type: 'Item', target, init })
  }

  private arrayPattern(mode: 'bind' | 'assign'): ArrayPattern {
    const at = this.t
    const before = this.awaitCount
    return this.nested(() => {
      this.expect('[')
      const elements: (PatternItem | null)[] = []
      let rest: Target | null = null
      while (!this.isP(']')) {
        if (this.isP(',')) {
          this.next()
          elements.push(null)
          continue
        }
        if (this.isP('...')) {
          this.next()
          rest = this.patternTarget(mode)
          if (this.isP('=')) this.fail(this.t, SYNTAX.restDefault)
          if (!this.isP(']')) this.fail(this.t, SYNTAX.restLast)
          break
        }
        elements.push(this.patternItem(mode))
        if (!this.isP(']')) this.expect(',')
      }
      this.next()
      return this.mk<ArrayPattern>(at, before, { type: 'ArrayPattern', elements, rest })
    })
  }

  private objectPattern(mode: 'bind' | 'assign'): ObjectPattern {
    const at = this.t
    const before = this.awaitCount
    return this.nested(() => {
      this.expect('{')
      const properties: PatternProp[] = []
      let rest: SimpleTarget | null = null
      while (!this.isP('}')) {
        if (this.isP('...')) {
          this.next()
          const t = this.t
          rest = mode === 'bind' ? this.boundIdentifier() : this.simpleTarget(this.lhs(), t)
          if (!this.isP('}')) this.fail(this.t, SYNTAX.restLast)
          break
        }
        const kt = this.t
        const pBefore = this.awaitCount
        const key = this.propertyKey()
        if (this.isP(':')) {
          this.next()
          const item = this.patternItem(mode)
          properties.push(
            key.computed
              ? this.mk<ComputedPatternProp>(kt, pBefore, { type: 'PatternProp', computed: true, key: key.expr, item })
              : this.mk<StaticPatternProp>(kt, pBefore, { type: 'PatternProp', computed: false, key: key.name, item }),
          )
        } else {
          if (key.computed || kt.kind !== 'name') this.fail(this.t, SYNTAX.expected('":"', describe(this.t)))
          if (RESERVED.has(kt.value)) this.fail(kt, SYNTAX.reserved(kt.value))
          const target: Identifier = { type: 'Identifier', name: kt.value, line: kt.line, col: kt.col, awaits: false }
          if (mode === 'bind' && this.bindKind !== null) this.declare(kt.value, this.bindKind, kt)
          let init: Expr | null = null
          if (this.isP('=')) {
            this.next()
            init = this.assign(false)
          }
          const item = this.mk<PatternItem>(kt, pBefore, { type: 'Item', target, init })
          properties.push(this.mk<StaticPatternProp>(kt, pBefore, { type: 'PatternProp', computed: false, key: kt.value, item }))
        }
        if (!this.isP('}')) this.expect(',')
      }
      this.next()
      return this.mk<ObjectPattern>(at, before, { type: 'ObjectPattern', properties, rest })
    })
  }

  /** An identifier or a member expression without `?.`; anything else is not a target. */
  private simpleTarget(e: Expr, at: At): SimpleTarget {
    if (e.type === 'Identifier' || (e.type === 'Member' && !e.optional)) return e
    return this.fail(at, SYNTAX.badTarget)
  }

  // --- expressions ---

  /** An expression where the comma operator would stand: the comma is refused (rule 4). */
  private expression(noIn: boolean): Expr {
    const e = this.assign(noIn)
    if (this.isP(',')) this.unsupported(this.t, CONSTRUCT.comma)
    return e
  }

  private assign(noIn: boolean): Expr {
    return this.nested(() => this.assignInner(noIn))
  }

  private assignInner(noIn: boolean): Expr {
    const t = this.t
    const before = this.awaitCount
    if ((this.isP('[') || this.isP('{')) && t.match >= 0 && this.isP('=', this.toks[t.match + 1] as Token)) {
      const target = this.isP('[') ? this.arrayPattern('assign') : this.objectPattern('assign')
      this.next()
      const value = this.assign(noIn)
      return this.mk<AssignExpr>(t, before, { type: 'Assign', op: '=', target, value })
    }
    const arrow = this.tryArrow()
    if (arrow !== null) return arrow
    const left = this.conditional(noIn)
    const op = this.t
    if (op.kind === 'punct') {
      if (BITWISE_ASSIGN.has(op.value)) this.unsupported(op, CONSTRUCT.bitwise(op.value))
      if (SHIFT_ASSIGN.has(op.value)) this.unsupported(op, CONSTRUCT.shift(op.value))
      if (ASSIGN_OPS.has(op.value)) {
        const target = this.simpleTarget(left, t)
        this.next()
        const value = this.assign(noIn)
        return this.mk<AssignExpr>(t, before, { type: 'Assign', op: op.value as AssignOp, target, value })
      }
    }
    return left
  }

  private conditional(noIn: boolean): Expr {
    const at = this.t
    const before = this.awaitCount
    const test = this.binary(1, noIn)
    if (!this.isP('?')) return test
    this.next()
    const consequent = this.assign(false)
    this.expect(':')
    const alternate = this.assign(noIn)
    return this.mk<ConditionalExpr>(at, before, { type: 'Conditional', test, consequent, alternate })
  }

  private precedence(t: Token, noIn: boolean): number {
    if (t.kind === 'punct') return PRECEDENCE.get(t.value) ?? 0
    if (t.kind === 'name' && (t.value === 'instanceof' || (t.value === 'in' && !noIn))) return 7
    return 0
  }

  /** `??` beside an unparenthesized `&&` or `||`, or the other way round. */
  private mixesNullish(op: string, e: Expr): boolean {
    if (e.type !== 'Logical' || this.paren.has(e)) return false
    return op === '??' ? e.op !== '??' : e.op === '??'
  }

  /** `afterNullish`: the right operand of `??`, where an unparenthesized `&&` or `||` is refused at once. */
  private binary(minPrec: number, noIn: boolean, afterNullish = false): Expr {
    const at = this.t
    const before = this.awaitCount
    let left = this.unary()
    for (;;) {
      const op = this.t
      const prec = this.precedence(op, noIn)
      if (prec === 0 || prec < minPrec) return left
      if (BITWISE.has(op.value)) this.unsupported(op, CONSTRUCT.bitwise(op.value))
      if (SHIFT.has(op.value)) this.unsupported(op, CONSTRUCT.shift(op.value))
      if (op.value === '**' && (left.type === 'Unary' || left.type === 'Await') && !this.paren.has(left)) this.fail(op, SYNTAX.unaryExponent)
      const logical = op.value === '&&' || op.value === '||' || op.value === '??'
      if (logical && ((afterNullish && op.value !== '??') || this.mixesNullish(op.value, left))) this.fail(op, SYNTAX.mixNullish)
      this.next()
      const right = op.value === '**' ? this.nested(() => this.binary(prec, noIn)) : this.binary(prec + 1, noIn, op.value === '??')
      if (logical) {
        left = this.mk<LogicalExpr>(at, before, { type: 'Logical', op: op.value as '&&' | '||' | '??', left, right })
      } else {
        left = this.mk<BinaryExpr>(at, before, { type: 'Binary', op: op.value as BinaryOp, left, right })
      }
    }
  }

  private unary(): Expr {
    const t = this.t
    const before = this.awaitCount
    if (t.kind === 'punct') {
      if (t.value === '!' || t.value === '+' || t.value === '-') {
        this.next()
        const argument = this.nested(() => this.unary())
        return this.mk<UnaryExpr>(t, before, { type: 'Unary', op: t.value, argument })
      }
      if (t.value === '~') this.unsupported(t, CONSTRUCT.bitwise('~'))
      if (t.value === '++' || t.value === '--') {
        this.next()
        const argAt = this.t
        const argument = this.simpleTarget(this.nested(() => this.unary()), argAt)
        return this.mk<UpdateExpr>(t, before, { type: 'Update', op: t.value, prefix: true, argument })
      }
    } else if (t.kind === 'name') {
      if (t.value === 'typeof') {
        this.next()
        const argument = this.nested(() => this.unary())
        return this.mk<UnaryExpr>(t, before, { type: 'Unary', op: 'typeof', argument })
      }
      if (t.value === 'delete') {
        this.next()
        const argument = this.nested(() => this.unary())
        const member = argument.type === 'Member' || (argument.type === 'Chain' && argument.expression.type === 'Member')
        if (!member) this.fail(t, SYNTAX.badDelete)
        return this.mk<UnaryExpr>(t, before, { type: 'Unary', op: 'delete', argument })
      }
      if (t.value === 'void') this.unsupported(t, CONSTRUCT.void)
      if (t.value === 'await') {
        if (!this.inAsync) this.fail(t, SYNTAX.awaitOutsideAsync)
        this.next()
        const argument = this.nested(() => this.unary())
        this.awaitCount++
        return this.mk<AwaitExpr>(t, before, { type: 'Await', argument })
      }
    }
    return this.postfix()
  }

  private postfix(): Expr {
    const at = this.t
    const before = this.awaitCount
    const e = this.lhs()
    const t = this.t
    if ((this.isP('++') || this.isP('--')) && !t.nl) {
      const argument = this.simpleTarget(e, at)
      this.next()
      return this.mk<UpdateExpr>(at, before, { type: 'Update', op: t.value as '++' | '--', prefix: false, argument })
    }
    return e
  }

  /** A primary expression with its member accesses, calls and tagged template. */
  private lhs(): Expr {
    const at = this.t
    const before = this.awaitCount
    let e = this.primary()
    let chain = false
    for (;;) {
      const t = this.t
      if (this.isP('.')) {
        this.next()
        const property = this.propertyName()
        e = this.mk<MemberExpr>(at, before, { type: 'Member', object: e, property, computed: false, optional: false })
      } else if (this.isP('?.')) {
        this.next()
        chain = true
        if (this.isP('(')) {
          const args = this.args()
          e = this.mk<CallExpr>(at, before, { type: 'Call', callee: e, args, optional: true })
        } else if (this.isP('[')) {
          this.next()
          const property = this.expression(false)
          this.expect(']')
          e = this.mk<MemberExpr>(at, before, { type: 'Member', object: e, property, computed: true, optional: true })
        } else {
          const property = this.propertyName()
          e = this.mk<MemberExpr>(at, before, { type: 'Member', object: e, property, computed: false, optional: true })
        }
      } else if (this.isP('[')) {
        this.next()
        const property = this.expression(false)
        this.expect(']')
        e = this.mk<MemberExpr>(at, before, { type: 'Member', object: e, property, computed: true, optional: false })
      } else if (this.isP('(')) {
        const args = this.args()
        e = this.mk<CallExpr>(at, before, { type: 'Call', callee: e, args, optional: false })
      } else if (t.kind === 'template' && (t.part === 'full' || t.part === 'head')) {
        if (chain) this.unexpected()
        if (e.type !== 'Identifier' || e.name !== '$' || this.paren.has(e)) this.unsupported(at, CONSTRUCT.taggedTemplate)
        const quasi = this.template(true)
        e = this.mk<TaggedTemplate>(at, before, { type: 'TaggedTemplate', tag: e, quasi })
      } else {
        break
      }
    }
    if (chain) e = this.mk<ChainExpr>(at, before, { type: 'Chain', expression: e as MemberExpr | CallExpr })
    return e
  }

  /** A property name after `.` or `?.`: any name, reserved words too. */
  private propertyName(): string {
    const t = this.t
    if (t.kind !== 'name') return this.fail(t, SYNTAX.expected(SYNTAX.aPropertyName, describe(t)))
    this.next()
    return t.value
  }

  private args(): (Expr | Spread)[] {
    this.expect('(')
    const args: (Expr | Spread)[] = []
    while (!this.isP(')')) {
      args.push(this.isP('...') ? this.spread() : this.assign(false))
      if (!this.isP(')')) this.expect(',')
    }
    this.next()
    return args
  }

  private spread(): Spread {
    const at = this.next()
    const before = this.awaitCount
    const argument = this.assign(false)
    return this.mk<Spread>(at, before, { type: 'Spread', argument })
  }

  private primary(): Expr {
    const t = this.t
    const before = this.awaitCount
    switch (t.kind) {
      case 'num':
        if (t.bigint === true) this.unsupported(t, CONSTRUCT.bigint)
        this.next()
        return this.mk<Literal>(t, before, { type: 'Literal', value: t.num as number })
      case 'str':
        this.next()
        return this.mk<Literal>(t, before, { type: 'Literal', value: t.value })
      case 'template':
        if (t.part === 'full' || t.part === 'head') return this.template(false)
        return this.fail(t, SYNTAX.expected(SYNTAX.anExpression, '"}"'))
      case 'regex':
        return this.regex()
      case 'name':
        return this.primaryName()
      case 'punct':
        if (t.value === '(') return this.parenthesized()
        if (t.value === '[') return this.arrayLiteral()
        if (t.value === '{') return this.objectLiteral()
        return this.unexpected()
      default:
        return this.unexpected()
    }
  }

  private primaryName(): Expr {
    const t = this.t
    const before = this.awaitCount
    switch (t.value) {
      case 'true':
      case 'false':
        this.next()
        return this.mk<Literal>(t, before, { type: 'Literal', value: t.value === 'true' })
      case 'null':
        this.next()
        return this.mk<Literal>(t, before, { type: 'Literal', value: null })
      case 'this':
        return this.unsupported(t, CONSTRUCT.this)
      case 'super':
        return this.unsupported(t, CONSTRUCT.super)
      case 'class':
        return this.unsupported(t, CONSTRUCT.class)
      case 'yield':
        return this.unsupported(t, CONSTRUCT.yield)
      case 'import':
        return this.importConstruct(t)
      case 'function':
        return this.functionRest(t, false, false)
      case 'new':
        return this.newExpr()
      case 'async':
        if (this.isName('function', this.peek()) && !this.peek().nl) {
          this.next()
          return this.functionRest(t, true, false)
        }
        break
    }
    if (RESERVED.has(t.value)) return this.unexpected()
    this.next()
    return this.mk<Identifier>(t, before, { type: 'Identifier', name: t.value })
  }

  /** `import` refused by its form: `import.meta` by name, any other `import` as such. */
  private importConstruct(t: Token): never {
    const dot = this.peek()
    const name = this.peek(2)
    if (this.isP('.', dot)) return this.unsupported(t, CONSTRUCT.metaProperty(`import.${name.kind === 'name' ? name.value : ''}`))
    return this.unsupported(t, CONSTRUCT.import)
  }

  private newExpr(): NewExpr {
    const at = this.next()
    const before = this.awaitCount
    if (this.isP('.')) {
      this.next()
      const t = this.t
      return this.unsupported(at, CONSTRUCT.metaProperty(`new.${t.kind === 'name' ? t.value : ''}`))
    }
    const t = this.t
    if (t.kind === 'eof' || t.kind === 'error') return this.unexpected()
    if (t.kind !== 'name' || RESERVED.has(t.value)) return this.unsupported(at, CONSTRUCT.newOther)
    if (!NEW_NAMES.has(t.value)) this.unsupported(at, CONSTRUCT.newName(t.value))
    this.next()
    if (this.isP('.') || this.isP('[') || this.isP('?.')) this.unsupported(at, CONSTRUCT.newOther)
    const args = this.isP('(') ? this.args() : []
    return this.mk<NewExpr>(at, before, { type: 'New', callee: t.value, args })
  }

  private parenthesized(): Expr {
    this.next()
    if (this.isP(')')) this.unexpected()
    const e = this.expression(false)
    this.expect(')')
    this.paren.add(e)
    return e
  }

  private arrayLiteral(): ArrayLiteral {
    const at = this.next()
    const before = this.awaitCount
    const elements: (Expr | Spread | null)[] = []
    while (!this.isP(']')) {
      if (this.isP(',')) {
        this.next()
        elements.push(null)
        continue
      }
      elements.push(this.isP('...') ? this.spread() : this.assign(false))
      if (!this.isP(']')) this.expect(',')
    }
    this.next()
    return this.mk<ArrayLiteral>(at, before, { type: 'Array', elements })
  }

  /** Whether a token can start a property key (after `get`, `set` or `async` it makes an accessor or a method). */
  private startsKey(t: Token): boolean {
    return t.kind === 'name' || t.kind === 'str' || t.kind === 'num' || this.isP('[', t)
  }

  /** A property key: any name, a string, a number or `[expression]`. */
  private propertyKey(): { readonly computed: false; readonly name: string } | { readonly computed: true; readonly expr: Expr } {
    const t = this.t
    if (this.isP('[')) {
      this.next()
      const expr = this.assign(false)
      this.expect(']')
      return { computed: true, expr }
    }
    if (t.kind === 'name' || t.kind === 'str') {
      this.next()
      return { computed: false, name: t.value }
    }
    if (t.kind === 'num') {
      if (t.bigint === true) this.unsupported(t, CONSTRUCT.bigint)
      this.next()
      return { computed: false, name: String(t.num) }
    }
    return this.fail(t, SYNTAX.expected(SYNTAX.aPropertyName, describe(t)))
  }

  private objectLiteral(): ObjectLiteral {
    const at = this.next()
    const before = this.awaitCount
    const properties: (Property | Spread)[] = []
    while (!this.isP('}')) {
      if (this.isP('...')) {
        properties.push(this.spread())
      } else {
        const kt = this.t
        const pBefore = this.awaitCount
        const after = this.peek()
        if ((this.isName('get') || this.isName('set')) && this.startsKey(after)) {
          this.unsupported(kt, kt.value === 'get' ? CONSTRUCT.getter : CONSTRUCT.setter)
        }
        if (this.isName('async') && (this.startsKey(after) || this.isP('*', after)) && !after.nl) this.unsupported(kt, CONSTRUCT.method)
        if (this.isP('*')) this.unsupported(kt, CONSTRUCT.generator)
        const key = this.propertyKey()
        if (this.isP(':')) {
          this.next()
          const value = this.assign(false)
          properties.push(
            key.computed
              ? this.mk<ComputedProperty>(kt, pBefore, { type: 'Property', computed: true, key: key.expr, value, shorthand: false })
              : this.mk<StaticProperty>(kt, pBefore, { type: 'Property', computed: false, key: key.name, value, shorthand: false }),
          )
        } else if (this.isP('(')) {
          this.unsupported(kt, CONSTRUCT.method)
        } else {
          if (key.computed || kt.kind !== 'name') this.fail(this.t, SYNTAX.expected('":"', describe(this.t)))
          if (RESERVED.has(kt.value)) this.fail(kt, SYNTAX.reserved(kt.value))
          const value: Identifier = { type: 'Identifier', name: kt.value, line: kt.line, col: kt.col, awaits: false }
          properties.push(this.mk<StaticProperty>(kt, pBefore, { type: 'Property', computed: false, key: kt.value, value, shorthand: true }))
        }
      }
      if (!this.isP('}')) this.expect(',')
    }
    this.next()
    return this.mk<ObjectLiteral>(at, before, { type: 'Object', properties })
  }

  /** A template literal; `tagged`: the template of $`…`, where an escape only a tagged template allows is kept. */
  private template(tagged: boolean): TemplateLiteral {
    const at = this.t
    const before = this.awaitCount
    const head = this.next()
    const quasis: (string | null)[] = [this.piece(head, tagged)]
    const raws: string[] = [head.raw ?? '']
    const exprs: Expr[] = []
    if (head.part === 'head') {
      for (;;) {
        exprs.push(this.expression(false))
        const t = this.t
        if (t.kind !== 'template' || (t.part !== 'middle' && t.part !== 'tail')) this.fail(t, SYNTAX.expected('"}"', describe(t)))
        this.next()
        quasis.push(this.piece(t, tagged))
        raws.push(t.raw ?? '')
        if (t.part === 'tail') break
      }
    }
    return this.mk<TemplateLiteral>(at, before, { type: 'Template', quasis, raws, exprs })
  }

  /** The cooked text of a template piece; an escape only a tagged template allows refuses an untagged one. */
  private piece(t: Token, tagged: boolean): string | null {
    if (t.bad === undefined) return t.cooked ?? ''
    if (!tagged) this.fail(t.bad, t.bad.message)
    return null
  }

  private regex(): RegexLiteral {
    const t = this.next()
    const before = this.awaitCount
    const pattern = t.pattern ?? ''
    const flags = t.flags ?? ''
    const seen = new Set<string>()
    for (const f of flags) {
      if (seen.has(f)) this.fail(t, SYNTAX.regexFlagRepeated(f))
      seen.add(f)
      if (!REGEX_FLAGS.has(f) && (f === 'd' || f === 'v')) this.unsupported(t, CONSTRUCT.regexFlag(f))
    }
    try {
      new RegExp(pattern, flags)
    } catch (err) {
      const prefix = 'Invalid regular expression: '
      let message = err instanceof Error ? err.message : String(err)
      if (message.startsWith(prefix)) message = message.slice(prefix.length)
      if (message.endsWith('.')) message = message.slice(0, -1)
      this.fail(t, SYNTAX.badRegex(message))
    }
    return this.mk<RegexLiteral>(t, before, { type: 'Regex', pattern, flags })
  }
}

// ---------------------------------------------------------------------------------------------------------------
// CheckScript (SP_NEXT_03_01)
// ---------------------------------------------------------------------------------------------------------------

export type ScriptCheck =
  | { readonly ok: true; readonly program: Program }
  | { readonly ok: false; readonly code: RefusalCode; readonly text: string; readonly line?: number; readonly col?: number }

/** The number of code points of a string: a surrogate pair counts once. */
export function codePoints(s: string): number {
  let n = 0
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if (c >= 0xd800 && c <= 0xdbff) {
      const d = s.charCodeAt(i + 1)
      if (d >= 0xdc00 && d <= 0xdfff) i++
    }
    n++
  }
  return n
}

/** The tree of a script, or the failed rule 3 or 4 with its line and column. */
export function parse(script: string): ScriptCheck {
  try {
    return { ok: true, program: new Parser(lex(script)).program() }
  } catch (err) {
    if (!(err instanceof ParseFail)) throw err
    return err.kind === 'syntax'
      ? { ok: false, code: 'PLAN_SYNTAX', text: planSyntax(err.line, err.col, err.text), line: err.line, col: err.col }
      : { ok: false, code: 'PLAN_UNSUPPORTED', text: planUnsupported(err.line, err.text), line: err.line, col: err.col }
  }
}

/** [SP_NEXT_03_01] Rules 1 and 2 in order, then rules 3 and 4 in one parse; the first failed rule refuses. */
export function checkScript(input: unknown): ScriptCheck {
  const script = input !== null && typeof input === 'object' && Object.hasOwn(input, 'script') ? (input as { script: unknown }).script : undefined
  if (typeof script !== 'string' || script.trim() === '') return { ok: false, code: 'PLAN_EMPTY', text: PLAN_EMPTY }
  const n = codePoints(script)
  if (n > MAX_SCRIPT_CHARS) return { ok: false, code: 'PLAN_TOO_LONG', text: planTooLong(n) }
  return parse(script)
}
