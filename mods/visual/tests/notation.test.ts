// [PL_VIS_P2] Notation: parse (§02_03–02_04) and validate (§02_05) against the OpenUI 1.0 fixtures of the
// subset and own cases (§05_01, §05_04, §05_05); the probe descriptions; TOOL_TEXT (§02_06); the v1
// signatures (§03_04).

import { expect, test } from 'claude-code/testing'
import { fenceLine, prepare } from '../hooks/notation/lex'
import { MAX_NESTING, MAX_REPORTED, MAX_SOURCE_CHARS, MAX_EXPANDED_VALUES, TOOL_TEXT_MAX } from '../hooks/constants'
import { draw } from '../hooks/draw/draw'
import { parse, type Expr } from '../hooks/notation/parse'
import { EXPORT_TEXT, TOOL_TEXT_BUDGET, TOOL_TEXT_HEAD, TOOL_TEXT_TAIL, TOOL_TEXT_VIEWS, toolText } from '../hooks/notation/tooltext'
import { validate, type TreeNode, type Validated, type Value } from '../hooks/notation/validate'
import { makeVocabulary, V1_ROWS, VOCAB_V1, type VocabRow } from '../hooks/notation/vocab'
import { sections } from '../hooks/result'
import { ganttData, timeValue } from '../hooks/notation/time'
import { CASES, LIBRARY_ROWS, type OpenUiError } from './fixtures/openui'
import { PROBE } from './fixtures/probe'

const FIXTURE_VOCAB = makeVocabulary('fixtures', LIBRARY_ROWS)

/** The tree as OpenUI summarizes it: `{ type, props }`, null and absent props left out, list items as they are. */
function summary(value: Value): unknown {
  if (value === null) return null
  if (Array.isArray(value)) return value.map(summary)
  if (typeof value !== 'object') return value
  const props: Record<string, unknown> = {}
  for (const [name, arg] of Object.entries(value.args)) if (arg !== null) props[name] = summary(arg)
  return { type: value.component, props }
}

/** Expected errors not matched and actual errors left over; an expected error without `statementId` matches any statement. */
function errorDiff(actual: OpenUiError[], expected: OpenUiError[]): { missing: OpenUiError[]; extra: OpenUiError[] } {
  const left = [...actual]
  const missing: OpenUiError[] = []
  const ordered = [...expected].sort((a, b) => Number(b.statementId !== undefined) - Number(a.statementId !== undefined))
  for (const want of ordered) {
    const at = left.findIndex(got => got.code === want.code && (want.statementId === undefined || got.statementId === want.statementId))
    if (at < 0) missing.push(want)
    else left.splice(at, 1)
  }
  return { missing, extra: left }
}

for (const fixture of CASES) {
  test(`OpenUI fixture ${fixture.name} [SP_VIS_05_01]`, () => {
    const text = fixture.chunks ? fixture.chunks.join('') : fixture.input ?? ''
    const result = validate(parse(text), FIXTURE_VOCAB)
    expect(result.tree === null ? null : summary(result.tree)).toEqual(fixture.expected.root)
    const errors = result.problems
      .filter(p => p.code !== 'unresolved-reference' && p.code !== 'orphan')
      .map(p => (p.statement === null ? { code: p.code } : { code: p.code, statementId: p.statement }))
    expect(errorDiff(errors, fixture.expected.errors)).toEqual({ missing: [], extra: [] })
    expect([...result.unresolved].sort()).toEqual([...fixture.expected.unresolved].sort())
    expect([...result.orphans].sort()).toEqual([...fixture.expected.orphans].sort())
    for (const object of fixture.expected.errorObjects ?? []) {
      const found = result.problems.find(p => p.code === object.code && p.statement === object.statementId)
      expect(found ? { component: found.component, path: found.path } : null)
        .toEqual({ component: object.component, path: object.path })
    }
  })
}

function run(source: string): Validated {
  return validate(parse(source), VOCAB_V1)
}

function codes(result: Validated): string[] {
  return result.problems.map(p => `${p.code}:${p.severity}`)
}

function child(node: TreeNode | null, ...steps: (string | number)[]): Value {
  let value: Value = node
  for (const step of steps) {
    if (value === null || typeof value !== 'object') return null
    value = Array.isArray(value) ? (value[step as number] ?? null) : (value.args[step as string] ?? null)
  }
  return value
}

function ids(nodes: Value): unknown[] {
  return (nodes as TreeNode[]).map(n => n.args.id)
}

test('an unknown component is dropped, with the nearest names as the hint [SP_VIS_05_01]', () => {
  const result = run('root = Card("T", [Txt("a"), Text("b")])')
  expect(summary(child(result.tree, 'children'))).toEqual([{ type: 'Text', props: { text: 'b', tone: 'normal' } }])
  expect(codes(result)).toEqual(['unknown-component:error'])
  const hint = result.problems[0]!.hint ?? ''
  expect(hint).toStartWith('components: Text')
  expect(hint.split(', ')).toHaveLength(5)
})

test('a missing required argument drops the component; path and hint name it [SP_VIS_05_01]', () => {
  const result = run('root = Card("T", [m, Text("b")])\nm = Metric("Users")')
  expect((child(result.tree, 'children') as TreeNode[]).map(n => n.component)).toEqual(['Text'])
  expect(result.problems).toHaveLength(1)
  expect(result.problems[0]).toMatchObject({ code: 'missing-required', statement: 'm', component: 'Metric', path: '/value',
    hint: 'Metric(label, value, delta?, unit?)' })
})

test('a value outside an enum takes the default; a required argument of the wrong type drops the component [SP_VIS_05_01]', () => {
  const result = run('root = Card("T", [Text("a", "loud"), Progress("p", "half")])')
  expect(summary(child(result.tree, 'children'))).toEqual([{ type: 'Text', props: { text: 'a', tone: 'normal' } }])
  expect(result.problems.map(p => [p.code, p.component, p.path])).toEqual([['type-mismatch', 'Text', '/tone'], ['type-mismatch', 'Progress', '/value']])
})

test('excess arguments are dropped with a warning [SP_VIS_05_01]', () => {
  const result = run('root = Card("T", [Text("a", "muted", 3)])')
  expect(summary(child(result.tree, 'children', 0))).toEqual({ type: 'Text', props: { text: 'a', tone: 'muted' } })
  expect(codes(result)).toEqual(['excess-args:warning'])
})

test('an explicit null stays in a list and means absent in an optional argument [SP_VIS_05_01]', () => {
  const result = run('root = Card("T", [Text("a"), null], null)')
  expect(child(result.tree, 'children', 1)).toBeNull()
  expect(Object.keys(result.tree!.args)).toEqual(['title', 'children'])
  expect(result.problems).toEqual([])
})

test('an item a positional list does not accept leaves null in its place, with its own error; a plain list leaves it out [SP_VIS_05_01] [SP_VIS_DEC_11]', () => {
  const result = run([
    'root = Card("T", [p, t, c])',
    'p = PieChart(["a", "b", "c", "d"], [1, "x", missing, 3])',
    't = Table(["k", true, "v", "w"], [["a", [1], Foo(), t], null])',
    'c = Choices("pick", ["a", 1, "b"])',
  ].join('\n'))
  const [pie, table, choices] = child(result.tree, 'children') as TreeNode[]
  expect(pie!.args).toEqual({ labels: ['a', 'b', 'c', 'd'], values: [1, null, null, 3] })
  expect(table!.args).toEqual({ columns: ['k', null, 'v', 'w'], rows: [['a', null, null, null], null] })
  expect(choices!.args.options).toEqual(['a', 'b'])
  expect(result.problems.map(p => [p.code, p.statement, p.path])).toEqual([
    ['type-mismatch', 'p', '/values/1'],
    ['type-mismatch', 't', '/columns/1'],
    ['type-mismatch', 't', '/rows/0/1'],
    ['unknown-component', 't', null],
    ['cycle', 't', '/rows/0/3'],
    ['type-mismatch', 'c', '/options/1'],
    ['unresolved-reference', 'p', null],
  ])
  expect(result.unresolved).toEqual(['missing'])
})

test('an edge to an unknown node adds an implicit node with its id as the label [SP_VIS_05_01] [SP_VIS_05_04]', () => {
  const result = run('root = Flow(["a"], [["a", "z"]])')
  expect(ids(child(result.tree, 'nodes'))).toEqual(['a', 'z'])
  expect(summary(child(result.tree, 'nodes', 1))).toEqual({ type: 'Node', props: { id: 'z', shape: 'box', tone: 'normal' } })
  expect(summary(child(result.tree, 'edges', 0))).toEqual({ type: 'Edge', props: { from: 'a', to: 'z', style: 'solid' } })
  expect(result.problems.map(p => [p.code, p.severity, p.path])).toEqual([['implicit-node', 'warning', '/edges/0']])
})

test('a group member outside the nodes adds an implicit node; a node in two groups stays in the first', () => {
  const result = run('root = Flow(["a", "b"], [], null, [Group("G1", ["a"]), Group("G2", ["a", "c"])])')
  expect(ids(child(result.tree, 'nodes'))).toEqual(['a', 'b', 'c'])
  expect(child(result.tree, 'groups', 1, 'members')).toEqual(['c'])
  expect(codes(result)).toEqual(['group-overlap:warning', 'implicit-node:warning'])
})

test('a repeated node or participant keeps the first; a shorthand is its call by position, no item shifts the others [SP_VIS_05_01] [SP_VIS_DEC_12]', () => {
  const flow = run('root = Flow(["a", "b", "a"], [["a"], ["a", "b", "x", "y"], ["a", "b", "go"], ["a", 1, "b"], ["a", "b", 2], ["b", null]])')
  expect(ids(child(flow.tree, 'nodes'))).toEqual(['a', 'b'])
  expect(summary(child(flow.tree, 'edges'))).toEqual([
    { type: 'Edge', props: { from: 'a', to: 'b', label: 'go', style: 'solid' } },
    { type: 'Edge', props: { from: 'a', to: 'b', style: 'solid' } },
  ])
  expect(flow.problems.map(p => [p.code, p.path])).toEqual([
    // Item errors come with the arguments, the shorthand's with the component's checks.
    ['type-mismatch', '/edges/3/1'], ['type-mismatch', '/edges/4/2'],
    ['duplicate-node', '/nodes/2'], ['type-mismatch', '/edges/0'], ['type-mismatch', '/edges/1'], ['null-required', '/edges/3'], ['null-required', '/edges/5'],
  ])
  const seq = run('root = Sequence(["A", "B", "A"], [["A", "C", "hi"], ["A", 1, "B", "hi"], ["A", "B", 3]])')
  expect(child(seq.tree, 'participants')).toEqual(['A', 'B', 'C'])
  expect(summary(child(seq.tree, 'messages'))).toEqual([{ type: 'Msg', props: { from: 'A', to: 'C', text: 'hi', kind: 'call' } }])
  expect(seq.problems.map(p => [p.code, p.path])).toEqual([
    ['type-mismatch', '/messages/1/1'], ['type-mismatch', '/messages/2/2'],
    ['duplicate-node', '/participants/2'], ['type-mismatch', '/messages/1'], ['null-required', '/messages/2'], ['implicit-node', '/messages/0'],
  ])
})

test('syntax outside the subset is reported once by the parser and read as null', () => {
  const result = run('root = Card("T", [Text(a + b), Text("ok")])')
  expect(summary(child(result.tree, 'children'))).toEqual([{ type: 'Text', props: { text: 'ok', tone: 'normal' } }])
  expect(result.problems.map(p => [p.source, p.code])).toEqual([['parser', 'unsupported-syntax'], ['validator', 'null-required']])
})

test('statements the root does not reach give one orphan warning; a cycle is left out [SP_VIS_05_01]', () => {
  const result = run('root = Card("T", [a])\na = Column([b])\nb = Column([a, Text("x")])\nx = Text("1")\ny = Text("2")')
  expect(summary(child(result.tree, 'children', 0, 'children', 0, 'children'))).toEqual([{ type: 'Text', props: { text: 'x', tone: 'normal' } }])
  expect(result.orphans).toEqual(['x', 'y'])
  expect(codes(result)).toEqual(['cycle:error', 'orphan:warning'])
})

test('the entry: root, the fallback with a warning, or a fatal no-root', () => {
  const fallback = run('t = Text("a")\npage = Card("T", [t])')
  expect(fallback.entry).toBe('page')
  expect(codes(fallback)).toEqual(['no-root:warning'])
  for (const source of ['root = "x"', 'n = Node("x")', 'root = Card(null, [])', 'root = Node("x")']) {
    const result = run(source)
    expect(result.tree).toBeNull()
    expect(result.problems.some(p => p.code === 'no-root' && p.severity === 'error')).toBe(true)
  }
  expect(codes(run('hello'))).toEqual(['parse-failed:error'])
})

test('a repeated name keeps the later statement', () => {
  const result = run('root = Card("T", [t])\nt = Text("a")\nt = Text("b")')
  expect(child(result.tree, 'children', 0, 'text')).toBe('b')
  expect(codes(result)).toEqual(['duplicate-name:warning'])
})

test('past the node limit the first nodes stay', () => {
  const names = Array.from({ length: 151 }, (_, i) => `"n${i}"`).join(', ')
  const result = run(`root = Flow([${names}], [["n0", "n150"], ["n0", "n1"]])`)
  expect((child(result.tree, 'nodes') as TreeNode[]).length).toBe(150)
  expect(summary(child(result.tree, 'edges'))).toEqual([{ type: 'Edge', props: { from: 'n0', to: 'n1', style: 'solid' } }])
  expect(codes(result)).toEqual(['over-budget:warning', 'limit-exceeded:warning'])
  // The budget counts what is drawn: the nodes and edges left after the limit [SP_VIS_02_05].
  expect(result.problems[0]!.message).toBe('9 nodes and 12 edges read well; this Flow has 150 nodes and 1 edge')
})

/** Deepest nesting of lists and component nodes in a value (a node or a list is one level, as in §02_04). */
function depthOf(value: Value): number {
  if (value === null || typeof value !== 'object') return 1
  const inner = Array.isArray(value) ? value : Object.values(value.args)
  return 1 + inner.reduce<number>((deepest, v) => Math.max(deepest, depthOf(v)), 0)
}

test('statements referenced twice down a chain keep the first MAX_EXPANDED_VALUES values, with one warning, in bounded time [SP_VIS_05_04]', () => {
  const lines = ['root = Card("x", [s0])']
  for (let i = 0; i < 20; i++) lines.push(`s${i} = Column([s${i + 1}, s${i + 1}])`)
  lines.push('s20 = Text("leaf")')
  const started = Date.now()
  const result = run(lines.join('\n'))
  expect(Date.now() - started).toBeLessThan(2_000)
  expect(result.problems.map(p => `${p.source}:${p.code}`)).toEqual(['validator:limit-exceeded'])
  expect(result.problems[0]!.message).toContain(String(MAX_EXPANDED_VALUES))
  const first = child(result.tree, ...Array.from({ length: 20 }, () => ['children', 0]).flat(), 'children', 0, 'text')
  expect(first).toBe('leaf')
})

test('past MAX_EXPANDED_VALUES the first values in description order stay [SP_VIS_02_05]', () => {
  const row = Array.from({ length: 1000 }, () => 'c').join(',')
  const rows = Array.from({ length: 1000 }, () => 'r').join(',')
  const result = run(`root = Table(["a"], [${rows}])\nr = [${row}]\nc = "x"`)
  // Table, its columns list, "a" and the rows list are 4 reads; a row is its reference, its list and
  // 1000 cells, each a reference and its string.
  const perRow = 2 + 2 * 1000
  const rest = MAX_EXPANDED_VALUES - 4
  const kept = child(result.tree, 'rows') as Value[][]
  expect(kept.length).toBe(Math.floor(rest / perRow) + 1)
  expect(kept[kept.length - 1]!.length).toBe(((rest % perRow) - 2) / 2)
  expect(result.problems.map(p => `${p.code}:${p.path}`)).toEqual([`limit-exceeded:/rows/${kept.length - 1}/${kept[kept.length - 1]!.length}`])
})

test('reads that place nothing count too, and a copied component costs its reads: unresolved references, depth cuts, a repeated unknown component and a copied Sequence take bounded time [SP_VIS_02_05]', () => {
  const doubling = (leaf: string, head: string[] = ['root = Column([s0])']): string => {
    const lines = [...head]
    for (let i = 0; i < 15; i++) lines.push(`s${i} = Column([s${i + 1}, s${i + 1}])`)
    lines.push(`s15 = ${leaf}`)
    return lines.join('\n')
  }
  const items = (n: number, item: string): string => Array.from({ length: n }, () => item).join(',')
  // Fifteen single Columns put the doubling chain's leaf list at MAX_NESTING: its items are cut by depth.
  const deep = ['root = Column([p0])', ...Array.from({ length: 15 }, (_, j) => `p${j} = Column([${j === 14 ? 's0' : `p${j + 1}`}])`)]
  const cases: [string, string[]][] = [
    [doubling(`Column([${items(4_000, 'z')}])`), ['limit-exceeded:warning', 'unresolved-reference:warning']],
    [doubling(`Column([${items(5_000, '1')}])`, deep), ['limit-exceeded:warning', 'limit-exceeded:warning']],
    [doubling(`X${'a'.repeat(400)}()`), ['unknown-component:error', 'limit-exceeded:warning']],
    // 10 000 distinct participants: a membership scan per item made each copy quadratic (2.7 s in all).
    // Its copies, cut by MAX_EXPANDED_VALUES at different lengths, give one over-budget: one per call.
    [doubling(`Sequence([${Array.from({ length: 10_000 }, (_, i) => `"${i.toString(36)}"`).join(',')}], [])`), ['over-budget:warning', 'limit-exceeded:warning']],
  ]
  for (const [source, expected] of cases) {
    expect(source.length).toBeLessThanOrEqual(MAX_SOURCE_CHARS)
    const started = Date.now()
    const result = run(source)
    expect(Date.now() - started).toBeLessThan(1_000)
    expect(codes(result)).toEqual(expected)
  }
})

test('a description of MAX_SOURCE_CHARS that uses each statement once stays under MAX_EXPANDED_VALUES [SP_VIS_01_11]', () => {
  // About two values per three characters: denser than any description the agent writes.
  const head = 'root = Table(["a"], [['
  const cells = '1""'.repeat(Math.floor((MAX_SOURCE_CHARS - head.length - 2) / 3))
  const source = `${head}${cells}]]`
  expect(source.length).toBeLessThanOrEqual(MAX_SOURCE_CHARS)
  expect(codes(run(source))).not.toContain('limit-exceeded:warning')
})

test('nesting deeper than MAX_NESTING is cut by the parse, once per statement, with no stack overflow [SP_VIS_02_04][SP_VIS_05_04]', () => {
  const nested = (n: number): string => `x = ${'['.repeat(n)}1${']'.repeat(n)}`
  let value = parse(nested(MAX_NESTING - 1)).statements[0]!.value
  for (let i = 1; i < MAX_NESTING; i++) value = (value as Extract<Expr, { kind: 'list' }>).items[0]!
  expect(value).toEqual({ kind: 'num', value: 1 })
  const deeper = parse(nested(MAX_NESTING))
  expect(deeper.problems.map(p => `${p.code}:${p.severity}`)).toEqual(['limit-exceeded:warning'])
  const huge = run(`root = Card("x", [${'Column(['.repeat(5_000)}${'])'.repeat(5_000)}])`)
  expect(huge.problems.map(p => `${p.source}:${p.code}`)).toEqual(['parser:limit-exceeded'])
  expect(depthOf(huge.tree)).toBeLessThanOrEqual(MAX_NESTING)
})

test('references nesting past MAX_NESTING are cut by the validation; a cut required argument removes its component without an error of its own [SP_VIS_02_05]', () => {
  const lines = ['root = Tree(i0)']
  for (let i = 0; i < 40; i++) lines.push(`i${i} = Item("${i}", [i${i + 1}])`)
  lines.push('i40 = Item("40")')
  const result = run(lines.join('\n'))
  expect(result.problems.map(p => `${p.source}:${p.code}:${p.severity}`)).toEqual(['validator:limit-exceeded:warning'])
  expect(depthOf(result.tree)).toBeLessThanOrEqual(MAX_NESTING)
  // Item k sits at depth 2 + 2k; the label of the Item at MAX_NESTING is one level deeper, so that Item goes.
  const last = (MAX_NESTING - 2) / 2 - 1
  const deepest = child(result.tree, 'root', ...Array.from({ length: last }, () => ['children', 0]).flat())
  expect(child(deepest as TreeNode, 'label')).toBe(String(last))
  expect(child(deepest as TreeNode, 'children')).toEqual([])
})

test('a stray closing brace inside a call or a list ends its element; the parse finishes [OpenUI 1.0 §8.1]', () => {
  for (const source of ['x = [a }]', 'x = Card(})', 'b = Text("x" })', 'x = [}}, 1]']) {
    expect(parse(source).problems.map(p => p.code)).toEqual(['unsupported-syntax'])
  }
  const result = run('root = Card("T", [Text("a") }, Text("b")])')
  expect(child(result.tree, 'children', 1, 'text')).toBe('b')
})

test('sibling calls that fail alike report one problem each; a statement referenced twice reports once', () => {
  const siblings = run('root = Card("t", [Metric("a"), Metric("b"), Text("ok")])')
  expect(codes(siblings)).toEqual(['missing-required:error', 'missing-required:error'])
  const shared = run('root = Card("t", [m, m, Text("ok")])\nm = Metric("a")')
  expect(codes(shared)).toEqual(['missing-required:error'])
  const parser = run('root = Card("T", [Text(a.b), Text(c.d)])')
  expect(parser.problems.map(p => p.code)).toEqual(['unsupported-syntax', 'unsupported-syntax', 'null-required', 'null-required'])
  const unknown = run('root = Card("t", [u, u])\nu = Txt("a")')
  expect(codes(unknown)).toEqual(['unknown-component:error'])
})

/** Pieces of random descriptions: brackets, operators, names, literals, comments, fences. */
const PIECES = ['(', ')', '[', ']', '{', '}', ',', '=', ':', '.', '+', '$', '@', '?', 'a', 'b', 'root', '"s"', '"', '1', '-2',
  'Card', 'Text', 'Flow', 'Node', 'Each', 'null', 'true', '\n', ' ', '#', '//', '```', '\\', '\r', '\u2028', ' '.repeat(300)]

/** mulberry32: the same sequence on every run. */
function random(seed: number): (n: number) => number {
  let state = seed
  return n => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n)
  }
}

test('random descriptions parse and validate to an end [SP_VIS_02_04] [OpenUI 1.0 §8.1]', () => {
  // 2000 inputs already reach the stray `}` that looped without end before the review of phase 2.
  const rnd = random(12345)
  let done = 0
  for (let k = 0; k < 5000; k++) {
    let source = rnd(3) === 0 ? 'root = ' : ''
    for (let j = 1 + rnd(16); j > 0; j--) source += PIECES[rnd(PIECES.length)]
    validate(parse(source), VOCAB_V1)
    done++
  }
  expect(done).toBe(5000)
})

test('fences follow OpenUI 1.0 §1.2: opener code, inline code, openui-js, the program outside the blocks', () => {
  expect(prepare('```openui root = Card("T", [])\n```')).toBe('root = Card("T", [])')
  expect(prepare('```x``` is inline code\nroot = Text("a")')).toBe('root = Text("a")')
  expect(prepare('```openui-js\nroot = Text("js")\n```\n```openui\nroot = Text("ui")\n```')).toBe('root = Text("ui")')
  expect(prepare('root = Text("a")\n```')).toBe('root = Text("a")')
  expect(prepare('```js\nconst x = 1\n```\nroot = Text("a")')).toBe('root = Text("a")')
  expect(prepare('root = Text("a\n```\nb")')).toBe('root = Text("a\n```\nb")')
})

/** The reference's fence-line regex, for parity on short lines only: it backtracks for ages on long ones. */
const REFERENCE_FENCE = /^[ \t]*```[ \t]*([\w.+-]*)[ \t]*(.*?)[ \t]*\r?$/

test('a fence line is decided in one pass, as the reference regex decides it [SP_VIS_02_03]', () => {
  for (const sep of ['\r', '\u2028', '\u2029']) {
    const source = '```' + ' '.repeat(20000) + sep + 'x'
    const start = Date.now()
    expect(fenceLine(source)).toBeNull()
    expect(prepare(source)).toBe(source)
    validate(parse(source), VOCAB_V1)
    expect(Date.now() - start).toBeLessThan(2000)
  }
  const pieces = [' ', '\t', '`', '```', 'openui', 'a.b', '-', '=', 'x y', '\r', '\u2028', '\n', '"']
  const rnd = random(777)
  for (let k = 0; k < 3000; k++) {
    let line = rnd(2) === 0 ? '```' : ''
    for (let j = rnd(8); j > 0; j--) line += pieces[rnd(pieces.length)]
    const match = REFERENCE_FENCE.exec(line)
    expect(fenceLine(line)).toEqual(match ? { tag: match[1] ?? '', rest: match[2] ?? '' } : null)
  }
})

/** Probe descriptions past the complexity budget (C_VIS_DEC_12): `arch` has 11 nodes in groups and 14 edges. */
const PROBE_OVER_BUDGET: ReadonlySet<string> = new Set(['arch'])

for (const [name, source] of Object.entries(PROBE)) {
  test(`probe description ${name} validates with no problems${PROBE_OVER_BUDGET.has(name) ? ' but its over-budget' : ''}`, () => {
    const result = run(source)
    expect(result.tree).not.toBeNull()
    expect(result.problems.map(p => p.code)).toEqual(PROBE_OVER_BUDGET.has(name) ? ['over-budget'] : [])
  })
}

/** Node ids `n0…n<k-1>` as a notation list. */
function nodeList(k: number, prefix = 'n'): string {
  return JSON.stringify(Array.from({ length: k }, (_, i) => `${prefix}${i}`))
}

/** `count` edge shorthands among the nodes `n0…n<k-1>`, none a loop: a ring, then each node to the one after next. */
function edgeList(count: number, k: number): string {
  return JSON.stringify(Array.from({ length: count }, (_, i) => [`n${i % k}`, `n${(i + 1 + Math.floor(i / k)) % k}`]))
}

/** Vocabulary v1 with no budget: what the picture would be without it. */
const NO_BUDGET = makeVocabulary('1', V1_ROWS.map(([name, cls, signature, description]): VocabRow => [name, cls, signature, description]))

const SPLIT_HINT = 'split it into an overview and a detail: two show calls, or a Card with two diagrams'

test('a diagram at its budget has no over-budget; past it, one per component with the exact message and the split hint, the picture unchanged [SP_VIS_05_01] [C_VIS_DEC_12]', () => {
  for (const source of [
    `root = Flow(${nodeList(9)}, ${edgeList(12, 9)})`,
    // A group with no member is not drawn, so it does not lower the budget to maxGrouped.
    `root = Flow(${nodeList(9)}, ${edgeList(12, 9)}, null, [Group("G", [])])`,
    'root = Sequence(["a", "b", "c", "d", "e"], [["a", "e", "hi"]])',
    `root = Card("T", [f, g])\nf = Flow(${nodeList(8)}, ${edgeList(12, 8)})\ng = Flow(${nodeList(8, 'm')}, [])`,
  ]) expect(run(source).problems).toEqual([])
  const cases: [string, string, string[]][] = [
    [`root = Flow(${nodeList(10)}, ${edgeList(1, 10)})`, '9 nodes and 12 edges read well; this Flow has 10 nodes and 1 edge', ['over-budget']],
    [`root = Flow(${nodeList(9)}, ${edgeList(12, 9)}, null, [Group("G", ["n0"])])`,
      '8 nodes with groups and 12 edges read well; this Flow has 9 nodes and 12 edges', ['over-budget']],
    [`root = Flow(${nodeList(9)}, ${edgeList(12, 9).slice(0, -1)}, ["n0", "x"]])`,
      '9 nodes and 12 edges read well; this Flow has 10 nodes and 13 edges', ['over-budget', 'implicit-node']],
    ['root = Sequence(["a", "b", "c", "d", "e", "f"], [["a", "f", "hi"]])', '5 participants read well; this Sequence has 6 participants', ['over-budget']],
  ]
  for (const [source, message, problemCodes] of cases) {
    const result = run(source)
    expect(result.problems.map(p => p.code)).toEqual(problemCodes)
    expect(result.problems[0]).toEqual({ source: 'validator', code: 'over-budget', severity: 'warning', statement: 'root',
      component: source.includes('Sequence') ? 'Sequence' : 'Flow', path: null, message, hint: SPLIT_HINT })
    expect(draw(result.tree!).svg).toBe(draw(validate(parse(source), NO_BUDGET).tree!).svg)
  }
})

test('over-budget comes before the other warnings, so the result never hides it; a streaming result has none [SP_VIS_05_01]', () => {
  const source = `root = Flow([], ${JSON.stringify(Array.from({ length: 24 }, (_, i) => [`n${i}`, `n${i + 1}`]))})`
  const result = run(source)
  expect(result.problems.map(p => p.code)).toEqual(['over-budget', ...Array<string>(25).fill('implicit-node')])
  expect(result.problems[0]!.message).toBe('9 nodes and 12 edges read well; this Flow has 25 nodes and 24 edges')
  const lines = sections(result.problems)
  expect(lines[0]).toBe('warnings (26):')
  expect(lines[1]).toStartWith('- over-budget')
  expect(lines[lines.length - 1]).toBe(`- … and ${26 - MAX_REPORTED} more`)
  expect(validate(parse(source), VOCAB_V1, { streaming: true }).problems.map(p => p.code)).not.toContain('over-budget')
})

test('TOOL_TEXT is the same bytes for the same vocabulary and follows §02_06', () => {
  const text = toolText(VOCAB_V1)
  expect(toolText(makeVocabulary('1', V1_ROWS))).toBe(text)
  expect(text).toStartWith("Show a picture in the chat under this call (`target: chat`, the default) or on the mod's pane (`target: pane`: the pane opens and the chat keeps one line), and in the session gallery: diagrams, sequences, trees, charts, tables, metrics, progress, forms. Draw whenever the answer has a visual form")
  expect(text.startsWith(`${TOOL_TEXT_HEAD}\n- Card(title, children, note?) — framed block with a title; usual root\n`)).toBe(true)
  expect(text).toEndWith(`\n${TOOL_TEXT_BUDGET}\n${TOOL_TEXT_VIEWS}\n${TOOL_TEXT_TAIL}`)
  const lines = text.split('\n')
  expect(lines).toHaveLength(4 + V1_ROWS.length + 3)
  expect(lines).toContain('- Text(text, tone?: normal|muted|strong|warn) — a paragraph')
  expect(lines.filter(line => line.includes('; readable up to '))).toEqual([
    '- Flow(nodes, edges, direction?: right|down, groups?) — graph: steps, architecture, dependencies; the mod lays it out; readable up to 9 nodes (8 with groups) and 12 edges',
    '- Sequence(participants, messages) — message exchange over time; readable up to 5 participants',
    '- Gantt(rows, unit?, views?: bar|table) — work over time: rows [name, start, end] as numbers in unit or "YYYY-MM-DD HH:MM", "HH:MM"; readable up to 12 rows',
  ])
  // [SP_VIS_02_06] C_VIS_DEC_16: a chart's `views` shows its kinds; the line about `views` follows the budget line.
  expect(lines).toContain('- BarChart(labels, series, unit?, views?: line|pie|table) — bars per label')
  expect(lines).toContain('- PieChart(labels, values, views?: bar|line|table) — shares of a whole')
  expect(TOOL_TEXT_VIEWS).toBe('`views` names other kinds the same data reads well in; the person can switch to them, you are not told.')
  expect(toolText(NO_BUDGET)).toBe(text.replace(/; readable up to [^\n]*/g, '').replace(`\n${TOOL_TEXT_BUDGET}`, ''))
  expect(EXPORT_TEXT).toStartWith('Write a picture to an SVG file in the project, for documents.')
  // C_VIS_DEC_05, C_VIS_DEC_14: the first line says when to draw and that the picture is the answer; SP_VIS_DEC_14: the second names the skill; the model reads TOOL_TEXT_MAX
  expect(lines[0]).toBe("Show a picture in the chat under this call (`target: chat`, the default) or on the mod's pane (`target: pane`: the pane opens and the chat keeps one line), and in the session gallery: diagrams, sequences, trees, charts, tables, metrics, progress, forms. Draw whenever the answer has a visual form (a state, a structure, a process, numbers, a table), not only when asked: a table goes in `Table`, not in Markdown; text alone is for what has none (a single fact, yes or no, a question). Pick the place the task needs. The picture never enters your context: you see your description and this result only. The picture is the answer: do not retell or introduce it in text; write beside it only what it does not carry (a question, a decision for the person, what you did).")
  expect(lines[1]).toBe("Before your first picture in a conversation, open the skill `visual:picture-design`: which component fits the content and the place, and how to make the picture readable.")
  expect(text.length).toBeLessThanOrEqual(TOOL_TEXT_MAX)
})

/** [SP_VIS_03_04] Argument names and order of v1: an argument is only added at the end, never moved, removed or renamed. */
const V1_ARGS: Record<string, string> = {
  Card: 'title, children, note?',
  Row: 'children',
  Column: 'children',
  Text: 'text, tone?',
  Table: 'columns, rows',
  Metric: 'label, value, delta?, unit?',
  Progress: 'label, value, max?',
  Code: 'source, language?',
  Flow: 'nodes, edges, direction?, groups?',
  Node: 'id, label?, shape?, tone?',
  Edge: 'from, to, label?, style?',
  Group: 'label, members',
  Sequence: 'participants, messages',
  Msg: 'from, to, text, kind?',
  Tree: 'root',
  Item: 'label, children?, tone?',
  BarChart: 'labels, series, unit?, views?',
  LineChart: 'labels, series, unit?, views?',
  PieChart: 'labels, values, views?',
  Gantt: 'rows, unit?, views?',
  Series: 'name, values',
  Svg: 'source, alt',
  Diagram: 'format, source',
  Form: 'title, fields, submit?',
  Field: 'name, label, placeholder?',
  Select: 'name, label, options, value?',
  Choices: 'name, options',
}

test('the v1 signatures keep their argument names and order [SP_VIS_03_04]', () => {
  const actual: Record<string, string> = {}
  for (const spec of VOCAB_V1.components) actual[spec.name] = spec.args.map(a => (a.required ? a.name : `${a.name}?`)).join(', ')
  expect(actual).toEqual(V1_ARGS)
  expect(VOCAB_V1.components.map(c => c.name)).toEqual(Object.keys(V1_ARGS))
})

test('Gantt: values of time of three kinds, a row that gives no bar keeps its place with bad-interval, null rows, the budget of rows [SP_VIS_02_05] [SP_VIS_05_01]', () => {
  // [SP_VIS_02_05] C_VIS_DEC_15, SP_VIS_DEC_15: numbers, `HH:MM[:SS]`, `YYYY-MM-DD[ HH:MM[:SS]]` with a zone dropped.
  expect([timeValue(82), timeValue('23:59:59'), timeValue('24:00'), timeValue('2024-02-29'), timeValue('2023-02-29'), timeValue('12')])
    .toEqual([{ kind: 'number', at: 82 }, { kind: 'clock', at: 86399 }, null, { kind: 'datetime', at: 1709164800 }, null, null])
  expect(timeValue('2026-12-01T14:06:00+02:00')).toEqual(timeValue('2026-12-01 14:06'))
  expect(timeValue('2026-11-30 14:06:12 +0200')).toEqual({ kind: 'datetime', at: Date.UTC(2026, 10, 30, 14, 6, 12) / 1000 })
  expect(codes(run('root = Gantt([["a", 0, 82], ["b", 100, 161]], "min")'))).toEqual([])
  expect(codes(run('root = Gantt([["a", "14:06", "15:28"], ["b", "15:45", "15:45"]])'))).toEqual([])
  expect(codes(run('root = Gantt([["a", "2026-12-01 14:06", "2026-12-01T15:28:00Z"], ["b", "2026-12-01", "2026-12-02"]])'))).toEqual([])
  const bad = run('root = Gantt([["first", 0, 10], ["mixed", 0, "14:06"], ["back", 20, 10], ["short", 5], null, ["word", "soon", 3], ["clock", "10:00", "11:00"], ["feb", "2026-02-30", 3]])')
  expect(bad.problems.map(p => `${p.code}:${p.severity}${p.path}`)).toEqual([
    'bad-interval:error/rows/1', 'bad-interval:error/rows/2', 'bad-interval:error/rows/3', 'bad-interval:error/rows/5', 'bad-interval:error/rows/6', 'bad-interval:error/rows/7',
  ])
  expect(bad.problems.map(p => p.message)).toEqual([
    'row 1 of Gantt has no bar: its start and end are of different kinds',
    'row 2 of Gantt has no bar: it ends before it starts',
    'row 3 of Gantt has no bar: it needs [name, start, end]',
    'row 5 of Gantt has no bar: "soon" is not a number, "YYYY-MM-DD HH:MM" or "HH:MM"',
    'row 6 of Gantt has no bar: its times are not of the kind of the first row with a bar',
    'row 7 of Gantt has no bar: "2026-02-30" is not a number, "YYYY-MM-DD HH:MM" or "HH:MM"',
  ])
  // Every row keeps its place: the names stay, the null row is an empty line.
  expect((child(bad.tree, 'rows') as Value[]).length).toBe(8)
  expect(ganttData(child(bad.tree, 'rows') as Value[]).rows.map(row => (row === null ? null : `${row.name}:${row.bar ? 'bar' : '-'}`)))
    .toEqual(['first:bar', 'mixed:-', 'back:-', 'short:-', null, 'word:-', 'clock:-', 'feb:-'])
  const rows = (n: number): string => `root = Gantt(${JSON.stringify(Array.from({ length: n }, (_, i) => [`r${i}`, i, i + 1]))})`
  expect(codes(run(rows(12)))).toEqual([])
  const over = run(rows(13))
  expect(codes(over)).toEqual(['over-budget:warning'])
  expect(over.problems[0]!.message).toBe('12 rows read well; this Gantt has 13 rows')
  expect(codes(run('root = Gantt([])'))).toEqual(['empty:warning'])
})

test('views: a kind outside the chart list is type-mismatch and dropped, a repeat stays without an error [SP_VIS_02_05] [SP_VIS_05_01]', () => {
  const result = run('root = LineChart(["a"], [Series("x", [1])], null, ["bar", "line", "bar"])')
  expect(result.problems.map(p => `${p.code}:${p.severity}${p.path}`)).toEqual(['type-mismatch:error/views/1'])
  expect(child(result.tree, 'views')).toEqual(['bar', 'bar'])
})
