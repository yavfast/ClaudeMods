// [PL_VIS_P5] Layout of the diagrams (§02_08): the invariants of §05_02 on every diagram description of the
// probe, on our own examples (cycles, groups, long edges, labels, loops) and on random flows; a cycle's
// back edge on a detour (§05_04); the node rectangles of the drawing (§01_08).

import { expect, test } from 'claude-code/testing'
import { MAX_LAYOUT_ITEMS } from '../hooks/constants'
import { draw } from '../hooks/draw/draw'
import { layoutFlow, type Direction, type FlowLayout } from '../hooks/draw/flow'
import { flowReadability } from '../hooks/draw/readability'
import { layoutSequence } from '../hooks/draw/sequence'
import { THEME } from '../hooks/draw/theme'
import { nodeLook } from '../hooks/draw/shapes'
import { textWidth } from '../hooks/draw/text'
import { layoutTree } from '../hooks/draw/tree'
import { parse } from '../hooks/notation/parse'
import { validate, type TreeNode, type Value } from '../hooks/notation/validate'
import { VOCAB_V1 } from '../hooks/notation/vocab'
import { PROBE, PROBE_RUNS } from './fixtures/probe'
import { flowViolations, sequenceViolations, treeViolations } from './geometry'

function treeOf(source: string): TreeNode {
  const { tree, problems } = validate(parse(source), VOCAB_V1)
  if (!tree) throw new Error(`no tree: ${JSON.stringify(problems)}`)
  return tree
}

/** Every node of a component in the tree, depth first. */
function find(value: Value | undefined, component: string, out: TreeNode[] = []): TreeNode[] {
  if (Array.isArray(value)) for (const item of value) find(item, component, out)
  else if (value && typeof value === 'object') {
    if (value.component === component) out.push(value)
    for (const arg of Object.values(value.args)) find(arg, component, out)
  }
  return out
}

/** A flow laid out with no budget: always a layout. */
function laid(flow: TreeNode, width: number): FlowLayout {
  const layout = layoutFlow(flow, width, THEME)
  if (!layout) throw new Error('no layout')
  return layout
}

function turned(flow: TreeNode, direction: Direction): TreeNode {
  return { ...flow, args: { ...flow.args, direction } }
}

/**
 * A flow checked in the direction it asks at the card's width, and in each direction at any width: the
 * invariants of §05_02; and the readability (§05_05) of the two at any width.
 */
function flowProblems(name: string, flow: TreeNode): { violations: string[]; readability: string[] } {
  const violations: string[] = []
  const readability: string[] = []
  const layouts = [laid(flow, 688), laid(turned(flow, 'right'), 1e6), laid(turned(flow, 'down'), 1e6)]
  layouts.forEach((layout, k) => {
    violations.push(...flowViolations(layout).map(v => `${name} (${layout.direction}): ${v}`))
    if (k > 0) readability.push(...flowReadability(layout).map(v => `${layout.direction} ${v}`))
  })
  return { violations, readability }
}

/** [SP_VIS_05_02] The shares measured at the end of phase 22 (backlog PL_VIS «Залишок читабельності потоку»). */
const READABLE = {
  examples: 21,
  random: { 'right under': 18, 'down under': 21, 'right bend': 9, 'down bend': 15, 'right shared': 1, 'down shared': 2, 'right group': 0, 'down group': 1 },
}

/** The kind of a readability problem of `flowReadability`, after its direction. */
function kindOf(problem: string): string {
  const [direction] = problem.split(' ')
  const kind = problem.includes('group label') ? 'group' : problem.includes('under the label') ? 'under' : problem.includes('own bend') ? 'bend' : 'shared'
  return `${direction} ${kind}`
}

const OWN_FLOWS: Readonly<Record<string, string>> = {
  cycles: 'root = Flow(["a", "b", "c", "d"], [["a", "b", "go"], ["b", "c"], ["c", "a", "back to a"], ["c", "d"], ["d", "b", "again"], ["d", "a"]])',
  long: 'root = Flow(["a", "b", "c", "d", "e"], [["a", "b"], ["b", "c"], ["c", "d"], ["d", "e"], ["a", "e", "a long way round"], ["a", "d", "skip"], ["b", "e"]])',
  loops: 'root = Flow([Node("a", "A node with a long label that wraps onto more lines than three, so it is cut", "diamond"), Node("b", "B", "cylinder"), Node("c", "C", "cloud")], [["a", "a", "self"], ["a", "b"], ["b", "b"], ["b", "c", "on"], ["c", "c", "loop label"]])',
  groups: 'root = Flow(["a", "b", "c", "d", "e", "f"], [["a", "b"], ["a", "c"], ["a", "d"], ["b", "e"], ["c", "e"], ["d", "f"], ["e", "f"]], "down", [Group("G1", ["b", "d"]), Group("G2", ["e", "a"])])',
  fan: `root = Flow(["hub"], [${Array.from({ length: 12 }, (_, i) => `["hub", "n${i}", "edge ${i}"]`).join(', ')}, ["n3", "hub", "back"], ["n7", "n2"]])`,
  wide: `root = Flow([], [${Array.from({ length: 14 }, (_, i) => `["s${i}", "s${i + 1}", "step ${i}"]`).join(', ')}])`,
  // Phase 11 review: a group over two layers with a label wider than its first column; a back edge into a layer with a labelled loop.
  reach: 'root = Flow(["s0", "g0", "s1", "g1"], [["s0", "s1"], ["g0", "g1"], ["s0", "g1", "label"]], "right", [Group("A very long label of the group, longer than a column", ["g0", "g1"])])',
  legs: 'root = Flow(["a", "b"], [["a", "a", "self"], ["a", "b"], ["b", "a"]], "down")',
}

test('the flow and architecture descriptions of the probe and our own examples keep the invariants in each direction; readability within the measured share; labels without a search keep the invariants [SP_VIS_05_01] [SP_VIS_05_02] [SP_VIS_05_05]', () => {
  const sources = { ...Object.fromEntries(Object.entries(PROBE_RUNS).filter(([k]) => !k.startsWith('seq'))), ...OWN_FLOWS }
  expect(Object.keys(sources).filter(k => k.startsWith('flow.') || k.startsWith('arch.')).length).toBe(8)
  const problems: string[] = []
  const readability: string[] = []
  for (const [name, source] of Object.entries(sources)) {
    const flows = find(treeOf(source), 'Flow')
    expect(flows.length).toBe(1)
    const found = flowProblems(name, flows[0]!)
    problems.push(...found.violations)
    readability.push(...found.readability)
    // [SP_VIS_02_08] step 9: with the search's budget spent every label goes home, still over no node or label.
    for (const d of ['right', 'down'] as const) {
      const home = layoutFlow(turned(flows[0]!, d), 1e6, THEME, { items: Infinity, tests: 0, need: 0 })!
      problems.push(...flowViolations(home).map(v => `${name} (${d}, no search): ${v}`))
    }
  }
  expect(problems).toEqual([])
  expect(readability.length).toBeLessThanOrEqual(READABLE.examples)
})

/** A small deterministic generator (LCG), so a failure repeats. */
function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

/** The random flows of the tests: n nodes of every shape, edges with labels, cycles, loops, groups; a seed per corpus. */
function randomFlows(seed: number, runs: number): string[] {
  const next = rng(seed)
  const pick = (n: number): number => Math.floor(next() * n)
  const words = ['go', 'a much longer edge label', 'x', 'retry', 'on failure, back']
  const out: string[] = []
  for (let run = 0; run < runs; run++) {
    const n = 2 + pick(11)
    const ids = Array.from({ length: n }, (_, i) => `n${i}`)
    const nodes = ids.map(id => `Node("${id}", "${id}${next() < 0.2 ? ' with a label of several words' : ''}", "${['box', 'round', 'diamond', 'cylinder', 'cloud'][pick(5)]}")`)
    const edges = Array.from({ length: pick(2 * n + 2) }, () => {
      const label = next() < 0.4 ? `, "${words[pick(words.length)]}"` : ''
      return `["${ids[pick(n)]}", "${ids[pick(n)]}"${label}]`
    })
    const groups = next() < 0.5 ? `, [Group("G", ["${ids[pick(n)]}", "${ids[pick(n)]}"]), Group("${next() < 0.5 ? 'H' : 'A much longer label of the group H'}", ["${ids[pick(n)]}"])]` : ''
    out.push(`root = Flow([${nodes.join(', ')}], [${edges.join(', ')}], "${next() < 0.5 ? 'right' : 'down'}"${groups})`)
  }
  return out
}

test('random flows keep the invariants: cycles, loops, long edges, groups, labels, both directions; readability within the shares measured in phase 22 [SP_VIS_05_02] [SP_VIS_05_05]', { timeoutMs: 20000 }, () => {
  const problems: string[] = []
  // Layouts (of 300) with each kind of readability problem; before phase 11 most of them had them.
  const kinds: Record<string, number> = {}
  randomFlows(5, 150).forEach((source, run) => {
    const flow = find(treeOf(source), 'Flow')[0]!
    const found = flowProblems(`run ${run}: ${source}`, flow)
    problems.push(...found.violations)
    // [SP_VIS_02_08] step 9: labels at home when the search's budget is spent keep the invariants too.
    for (const d of ['right', 'down'] as const) {
      const home = layoutFlow(turned(flow, d), 1e6, THEME, { items: Infinity, tests: 0, need: 0 })!
      problems.push(...flowViolations(home).map(v => `run ${run} (${d}, no search): ${v}`))
    }
    const right = new Set(found.readability.filter(p => p.startsWith('right ')).map(kindOf))
    const down = new Set(found.readability.filter(p => p.startsWith('down ')).map(kindOf))
    for (const k of [...right, ...down]) kinds[k] = (kinds[k] ?? 0) + 1
  })
  expect(problems).toEqual([])
  expect(Object.entries(READABLE.random).filter(([kind, max]) => (kinds[kind] ?? 0) > max).map(([kind]) => `${kind}: ${kinds[kind]}`)).toEqual([])
})

/** Each flow in both directions: its violations (§05_02: one frame per group, no stranger in it, no two frames over each other). */
function bandProblems(name: string, source: string, frames: number): string[] {
  const flow = find(treeOf(source), 'Flow')[0]!
  return (['right', 'down'] as const).flatMap(d => {
    const layout = laid(turned(flow, d), 1e6)
    return [...flowViolations(layout), ...(layout.frames.length === frames ? [] : [`${layout.frames.length} frames`])].map(v => `${name} (${d}): ${v}`)
  })
}

test('a group is one band: one frame with no node from outside it, over no other frame, whatever layers its members stand in [SP_VIS_02_08] [SP_VIS_DEC_23] [SP_VIS_05_02]', () => {
  const chain = '[["a", "b"], ["b", "c"], ["c", "d"]]'
  expect([
    ...bandProblems('scattered', `root = Flow(["a", "b", "c", "d"], ${chain}, "right", [Group("G", ["a", "d"])])`, 1),
    ...bandProblems('by turns', `root = Flow(["a", "b", "c", "d"], ${chain}, "right", [Group("G", ["a", "c"]), Group("H", ["b", "d"])])`, 2),
    ...bandProblems('out and back', 'root = Flow(["a", "x", "b"], [["a", "x"], ["x", "b"], ["b", "a", "again"]], "right", [Group("G", ["a", "b"])])', 1),
    ...bandProblems('no member', `root = Flow(["a", "b", "c", "d"], ${chain}, "right", [Group("none", []), Group("G", ["b"])])`, 1),
  ]).toEqual([])
  // The layers are the chain's: a band turns no edge back.
  const layout = laid(find(treeOf(`root = Flow(["a", "b", "c", "d"], ${chain}, "right", [Group("G", ["a", "d"])])`), 'Flow')[0]!, 1e6)
  expect(layout.nodes.map(n => n.layer)).toEqual([0, 1, 2, 3])
  expect(layout.edges.map(e => e.kind)).toEqual(['forward', 'forward', 'forward'])
})

/** Pairs of edges between two layers that cross, by the places of their nodes (`down`: x). */
function crossings(layout: FlowLayout): number {
  const at = new Map(layout.nodes.map(n => [n.id, n]))
  const ends = layout.edges.map(e => [at.get(e.from)!, at.get(e.to)!] as const)
  return ends.flatMap(([a, b], i) => ends.slice(i + 1).filter(([c, d]) => a.layer === c.layer && (a.rect.x - c.rect.x) * (b.rect.x - d.rect.x) < 0)).length
}

test('bands stand by the places of their members, not by the description, and the order with the fewest crossings stays, not the last [SP_VIS_02_08] [SP_VIS_DEC_23]', () => {
  const one = (source: string): FlowLayout => laid(find(treeOf(source), 'Flow')[0]!, 1e6)
  const ranked = one('root = Flow(["a", "b", "c", "d"], [["a", "c"], ["b", "d"]], "down", [Group("second", ["b", "d"]), Group("first", ["a", "c"])])')
  expect([...ranked.frames].sort((a, b) => a.rect.x - b.rect.x).map(f => f.label)).toEqual(['first', 'second'])
  // The order after the last sweep of this flow has two crossings.
  expect(crossings(one('root = Flow(["a", "b", "c", "d", "e", "f", "g"], [["a", "g"], ["c", "g"], ["d", "e"], ["d", "f"], ["c", "e"], ["d", "g"]], "down", [Group("G", ["b", "c"])])'))).toBe(1)
})

test('a port moved off a line of another edge stays apart from its neighbours on a node with many entries [SP_VIS_02_08]', () => {
  const layout = laid(find(treeOf('root = Flow([], [["n5", "n7"], ["n6", "n7"], ["n1", "n7"], ["n3", "n7"], ["n0", "n7"], ["n4", "n7"], ["n0", "n4"]], "right")'), 'Flow')[0]!, 1e6)
  const entries = layout.edges.filter(e => e.to === 'n7').map(e => e.points[e.points.length - 1]!.y).sort((a, b) => a - b)
  expect(entries.length).toBe(6)
  expect(Math.min(...entries.slice(1).map((y, i) => y - entries[i]!))).toBeGreaterThan(1.9)
  expect(flowReadability(layout).filter(p => p.includes('share a segment')).length).toBeLessThanOrEqual(1)
})

test('random flows with one to four groups of scattered members keep the invariants [SP_VIS_05_02] [SP_VIS_DEC_23]', { timeoutMs: 20000 }, () => {
  const next = rng(11)
  const pick = (n: number): number => Math.floor(next() * n)
  const problems: string[] = []
  for (let run = 0; run < 150; run++) {
    const ids = Array.from({ length: 4 + pick(9) }, (_, i) => `n${i}`)
    const edges = Array.from({ length: ids.length + pick(5) }, () => {
      const [a, b] = [pick(ids.length), pick(ids.length)]
      // Mostly forward, so the layers are many and the groups lie across them.
      const [from, to] = next() < 0.85 ? [Math.min(a, b), Math.max(a, b)] : [a, b]
      return `["${ids[from]}", "${ids[to]}"${next() < 0.5 ? ', "an edge label"' : ''}]`
    })
    const groups: string[][] = Array.from({ length: 1 + pick(4) }, () => [])
    for (const id of ids) groups[pick(groups.length + 1)]?.push(`"${id}"`)
    const source = `root = Flow([${ids.map(id => `"${id}"`).join(', ')}], [${edges.join(', ')}], "right", [${groups.map((members, k) => `Group("group ${k}", [${members.join(', ')}])`).join(', ')}])`
    problems.push(...bandProblems(`run ${run}: ${source}`, source, groups.filter(members => members.length > 0).length))
  }
  expect(problems).toEqual([])
})

test('a cycle a→b→a draws its back edge on a detour beyond the nodes, with no warning [SP_VIS_05_04]', () => {
  const tree = treeOf('root = Flow(["a", "b"], [["a", "b"], ["b", "a"]])')
  const layout = laid(tree, 688)
  const back = layout.edges.find(e => e.kind === 'back')!
  expect([back.from, back.to]).toEqual(['b', 'a'])
  const bottom = Math.max(...layout.nodes.map(n => n.rect.y + n.rect.h))
  expect(Math.max(...back.points.map(p => p.y))).toBeGreaterThan(bottom)
  // Drawn in its own direction: the arrow ends at a's near (left) side.
  const a = layout.nodes.find(n => n.id === 'a')!.rect
  expect(back.points[back.points.length - 1]!.x).toBe(a.x)
  const { problems } = validate(parse('root = Flow(["a", "b"], [["a", "b"], ["b", "a"]])'), VOCAB_V1)
  expect(problems).toEqual([])
  expect(draw(tree).problems).toEqual([])
})

test('sequences and trees keep the invariants; a wide tree turns into the indented list [SP_VIS_05_02]', () => {
  const problems: string[] = []
  for (const [name, source] of Object.entries(PROBE_RUNS).filter(([k]) => k.startsWith('seq'))) {
    for (const seq of find(treeOf(source), 'Sequence')) problems.push(...sequenceViolations(layoutSequence(seq, 688)).map(v => `${name}: ${v}`))
  }
  const many = treeOf(`root = Sequence([${Array.from({ length: 9 }, (_, i) => `"participant number ${i}"`).join(', ')}], [["participant number 0", "participant number 8", "far"], Msg("participant number 3", "participant number 3", "to itself, with a long text that wraps", "call")])`)
  const layout = layoutSequence(many, 688)
  expect(layout.w).toBeGreaterThan(688)
  problems.push(...sequenceViolations(layout))
  const small = treeOf('root = Tree(Item("root", [Item("a", [Item("a1"), Item("a2", [], "active")]), Item("a very long label of the second child of the root", [Item("b1", [Item("b11"), Item("b12")])]), Item("c", [], "done")]))')
  const tree = layoutTree(small, 688)
  expect(tree.mode).toBe('tree')
  problems.push(...treeViolations(tree))
  const wide = treeOf(`root = Tree(Item("root", [${Array.from({ length: 12 }, (_, i) => `Item("child ${i}", [Item("leaf ${i}a"), Item("leaf ${i}b")])`).join(', ')}]))`)
  const indented = layoutTree(wide, 688)
  expect(indented.mode).toBe('indent')
  expect(indented.items.length).toBe(37)
  problems.push(...treeViolations(indented))
  expect(problems).toEqual([])
})

test('the drawing gives the rectangles of flow nodes as `<Flow path>#<id>`, in its own units [SP_VIS_01_08]', () => {
  const d = draw(treeOf(PROBE.flow!))
  expect(d.problems).toEqual([])
  expect(d.nodes.map(n => n.key)).toEqual(['concept', 'spec', 'plan', 'code', 'test', 'review', 'verify', 'commit'].map(id => `/children/0#${id}`))
  for (const n of d.nodes) {
    expect(n.x >= 0 && n.y >= 0 && n.x + n.w <= d.width + 0.1 && n.y + n.h <= d.height + 0.1).toBe(true)
  }
  expect(d.nodes.find(n => n.id === 'review')!.label).toBe('Review')
})

test('a loop enters its node from above; a straight edge keeps its label on its line; a diamond holds its text; a deep indented list widens to its items [SP_VIS_02_08]', () => {
  const layout = laid(treeOf('root = Flow(["a", "b"], [["a", "a"], ["a", "b", "go"]])'), 688)
  const straight = layout.edges.find(e => e.kind === 'forward')!
  expect(straight.labelRect!.y + straight.labelRect!.h / 2).toBe(straight.points[0]!.y)
  const loop = layout.edges.find(e => e.kind === 'loop')!
  const a = layout.nodes.find(n => n.id === 'a')!.rect
  const [start, , c2, end] = loop.points
  expect(start!.x).toBe(a.x + a.w)
  expect(end!.y).toBe(a.y)
  expect(c2!.y).toBeLessThan(end!.y)
  for (const label of ['A', 'Is the long condition of this decision true or not, so the label wraps?']) {
    const look = nodeLook(label, 'diamond', 'normal')
    const tw = Math.max(...look.lines.map(line => textWidth(line, 14)))
    expect(tw / look.w + (look.lines.length * 20) / look.h).toBeLessThanOrEqual(1)
  }
  let deep = 'Item("leaf")'
  for (let i = 0; i < 40; i++) deep = `Item("level ${i}", [${deep}])`
  const wide = Array.from({ length: 12 }, (_, i) => `Item("child ${i}", [Item("leaf ${i}")])`).join(', ')
  const list = layoutTree(treeOf(`root = Tree(Item("root", [${wide}, ${deep}]))`), 688)
  expect(list.mode).toBe('indent')
  const right = Math.max(...list.items.map(item => item.rect.x + item.rect.w))
  expect(list.w).toBe(right + 4)
  expect(list.items.every(item => item.look.lines[0]!.length > 1)).toBe(true)
})

test('flows past the work budget: the first that fit are laid out, the rest are frames with limit-exceeded, in bounded time [SP_VIS_05_04] [SP_VIS_02_07]', { timeoutMs: 20000 }, () => {
  const ns = Array.from({ length: 150 }, (_, i) => `"n${i}"`).join(', ')
  const chain = Array.from({ length: 149 }, (_, i) => `["n${i}", "n${i + 1}"]`)
  const longs = Array.from({ length: 251 }, (_, i) => `["n${i % 3}", "n${147 + (i % 3)}"]`)
  const flows = Array.from({ length: 30 }, (_, i) => `f${i} = Flow(ns, es, "right", [Group("g${i}", ["n${i}"])])`)
  const source = `root = Column([${flows.map((_, i) => `f${i}`).join(', ')}])\nns = [${ns}]\nes = [${[...chain, ...longs].join(', ')}]\n${flows.join('\n')}`
  const t0 = Date.now()
  const d = draw(treeOf(source))
  const ms = Date.now() - t0
  const over = d.problems.filter(p => p.code === 'limit-exceeded' && p.message.includes('MAX_LAYOUT_ITEMS'))
  // Each flow needs 150 nodes + 400 edges + 36 646 points (+ 1 layer of its band) = 37 197 items, twice (turned past CONTENT_MAX): one fits in the budget.
  expect(Math.floor(MAX_LAYOUT_ITEMS / (2 * 37_197))).toBe(1)
  expect(over.length).toBe(29)
  expect(d.svg.split('too large to lay out').length - 1).toBe(29)
  // ≈ 1.1 s alone; the bound leaves room for the other test files running beside it.
  expect(ms).toBeLessThan(4000)
})

/** Fans of 400 labelled edges from a hub, all sharing one label through a reference, each flow with its own group. */
function labelledFans(count: number, label: string): string {
  const edges = Array.from({ length: 400 }, (_, i) => `["hub", "n${i % 149}", l]`).join(', ')
  const flows = Array.from({ length: count }, (_, i) => `f${i} = Flow(["hub"], es, "right", [Group("g${i}", ["n${i % 149}"])])`)
  return `root = Column([${flows.map((_, i) => `f${i}`).join(', ')}])\nl = "${label}"\nes = [${edges}]\n${flows.join('\n')}`
}

test('labelled fans take bounded time: the label search pays its grid, its looks and its tests; a long label is measured once [SP_VIS_02_07] [SP_VIS_02_08]', { timeoutMs: 20000 }, () => {
  // Phase 11 review, F1: one fan with a 4 000-character shared label took 10.4 s, three with 1 000 characters 6.8 s; ≈ 0.45 s and 0.7 s alone now.
  for (const [count, length] of [[1, 4000], [3, 1000]] as const) {
    const tree = treeOf(labelledFans(count, 'x'.repeat(length)))
    const t0 = Date.now()
    const d = draw(tree)
    expect([count, length, d.problems, Date.now() - t0 < 4000]).toEqual([count, length, [], true])
  }
})
