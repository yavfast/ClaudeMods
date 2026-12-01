// [SP_VIS_02_05] Validation: Tree and problems from a Program by the vocabulary (OpenUI 1.0 §2.2–2.4,
// §8.1–8.4 within the subset). A mistake removes the smallest part; the rest is drawn.

import {
  HINT_NAMES,
  MAX_CHART_POINTS,
  MAX_NESTING,
  MAX_FLOW_EDGES,
  MAX_FLOW_NODES,
  MAX_SEQ_MESSAGES,
  MAX_TREE_ITEMS,
  MAX_EXPANDED_VALUES,
} from '../constants'
import { clip, isFatal, type VisError } from '../errors'
import { ganttData } from './time'
import type { NotationMode } from './lex'
import { LAYOUT_SYNTAX_HINT, pathText, TEMPLATE_CALL, type Expr, type PathExpr, type Program, type Statement } from './parse'
import {
  defaultsOf,
  FORM_COMPONENTS,
  LAYOUT_ONLY,
  signatureOf,
  type BudgetCount,
  type ComponentSpec,
  type TypeSpec,
  type Vocabulary,
} from './vocab'

/** [SP_VIS_01_05] A value in the tree. */
export type Value = string | number | boolean | null | Value[] | TreeNode

/**
 * [SP_VIS_01_05] A node of the tree. `path`: `/` is the root, then `/<argument>[/<index>]` per step
 * down, the index being the position in the written list; a statement referenced twice gives two nodes.
 */
export type TreeNode = {
  component: string
  args: Record<string, Value>
  /** The statement whose text holds the call. */
  statement: string
  path: string
}

/** Result of Validate. */
export type Validated = {
  /** Null when nothing can be drawn (a fatal problem). */
  tree: TreeNode | null
  /** Parse and validation problems, each once. */
  problems: VisError[]
  /** The entry statement: `root` or the fallback (§02_05). */
  entry: string | null
  /** Names referenced from the entry's reach but not defined. */
  unresolved: string[]
  /** Statements the entry does not reach. */
  orphans: string[]
}

/**
 * [SP_SESS_01_12] The node of a layout path in the tree (`args`: `abs`, `segments`): the expansion
 * (PL_SESS phase 6) puts the value of the data in its place. Never a component name of a vocabulary.
 */
export const PATH_NODE = '$path'

/** [SP_SESS_01_12] The node of a `_template` in the tree: `args.path` is its path node, `args.row` the validated row. */
export const TEMPLATE_NODE = '$template'

/** [SP_SESS_02_16] The hint of layout syntax met in `show` while the session view part is on (its home: `parse.ts`). */
export { LAYOUT_SYNTAX_HINT }

/** [SP_SESS_02_07] The scope of a template's elements, opaque to the notation: the path checker makes and reads it. */
export type PathScope = object

/** [SP_SESS_02_07] Why a path does not fit: a code of SP_SESS_03_04, one phrase, a hint or null. */
export type PathError = { code: string; message: string; hint: string | null }

/**
 * [SP_SESS_02_07] The path check of the layout: the notation gives the place, the session part knows the
 * data (`session/catalog.ts`). `scope` is the element of the nearest template, null outside one.
 */
export type PathChecker = {
  /** A path in a position of `type`: null when its field fits. */
  value(path: PathExpr, scope: PathScope | null, type: TypeSpec): PathError | null
  /** The path of a template: the scope of its elements, or why it names no list. */
  list(path: PathExpr, scope: PathScope | null): { scope: PathScope } | PathError
}

/** [SP_SESS_01_12] True: a path node of the layout. */
export function isPathNode(value: Value | undefined): value is TreeNode {
  return isNode(value) && value.component === PATH_NODE
}

/** [SP_SESS_01_12] True: a template node of the layout. */
export function isTemplateNode(value: Value | undefined): value is TreeNode {
  return isNode(value) && value.component === TEMPLATE_NODE
}

function isNode(value: Value | undefined): value is TreeNode {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Outcome of checking one expression against a type. */
type Checked =
  /** A value (null for an explicit `null` or an unsupported expression). */
  | { kind: 'value'; value: Value }
  /** An unresolved reference or one that closes a cycle: left out of a list (null in a positional one), null in an argument. */
  | { kind: 'missing' }
  /** A component removed; its own error is reported. */
  | { kind: 'dropped' }
  /** The value does not fit the type; `type-mismatch` is reported. */
  | { kind: 'mismatch' }
  /** Past a limit of the tree (MAX_EXPANDED_VALUES, MAX_NESTING) or `cut` by the parse: left out of a list (null in a positional one), its one warning reported. */
  | { kind: 'cut' }

const MISSING: Checked = { kind: 'missing' }
const DROPPED: Checked = { kind: 'dropped' }
const MISMATCH: Checked = { kind: 'mismatch' }
const CUT: Checked = { kind: 'cut' }

/** The position an expression fills. */
type At = {
  /** Component whose argument this is; null at the root. */
  component: ComponentSpec | null
  /** Argument path inside that component (`/children/2`). */
  argPath: string
  /** Absolute tree path of the position. */
  treePath: string
  /** Statements being resolved down to here (cycles). */
  stack: readonly string[]
  /** Nesting of the value in this position: the root's value is 1; a reference adds no level. */
  depth: number
  /** Inside a call of a `diagram` or `chart` component (the streaming mode reads no incomplete statement there). */
  sealed: boolean
  /** [SP_SESS_01_12] The element of the nearest template: relative paths read it; null outside a template. */
  scope: PathScope | null
}

type Ctx = {
  vocab: Vocabulary
  byName: ReadonlyMap<string, Statement>
  problems: VisError[]
  /** Positions in the written list of the items each validated list kept. */
  indexes: WeakMap<Value[], number[]>
  /** Problems each expression reported: a statement referenced twice is checked twice and reports once. */
  reported: WeakMap<object, Set<string>>
  /** The call each component node was validated from, the origin of the problems of its own checks. */
  origins: WeakMap<TreeNode, object>
  /** Expressions the validation may still read (MAX_EXPANDED_VALUES); one object for every entry of a layout check. */
  budget: { left: number }
  /** Whether a value was cut past MAX_EXPANDED_VALUES; past MAX_NESTING. Each limit is reported once. */
  cutValues: boolean
  cutDepth: boolean
  /** [SP_VIS_02_05] The streaming mode: a partial result of the stream, its problems not shown. */
  streaming: boolean
  /** [SP_SESS_02_07] The mode of the notation. */
  mode: NotationMode
  /** [SP_SESS_02_16] The session view part is on. */
  sessionOn: boolean
  /** [SP_SESS_02_07] The path check of the layout; null: every path fits. */
  paths: PathChecker | null
}

/** [SP_VIS_02_05] Options of Validate. */
export type ValidateOptions = {
  /**
   * The streaming mode (§02_06): an enum value is accepted as written, no `unresolved-reference`; a
   * `diagram` or `chart` call of an incomplete statement is left out without an error, and inside such a
   * call a reference to an incomplete statement is unresolved.
   */
  streaming?: boolean
  /**
   * [SP_SESS_02_07] `layout`: the session layout — paths and templates are checked by `paths`; the own
   * checks of components and the budgets wait for the expansion, which has the data. Default `show`.
   */
  mode?: NotationMode
  /** [SP_SESS_02_16] The session view part is on: in `show`, layout syntax hints at the layout and a layout-only component is `layout-only`. */
  sessionOn?: boolean
  /** [SP_SESS_02_07] The path check of the mode `layout`; without it every path fits. */
  paths?: PathChecker
  /**
   * [SP_SESS_02_07] The reads left (MAX_EXPANDED_VALUES), shared by every entry a layout check validates:
   * the page's arguments and each section draw from one budget. Default: a full budget of its own.
   */
  budget?: { left: number }
}

/** [SP_VIS_02_05] Classes the streaming mode draws only from complete statements. */
function sealedClass(spec: ComponentSpec): boolean {
  return spec.class === 'diagram' || spec.class === 'chart'
}

/** [SP_VIS_02_05] True: in the streaming mode, the statement is still being written. */
function incomplete(ctx: Ctx, name: string): boolean {
  return ctx.streaming && ctx.byName.get(name)?.complete === false
}

/**
 * [SP_VIS_02_05] Tree and problems of a program. The entry is `root`; without it, the first statement
 * whose value calls a component of a class other than `part` and that no other statement references
 * (warning `no-root`); with neither, a fatal `no-root` and no orphans (OpenUI 1.0 §2.3). A `root` that
 * gives no component — after its references, or because validation removed it — is a fatal `no-root`.
 */
export function validate(program: Program, vocab: Vocabulary, options: ValidateOptions = {}): Validated {
  const problems = withLayoutHints(program.problems, options)
  if (problems.some(isFatal)) return { tree: null, problems, entry: null, unresolved: [], orphans: [] }
  const ctx = newCtx(program, vocab, problems, options)
  const byName = ctx.byName
  const effective = program.statements.filter(s => byName.get(s.name) === s)
  let entry = program.entry
  if (entry === null) {
    const fallback = fallbackEntry(effective, vocab)
    if (!fallback) {
      problems.push(validatorError('no-root', 'error', null, null, null,
        'nothing to draw: no "root" statement and no component statement to start from', null))
      return { tree: null, problems, entry: null, unresolved: [], orphans: [] }
    }
    entry = fallback
    problems.push(validatorError('no-root', 'warning', null, null, null, `no "root" statement; drawing "${entry}"`, null))
  }
  const value = byName.get(entry)!.value
  const { reached, unresolved } = reach(entry, value, byName)
  const root = checkRoot(ctx, entry, value)
  if (typeof root === 'string') problems.push(validatorError('no-root', 'error', entry, null, null, `nothing to draw: ${root}`, null))
  unresolvedWarnings(ctx, unresolved)
  const orphans = effective.filter(s => !reached.has(s.name)).map(s => s.name)
  if (orphans.length > 0) {
    problems.push(validatorError('orphan', 'warning', null, null, null, `not reachable from "${entry}", not drawn: ${orphans.join(', ')}`, null))
  }
  return {
    tree: typeof root === 'string' ? null : root,
    problems: budgetFirst(problems),
    entry,
    unresolved: [...unresolved.keys()],
    orphans,
  }
}

/** [SP_SESS_02_07] Result of ValidateEntry. */
export type ValidatedEntry = {
  tree: TreeNode | null
  problems: VisError[]
  unresolved: string[]
  /** Why there is no tree: the expression gives no component; null when there is one or it was removed. */
  reason: string | null
}

/**
 * [SP_SESS_02_07] One component expression of a program checked as the entry, with the program's
 * statements: a section of the layout or the page's own arguments. `holder` is the statement whose text
 * holds it. The parse's problems and the orphans are the caller's: they belong to the whole program.
 */
export function validateEntry(program: Program, vocab: Vocabulary, holder: string, expr: Expr, options: ValidateOptions = {}): ValidatedEntry {
  const problems: VisError[] = []
  const ctx = newCtx(program, vocab, problems, options)
  const { unresolved } = reach(holder, expr, ctx.byName)
  const root = checkRoot(ctx, holder, expr)
  unresolvedWarnings(ctx, unresolved)
  return {
    tree: typeof root === 'string' ? null : root,
    problems: budgetFirst(problems),
    unresolved: [...unresolved.keys()],
    reason: typeof root === 'string' ? root : null,
  }
}

/** [SP_VIS_02_05] Statements the entry does not reach; [SP_SESS_01_12] the row of a template counts as reached. */
export function orphansOf(program: Program, entry: string): string[] {
  const byName = byNameOf(program)
  const start = byName.get(entry)
  const reached = start ? reach(entry, start.value, byName).reached : new Set<string>()
  return program.statements.filter(s => byName.get(s.name) === s && !reached.has(s.name)).map(s => s.name)
}

function byNameOf(program: Program): Map<string, Statement> {
  const byName = new Map<string, Statement>()
  for (const statement of program.statements) byName.set(statement.name, statement)
  return byName
}

function newCtx(program: Program, vocab: Vocabulary, problems: VisError[], options: ValidateOptions): Ctx {
  return {
    vocab,
    byName: byNameOf(program),
    problems,
    indexes: new WeakMap(),
    reported: new WeakMap(),
    origins: new WeakMap(),
    budget: options.budget ?? { left: MAX_EXPANDED_VALUES },
    cutValues: false,
    cutDepth: false,
    streaming: options.streaming === true,
    mode: options.mode ?? 'show',
    sessionOn: options.sessionOn === true,
    paths: options.paths ?? null,
  }
}

/** [SP_SESS_02_16] The parse's problems; with the part on, layout syntax met in `show` hints at the layout. */
function withLayoutHints(problems: readonly VisError[], options: ValidateOptions): VisError[] {
  if (options.sessionOn === true && (options.mode ?? 'show') === 'show') return [...problems]
  return problems.map(p => (p.hint === LAYOUT_SYNTAX_HINT ? { ...p, hint: null } : p))
}

/** [SP_VIS_02_05] One `unresolved-reference` per undefined name; none in the streaming mode. */
function unresolvedWarnings(ctx: Ctx, unresolved: ReadonlyMap<string, string>): void {
  if (ctx.streaming) return
  for (const [name, statement] of unresolved) {
    ctx.problems.push(validatorError('unresolved-reference', 'warning', statement, null, null, `"${name}" is not defined`, null))
  }
}

/**
 * [SP_VIS_02_05] Each `over-budget` before the other warnings of the description (between themselves in
 * component order), so MAX_REPORTED of the result never hides it; the rest keep their order.
 */
function budgetFirst(problems: VisError[]): VisError[] {
  const budget = problems.filter(p => p.code === 'over-budget')
  if (budget.length === 0) return problems
  const rest = problems.filter(p => p.code !== 'over-budget')
  const at = rest.findIndex(p => p.severity === 'warning')
  return at < 0 ? [...rest, ...budget] : [...rest.slice(0, at), ...budget, ...rest.slice(at)]
}

/** The fallback entry: the first statement calling a non-part component that no other statement references. */
function fallbackEntry(effective: readonly Statement[], vocab: Vocabulary): string | null {
  const referenced = new Set<string>()
  for (const statement of effective) {
    for (const name of refsOf(statement.value)) if (name !== statement.name) referenced.add(name)
  }
  const found = effective.find(s => {
    if (s.value.kind !== 'call' || referenced.has(s.name)) return false
    const spec = vocab.byName.get(s.value.component)
    return spec !== undefined && spec.class !== 'part'
  })
  return found ? found.name : null
}

/**
 * Statements an expression of `holder` reaches by references, and the undefined names it references
 * (with the first statement that does). [SP_SESS_01_12] The row of a `_template` is reached, so it is no
 * orphan, but it is no reference: an undefined row is the template's own error.
 */
function reach(holder: string, value: Expr, byName: ReadonlyMap<string, Statement>): { reached: Set<string>; unresolved: Map<string, string> } {
  const reached = new Set<string>(byName.has(holder) ? [holder] : [])
  const unresolved = new Map<string, string>()
  const queue: Array<{ name: string; value: Expr }> = [{ name: holder, value }]
  const visit = (name: string, target: Statement) => {
    if (reached.has(name)) return
    reached.add(name)
    queue.push({ name, value: target.value })
  }
  while (queue.length > 0) {
    const next = queue.shift()!
    for (const ref of refsOf(next.value)) {
      const target = byName.get(ref)
      if (target) visit(ref, target)
      else if (!unresolved.has(ref)) unresolved.set(ref, next.name)
    }
    for (const row of rowsOf(next.value)) {
      const target = byName.get(row)
      if (target) visit(row, target)
    }
  }
  return { reached, unresolved }
}

/** [SP_SESS_01_12] The row statements of the templates in an expression, in text order. */
function rowsOf(expr: Expr): string[] {
  switch (expr.kind) {
    case 'template':
      return [expr.row]
    case 'list':
      return expr.items.flatMap(rowsOf)
    case 'call':
      return expr.args.flatMap(rowsOf)
    default:
      return []
  }
}

/** Reference names in an expression, in text order. */
function refsOf(expr: Expr): string[] {
  switch (expr.kind) {
    case 'ref':
      return [expr.name]
    case 'list':
      return expr.items.flatMap(refsOf)
    case 'call':
      return expr.args.flatMap(refsOf)
    default:
      return []
  }
}

/** The root node of the expression `value` of `entry`, or why there is none. */
function checkRoot(ctx: Ctx, entry: string, value: Expr): TreeNode | string {
  let expr = value
  let holder = entry
  const stack = [entry]
  while (expr.kind === 'ref') {
    const name = expr.name
    if (stack.includes(name)) {
      report(ctx, expr, validatorError('cycle', 'error', holder, null, null, `reference "${name}" closes a cycle`, null))
      return `"${entry}" refers to itself`
    }
    const target = ctx.byName.get(name)
    if (!target) return `"${name}" is not defined`
    // Each step is a read (§02_05); the chain is at most MAX_STATEMENTS long, the budget still full.
    ctx.budget.left--
    stack.push(name)
    holder = name
    expr = target.value
  }
  if (expr.kind !== 'call') return `"${entry}" is not a component`
  const spec = ctx.vocab.byName.get(expr.component)
  if (!spec) {
    unknownComponent(ctx, expr, holder, null)
    return `unknown component "${expr.component}"`
  }
  if (spec.class === 'part') return `${spec.name} is a part of another component, not a root`
  if (sealedClass(spec) && incomplete(ctx, holder)) return `${spec.name} is still being written`
  ctx.budget.left--
  return validateCall(ctx, expr, spec, holder, '/', stack, 1, sealedClass(spec), null) ?? `${spec.name} was removed`
}

/**
 * One expression in a position of a type. A reference resolves by name anywhere in the text; one that
 * closes a cycle is unresolved there (`cycle`). `null` and an unsupported expression are null. Every
 * expression read here, a reference too, is one value of MAX_EXPANDED_VALUES: the work of a validation
 * is bounded by the budget, whatever the reads give.
 */
function check(ctx: Ctx, expr: Expr, type: TypeSpec, at: At, holder: string): Checked {
  // A `cut` of the parse is charged, but its depth was reported by the parse.
  if (!charge(ctx, at, holder) || expr.kind === 'cut' || tooDeep(ctx, at, holder)) return CUT
  if (expr.kind === 'ref') {
    if (at.stack.includes(expr.name)) {
      report(ctx, expr, validatorError('cycle', 'error', holder, at.component?.name ?? null, at.argPath || null,
        `reference "${expr.name}" closes a cycle; not resolved here`, hintOf(at.component)))
      return MISSING
    }
    const target = ctx.byName.get(expr.name)
    if (!target || (at.sealed && incomplete(ctx, expr.name))) return MISSING
    return check(ctx, target.value, type, { ...at, stack: [...at.stack, expr.name] }, expr.name)
  }
  if (expr.kind === 'path') return checkPath(ctx, expr, type, at, holder)
  if (expr.kind === 'template') return checkTemplate(ctx, expr, type, at, holder)
  if (expr.kind === 'null' || expr.kind === 'unsupported') return { kind: 'value', value: null }
  if (expr.kind === 'call') return checkCall(ctx, expr, type, at, holder)
  const fit = fits(type, expr, ctx.streaming)
  if (!fit) return mismatch(ctx, type, expr, at, holder)
  if (fit.kind !== 'list') return { kind: 'value', value: (expr as { value: string | number | boolean }).value }
  return checkList(ctx, expr as Extract<Expr, { kind: 'list' }>, fit, at, holder)
}

/** A component call in a position: unknown → `unknown-component`; not allowed there → `type-mismatch`. */
function checkCall(ctx: Ctx, call: Extract<Expr, { kind: 'call' }>, type: TypeSpec, at: At, holder: string): Checked {
  const spec = ctx.vocab.byName.get(call.component)
  if (!spec) {
    unknownComponent(ctx, call, holder, at)
    return DROPPED
  }
  if (!accepts(type, spec)) return mismatch(ctx, type, call, at, holder)
  // [SP_VIS_02_05] Streaming: a diagram or chart still being written is left out without an error.
  if (sealedClass(spec) && incomplete(ctx, holder)) return CUT
  const node = validateCall(ctx, call, spec, holder, at.treePath, at.stack, at.depth, at.sealed || sealedClass(spec), at.scope)
  return node ? { kind: 'value', value: node } : DROPPED
}

/**
 * [SP_SESS_02_07] A path of the layout in a position: checked against the data by the path checker,
 * with the element of the nearest template; in the tree it stays a path node for the expansion. A path
 * that does not fit keeps its place too: its error makes the section unavailable, and no `null-required`
 * of the component follows it.
 */
function checkPath(ctx: Ctx, path: PathExpr, type: TypeSpec, at: At, holder: string): Checked {
  const problem = ctx.paths?.value(path, at.scope, type) ?? null
  if (problem) report(ctx, path, validatorError(problem.code, 'error', holder, at.component?.name ?? null, at.argPath || null, problem.message, problem.hint))
  return { kind: 'value', value: pathNode(path, holder, at.treePath) }
}

/**
 * [SP_SESS_01_12] A `_template` in a position: only a list takes it. Its path names a list of the data;
 * its row statement is checked as one item of that list, with the list's element as the scope of the
 * row's relative paths. The row is a name, not a reference: an undefined one is the template's error.
 */
function checkTemplate(ctx: Ctx, template: Extract<Expr, { kind: 'template' }>, type: TypeSpec, at: At, holder: string): Checked {
  const list = listOption(type)
  if (!list) return mismatch(ctx, type, template, at, holder)
  const component = at.component?.name ?? null
  const argPath = at.argPath || null
  const elements = ctx.paths ? ctx.paths.list(template.path, at.scope) : { scope: {} }
  if ('code' in elements) {
    // As a path that does not fit (checkPath): the place keeps an empty list, the error stands alone.
    report(ctx, template, validatorError(elements.code, 'error', holder, component, argPath, elements.message, elements.hint))
    return { kind: 'value', value: [] }
  }
  // A row that cannot be read keeps the place with an empty list, as a path that does not fit (no null-required cascade).
  if (at.stack.includes(template.row)) {
    report(ctx, template, validatorError('cycle', 'error', holder, component, argPath,
      `the row "${template.row}" of ${TEMPLATE_CALL} closes a cycle; not read here`, hintOf(at.component)))
    return { kind: 'value', value: [] }
  }
  const row = ctx.byName.get(template.row)
  if (!row) {
    // [SP_VIS_02_05] An undefined name is a warning, here as anywhere.
    report(ctx, template, validatorError('unresolved-reference', 'warning', holder, component, argPath,
      `the row "${template.row}" of ${TEMPLATE_CALL} is not defined; the list is empty`, null))
    return { kind: 'value', value: [] }
  }
  const r = check(ctx, row.value, list.item, {
    ...at,
    argPath: `${at.argPath}/*`,
    treePath: join(at.treePath, '*'),
    stack: [...at.stack, template.row],
    depth: at.depth + 1,
    scope: elements.scope,
  }, template.row)
  if (r.kind !== 'value') return r
  const node: TreeNode = { component: TEMPLATE_NODE, args: { path: pathNode(template.path, holder, at.treePath), row: r.value }, statement: holder, path: at.treePath }
  return { kind: 'value', value: node }
}

/** [SP_SESS_01_12] The list a type takes: itself or the first list of a union. */
function listOption(type: TypeSpec): Extract<TypeSpec, { kind: 'list' }> | null {
  if (type.kind === 'list') return type
  if (type.kind === 'union') {
    for (const option of type.options) if (option.kind === 'list') return option
  }
  return null
}

function pathNode(path: PathExpr, statement: string, treePath: string): TreeNode {
  return { component: PATH_NODE, args: { abs: path.abs, segments: [...path.segments] }, statement, path: treePath }
}

/**
 * [SP_VIS_02_05] Items of a list: explicit nulls stay; unresolved, removed, mismatching and cut items are
 * left out, and in a positional list (`slots<T>`) leave null, the empty value, in their place, so no
 * error shifts the positions after it against another list. Once MAX_EXPANDED_VALUES cut a value, every
 * later item would be cut too: the list stops there, a positional one too.
 */
function checkList(ctx: Ctx, list: Extract<Expr, { kind: 'list' }>, type: Extract<TypeSpec, { kind: 'list' }>, at: At, holder: string): Checked {
  const out: Value[] = []
  const kept: number[] = []
  for (const [index, element] of list.items.entries()) {
    const r = check(ctx, element, type.item, {
      ...at,
      argPath: `${at.argPath}/${index}`,
      treePath: join(at.treePath, String(index)),
      depth: at.depth + 1,
    }, holder)
    if (ctx.cutValues) {
      if (r.kind === 'value') {
        out.push(r.value)
        kept.push(index)
      }
      break
    }
    if (r.kind === 'value' || type.slots) {
      out.push(r.kind === 'value' ? r.value : null)
      kept.push(index)
    }
  }
  ctx.indexes.set(out, kept)
  return { kind: 'value', value: out }
}

/**
 * [SP_VIS_02_05] The limits of the tree for one expression about to be read: past MAX_EXPANDED_VALUES
 * reads in description order (depth first), or deeper than MAX_NESTING, it is cut. The budget is
 * charged first, so a read the depth cuts still counts. Each limit reports one `limit-exceeded` per
 * validation, at the first expression it cuts. False: the budget is spent.
 */
function charge(ctx: Ctx, at: At, holder: string): boolean {
  if (ctx.budget.left <= 0) {
    if (!ctx.cutValues) {
      ctx.cutValues = true
      ctx.problems.push(validatorError('limit-exceeded', 'warning', holder, at.component?.name ?? null, at.argPath || null,
        `the description expands to more than ${MAX_EXPANDED_VALUES} values (a statement used in several places is expanded at each); the rest is left out`,
        hintOf(at.component)))
    }
    return false
  }
  ctx.budget.left--
  return true
}

/** [SP_VIS_02_05] True: the position is deeper than MAX_NESTING (see `charge`). */
function tooDeep(ctx: Ctx, at: At, holder: string): boolean {
  if (at.depth <= MAX_NESTING) return false
  if (!ctx.cutDepth) {
    ctx.cutDepth = true
    ctx.problems.push(validatorError('limit-exceeded', 'warning', holder, at.component?.name ?? null, at.argPath || null,
      `lists and calls nested deeper than ${MAX_NESTING} levels (references included) are not read`, hintOf(at.component)))
  }
  return true
}

/**
 * [SP_VIS_02_05] Arguments of a call matched by position, each checked by type, with the recoveries of
 * the table; then the component's own checks. Null when the component is removed. An argument cut by
 * a limit of the tree is absent: its default, or a required one removes the component without an
 * error of its own (the limit's warning tells).
 */
function validateCall(
  ctx: Ctx,
  call: Extract<Expr, { kind: 'call' }>,
  spec: ComponentSpec,
  statement: string,
  path: string,
  stack: readonly string[],
  depth: number,
  sealed: boolean,
  scope: PathScope | null,
): TreeNode | null {
  const hint = signatureOf(spec)
  if (call.args.length > spec.args.length) {
    report(ctx, call, validatorError('excess-args', 'warning', statement, spec.name, null,
      `${spec.name} takes ${spec.args.length} arguments, got ${call.args.length}; the extra ones are dropped`, hint))
  }
  const args: Record<string, Value> = {}
  for (const [i, arg] of spec.args.entries()) {
    const argPath = `/${arg.name}`
    const expr = call.args[i]
    if (expr === undefined) {
      if (arg.required) {
        report(ctx, call, validatorError('missing-required', 'error', statement, spec.name, argPath,
          `${spec.name} needs "${arg.name}"; ${arg.default === null ? `${spec.name} is dropped` : 'its default is used'}`, hint))
        if (arg.default === null) return null
      }
      if (arg.default !== null) args[arg.name] = arg.default
      continue
    }
    const r = check(ctx, expr, arg.type, { component: spec, argPath, treePath: join(path, arg.name), stack, depth: depth + 1, sealed, scope }, statement)
    if (r.kind === 'value' && r.value !== null) {
      args[arg.name] = r.value
      continue
    }
    if (r.kind === 'mismatch' || r.kind === 'cut') {
      if (arg.default !== null) args[arg.name] = arg.default
      else if (arg.required) return null
      continue
    }
    if (arg.required) {
      report(ctx, call, validatorError('null-required', 'error', statement, spec.name, argPath,
        `"${arg.name}" of ${spec.name} is null; ${arg.default === null ? `${spec.name} is dropped` : 'its default is used'}`, hint))
      if (arg.default === null) return null
    }
    if (arg.default !== null) args[arg.name] = arg.default
  }
  const node: TreeNode = { component: spec.name, args, statement, path }
  ctx.origins.set(node, call)
  return componentChecks(ctx, node, spec)
}

/**
 * [SP_VIS_02_05] The checks of one component past its arguments: shorthands, implicit nodes, repeats,
 * limits, `empty`; then its complexity budget on what is left to draw.
 */
function componentChecks(ctx: Ctx, node: TreeNode, spec: ComponentSpec): TreeNode {
  // [SP_SESS_02_07] The layout has no data yet: the own checks and the budget run over the expanded tree.
  if (ctx.mode === 'layout') return node
  const checked = ownChecks(ctx, node, spec)
  // The checks return a new node for Flow and Sequence: the origin of its problems is the call of `node`.
  budgetCheck(ctx, checked, spec, originOf(ctx, node))
  return checked
}

/** [SP_VIS_02_05] The checks of one component by its name. */
function ownChecks(ctx: Ctx, node: TreeNode, spec: ComponentSpec): TreeNode {
  switch (spec.name) {
    case 'Flow':
      return flowChecks(ctx, node, spec)
    case 'Sequence':
      return sequenceChecks(ctx, node, spec)
    case 'Tree':
      return treeChecks(ctx, node, spec)
    case 'BarChart':
    case 'LineChart':
      return seriesChecks(ctx, node, spec)
    case 'PieChart':
      if (listOf(node.args.values).length === 0) warn(ctx, 'empty', node, spec, '/values', 'PieChart has no values')
      return node
    case 'Gantt':
      return ganttChecks(ctx, node, spec)
    case 'Form':
      return formChecks(ctx, node, spec)
    default:
      return node
  }
}

/**
 * Flow: a string node is `Node(string)`; a list edge is the call `Edge(from, to[, label])` by position
 * (`shorthand`), another length is `type-mismatch`; a repeated node id (`duplicate-node`) keeps the first; an edge end or a
 * group member that is not a node adds an implicit node (`implicit-node`, DEC_04); a node in two groups
 * stays in the first (`group-overlap`); past MAX_FLOW_EDGES / MAX_FLOW_NODES the first ones in
 * description order stay (`limit-exceeded`). Explicit nulls in these lists draw nothing and are left out.
 */
function flowChecks(ctx: Ctx, flow: TreeNode, spec: ComponentSpec): TreeNode {
  const nodeSpec = ctx.vocab.byName.get('Node')
  const edgeSpec = ctx.vocab.byName.get('Edge')
  if (!nodeSpec || !edgeSpec) return flow
  const nodes: TreeNode[] = []
  const ids = new Set<string>()
  const rawNodes = listOf(flow.args.nodes)
  const nodeAt = indexesOf(ctx, rawNodes)
  let next = (nodeAt[nodeAt.length - 1] ?? -1) + 1
  rawNodes.forEach((value, k) => {
    if (value === null) return
    const node = typeof value === 'string' ? partNode(nodeSpec, { id: value }, flow, `nodes/${nodeAt[k]}`) : (value as TreeNode)
    const id = node.args.id as string
    if (ids.has(id)) {
      warn(ctx, 'duplicate-node', flow, spec, `/nodes/${nodeAt[k]}`, `node "${id}" is listed again; the first one is kept`)
      return
    }
    ids.add(id)
    nodes.push(node)
  })
  const rawEdges = listOf(flow.args.edges)
  const edgeAt = indexesOf(ctx, rawEdges)
  let edges: TreeNode[] = []
  rawEdges.forEach((value, k) => {
    if (value === null) return
    if (!Array.isArray(value)) {
      edges.push(value as TreeNode)
      return
    }
    const args = shorthand(ctx, flow, spec, `/edges/${edgeAt[k]}`, value, ['from', 'to', 'label?'],
      'an edge shorthand is ["from", "to"] or ["from", "to", "label"]')
    if (args) edges.push(partNode(edgeSpec, args, flow, `edges/${edgeAt[k]}`))
  })
  if (edges.length > MAX_FLOW_EDGES) {
    warn(ctx, 'limit-exceeded', flow, spec, '/edges', `Flow has ${edges.length} edges; the first ${MAX_FLOW_EDGES} are drawn`)
    edges = edges.slice(0, MAX_FLOW_EDGES)
  }
  const implicit = (id: string, path: string): void => {
    if (ids.has(id)) return
    ids.add(id)
    nodes.push(partNode(nodeSpec, { id }, flow, `nodes/${next++}`))
    warn(ctx, 'implicit-node', flow, spec, path, `node "${id}" is not among the nodes; added with its id as the label`)
  }
  edges.forEach(edge => {
    implicit(edge.args.from as string, relative(edge, flow))
    implicit(edge.args.to as string, relative(edge, flow))
  })
  let groups: TreeNode[] | null = null
  if (flow.args.groups !== undefined) {
    const owner = new Map<string, string>()
    const rawGroups = listOf(flow.args.groups)
    const groupAt = indexesOf(ctx, rawGroups)
    groups = []
    rawGroups.forEach((value, k) => {
      if (value === null) return
      const group = value as TreeNode
      const members: string[] = []
      // A set beside the list: membership is checked per item, and a copied Flow is checked per copy.
      const seen = new Set<string>()
      for (const member of listOf(group.args.members)) {
        if (typeof member !== 'string' || seen.has(member)) continue
        seen.add(member)
        implicit(member, `/groups/${groupAt[k]}`)
        const first = owner.get(member)
        if (first !== undefined) {
          warn(ctx, 'group-overlap', flow, spec, `/groups/${groupAt[k]}`, `node "${member}" is already in group "${first}"; it stays there`)
          continue
        }
        owner.set(member, group.args.label as string)
        members.push(member)
      }
      groups!.push({ ...group, args: { ...group.args, members } })
    })
  }
  let finalNodes = nodes
  if (nodes.length > MAX_FLOW_NODES) {
    finalNodes = nodes.slice(0, MAX_FLOW_NODES)
    const kept = new Set(finalNodes.map(n => n.args.id as string))
    const before = edges.length
    edges = edges.filter(e => kept.has(e.args.from as string) && kept.has(e.args.to as string))
    if (groups) groups = groups.map(g => ({ ...g, args: { ...g.args, members: listOf(g.args.members).filter(m => kept.has(m as string)) } }))
    warn(ctx, 'limit-exceeded', flow, spec, '/nodes',
      `Flow has ${nodes.length} nodes; the first ${MAX_FLOW_NODES} are drawn, with ${before - edges.length} edges to the others dropped`)
  }
  if (finalNodes.length === 0) warn(ctx, 'empty', flow, spec, '/nodes', 'Flow has no nodes')
  const args: Record<string, Value> = { ...flow.args, nodes: finalNodes, edges }
  if (groups) args.groups = groups
  return { ...flow, args }
}

/**
 * Sequence: a repeated participant keeps the first (`duplicate-node`); a list message is the call
 * `Msg(from, to, text)` by position (`shorthand`), another length is `type-mismatch`; past MAX_SEQ_MESSAGES the first stay;
 * a message end that is not a participant adds an implicit participant (`implicit-node`).
 */
function sequenceChecks(ctx: Ctx, seq: TreeNode, spec: ComponentSpec): TreeNode {
  const msgSpec = ctx.vocab.byName.get('Msg')
  if (!msgSpec) return seq
  const participants: string[] = []
  // A set beside the list: membership is checked per item, and a copied Sequence is checked per copy.
  const known = new Set<string>()
  const rawParticipants = listOf(seq.args.participants)
  const participantAt = indexesOf(ctx, rawParticipants)
  rawParticipants.forEach((value, k) => {
    if (typeof value !== 'string') return
    if (known.has(value)) {
      warn(ctx, 'duplicate-node', seq, spec, `/participants/${participantAt[k]}`, `participant "${value}" is listed again; the first one is kept`)
      return
    }
    known.add(value)
    participants.push(value)
  })
  const rawMessages = listOf(seq.args.messages)
  const messageAt = indexesOf(ctx, rawMessages)
  let messages: TreeNode[] = []
  rawMessages.forEach((value, k) => {
    if (value === null) return
    if (!Array.isArray(value)) {
      messages.push(value as TreeNode)
      return
    }
    const args = shorthand(ctx, seq, spec, `/messages/${messageAt[k]}`, value, ['from', 'to', 'text'],
      'a message shorthand is ["from", "to", "text"]')
    if (args) messages.push(partNode(msgSpec, args, seq, `messages/${messageAt[k]}`))
  })
  if (messages.length > MAX_SEQ_MESSAGES) {
    warn(ctx, 'limit-exceeded', seq, spec, '/messages', `Sequence has ${messages.length} messages; the first ${MAX_SEQ_MESSAGES} are drawn`)
    messages = messages.slice(0, MAX_SEQ_MESSAGES)
  }
  for (const message of messages) {
    for (const end of [message.args.from as string, message.args.to as string]) {
      if (known.has(end)) continue
      known.add(end)
      participants.push(end)
      warn(ctx, 'implicit-node', seq, spec, relative(message, seq),
        `participant "${end}" is not among the participants; added`)
    }
  }
  if (participants.length === 0) warn(ctx, 'empty', seq, spec, '/messages', 'Sequence has no participants and no messages')
  return { ...seq, args: { ...seq.args, participants, messages } }
}

/** [SP_VIS_02_05] The hint of `over-budget`: the advice to split. */
const OVER_BUDGET_HINT = 'split it into an overview and a detail: two show calls, or a Card with two diagrams'

/** [SP_VIS_02_05] A count of one element, for `this Flow has 1 node`. */
const ONE: Readonly<Record<BudgetCount, string>> = { nodes: 'node', edges: 'edge', participants: 'participant', rows: 'row' }

/** [SP_VIS_02_05] [SP_SESS_02_12] The budget of one component as counted: whether a rule is past, the limits and the counts in budget order. */
export type BudgetCounts = { over: boolean; limits: string[]; counts: string[] }

/**
 * [SP_VIS_02_05] Complexity budget (C_VIS_DEC_12): the elements of a checked component as drawing gets
 * them — Flow nodes with the implicit ones, without dropped ones and repeats, after `limit-exceeded`;
 * Flow edges after drops; Sequence participants with the implicit ones (a count is named as its
 * component's argument). `maxGrouped` applies when a group with a member is left: drawing leaves out a
 * group with none. Null: the component has no budget. One source for `show` and the layout's sections
 * ([SP_SESS_02_12], rule STRUCT-01).
 */
export function budgetCounts(node: TreeNode, spec: ComponentSpec): BudgetCounts | null {
  if (spec.budget.length === 0) return null
  const grouped = listOf(node.args.groups).some(g => listOf((g as TreeNode).args.members).length > 0)
  const limits: string[] = []
  const counts: string[] = []
  let over = false
  for (const rule of spec.budget) {
    const withGroups = rule.counts === 'nodes' && grouped && rule.maxGrouped !== null
    const limit = withGroups ? rule.maxGrouped! : rule.max
    const n = listOf(node.args[rule.counts]).length
    if (n > limit) over = true
    limits.push(withGroups ? `${limit} nodes with groups` : `${limit} ${rule.counts}`)
    counts.push(`${n} ${n === 1 ? ONE[rule.counts] : rule.counts}`)
  }
  return { over, limits, counts }
}

/**
 * [SP_VIS_02_05] Past any rule of the budget, one `over-budget` per component naming every rule in budget
 * order; nothing is removed. None in the streaming mode, whose problems are not shown.
 */
function budgetCheck(ctx: Ctx, node: TreeNode, spec: ComponentSpec, origin: object): void {
  if (ctx.streaming) return
  const b = budgetCounts(node, spec)
  if (!b?.over) return
  // One key per call: copies of a statement cut by MAX_EXPANDED_VALUES count differently, and the first one tells.
  report(ctx, origin, validatorError('over-budget', 'warning', node.statement, spec.name, null,
    `${b.limits.join(' and ')} read well; this ${spec.name} has ${b.counts.join(' and ')}`, OVER_BUDGET_HINT), 'over-budget')
}

/**
 * [SP_SESS_02_12] [SP_SESS_02_07] The own checks of every component of an expanded layout section, children before
 * their owner: shorthands, implicit nodes, repeats, limits, `empty` — as in `show`, now that the data is in place (a
 * template's edges may name a node no row gave). The budget is counted apart (`budgetCounts`).
 */
export function checkExpanded(tree: TreeNode, vocab: Vocabulary): { tree: TreeNode; problems: VisError[] } {
  const problems: VisError[] = []
  const ctx: Ctx = {
    vocab, byName: new Map(), problems, indexes: new WeakMap(), reported: new WeakMap(), origins: new WeakMap(),
    budget: { left: MAX_EXPANDED_VALUES }, cutValues: false, cutDepth: false, streaming: false, mode: 'show', sessionOn: false, paths: null,
  }
  const visit = (value: Value): Value => {
    if (Array.isArray(value)) return value.map(visit)
    if (!isNode(value)) return value
    const args: Record<string, Value> = {}
    for (const [name, arg] of Object.entries(value.args)) args[name] = visit(arg)
    const node: TreeNode = { ...value, args }
    const spec = vocab.byName.get(node.component)
    return spec ? ownChecks(ctx, node, spec) : node
  }
  return { tree: visit(tree) as TreeNode, problems }
}

/** Tree: past MAX_TREE_ITEMS items the first ones in description order (depth first) stay. */
function treeChecks(ctx: Ctx, tree: TreeNode, spec: ComponentSpec): TreeNode {
  const root = tree.args.root as TreeNode
  const total = countItems(root)
  if (total <= MAX_TREE_ITEMS) return tree
  warn(ctx, 'limit-exceeded', tree, spec, '/root', `Tree has ${total} items; the first ${MAX_TREE_ITEMS} are drawn`)
  let left = MAX_TREE_ITEMS
  const prune = (item: TreeNode): TreeNode | null => {
    if (left <= 0) return null
    left--
    if (item.args.children === undefined) return item
    const children: TreeNode[] = []
    for (const child of listOf(item.args.children)) {
      if (child === null) continue
      const kept = prune(child as TreeNode)
      if (kept) children.push(kept)
    }
    return { ...item, args: { ...item.args, children } }
  }
  return { ...tree, args: { ...tree.args, root: prune(root)! } }
}

function countItems(item: TreeNode): number {
  let n = 1
  for (const child of listOf(item.args.children)) if (child !== null) n += countItems(child as TreeNode)
  return n
}

/**
 * BarChart, LineChart: past MAX_CHART_POINTS values over all series the first ones in description order
 * stay; no labels or no values is `empty`.
 */
function seriesChecks(ctx: Ctx, chart: TreeNode, spec: ComponentSpec): TreeNode {
  const series = listOf(chart.args.series).filter((s): s is TreeNode => s !== null)
  const total = series.reduce((n, s) => n + listOf(s.args.values).length, 0)
  if (listOf(chart.args.labels).length === 0 || total === 0) {
    warn(ctx, 'empty', chart, spec, listOf(chart.args.labels).length === 0 ? '/labels' : '/series', `${spec.name} has no labels or no values`)
  }
  if (total <= MAX_CHART_POINTS) return chart
  warn(ctx, 'limit-exceeded', chart, spec, '/series', `${spec.name} has ${total} points; the first ${MAX_CHART_POINTS} are drawn`)
  let left = MAX_CHART_POINTS
  const kept = listOf(chart.args.series).map(value => {
    if (value === null) return null
    const s = value as TreeNode
    const values = listOf(s.args.values).slice(0, Math.max(0, left))
    left -= values.length
    return { ...s, args: { ...s.args, values } }
  })
  return { ...chart, args: { ...chart.args, series: kept } }
}

/**
 * [SP_VIS_02_05] Gantt (C_VIS_DEC_15): no rows is `empty`; past MAX_CHART_POINTS rows the first ones in description
 * order stay (`limit-exceeded`); a row that gives no bar keeps its place and name with an error `bad-interval`
 * (`ganttData`: the one reading of the rows the drawing shares).
 */
function ganttChecks(ctx: Ctx, gantt: TreeNode, spec: ComponentSpec): TreeNode {
  const raw = listOf(gantt.args.rows)
  if (raw.length === 0) warn(ctx, 'empty', gantt, spec, '/rows', 'Gantt has no rows')
  const at = indexesOf(ctx, raw)
  let node = gantt
  let rows = raw
  if (raw.length > MAX_CHART_POINTS) {
    warn(ctx, 'limit-exceeded', gantt, spec, '/rows', `Gantt has ${raw.length} rows; the first ${MAX_CHART_POINTS} are drawn`)
    rows = raw.slice(0, MAX_CHART_POINTS)
    node = { ...gantt, args: { ...gantt.args, rows } }
  }
  ganttData(rows).rows.forEach((row, k) => {
    if (row?.problem == null) return
    report(ctx, originOf(ctx, gantt), validatorError('bad-interval', 'error', gantt.statement, spec.name, `/rows/${at[k]}`,
      `row ${at[k]} of Gantt has no bar: ${row.problem}`, signatureOf(spec)))
  })
  return node
}

/** Form: a Field or Select named again in the same form is removed (`duplicate-field`). */
function formChecks(ctx: Ctx, form: TreeNode, spec: ComponentSpec): TreeNode {
  const names = new Set<string>()
  const raw = listOf(form.args.fields)
  const at = indexesOf(ctx, raw)
  const fields: Value[] = []
  raw.forEach((value, k) => {
    if (value === null) return
    const name = (value as TreeNode).args.name as string
    if (names.has(name)) {
      warn(ctx, 'duplicate-field', form, spec, `/fields/${at[k]}`, `field "${name}" repeats in this form; the first one is kept`)
      return
    }
    names.add(name)
    fields.push(value)
  })
  return { ...form, args: { ...form.args, fields } }
}

/** A part made by a shorthand or implicitly: the given args over the part's defaults. */
function partNode(spec: ComponentSpec, args: Record<string, Value>, owner: TreeNode, step: string): TreeNode {
  return { component: spec.name, args: { ...defaultsOf(spec), ...args }, statement: owner.statement, path: join(owner.path, step) }
}

/** Does the type take this component? */
function accepts(type: TypeSpec, spec: ComponentSpec): boolean {
  switch (type.kind) {
    case 'comp':
      return type.names.includes(spec.name)
    case 'block':
      return spec.class !== 'part'
    case 'union':
      return type.options.some(option => accepts(option, spec))
    default:
      return false
  }
}

/**
 * The option of a type a literal or a list fits (the first one in a union), or null. `streaming`: an enum
 * takes any string as written, since its tail may be unfinished (§02_05); the drawers read an unknown
 * value as the default.
 */
function fits(type: TypeSpec, expr: Expr, streaming: boolean): TypeSpec | null {
  switch (type.kind) {
    case 'string':
      return expr.kind === 'str' ? type : null
    case 'number':
      return expr.kind === 'num' ? type : null
    case 'bool':
      return expr.kind === 'bool' ? type : null
    case 'enum':
      return expr.kind === 'str' && (streaming || type.values.includes(expr.value)) ? type : null
    case 'list':
      return expr.kind === 'list' ? type : null
    case 'union':
      for (const option of type.options) {
        const fit = fits(option, expr, streaming)
        if (fit) return fit
      }
      return null
    default:
      return null
  }
}

function mismatch(ctx: Ctx, type: TypeSpec, expr: Expr, at: At, holder: string): Checked {
  const where = at.component ? `${at.component.name}${at.argPath}` : holder
  report(ctx, expr, validatorError('type-mismatch', 'error', holder, at.component?.name ?? null, at.argPath || null,
    `${where}: expected ${describeType(type)}, got ${describeExpr(expr)}`, hintOf(at.component)))
  return MISMATCH
}

/**
 * [SP_VIS_01_07] [SP_VIS_DEC_12] A shorthand read as its call by position: `names` are the arguments
 * in order, `?` marks an optional one. The list is positional (`slots<string>`), so an item the
 * validator did not accept is null in its place, its error already given; the length counts those
 * places. An empty required position removes the shorthand with `null-required` on it, as a component
 * removed in a required argument does; an empty optional one is absent. Null: removed.
 */
function shorthand(
  ctx: Ctx,
  owner: TreeNode,
  spec: ComponentSpec,
  path: string,
  items: readonly Value[],
  names: readonly string[],
  rule: string,
): Record<string, Value> | null {
  const required = names.filter(name => !name.endsWith('?')).length
  if (items.length < required || items.length > names.length) {
    report(ctx, originOf(ctx, owner), validatorError('type-mismatch', 'error', owner.statement, spec.name, path, `${spec.name}${path}: ${rule}`, signatureOf(spec)))
    return null
  }
  const args: Record<string, Value> = {}
  for (const [i, item] of items.entries()) {
    const name = names[i]!.replace('?', '')
    if (typeof item === 'string') {
      args[name] = item
      continue
    }
    if (names[i]!.endsWith('?')) continue
    report(ctx, originOf(ctx, owner), validatorError('null-required', 'error', owner.statement, spec.name, path,
      `${spec.name}${path}: the shorthand has no "${name}" (position ${i + 1}); it is dropped`, signatureOf(spec)))
    return null
  }
  return args
}

function unknownComponent(ctx: Ctx, call: Extract<Expr, { kind: 'call' }>, holder: string, at: At | null): void {
  // The hint is an edit distance against every name of the vocabulary: built once per call, not per expansion.
  if (ctx.reported.get(call)?.has('unknown-component')) return
  const name = call.component
  const where = at?.component ? ` in ${at.component.name}${at.argPath}` : ''
  // The message names the place, so the key leaves it out: a call reached from two places reports once.
  const left = leftOut(ctx, name)
  if (left) {
    report(ctx, call, validatorError(left.code, 'error', holder, name, null, `${left.message}${where}; dropped`, left.hint), 'unknown-component')
    return
  }
  report(ctx, call, validatorError('unknown-component', 'error', holder, name, null,
    `unknown component "${name}"${where}; dropped`, `components: ${nearestNames(name, ctx.vocab).join(', ')}`), 'unknown-component')
}

/**
 * [SP_SESS_02_16] [SP_SESS_02_07] A name the vocabulary of the mode leaves out on purpose, with its own
 * code: a component of the layout in `show` while the part is on, a form in the layout.
 */
function leftOut(ctx: Ctx, name: string): { code: string; message: string; hint: string | null } | null {
  if (ctx.mode === 'show' && ctx.sessionOn && LAYOUT_ONLY.has(name)) {
    return { code: 'layout-only', message: `${name} works only in the session layout`, hint: 'the layout is .session-view/layout.vis of the project' }
  }
  if (ctx.mode === 'layout' && FORM_COMPONENTS.has(name)) {
    return { code: 'FORM_IN_LAYOUT', message: `${name} is not part of the layout: the page sends requests through its own controls`, hint: null }
  }
  return null
}

function warn(ctx: Ctx, code: string, owner: TreeNode, spec: ComponentSpec, path: string, message: string): void {
  report(ctx, originOf(ctx, owner), validatorError(code, 'warning', owner.statement, spec.name, path, message, signatureOf(spec)))
}

/**
 * [SP_VIS_02_05] A problem of the validator, once per expression that reports it: a statement referenced
 * twice is checked at each place and reports once, while two sibling calls report one each. `same` is
 * the key when the problem's own fields differ by place.
 */
function report(ctx: Ctx, origin: object, problem: VisError, same?: string): void {
  const key = same ?? JSON.stringify([problem.code, problem.severity, problem.statement, problem.component, problem.path, problem.message])
  let seen = ctx.reported.get(origin)
  if (!seen) ctx.reported.set(origin, (seen = new Set()))
  if (seen.has(key)) return
  seen.add(key)
  ctx.problems.push(problem)
}

/** The call a component node was validated from, or the node itself. */
function originOf(ctx: Ctx, node: TreeNode): object {
  return ctx.origins.get(node) ?? node
}

function validatorError(
  code: string,
  severity: 'error' | 'warning',
  statement: string | null,
  component: string | null,
  path: string | null,
  message: string,
  hint: string | null,
): VisError {
  return { source: 'validator', code, severity, statement, component, path, message: clip(message), hint: hint === null ? null : clip(hint) }
}

function hintOf(spec: ComponentSpec | null): string | null {
  return spec ? signatureOf(spec) : null
}

/** [SP_VIS_02_05] HINT_NAMES vocabulary names nearest to a name by edit distance (ties: vocabulary order). */
export function nearestNames(name: string, vocab: Vocabulary): string[] {
  const lower = name.toLowerCase()
  return vocab.components
    .map((spec, index) => ({ name: spec.name, d: distance(lower, spec.name.toLowerCase()), index }))
    .sort((a, b) => a.d - b.d || a.index - b.index)
    .slice(0, HINT_NAMES)
    .map(x => x.name)
}

function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      const cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1
      row[j] = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + cost)
    }
    prev = row
  }
  return prev[b.length]!
}

/** [SP_VIS_02_05] A type in words, as the messages of the validation give it; the path check of the layout too. */
export function describeType(type: TypeSpec): string {
  switch (type.kind) {
    case 'string':
      return 'a string'
    case 'number':
      return 'a number'
    case 'bool':
      return 'true or false'
    case 'block':
      return 'a component'
    case 'enum':
      return `one of ${type.values.join('|')}`
    case 'list':
      return `a list [ … ] of ${describeType(type.item)}`
    case 'comp':
      return type.names.join(' or ')
    case 'union':
      return type.options.map(describeType).join(' or ')
    case 'data':
      return `the session data ${type.type}`
  }
}

function describeExpr(expr: Expr): string {
  switch (expr.kind) {
    case 'str':
      return JSON.stringify(expr.value.length > 40 ? `${expr.value.slice(0, 39)}…` : expr.value)
    case 'num':
      return String(expr.value)
    case 'bool':
      return String(expr.value)
    case 'list':
      return 'a list'
    case 'call':
      return expr.component
    case 'path':
      return pathText(expr)
    case 'template':
      return `${TEMPLATE_CALL}(${pathText(expr.path)}, ${expr.row})`
    default:
      return expr.kind
  }
}

/** The items of a list value; anything else is an empty list. Shared with the drawing (`draw/nodes.ts`). */
export function listOf(value: Value | undefined): Value[] {
  return Array.isArray(value) ? value : []
}

/** Positions in the written list of a validated list's items (their own positions when the list is not one). */
function indexesOf(ctx: Ctx, list: Value[]): number[] {
  return ctx.indexes.get(list) ?? list.map((_, k) => k)
}

/** [SP_VIS_01_02] Path of a part relative to the component that holds it (`/edges/3`). Shared with the drawing. */
export function relative(part: TreeNode, owner: TreeNode): string {
  return owner.path === '/' ? part.path : part.path.slice(owner.path.length)
}

function join(path: string, step: string): string {
  return path === '/' ? `/${step}` : `${path}/${step}`
}
