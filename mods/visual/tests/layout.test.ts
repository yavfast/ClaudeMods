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
import { crosses, nodeLook, type Point, type Rect } from '../hooks/draw/shapes'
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

/** [SP_VIS_05_02] The shares measured at the end of phase 24 (backlog PL_VIS «Підписи й петлі потоку»). */
const READABLE = {
  examples: 0,
  random: { 'right under': 1, 'down under': 13, 'right bend': 7, 'down bend': 13, 'right shared': 0, 'down shared': 0, 'right group': 0, 'down group': 1 },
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

test('random flows keep the invariants: cycles, loops, long edges, groups, labels, both directions; readability within the shares measured in phase 24 [SP_VIS_05_02] [SP_VIS_05_05]', { timeoutMs: 20000 }, () => {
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

/** A flow of boxes laid out at any width with no budget, or with the label search's budget given. */
function boxes(ids: string, edges: string, direction: Direction, tests = Infinity): FlowLayout {
  const flow = find(treeOf(`root = Flow([${ids.split(' ').map(id => `"${id}"`).join(', ')}], [${edges}], "${direction}")`), 'Flow')[0]!
  return layoutFlow(flow, 1e6, THEME, { items: Infinity, tests, need: 0 })!
}

/** The forward edges, but the label's own, that pass a label nearer than `apart` (0: under it). */
function passing(layout: FlowLayout, label: string, apart: number): string[] {
  const own = layout.edges.find(e => e.label === label)!
  const r = own.labelRect!
  const wide = { x: r.x - apart, y: r.y - apart, w: r.w + 2 * apart, h: r.h + 2 * apart }
  return layout.edges.filter(e => e !== own && e.kind === 'forward' && e.points.some((p, i) => i > 0 && crosses(e.points[i - 1]!, p, wide))).map(e => `${e.from}→${e.to}`)
}

test('a label whose middle is taken goes beside its own line, and nearer to it than to any other; with no budget it stays in the middle [SP_VIS_02_08] [SP_VIS_DEC_25]', () => {
  const fan = ['a b c', '["a", "c"], ["b", "c", "a much longer edge label"]', 'down'] as const
  const placed = boxes(...fan)
  expect(flowReadability(placed)).toEqual([])
  expect(passing(placed, 'a much longer edge label', 5.9)).toEqual([])
  // The plate stands 4 from a stretch of its own line.
  const own = placed.edges.find(e => e.label !== null)!
  const r = own.labelRect!
  expect(own.points.some((p, i) => i > 0 && crosses(own.points[i - 1]!, p, { x: r.x - 4.1, y: r.y, w: r.w + 8.2, h: r.h }))).toBe(true)
  expect(own.points.some((p, i) => i > 0 && crosses(own.points[i - 1]!, p, { x: r.x - 3.9, y: r.y, w: r.w + 7.8, h: r.h }))).toBe(false)
  // A short label too: beside the bend of its turn, in the turn's own row, though places on the line are nearer.
  const short = boxes('a b c', '["a", "c"], ["b", "c", "on failure"]', 'down').edges.find(e => e.label !== null)!
  const turn = short.points.find((p, i) => i > 0 && p.x !== short.points[i - 1]!.x && p.y === short.points[i - 1]!.y)!
  expect(Math.round(short.labelRect!.y + short.labelRect!.h / 2)).toBe(Math.round(turn.y))
  // No search: the middle of the turn, over a line and its own bend.
  expect(flowReadability(boxes(...fan, 0)).length).toBe(2)
  // A nearer place beside the line is free, but another line passes it closer than 6.
  expect(passing(boxes('n2 n3 n4', '["n3", "n2"], ["n4", "n2", "go"], ["n3", "n2"]', 'right'), 'go', 5.9)).toEqual([])
  expect(passing(boxes('n2 n5 n6 n7', '["n6", "n7"], ["n2", "n5"], ["n5", "n7", "x"]', 'down'), 'x', 5.9)).toEqual([])
})

test('a label leaves the arrowhead of its own line open [SP_VIS_02_08]', () => {
  for (const layout of [
    boxes('n0 n2 n3 n4 n6', '["n4", "n0", "on failure, back"], ["n3", "n2"], ["n6", "n0"]', 'down'),
    boxes('n0 n1 n2', '["n0", "n1"], ["n2", "n1", "retry"], ["n0", "n2"], ["n2", "n1"]', 'right'),
  ]) {
    const own = layout.edges.find(e => e.label !== null)!
    const r = own.labelRect!
    const [before, tip] = own.points.slice(-2) as [Point, Point]
    // The 8 units of the arrowhead before its tip.
    const back = { x: tip.x - 8 * Math.sign(tip.x - before.x), y: tip.y - 8 * Math.sign(tip.y - before.y) }
    expect(crosses(back, tip, { x: r.x + 0.5, y: r.y + 0.5, w: r.w - 1, h: r.h - 1 })).toBe(false)
  }
})

test('a label with no free place takes the one of the least fault, over no node and no label [SP_VIS_02_08] [SP_VIS_DEC_25]', () => {
  const tight = ['n1 n3 n6 n7', '["n1", "n7", "go"], ["n6", "n3"], ["n1", "n3", "a much longer edge label"]', 'down'] as const
  expect(flowReadability(boxes(...tight, 0)).length).toBeGreaterThan(1)
  const layout = boxes(...tight)
  expect(flowReadability(layout).length).toBe(1)
  expect(flowViolations(layout)).toEqual([])
})

test('the label of a loop has its own place in the layer of its node: by the loop, on no line, its neighbours kept off, for every shape and direction [SP_VIS_02_08] [SP_VIS_DEC_26]', () => {
  const long = 'a label much longer than its node'
  for (const direction of ['right', 'down'] as const) {
    for (const shape of ['box', 'round', 'diamond', 'cylinder', 'cloud']) {
      // v stands between two neighbours and the point of a long edge, under an edge that comes in.
      const source = `root = Flow(["s", "u", Node("v", "V", "${shape}"), "w", "e"], [["s", "u"], ["s", "v", "paid"], ["s", "w"], ["v", "v", "${long}"], ["v", "v", "retry"], ["s", "e", "direct"], ["v", "e"], ["e", "s", "back"]], "${direction}")`
      const layout = laid(find(treeOf(source), 'Flow')[0]!, 1e6)
      const name = `${shape} ${direction}`
      expect([name, flowViolations(layout)]).toEqual([name, []])
      const loops = layout.edges.filter(e => e.kind === 'loop')
      expect(loops.length).toBe(2)
      for (const { points, labelRect: r } of loops) {
        // Two labels stand one by another: the farther one is a label's height away.
        expect(Math.min(away(r!, points[0]!), away(r!, points[3]!))).toBeLessThan(45)
        for (const n of layout.nodes.filter(n => n.id !== 'v')) {
          const gap = Math.max(n.rect.x - r!.x - r!.w, r!.x - n.rect.x - n.rect.w, n.rect.y - r!.y - r!.h, r!.y - n.rect.y - n.rect.h)
          expect([name, n.id, gap >= 11.9]).toEqual([name, n.id, true])
        }
      }
    }
  }
})

test('a group frame holds the labels of its members\' loops, and a stranger beside it stays out; the members stay centred [SP_VIS_02_08] [SP_VIS_DEC_26]', () => {
  for (const direction of ['right', 'down'] as const) {
    const source = `root = Flow(["a", "b", "x", "c"], [["a", "b"], ["a", "x"], ["b", "b", "retry: item missing"], ["b", "c"], ["x", "c"]], "${direction}", [Group("G", ["b", "c"])])`
    const layout = laid(find(treeOf(source), 'Flow')[0]!, 1e6)
    expect([direction, flowViolations(layout)]).toEqual([direction, []])
    const label = layout.edges.find(e => e.kind === 'loop')!.labelRect!
    const frame = layout.frames[0]!.rect
    expect([label.x >= frame.x, label.y >= frame.y, label.x + label.w <= frame.x + frame.w, label.y + label.h <= frame.y + frame.h]).toEqual([true, true, true, true])
    const middle = (id: string): number => {
      const { rect } = layout.nodes.find(n => n.id === id)!
      return direction === 'right' ? rect.y + rect.h / 2 : rect.x + rect.w / 2
    }
    expect(Math.abs(middle('b') - middle('c'))).toBeLessThan(0.01)
  }
})

test('a column of loop labels taller than its node stays within its layer [SP_VIS_02_08] [SP_VIS_DEC_26]', () => {
  const loops = Array.from({ length: 5 }, (_, i) => `["v", "v", "retry number ${i}"]`).join(', ')
  const layout = boxes('s v w e', `["s", "v"], ["s", "w"], ["v", "e", "paid"], ["w", "e", "a much longer edge label here"], ["w", "v"], ["e", "s"], ${loops}`, 'down')
  expect(flowViolations(layout)).toEqual([])
  const labels = layout.edges.filter(e => e.kind === 'loop').map(e => e.labelRect!)
  const node = layout.nodes.find(n => n.id === 'v')!.rect
  const tall = labels.reduce((sum, r) => sum + r.h, 0)
  expect(tall).toBeGreaterThan(node.h)
  const middle = node.y + node.h / 2
  for (const r of labels) expect(Math.max(middle - r.y, r.y + r.h - middle)).toBeLessThan(tall / 2 + 0.01)
})

test('for `right` a loop label that fits stands left of the loop, a longer one over its arc [SP_VIS_02_08]', () => {
  const labelOf = (label: string): { r: Rect; top: number } => {
    const loop = boxes('n0 n1 n2', `["n0", "n1"], ["n1", "n2"], ["n1", "n1", "${label}"]`, 'right').edges.find(e => e.kind === 'loop')!
    return { r: loop.labelRect!, top: loop.points[3]!.x }
  }
  const short = labelOf('retry')
  expect(short.r.x + short.r.w).toBeLessThan(short.top)
  const long = labelOf('a label longer than the node')
  expect(long.r.x < long.top && long.r.x + long.r.w > long.top).toBe(true)
  // In a column with room on both sides the label stands over the middle of the arc, which reaches 12 out of the node.
  const wide = 'Node("w", "a node with a label of several words, much wider than the other", "diamond")'
  const layout = laid(find(treeOf(`root = Flow(["n0", Node("n1", "n1", "round"), ${wide}], [["n0", "n1"], ["n0", "w"], ["n1", "n1", "a label as long as half the column"]], "right")`), 'Flow')[0]!, 1e6)
  const { points, labelRect } = layout.edges.find(e => e.kind === 'loop')!
  const column = layout.nodes.find(n => n.id === 'w')!.rect
  expect(labelRect!.x + labelRect!.w).toBeLessThan(column.x + column.w - 1)
  expect(Math.abs(labelRect!.x + labelRect!.w / 2 - (points[3]!.x + points[0]!.x + 12) / 2)).toBeLessThan(0.01)
})

test('a back edge runs beyond the frame that a loop label makes wider than its members [SP_VIS_02_08] [SP_VIS_DEC_26]', () => {
  const layout = laid(find(treeOf('root = Flow(["a", "b", "c", "d"], [["a", "b"], ["b", "c"], ["c", "d"], ["c", "b"], ["d", "d", "retry: item missing, wait for it"]], "down", [Group("G", ["b", "c", "d"])])'), 'Flow')[0]!, 1e6)
  const { rect } = layout.frames[0]!
  const lane = Math.max(...layout.edges.find(e => e.kind === 'back')!.points.map(p => p.x))
  expect(lane).toBeGreaterThan(rect.x + rect.w)
})

test('the label of an edge keeps off the label of a loop when it leaves its middle [SP_VIS_02_08] [SP_VIS_DEC_26]', () => {
  const edges = '["n2", "n5"], ["n3", "n2", "on failure, back"], ["n4", "n0", "a much longer edge label"], ["n1", "n5", "on failure, back"], ["n0", "n0", "on failure, back"], ["n3", "n0", "on failure, back"], ["n1", "n4", "retry"], ["n0", "n4"]'
  const layout = laid(find(treeOf(`root = Flow(["n0", Node("n1", "n1", "cylinder"), Node("n2", "n2 with a label of several words", "cylinder"), "n3", Node("n4", "n4", "round"), Node("n5", "n5", "diamond")], [${edges}], "down")`), 'Flow')[0]!, 1e6)
  expect(flowViolations(layout)).toEqual([])
})

test('a node with a labelled loop stays in line with its neighbours, alone or in a group: the label takes room only from the next node [SP_VIS_02_08]', () => {
  for (const direction of ['right', 'down'] as const) {
    const edges = (label: string): string => `["n0", "n1"], ["n1", "n2"], ["n1", "n1"${label}]`
    const at = (layout: FlowLayout): number[] => layout.nodes.map(n => (direction === 'right' ? n.rect.y - layout.nodes[0]!.rect.y : n.rect.x - layout.nodes[0]!.rect.x))
    expect(at(boxes('n0 n1 n2', edges(', "retry: item missing"'), direction))).toEqual(at(boxes('n0 n1 n2', edges(''), direction)))
    const group = laid(find(treeOf(`root = Flow(["n0", "n1", "n2"], [${edges(', "retry: item missing"')}], "${direction}", [Group("G", ["n1"])])`), 'Flow')[0]!, 1e6)
    for (const c of at(group)) expect(Math.abs(c)).toBeLessThan(0.01)
  }
})

/** How far a point is from a rectangle. */
function away(r: Rect, p: Point): number {
  return Math.hypot(Math.max(r.x - p.x, 0, p.x - r.x - r.w), Math.max(r.y - p.y, 0, p.y - r.y - r.h))
}

test('ports of one side stand 12 apart or more: a node with many edges grows across [SP_VIS_02_08]', () => {
  for (const direction of ['right', 'down'] as const) {
    const layout = boxes('hub', Array.from({ length: 9 }, (_, i) => `["n${i}", "hub"], ["hub", "m${i}"]`).join(', '), direction)
    const across = (p: Point): number => (direction === 'right' ? p.y : p.x)
    for (const side of [layout.edges.filter(e => e.to === 'hub').map(e => e.points[e.points.length - 1]!), layout.edges.filter(e => e.from === 'hub').map(e => e.points[0]!)]) {
      const ports = side.map(across).sort((a, b) => a - b)
      expect(ports.length).toBe(9)
      // Step 8 may move an entry by 4 (a third of the step) off a line that leaves at its place.
      expect(Math.min(...ports.slice(1).map((c, i) => c - ports[i]!))).toBeGreaterThan(3.9)
      expect((ports[8]! - ports[0]!) / 8).toBeGreaterThan(11)
    }
    const hub = layout.nodes.find(n => n.id === 'hub')!.rect
    expect(Math.round(direction === 'right' ? hub.h : hub.w)).toBe(120)
    const small = layout.nodes.find(n => n.id === 'm0')!.rect
    expect([small.w, small.h]).toEqual([96, 40])
  }
})

/** How far a point is off the outline of a shape in its rectangle, by the outline's own equation (0: on it), in shares of its size. */
function offOutline(shape: string, r: Rect, p: Point): number {
  const u = Math.abs(p.x - r.x - r.w / 2) / (r.w / 2)
  const v = Math.abs(p.y - r.y - r.h / 2) / (r.h / 2)
  if (shape === 'diamond') return Math.abs(u + v - 1)
  if (shape === 'cloud') return Math.abs(u * u + v * v - 1)
  const side = Math.min(Math.abs(u - 1), Math.abs(v - 1))
  if (shape === 'cylinder') return v > 1 - 10 / r.h ? Math.abs(u * u + ((v * r.h) / 2 - r.h / 2 + 5) ** 2 / 25 - 1) : side
  if (shape === 'round') {
    const radius = Math.min(r.h, r.w) / 2
    const x = (u * r.w) / 2 - (r.w / 2 - radius)
    return x > 0 ? Math.abs((x / radius) ** 2 + v * v - 1) : side
  }
  return side
}

test('an edge begins and ends on the outline of its nodes, whatever their shape: forward and back, both directions [SP_VIS_02_08]', () => {
  let ends = 0
  for (const shape of ['box', 'round', 'diamond', 'cylinder', 'cloud']) {
    for (const many of [2, 3, 9]) {
      const edges = Array.from({ length: many }, (_, i) => `["a${i}", "x"], ["x", "b${i}"]`).join(', ')
      const flow = find(treeOf(`root = Flow([Node("x", "x", "${shape}")], [${edges}, ["x", "a0"]])`), 'Flow')[0]!
      for (const direction of ['right', 'down'] as const) {
        const layout = laid(turned(flow, direction), 1e6)
        const x = layout.nodes.find(n => n.id === 'x')!
        const points = layout.edges.flatMap(e => [...(e.from === 'x' ? [e.points[0]!] : []), ...(e.to === 'x' ? [e.points[e.points.length - 1]!] : [])])
        ends += points.length
        expect([shape, many, direction, points.filter(p => offOutline(shape, x.rect, p) > 1e-6)]).toEqual([shape, many, direction, []])
        expect(flowViolations(layout)).toEqual([])
      }
    }
  }
  expect(ends).toBe(2 * 5 * (5 + 7 + 19))
})

test('an edge that leaves where another comes in turns before it: no shared stretch [SP_VIS_02_08]', () => {
  for (const direction of ['right', 'down'] as const) {
    const layout = boxes('n3 n4 n5 n6 n7 n8 n9', '["n7", "n3", "a much longer edge label"], ["n8", "n5"], ["n3", "n9"], ["n6", "n4"], ["n9", "n4"]', direction)
    expect([direction, flowReadability(layout)]).toEqual([direction, []])
  }
  // Each of these turns gives way to the next: no order by passes over them in turn is done in a few.
  expect(flowReadability(boxes('n0 n1 n2 n3', '["n2", "n3"], ["n1", "n2"], ["n0", "n3"], ["n0", "n3"], ["n0", "n3"], ["n0", "n3"], ["n0", "n2"]', 'right'))).toEqual([])
})

test('arrowheads are drawn over the nodes: where an outline slopes, no wing is hidden [SP_VIS_02_08]', () => {
  const d = draw(treeOf('root = Flow(["a", "b", Node("x", "ready?", "diamond")], [["a", "x"], ["b", "x"]])'))
  const heads = [...d.svg.matchAll(/<polygon points="(?:[^" ]+ ){2}[^" ]+"/g)].map(m => m.index)
  expect(heads.length).toBe(2)
  expect(Math.min(...heads)).toBeGreaterThan(d.svg.indexOf('ready?'))
})

/** The centres of the edge labels. */
function centres(layout: FlowLayout): string[] {
  return layout.edges.flatMap(e => (e.labelRect ? [`${Math.round(e.labelRect.x + e.labelRect.w / 2)},${Math.round(e.labelRect.y + e.labelRect.h / 2)}`] : []))
}

test('a short budget of the label search is shared: later labels are looked for too, places along an edge are paid, a spent share keeps the best place found [SP_VIS_02_08] [SP_VIS_01_11]', () => {
  const next = rng(5)
  const id = (): string => `n${Math.floor(next() * 30)}`
  const many = [Array.from({ length: 30 }, (_, i) => `n${i}`).join(' '), Array.from({ length: 60 }, () => `["${id()}", "${id()}", "go on"]`).join(', '), 'down'] as const
  const bad = (tests: number): string[] => flowReadability(boxes(...many, tests)).filter(p => p.includes('under the label') || p.includes('covers its own'))
  const none = bad(0)
  const short = bad(4000)
  expect(short.length).toBeLessThan(none.length * 0.8)
  // Labels of the last third of the edges left their lines too.
  const late = boxes(...many, 0).edges.filter(e => e.kind === 'forward').slice(-17).map(e => `${e.from}→${e.to}`)
  const ofLate = (list: string[]): number => list.filter(p => late.some(name => p.includes(`label of ${name}`))).length
  expect(ofLate(short)).toBeLessThan(ofLate(none))
  // The free place is along the edge: it takes 219 to get there, 45 of them for the places made.
  const along = ['n0 n2 n3 n4 n6', '["n4", "n0", "on failure, back"], ["n3", "n2"], ["n6", "n0"]', 'down'] as const
  expect(centres(boxes(...along, 240))).toEqual(centres(boxes(...along)))
  expect(centres(boxes(...along, 200))).not.toEqual(centres(boxes(...along)))
  // No free place, and the search ends before it has looked at all of them: the best one it met stays.
  const tight = ['n1 n3 n6 n7', '["n1", "n7", "go"], ["n6", "n3"], ["n1", "n3", "a much longer edge label"]', 'down'] as const
  expect(centres(boxes(...tight, 600))).not.toEqual(centres(boxes(...tight)))
  expect([0, 600, Infinity].map(tests => flowReadability(boxes(...tight, tests)).length)).toEqual([4, 2, 1])
})

test('a flow turned to fit spends the search on the layout it is drawn in: the same one as when it was asked for [SP_VIS_02_08]', () => {
  const next = rng(3)
  const id = (): string => `n${Math.floor(next() * 30)}`
  const edges = Array.from({ length: 60 }, () => `["${id()}", "${id()}", "an edge label"]`).join(', ')
  const flow = find(treeOf(`root = Flow([], [${edges}])`), 'Flow')[0]!
  const [asked, given] = (['right', 'down'] as const).map(d => layoutFlow(turned(flow, d), 1600, THEME, { items: Infinity, tests: 8000, need: 0 })!)
  expect(asked!.direction).toBe('down')
  expect(asked).toEqual(given!)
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
  // Phase 11 review, F1: one fan with a 4 000-character shared label took 10.4 s, three with 1 000 characters 6.8 s; ≈ 1.2 s and 2.4 s alone now.
  for (const [count, length] of [[1, 4000], [3, 1000]] as const) {
    const tree = treeOf(labelledFans(count, 'x'.repeat(length)))
    const t0 = Date.now()
    const d = draw(tree)
    expect([count, length, d.problems, Date.now() - t0 < 4000]).toEqual([count, length, [], true])
  }
})
