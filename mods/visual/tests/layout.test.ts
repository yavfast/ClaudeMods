// [PL_VIS_P5] Layout of the diagrams (§02_08): the invariants of §05_02 on every diagram description of the
// probe, on our own examples (cycles, groups, long edges, labels, loops) and on random flows; a cycle's
// back edge on a detour (§05_04); the node rectangles of the drawing (§01_08).

import { expect, test } from 'claude-code/testing'
import { draw } from '../hooks/draw/draw'
import { layoutFlow, type Direction } from '../hooks/draw/flow'
import { layoutSequence } from '../hooks/draw/sequence'
import { THEME } from '../hooks/draw/theme'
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

function turned(flow: TreeNode, direction: Direction): TreeNode {
  return { ...flow, args: { ...flow.args, direction } }
}

/** A flow checked in the direction it asks at the card's width, and in each direction at any width. */
function flowProblems(name: string, flow: TreeNode): string[] {
  const out: string[] = []
  const layouts = [layoutFlow(flow, 688, THEME), layoutFlow(turned(flow, 'right'), 1e6, THEME), layoutFlow(turned(flow, 'down'), 1e6, THEME)]
  for (const layout of layouts) out.push(...flowViolations(layout).map(v => `${name} (${layout.direction}): ${v}`))
  return out
}

const OWN_FLOWS: Readonly<Record<string, string>> = {
  cycles: 'root = Flow(["a", "b", "c", "d"], [["a", "b", "go"], ["b", "c"], ["c", "a", "back to a"], ["c", "d"], ["d", "b", "again"], ["d", "a"]])',
  long: 'root = Flow(["a", "b", "c", "d", "e"], [["a", "b"], ["b", "c"], ["c", "d"], ["d", "e"], ["a", "e", "a long way round"], ["a", "d", "skip"], ["b", "e"]])',
  loops: 'root = Flow([Node("a", "A node with a long label that wraps onto more lines than three, so it is cut", "diamond"), Node("b", "B", "cylinder"), Node("c", "C", "cloud")], [["a", "a", "self"], ["a", "b"], ["b", "b"], ["b", "c", "on"], ["c", "c", "loop label"]])',
  groups: 'root = Flow(["a", "b", "c", "d", "e", "f"], [["a", "b"], ["a", "c"], ["a", "d"], ["b", "e"], ["c", "e"], ["d", "f"], ["e", "f"]], "down", [Group("G1", ["b", "d"]), Group("G2", ["e", "a"])])',
  fan: `root = Flow(["hub"], [${Array.from({ length: 12 }, (_, i) => `["hub", "n${i}", "edge ${i}"]`).join(', ')}, ["n3", "hub", "back"], ["n7", "n2"]])`,
  wide: `root = Flow([], [${Array.from({ length: 14 }, (_, i) => `["s${i}", "s${i + 1}", "step ${i}"]`).join(', ')}])`,
}

test('the flow and architecture descriptions of the probe and our own examples keep the invariants in each direction [SP_VIS_05_01] [SP_VIS_05_02]', () => {
  const sources = { ...Object.fromEntries(Object.entries(PROBE_RUNS).filter(([k]) => !k.startsWith('seq'))), ...OWN_FLOWS }
  expect(Object.keys(sources).filter(k => k.startsWith('flow.') || k.startsWith('arch.')).length).toBe(8)
  const problems: string[] = []
  for (const [name, source] of Object.entries(sources)) {
    const flows = find(treeOf(source), 'Flow')
    expect(flows.length).toBe(1)
    problems.push(...flowProblems(name, flows[0]!))
  }
  expect(problems).toEqual([])
})

/** A small deterministic generator (LCG), so a failure repeats. */
function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

test('random flows keep the invariants: cycles, loops, long edges, groups, labels, both directions [SP_VIS_05_02]', () => {
  const next = rng(5)
  const pick = (n: number): number => Math.floor(next() * n)
  const words = ['go', 'a much longer edge label', 'x', 'retry', 'on failure, back']
  const problems: string[] = []
  for (let run = 0; run < 150; run++) {
    const n = 2 + pick(11)
    const ids = Array.from({ length: n }, (_, i) => `n${i}`)
    const nodes = ids.map(id => `Node("${id}", "${id}${next() < 0.2 ? ' with a label of several words' : ''}", "${['box', 'round', 'diamond', 'cylinder', 'cloud'][pick(5)]}")`)
    const edges = Array.from({ length: pick(2 * n + 2) }, () => {
      const label = next() < 0.4 ? `, "${words[pick(words.length)]}"` : ''
      return `["${ids[pick(n)]}", "${ids[pick(n)]}"${label}]`
    })
    const groups = next() < 0.5 ? `, [Group("G", ["${ids[pick(n)]}", "${ids[pick(n)]}"]), Group("H", ["${ids[pick(n)]}"])]` : ''
    const source = `root = Flow([${nodes.join(', ')}], [${edges.join(', ')}], "${next() < 0.5 ? 'right' : 'down'}"${groups})`
    problems.push(...flowProblems(`run ${run}: ${source}`, find(treeOf(source), 'Flow')[0]!))
  }
  expect(problems).toEqual([])
})

test('a cycle a→b→a draws its back edge on a detour beyond the nodes, with no warning [SP_VIS_05_04]', () => {
  const tree = treeOf('root = Flow(["a", "b"], [["a", "b"], ["b", "a"]])')
  const layout = layoutFlow(tree, 688, THEME)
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
