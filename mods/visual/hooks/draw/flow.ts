// [SP_VIS_02_08] Flow: the layered layout of steps 1–11 and its drawing. `layoutFlow` gives the geometry
// (pure; the tests check the invariants of §05_02 on it), `drawFlow` turns it into SVG. One code serves
// both directions: the main axis runs along the layers (x for `right`, y for `down`), the cross axis
// along the order inside a layer. One direction's layout runs as steps over `Steps`, each a function.

import { CONTENT_MAX, EDGE_LABEL_READABLE, MAX_LABEL_PLACES, MAX_LAYOUT_ITEMS } from '../constants'
import { MAX_MESSAGE } from '../errors'
import { budgetCounts, type TreeNode } from '../notation/validate'
import { VOCAB_V1 } from '../notation/vocab'
import { noticeBlock } from './blocks'
import type { Block, DrawCtx, Drawer, LayoutBudget, NodeBox } from './draw'
import { exactly, type Needer, NOTICE_NEED, once, roomy } from './need'
import { listOf, nodesOf, optText, textOf } from './nodes'
import { flowReadability } from './readability'
import {
  LABEL_H, arrowSvg, bounds, cornersOf, crosses, dist, inside, labelRect, labelSvg, labelWidth, lineSvg, nodeLook, nodeSvg, outlineDepth, overlaps, ownMarks,
  roundedPath, shapeOf, toneOf, type NodeLook, type Point, type Rect, type Shape,
} from './shapes'
import { el, num, translate } from './svg'
import { ellipsize, textLines, textWidth } from './text'
import { GROUP_FILL, GROUP_STROKE, paletteColor, tint, type Theme } from './theme'

export type Direction = 'right' | 'down'

/** A node placed in the layout. */
export type PlacedNode = { id: string; label: string; look: NodeLook; rect: Rect; layer: number }

/**
 * An edge routed: `forward` and `back` edges are lines through `points` (orthogonal, bends rounded when
 * drawn); a `loop` is a curve: start, two control points, end.
 */
export type RoutedEdge = {
  from: string
  to: string
  label: string | null
  labelRect: Rect | null
  dashed: boolean
  kind: 'forward' | 'back' | 'loop'
  points: Point[]
}

/**
 * A group frame: one rectangle with no node from outside the group in it; the label sits on it, cut to
 * its width − 20 (`labelRect`: where its text goes; null for an empty label).
 */
export type GroupFrame = { label: string; color: string; rect: Rect; labelRect: Rect | null; members: string[] }

/** [SP_VIS_02_08] The layout of a Flow, from the origin: what `drawFlow` draws and the tests measure. */
export type FlowLayout = { direction: Direction; w: number; h: number; nodes: PlacedNode[]; edges: RoutedEdge[]; frames: GroupFrame[] }

/** [SP_VIS_02_08] Step 7: gaps between layers and between nodes of a layer. */
const LAYER_GAP = { right: 64, down: 56 } as const
const LABEL_EXTRA_DOWN = 24
const LABEL_MARGIN = 16
const NODE_GAP = 24
/** [SP_VIS_02_08] Step 6: neighbouring ports of a node stand at least this far apart; a side too short for them grows. */
const PORT_STEP = 12
/** A point of a long edge keeps half the gap of a node from its neighbours. */
const POINT_GAP = 12
/** [SP_VIS_02_08] Step 7: the zones of a gap — padding, the free turns 6 apart. */
const GAP_PAD = 16
const TURN_STEP = 6
/** [SP_VIS_02_08] Step 8: lanes of back edges, 16 apart; their legs 8 from the layer, then 6 apart. */
const LANE_GAP = 16
const LEG_FIRST = 8
const LEG_STEP = 6
/** [SP_VIS_02_08] Step 10: the padding of a group frame and its label, 12 bold, inside by 10. */
const FRAME_PAD = 12
const GROUP_LABEL_SIZE = 12
const GROUP_LABEL_H = GROUP_LABEL_SIZE * 1.4 + 4
const GROUP_LABEL_INSET = 10
/** [SP_VIS_02_08] Step 7: below this scale the other direction is tried. */
const TURN_BELOW = 0.75
/** [SP_VIS_02_08] Step 5: passes of the barycentre sweep. */
const PASSES = 4
/** Room around the drawing for the strokes. */
const MARGIN = 4
/** [SP_VIS_02_08] Step 8: how far the control points of a self-loop lie out of its node; its arc reaches less than half of it. */
const LOOP = 24
const LOOP_REACH = LOOP / 2
/** Labels of one track keep this apart across. */
const LABEL_SPACE = 4
/** [SP_VIS_02_08] Step 9: a label beside its line stands this far from it, and at least APART from any other line. */
const BESIDE = 4
const APART = 6
/** The places along an edge tried for its label stand this far apart at most. */
const LABEL_STEP = 12
/** The cell of the grid the label search looks things up in. */
const CELL = 64

type Edge = { from: number; to: number; label: string | null; dashed: boolean }
type Graph = { ids: string[]; labels: string[]; looks: NodeLook[]; edges: Edge[]; groupOf: number[]; groups: { label: string; members: number[] }[] }

/** [SP_VIS_02_08] Step 1: nodes in description order (the validator put the implicit ones after, by first mention). */
function readFlow(flow: TreeNode): Graph {
  const nodes = nodesOf(flow.args.nodes)
  const index = new Map<string, number>()
  const ids: string[] = []
  const labels: string[] = []
  const looks: NodeLook[] = []
  for (const node of nodes) {
    const id = textOf(node.args.id)
    if (index.has(id)) continue
    index.set(id, ids.length)
    ids.push(id)
    const label = optText(node.args.label) ?? id
    labels.push(label)
    looks.push(nodeLook(label, shapeOf(node.args.shape), toneOf(node.args.tone)))
  }
  const edges: Edge[] = []
  for (const edge of nodesOf(flow.args.edges)) {
    const from = index.get(textOf(edge.args.from))
    const to = index.get(textOf(edge.args.to))
    if (from === undefined || to === undefined) continue
    const label = optText(edge.args.label)
    edges.push({ from, to, label: label === '' ? null : label, dashed: edge.args.style === 'dashed' })
  }
  const groupOf = ids.map(() => -1)
  const groups: Graph['groups'] = []
  for (const group of nodesOf(flow.args.groups)) {
    const members: number[] = []
    for (const member of listOf(group.args.members)) {
      const k = index.get(textOf(member))
      if (k === undefined || groupOf[k] !== -1) continue
      groupOf[k] = groups.length
      members.push(k)
    }
    if (members.length > 0) groups.push({ label: textOf(group.args.label), members })
  }
  return { ids, labels, looks, edges, groupOf, groups }
}

/**
 * [SP_VIS_02_08] Step 2: a depth-first walk in the order of nodes and edges; an edge to a node on the
 * walk's stack is a back edge. Self-loops are not walked.
 */
function backEdges(n: number, edges: readonly Edge[]): boolean[] {
  const out: number[][] = Array.from({ length: n }, () => [])
  edges.forEach((e, k) => {
    if (e.from !== e.to) out[e.from]!.push(k)
  })
  const back = edges.map(() => false)
  const state = new Array<number>(n).fill(0)
  for (let start = 0; start < n; start++) {
    if (state[start] !== 0) continue
    const stack: { node: number; next: number }[] = [{ node: start, next: 0 }]
    state[start] = 1
    while (stack.length > 0) {
      const top = stack[stack.length - 1]!
      const list = out[top.node]!
      if (top.next >= list.length) {
        state[top.node] = 2
        stack.pop()
        continue
      }
      const k = list[top.next++]!
      const to = edges[k]!.to
      if (state[to] === 1) back[k] = true
      else if (state[to] === 0) {
        state[to] = 1
        stack.push({ node: to, next: 0 })
      }
    }
  }
  return back
}

/** [SP_VIS_02_08] Step 3: the longest path from nodes without incoming edges; back edges count reversed. */
function layersOf(n: number, edges: readonly Edge[], back: readonly boolean[]): number[] {
  const arcs: number[][] = Array.from({ length: n }, () => [])
  const indegree = new Array<number>(n).fill(0)
  edges.forEach((e, k) => {
    if (e.from === e.to) return
    const [a, b] = back[k] ? [e.to, e.from] : [e.from, e.to]
    arcs[a]!.push(b)
    indegree[b]!++
  })
  const layer = new Array<number>(n).fill(0)
  const queue: number[] = []
  for (let v = 0; v < n; v++) if (indegree[v] === 0) queue.push(v)
  for (let head = 0; head < queue.length; head++) {
    const u = queue[head]!
    for (const v of arcs[u]!) {
      layer[v] = Math.max(layer[v]!, layer[u]! + 1)
      if (--indegree[v]! === 0) queue.push(v)
    }
  }
  return layer
}

/** The layers of a group's band, first and last. */
type Span = { lo: number; hi: number }

/** [SP_VIS_DEC_23] The band of each group: every layer from its members' first to their last. */
function spansOf(g: Graph, layer: readonly number[]): Span[] {
  return g.groups.map(group => {
    const layers = group.members.map(v => layer[v]!)
    return { lo: Math.min(...layers), hi: Math.max(...layers) }
  })
}

/** [SP_VIS_02_08] The work of a layout (§02_07): its nodes, its edges, the points step 4 gives the long edges, the layers of each band. */
function itemCount(g: Graph, back: readonly boolean[], layer: readonly number[], spans: readonly Span[]): number {
  let count = g.ids.length + g.edges.length
  for (const span of spans) count += span.hi - span.lo + 1
  g.edges.forEach((e, k) => {
    if (e.from !== e.to && !back[k]) count += Math.max(0, layer[e.to]! - layer[e.from]! - 1)
  })
  return count
}

/** The items of the layers: nodes are 0..n−1, the points of long edges follow. */
type Items = {
  n: number
  layerOf: number[]
  /** The edge of a point; −1 for a node. */
  edgeOf: number[]
  /** [SP_VIS_DEC_23] The group whose band holds the item; −1 for none. */
  bandOf: number[]
  /** The band of each group (`spansOf`). */
  spans: readonly Span[]
  /** Neighbours in the layer before and after. */
  up: number[][]
  down: number[][]
  /** Per forward edge: source, its points, target. */
  chains: (number[] | null)[]
}

/**
 * [SP_VIS_02_08] Step 4: an edge across k > 1 layers gets k − 1 points, one per layer between. A point
 * lies in the band of its edge's source while that band lasts, else in the target's once it has begun.
 */
function itemsOf(g: Graph, back: readonly boolean[], layer: readonly number[], spans: readonly Span[]): Items {
  const n = g.ids.length
  const layerOf = [...layer]
  const edgeOf = layer.map(() => -1)
  const up: number[][] = layer.map(() => [])
  const down: number[][] = layer.map(() => [])
  const chains = g.edges.map((e, k) => {
    if (e.from === e.to || back[k]) return null
    const chain = [e.from]
    for (let l = layer[e.from]! + 1; l < layer[e.to]!; l++) {
      chain.push(layerOf.length)
      layerOf.push(l)
      edgeOf.push(k)
      up.push([])
      down.push([])
    }
    chain.push(e.to)
    for (let i = 1; i < chain.length; i++) {
      down[chain[i - 1]!]!.push(chain[i]!)
      up[chain[i]!]!.push(chain[i - 1]!)
    }
    return chain
  })
  const bandOf = layerOf.map((l, item) => {
    if (item < n) return g.groupOf[item]!
    const e = g.edges[edgeOf[item]!]!
    const source = g.groupOf[e.from]!
    if (source >= 0 && l <= spans[source]!.hi) return source
    const target = g.groupOf[e.to]!
    return target >= 0 && l >= spans[target]!.lo ? target : -1
  })
  return { n, layerOf, edgeOf, bandOf, spans, up, down, chains }
}

/**
 * [SP_VIS_02_08] Step 5: what stands in each layer, in order. A unit is an item outside the bands (its
 * number) or the band of a group (`bandUnit`), which stands once in every layer of its span, in a layer
 * with none of its items too. Plain numbers, not an object per item: a large flow has tens of thousands.
 */
type Order = {
  units: number[][]
  /** The items of each band by layer, from the first layer of its span. */
  inside: number[][][]
  /** The bands in the one order they keep in every layer. */
  bands: number[]
}

/** The unit of a band; the same again gives the band of a unit below 0. */
const bandUnit = (band: number): number => -1 - band

/**
 * [SP_VIS_02_08] [SP_VIS_DEC_23] Step 5: the first order is the order of first appearance — nodes by
 * description, a point after the source of its edge, a band at its first item — then PASSES sweeps down
 * and up by the barycentre of the neighbours in the layer before (after). An item without neighbours
 * keeps its place, a tie keeps the current order, a band moves by the mean of its items there. With
 * groups, the bands keep one order in every layer (`settle`), and of the first order and the one after
 * each sweep the one with the fewest crossings stays.
 */
function orderOf(g: Graph, items: Items, depth: number): Order {
  const { layerOf, bandOf, spans } = items
  const key = (item: number): number => (item < items.n ? 2 * item : 2 * g.edges[items.edgeOf[item]!]!.from + 1)
  const units: number[][] = Array.from({ length: depth }, () => [])
  const inside: number[][][] = spans.map(span => Array.from({ length: span.hi - span.lo + 1 }, () => []))
  const size = new Array<number>(depth).fill(0)
  for (const item of layerOf.map((_, k) => k).sort((a, b) => key(a) - key(b) || a - b)) {
    const l = layerOf[item]!
    size[l]!++
    const band = bandOf[item]!
    if (band < 0) {
      units[l]!.push(item)
      continue
    }
    const own = inside[band]![l - spans[band]!.lo]!
    if (own.length === 0) units[l]!.push(bandUnit(band))
    own.push(item)
  }
  inside.forEach((layers, band) => layers.forEach((own, k) => {
    if (own.length === 0) units[spans[band]!.lo + k]!.push(bandUnit(band))
  }))
  const itemsIn = (l: number, u: number): number[] => inside[bandUnit(u)]![l - spans[bandUnit(u)]!.lo]!

  const position = new Int32Array(layerOf.length)
  const place = (l: number): void => {
    let k = 0
    for (const u of units[l]!) {
      if (u >= 0) position[u] = k++
      else for (const item of itemsIn(l, u)) position[item] = k++
    }
  }
  // The place of each band as a share of its layers, and the bands by it.
  const share = spans.map(() => 0)
  let bands: number[] = []
  /** A layer's places of bands taken by the bands in their one order; false: fewer than two, nothing to order. */
  const settle = (l: number): boolean => {
    const here = bands.filter(band => spans[band]!.lo <= l && l <= spans[band]!.hi)
    if (here.length < 2) return false
    let next = 0
    units[l] = units[l]!.map(u => (u >= 0 ? u : bandUnit(here[next++]!)))
    return true
  }
  const rank = (): void => {
    inside.forEach((layers, band) => {
      let sum = 0
      let count = 0
      layers.forEach((own, k) => {
        for (const item of own) sum += (position[item]! + 0.5) / size[spans[band]!.lo + k]!
        count += own.length
      })
      share[band] = sum / count
    })
    bands = share.map((_, band) => band).sort((a, b) => share[a]! - share[b]! || a - b)
    for (let l = 0; l < depth; l++) if (settle(l)) place(l)
  }

  const centre = new Float64Array(layerOf.length)
  const bandCentre = spans.map(() => 0)
  const sweep = (l: number, neighbours: number[][]): void => {
    const centreOf = (item: number): number => {
      const ns = neighbours[item]!
      let sum = 0
      for (const x of ns) sum += position[x]!
      return (centre[item] = ns.length === 0 ? position[item]! : sum / ns.length)
    }
    for (const u of units[l]!) {
      if (u >= 0) {
        centreOf(u)
        continue
      }
      const own = itemsIn(l, u)
      let sum = 0
      for (const item of own) sum += centreOf(item)
      own.sort((a, b) => centre[a]! - centre[b]!)
      bandCentre[bandUnit(u)] = own.length === 0 ? share[bandUnit(u)]! * size[l]! : sum / own.length
    }
    const at = (u: number): number => (u >= 0 ? centre[u]! : bandCentre[bandUnit(u)]!)
    units[l]!.sort((a, b) => at(a) - at(b))
    settle(l)
    place(l)
  }

  let best: Order | null = null
  let fewest = Infinity
  const keep = (): void => {
    if (spans.length === 0) return
    let count = 0
    for (let l = 0; l + 1 < depth; l++) {
      const ends: number[] = []
      for (const u of units[l]!) {
        if (u >= 0) pushEnds(items.down[u]!, position, ends)
        else for (const item of itemsIn(l, u)) pushEnds(items.down[item]!, position, ends)
      }
      count += inversions(ends, size[l + 1]!)
      if (count >= fewest) return
    }
    fewest = count
    best = { units: units.map(layer => [...layer]), inside: inside.map(layers => layers.map(own => [...own])), bands }
  }
  for (let l = 0; l < depth; l++) place(l)
  if (spans.length > 0) rank()
  keep()
  // No crossing left: a later order is never better.
  for (let pass = 0; pass < PASSES && fewest > 0; pass++) {
    if (pass > 0 && spans.length > 0) rank()
    for (let l = 1; l < depth; l++) sweep(l, items.up)
    keep()
    for (let l = depth - 2; l >= 0; l--) sweep(l, items.down)
    keep()
  }
  return best ?? { units, inside, bands }
}

/** Adds the places of an item's neighbours in the next layer, least first: links of one item do not cross. */
function pushEnds(neighbours: readonly number[], position: Int32Array, ends: number[]): void {
  if (neighbours.length === 1) ends.push(position[neighbours[0]!]!)
  else if (neighbours.length > 1) for (const end of neighbours.map(x => position[x]!).sort((a, b) => a - b)) ends.push(end)
}

/**
 * [SP_VIS_02_08] The crossings of the links between two layers — their lower ends in the order of the upper
 * ones, numbers below `places`: the pairs out of order, counted in a Fenwick tree when there is any.
 */
function inversions(ends: readonly number[], places: number): number {
  if (ends.every((end, k) => k === 0 || ends[k - 1]! <= end)) return 0
  const tree = new Int32Array(places + 1)
  let total = 0
  let top = -1
  for (let k = 0; k < ends.length; k++) {
    const end = ends[k]!
    if (end >= top) top = end
    else {
      let before = 0
      for (let i = end + 1; i > 0; i -= i & -i) before += tree[i]!
      total += k - before
    }
    for (let i = end + 1; i <= places; i += i & -i) tree[i]!++
  }
  return total
}

/** What every step of one direction's layout reads: the graph, its items and order, the axes. */
type Steps = {
  g: Graph
  items: Items
  order: Order
  back: readonly boolean[]
  right: boolean
  depth: number
  base: number
  look(item: number): NodeLook | null
  mainSize(item: number): number
  /** A node's side its ports stand on: step 6 makes room for them. */
  crossSize(item: number): number
  /** A point from its main and cross coordinates. */
  pt(main: number, cross: number): Point
  /** A label's width with its plate, measured once per text. */
  labelWidth(text: string): number
  /** The extent of a label along the main axis (its width for `right`, its height for `down`) and across. */
  labelMain(text: string): number
  labelCross(text: string): number
  /** Each layer's extent along the main axis: its thickest node, or the labels of its loops when they need more. */
  thick: readonly number[]
  /** [SP_VIS_DEC_26] What the labels of a node's loops take across beside it: before it (`right`), after it (`down`). */
  roomBefore(item: number): number
  roomAfter(item: number): number
  /** The label of each labelled loop by its edge, from its node's top left corner. */
  loopLabels: ReadonlyMap<number, Rect>
}

function stepsOf(g: Graph, items: Items, order: Order, back: readonly boolean[], direction: Direction): Steps {
  const right = direction === 'right'
  const look = (item: number): NodeLook | null => (item < items.n ? g.looks[item]! : null)
  const outs = g.ids.map(() => 0)
  const ins = g.ids.map(() => 0)
  for (const e of g.edges) {
    if (e.from === e.to) continue
    outs[e.from]!++
    ins[e.to]!++
  }
  const widths = new Map<string, number>()
  const width = (text: string): number => {
    let w = widths.get(text)
    if (w === undefined) widths.set(text, (w = labelWidth(text)))
    return w
  }
  const mainSize = (item: number): number => {
    const l = look(item)
    return l ? (right ? l.w : l.h) : 0
  }
  const crossSize = (item: number): number => {
    const l = look(item)
    return l ? Math.max(right ? l.h : l.w, PORT_STEP * (Math.max(outs[item]!, ins[item]!) + 1)) : 0
  }
  // The labelled loops of each node that has them, with their labels' widths.
  const looped = new Map<number, { edges: number[]; widths: number[] }>()
  g.edges.forEach((e, k) => {
    if (e.from !== e.to || e.label === null) return
    const own = looped.get(e.from) ?? { edges: [], widths: [] }
    own.edges.push(k)
    own.widths.push(width(e.label))
    looped.set(e.from, own)
  })
  const thick = order.units.map(() => 0)
  for (let v = 0; v < items.n; v++) {
    const own = looped.get(v)
    const labels = !own ? 0 : right ? Math.max(...own.widths) : own.widths.length * LABEL_H
    thick[items.layerOf[v]!] = Math.max(thick[items.layerOf[v]!]!, mainSize(v), labels)
  }
  const loopLabels = new Map<number, Rect>()
  const rooms = new Map<number, number>()
  for (const [v, own] of looped) {
    const r: Rect = { x: 0, y: 0, w: right ? mainSize(v) : crossSize(v), h: right ? crossSize(v) : mainSize(v) }
    const { rects, room } = labelsAtLoop(r, g.looks[v]!.shape, right, thick[items.layerOf[v]!]!, own.widths)
    own.edges.forEach((k, i) => loopLabels.set(k, rects[i]!))
    rooms.set(v, room)
  }
  return {
    g, items, order, back, right, depth: order.units.length, base: LAYER_GAP[direction], look, mainSize, crossSize, thick, loopLabels,
    roomBefore: item => (right ? rooms.get(item) ?? 0 : 0),
    roomAfter: item => (right ? 0 : rooms.get(item) ?? 0),
    pt: (m, c) => (right ? { x: m, y: c } : { x: c, y: m }),
    labelWidth: width,
    labelMain: text => (right ? width(text) : LABEL_H),
    labelCross: text => (right ? LABEL_H : width(text)),
  }
}

/**
 * [SP_VIS_02_08] [SP_VIS_DEC_26] Step 9: the labels of the loops of a node `r` in a layer `thick` long, by their widths,
 * and the room they take across beside it. They stand within the layer, where a foreign line runs only through its own
 * point: for `down` right of the loop, one under another from the loop's height; for `right` over the node, one above
 * another — left of the loop when they fit in the layer there, else above its arc.
 */
function labelsAtLoop(r: Rect, shape: Shape, right: boolean, thick: number, widths: readonly number[]): { rects: Rect[]; room: number } {
  const [top, side] = loopEnds(r, shape)
  const tall = widths.length * LABEL_H
  const widest = Math.max(...widths)
  if (!right) {
    const x = Math.max(side.x + LOOP_REACH, r.w) + BESIDE
    const y = Math.min(Math.max(side.y - LABEL_H / 2, 0), (r.h + thick) / 2 - tall)
    return { rects: widths.map((w, i) => ({ x, y: y + i * LABEL_H, w, h: LABEL_H })), room: x + widest - r.w }
  }
  // The layer's column from the node's left side: the node stands in its middle.
  const from = (r.w - thick) / 2
  const to = from + thick
  const end = top.x - BESIDE
  const left = end - widest >= from
  const foot = (left ? 0 : Math.min(0, top.y - LOOP_REACH)) - 1
  const at = (w: number): number => (left ? end - w : Math.max(from, Math.min((top.x + side.x + LOOP_REACH - w) / 2, to - w)))
  return { rects: widths.map((w, i) => ({ x: at(w), y: foot - (i + 1) * LABEL_H, w, h: LABEL_H })), room: tall - foot }
}

/** Places across: each item's, and where each layer ends (the frame of a band that passes it too). */
type Across = { at: number[]; ends: number[] }

/**
 * [SP_VIS_02_08] [SP_VIS_DEC_23] Step 7: places along the cross axis. In a band the items of a layer stand
 * packed, centred on the band's longest layer; a band is as wide in every layer of its span. Units keep
 * their gaps — a band, its frame's padding and, for `right`, the group's label — and each stands midway
 * between the least and the greatest place the gaps leave it: a layer without bands is centred.
 */
function crossPlaces(s: Steps): Across {
  const { n, layerOf, spans } = s.items
  const { units, inside, bands } = s.order
  const count = layerOf.length
  // What the loop labels of a band's outer members take beyond it: its frame is that much wider, its place is not.
  const beyond: { before: number; after: number }[] = []
  /** How far the frame of a band reaches out of it on either side. */
  const padBefore = (band: number): number => FRAME_PAD + beyond[band]!.before + (s.right ? GROUP_LABEL_H : 0)
  const padAfter = (band: number): number => FRAME_PAD + beyond[band]!.after
  const gap = (a: number, b: number): number => {
    // The labels of a node's loops keep POINT_GAP from the next unit.
    const room = s.roomAfter(a) + s.roomBefore(b)
    const apart = Math.max(a < n && b < n ? NODE_GAP : POINT_GAP, room > 0 ? room + POINT_GAP : 0)
    return apart + (a < 0 ? padAfter(bandUnit(a)) : 0) + (b < 0 ? padBefore(bandUnit(b)) : 0)
  }
  const at = new Array<number>(count).fill(0)
  const widths = inside.map((layers, band) => {
    const lengths = layers.map(own => {
      let c = 0
      own.forEach((item, k) => {
        if (k > 0) c += gap(own[k - 1]!, item)
        at[item] = c
        c += s.crossSize(item)
      })
      return c
    })
    const width = Math.max(...lengths)
    beyond[band] = { before: 0, after: 0 }
    layers.forEach((own, k) => {
      if (own.length === 0) return
      const spare = (width - lengths[k]!) / 2
      for (const item of own) at[item]! += spare
      beyond[band]!.before = Math.max(beyond[band]!.before, s.roomBefore(own[0]!) - spare)
      beyond[band]!.after = Math.max(beyond[band]!.after, s.roomAfter(own[own.length - 1]!) - spare)
    })
    return width
  })
  /** A unit's index among the places: the items, then the bands. */
  const slot = (u: number): number => (u >= 0 ? u : count + bandUnit(u))
  const sizeOf = (u: number): number => (u >= 0 ? s.crossSize(u) : widths[bandUnit(u)]!)
  // The least place of every unit: layers packed up to each band in turn, the band at the farthest of them.
  const pack = (layers: readonly number[][], order: readonly number[], apart: (a: number, b: number) => number): { start: Float64Array; end: number[] } => {
    const start = new Float64Array(count + widths.length)
    const end = layers.map(() => 0)
    const done = layers.map(() => 0)
    /** Packs a layer's units before `stop`; where `stop` may begin. */
    const upTo = (l: number, stop: number | null): number => {
      const layer = layers[l]!
      for (let k = done[l]!; k < layer.length; k++) {
        const u = layer[k]!
        const from = k === 0 ? 0 : end[l]! + apart(layer[k - 1]!, u)
        if (u === stop) return from
        start[slot(u)] = from
        end[l] = from + sizeOf(u)
        done[l] = k + 1
      }
      return 0
    }
    for (const band of order) {
      const { lo, hi } = spans[band]!
      let from = 0
      for (let l = lo; l <= hi; l++) from = Math.max(from, upTo(l, bandUnit(band)))
      start[slot(bandUnit(band))] = from
      for (let l = lo; l <= hi; l++) {
        end[l] = from + widths[band]!
        done[l]!++
      }
    }
    layers.forEach((_, l) => upTo(l, null))
    return { start, end }
  }
  const low = pack(units, bands, gap)
  const length = Math.max(0, ...low.end)
  if (spans.length === 0) {
    // Every layer centred: the sum of the general case, in the order of operations that keeps its roundings.
    units.forEach((layer, l) => {
      for (const u of layer) at[u] = low.start[u]! + (length - low.end[l]!) / 2
    })
    return { at, ends: units.map(layer => at[layer[layer.length - 1]!]! + s.crossSize(layer[layer.length - 1]!)) }
  }
  // The same from the far side: what is left after each unit.
  const rest = pack(units.map(layer => [...layer].reverse()), [...bands].reverse(), (a, b) => gap(b, a))
  const startOf = (u: number): number => (low.start[slot(u)]! + length - rest.start[slot(u)]! - sizeOf(u)) / 2
  inside.forEach((layers, band) => {
    const from = startOf(bandUnit(band))
    for (const own of layers) for (const item of own) at[item]! += from
  })
  const ends = units.map(layer => {
    for (const u of layer) if (u >= 0) at[u] = startOf(u)
    const last = layer[layer.length - 1]!
    return startOf(last) + sizeOf(last) + (last < 0 ? padAfter(bandUnit(last)) : 0)
  })
  return { at, ends }
}

type Ports = { out: Map<number, number>; in: Map<number, number> }

/**
 * [SP_VIS_02_08] Step 8: ports spread evenly on a side in the order of the other end; a port an edge comes
 * in by steps aside from a line that leaves the layer before at the same place (`portsApart`).
 */
function portsOf(s: Steps, crossAt: readonly number[]): Ports {
  type End = { edge: number; other: number }
  const outs: End[][] = s.g.ids.map(() => [])
  const ins: End[][] = s.g.ids.map(() => [])
  const center = (item: number): number => crossAt[item]! + s.crossSize(item) / 2
  s.g.edges.forEach((e, k) => {
    if (e.from === e.to) return
    const chain = s.items.chains[k]
    outs[e.from]!.push({ edge: k, other: chain ? center(chain[1]!) : Infinity })
    ins[e.to]!.push({ edge: k, other: chain ? center(chain[chain.length - 2]!) : Infinity })
  })
  const ports: Ports = { out: new Map(), in: new Map() }
  const spread = (ends: End[], node: number, into: Map<number, number>): void => {
    ends.sort((a, b) => a.other - b.other || a.edge - b.edge)
    ends.forEach((end, i) => into.set(end.edge, crossAt[node]! + (s.crossSize(node) * (i + 1)) / (ends.length + 1)))
  }
  outs.forEach((ends, v) => spread(ends, v, ports.out))
  ins.forEach((ends, v) => spread(ends, v, ports.in))
  portsApart(s, crossAt, ports)
  return ports
}

/**
 * [SP_VIS_02_08] Step 8: where an edge comes in at the place across (± 1) at which another leaves into the same gap, the
 * two would share a stretch: the port moves towards its source by TURN_STEP, or by a third of the step between the
 * node's ports when that is less, so two neighbours moved to each other stay apart. An edge straight in that
 * gap stays.
 */
function portsApart(s: Steps, crossAt: readonly number[], ports: Ports): void {
  const begins = (chain: readonly number[], k: number, i: number): number => (i === 0 ? ports.out.get(k)! : crossAt[chain[i]!]!)
  const leaving = new Map<number, number[]>()
  s.items.chains.forEach((chain, k) => {
    for (let i = 0; chain && i + 1 < chain.length; i++) {
      const gap = s.items.layerOf[chain[i]!]!
      const list = leaving.get(gap)
      if (list) list.push(begins(chain, k, i))
      else leaving.set(gap, [begins(chain, k, i)])
    }
  })
  for (const list of leaving.values()) list.sort((a, b) => a - b)
  const entering = s.g.ids.map(() => 0)
  for (const e of s.g.edges) if (e.from !== e.to) entering[e.to]!++
  s.items.chains.forEach((chain, k) => {
    if (!chain) return
    const to = chain[chain.length - 1]!
    const from = begins(chain, k, chain.length - 2)
    const port = ports.in.get(k)!
    if (Math.abs(from - port) <= 1 || !hasWithin(leaving.get(s.items.layerOf[to]! - 1)!, port - 1, port + 1)) return
    const step = Math.min(TURN_STEP, s.crossSize(to) / (entering[to]! + 1) / 3)
    ports.in.set(k, from < port ? port - step : port + step)
  })
}

/** True when a sorted list holds a number from `lo` to `hi`. */
function hasWithin(sorted: readonly number[], lo: number, hi: number): boolean {
  let a = 0
  let b = sorted.length
  while (a < b) {
    const mid = (a + b) >> 1
    if (sorted[mid]! < lo) a = mid + 1
    else b = mid
  }
  return a < sorted.length && sorted[a]! <= hi
}

/** A forward edge's crossing of one gap (gap l lies after layer l), with its cross ends. */
type Link = { edge: number; gap: number; a: number; b: number }

/** Links of forward edges in edge order, one per gap they cross; `of` finds one by `<edge>/<gap>`. */
function linksOf(s: Steps, crossAt: readonly number[], ports: Ports): { list: Link[]; of: Map<string, Link> } {
  const list: Link[] = []
  const of = new Map<string, Link>()
  s.items.chains.forEach((chain, k) => {
    if (!chain) return
    const at = (i: number): number => (i === 0 ? ports.out.get(k)! : i === chain.length - 1 ? ports.in.get(k)! : crossAt[chain[i]!]!)
    for (let i = 1; i < chain.length; i++) {
      const link = { edge: k, gap: s.items.layerOf[chain[i - 1]!]!, a: at(i - 1), b: at(i) }
      list.push(link)
      of.set(`${k}/${link.gap}`, link)
    }
  })
  return { list, of }
}

/** A label waiting for its place in a gap: its cross interval and its extent along the main axis. */
type Wanted = { edge: number; lo: number; hi: number; main: number }
type Tracks = { sizes: number[]; edges: Map<number, number> }

/**
 * [SP_VIS_02_08] Steps 7 and 9: the labels of one gap in tracks — a track holds labels (with the turn of
 * their edge) whose cross intervals do not meet; each track adds the widest label + 16 (`right`) or 24
 * (`down`) to the gap, so no two labels overlap and every label is seen whole (§05_05).
 */
function tracksOf(wanted: Wanted[], extra: (main: number) => number): Tracks {
  wanted.sort((p, q) => p.lo - q.lo || p.edge - q.edge)
  const ends: number[] = []
  const sizes: number[] = []
  const edges = new Map<number, number>()
  // Each label takes the lowest-numbered track whose end it starts after: busy tracks wait by their end,
  // free ones by their number (the lows only grow, so a freed track stays free until taken).
  const busy = new Heap<number>((a, b) => ends[a]! - ends[b]! || a - b)
  const free = new Heap<number>((a, b) => a - b)
  for (const w of wanted) {
    while (busy.size > 0 && ends[busy.peek()!]! <= w.lo) free.push(busy.pop()!)
    let t = free.pop()
    if (t === undefined) {
      t = ends.length
      ends.push(-Infinity)
      sizes.push(0)
    }
    ends[t] = w.hi + LABEL_SPACE
    sizes[t] = Math.max(sizes[t]!, extra(w.main))
    edges.set(w.edge, t)
    busy.push(t)
  }
  return { sizes, edges }
}

/** A binary heap: the least item by the order first. */
class Heap<T> {
  private items: T[] = []
  constructor(private before: (a: T, b: T) => number) {}
  get size(): number {
    return this.items.length
  }
  peek(): T | undefined {
    return this.items[0]
  }
  push(item: T): void {
    const a = this.items
    a.push(item)
    for (let i = a.length - 1; i > 0;) {
      const up = (i - 1) >> 1
      if (this.before(a[i]!, a[up]!) >= 0) break
      ;[a[i], a[up]] = [a[up]!, a[i]!]
      i = up
    }
  }
  pop(): T | undefined {
    const a = this.items
    const top = a[0]
    const last = a.pop()
    if (a.length > 0 && last !== undefined) {
      a[0] = last
      for (let i = 0; ;) {
        const l = 2 * i + 1
        const r = l + 1
        let m = i
        if (l < a.length && this.before(a[l]!, a[m]!) < 0) m = l
        if (r < a.length && this.before(a[r]!, a[m]!) < 0) m = r
        if (m === i) break
        ;[a[i], a[m]] = [a[m]!, a[i]!]
        i = m
      }
    }
    return top
  }
}

/**
 * [SP_VIS_02_08] Labels by gap: a forward edge's in the middle gap of its span, with the whole turn there.
 */
function labelTracks(s: Steps, crossAt: readonly number[], links: Map<string, Link>): Map<number, Tracks> {
  const wanted = new Map<number, Wanted[]>()
  const want = (gap: number, w: Wanted): void => {
    const list = wanted.get(gap)
    if (list) list.push(w)
    else wanted.set(gap, [w])
  }
  s.g.edges.forEach((e, k) => {
    if (e.label === null || s.back[k] || e.from === e.to) return
    const main = s.labelMain(e.label)
    const half = s.labelCross(e.label) / 2
    const span = s.items.layerOf[e.to]! - s.items.layerOf[e.from]!
    const link = links.get(`${k}/${s.items.layerOf[e.from]! + Math.floor((span - 1) / 2)}`)!
    const mid = (link.a + link.b) / 2
    want(link.gap, { edge: k, lo: Math.min(link.a, link.b, mid - half), hi: Math.max(link.a, link.b, mid + half), main })
  })
  const tracks = new Map<number, Tracks>()
  for (const [gap, list] of wanted) tracks.set(gap, tracksOf(list, m => (s.right ? m + LABEL_MARGIN : LABEL_EXTRA_DOWN)))
  return tracks
}

/** Links that turn in the zone of free turns: neither labelled in a track nor straight. */
function isFree(link: Link, tracks: ReadonlyMap<number, Tracks>): boolean {
  return !tracks.get(link.gap)?.edges.has(link.edge) && Math.abs(link.a - link.b) >= 0.01
}

/** [SP_VIS_02_08] Step 7: the layers along the main axis and the zones of each gap. */
type Gaps = {
  start: number[]
  thick: readonly number[]
  /** Per layer: the band of a group label before it (`down`, the group's top layer); else 0. */
  band: number[]
  /** Where a gap begins: after its layer. */
  begin(gap: number): number
  /** The zone of free turns of a gap: from, size. */
  free(gap: number): [number, number]
  /** The main coordinate of a label track's middle. */
  trackAt(gap: number, t: number): number
}

/**
 * [SP_VIS_02_08] Step 7: a gap is its zones, each in its own place — the legs of back edges after the
 * layer (8, then 6 apart, at least 16), the free turns (max(base − 32, 6 × (turns + 1))), the label
 * tracks, the legs before the next layer, and for `down` the band of a group label before a group's top
 * layer; with none of these the gap is the base one.
 */
function gapsOf(s: Steps, links: readonly Link[], tracks: ReadonlyMap<number, Tracks>): Gaps {
  const { depth, base } = s
  const legsA = new Array<number>(depth).fill(0)
  const legsB = new Array<number>(depth).fill(0)
  s.g.edges.forEach((e, k) => {
    if (!s.back[k] || e.from === e.to) return
    legsA[s.items.layerOf[e.from]!]!++
    legsB[s.items.layerOf[e.to]!]!++
  })
  const band = new Array<number>(depth).fill(0)
  if (!s.right) for (const span of s.items.spans) band[span.lo] = FRAME_PAD + GROUP_LABEL_H
  const turns = new Map<number, number>()
  for (const link of links) if (isFree(link, tracks)) turns.set(link.gap, (turns.get(link.gap) ?? 0) + 1)
  const trackSum = (gap: number): number => (tracks.get(gap)?.sizes ?? []).reduce((a, x) => a + x, 0)
  const legZone = (count: number): number => Math.max(GAP_PAD, LEG_FIRST + LEG_STEP * count)
  const padA = (l: number): number => legZone(legsA[l]!)
  const freeSize = (l: number): number => Math.max(base - 2 * GAP_PAD, TURN_STEP * ((turns.get(l) ?? 0) + 1))
  const { thick } = s
  const start: number[] = []
  // Before the first layer: the legs into it, the band of a group label.
  let main = depth === 0 ? 0 : (legsB[0]! > 0 ? legZone(legsB[0]!) : 0) + band[0]!
  for (let l = 0; l < depth; l++) {
    start.push(main)
    main += thick[l]!
    if (l + 1 < depth) main += padA(l) + freeSize(l) + trackSum(l) + legZone(legsB[l + 1]!) + band[l + 1]!
  }
  const begin = (gap: number): number => start[gap]! + thick[gap]!
  // Where each track of a gap begins, from the start of the tracks.
  const before = new Map<number, number[]>()
  for (const [gap, t] of tracks) {
    const sums = [0]
    for (const size of t.sizes) sums.push(sums[sums.length - 1]! + size)
    before.set(gap, sums)
  }
  return {
    start, thick, band, begin,
    free: gap => [begin(gap) + padA(gap), freeSize(gap)],
    trackAt: (gap, t) => begin(gap) + padA(gap) + freeSize(gap) + before.get(gap)![t]! + tracks.get(gap)!.sizes[t]! / 2,
  }
}

/** The main coordinate of an item: centred in its layer's thickness. */
function mainAt(s: Steps, gaps: Gaps, item: number): number {
  const l = s.items.layerOf[item]!
  return gaps.start[l]! + (gaps.thick[l]! - s.mainSize(item)) / 2
}

/**
 * [SP_VIS_02_08] Step 8: the free turns of a gap in order: a link that leaves at the place across (± 1) another comes
 * in at turns before it, so the two share no stretch; for the rest the order of `list` stays. One pair of a ring of such
 * links is out of order.
 */
function leaveFirst(list: readonly Link[]): Link[] {
  const leaving = new Map<number, Link[]>()
  for (const link of list) {
    const key = Math.round(link.a)
    const same = leaving.get(key)
    if (same) same.push(link)
    else leaving.set(key, [link])
  }
  const seen = new Set<Link>()
  const out: Link[] = []
  // As deep as the links of one gap at most: one of each edge, MAX_FLOW_EDGES.
  const put = (link: Link): void => {
    if (seen.has(link)) return
    seen.add(link)
    const key = Math.round(link.b)
    for (const other of [key - 1, key, key + 1].flatMap(k => leaving.get(k) ?? [])) {
      if (Math.abs(other.a - link.b) <= 1) put(other)
    }
    out.push(link)
  }
  list.forEach(put)
  return out
}

/** [SP_VIS_02_08] Step 8: where each link turns — a labelled one in its label's track, the others spread over the zone of free turns. */
function channelsOf(s: Steps, links: readonly Link[], tracks: ReadonlyMap<number, Tracks>, gaps: Gaps): Map<Link, number> {
  const channel = new Map<Link, number>()
  const free = new Map<number, Link[]>()
  for (const link of links) {
    const t = tracks.get(link.gap)?.edges.get(link.edge)
    if (t !== undefined) channel.set(link, gaps.trackAt(link.gap, t))
    else if (isFree(link, tracks)) {
      const list = free.get(link.gap)
      if (list) list.push(link)
      else free.set(link.gap, [link])
    }
  }
  for (const [gap, list] of free) {
    const [lo, size] = gaps.free(gap)
    list.sort((p, q) => Math.min(p.a, p.b) - Math.min(q.a, q.b) || Math.max(p.a, p.b) - Math.max(q.a, q.b) || p.edge - q.edge)
    leaveFirst(list).forEach((link, i) => channel.set(link, lo + (size * (i + 1)) / (list.length + 1)))
  }
  return channel
}

/** [SP_VIS_02_08] Step 8: where a line at a port meets the outline of its node, along the main axis: on the far side (`out`) or the near one. */
function meetsAt(s: Steps, rects: readonly Rect[], v: number, port: number, out: boolean): number {
  const r = rects[v]!
  const depth = outlineDepth(s.g.looks[v]!.shape, r, s.right, port)
  const near = s.right ? r.x : r.y
  return out ? near + s.mainSize(v) - depth : near + depth
}

/** [SP_VIS_02_08] Step 9: a place for a label: its middle, and whether the label stands beside its line, not on it. */
type Place = { at: Point; beside: boolean }

/** Pays a cost from a label's share of the budget; false — the share does not hold it. */
type Pay = (cost: number) => boolean

/**
 * A label to place (step 9): its edge, its home in the track, the places to try first in order (its home among them),
 * then the places along its edge (made only when the search reaches them), its own line.
 */
type LabelJob = { edge: number; text: string; home: Point; first: Place[]; along: (pay: Pay) => Place[]; path: Point[] }

/**
 * [SP_VIS_02_08] Step 9: the places along an edge for a label of width `w`, the nearest to its home first, at most
 * MAX_LABEL_PLACES: on every stretch at even steps of LABEL_STEP or less, ends included, on the line and on both sides
 * of it. They are paid before they are made; none when the label's share does not hold them.
 */
function placesAlong(path: readonly Point[], home: Point, w: number, pay: Pay): Place[] {
  const ps = cornersOf(path)
  const stepsOn = (i: number): number => Math.ceil(dist(ps[i - 1]!, ps[i]!) / LABEL_STEP)
  let count = 0
  for (let i = 1; i < ps.length; i++) count += 3 * (stepsOn(i) + 1)
  if (!pay(count)) return []
  const places: { place: Place; far: number }[] = []
  const add = (x: number, y: number, beside: boolean): void => {
    places.push({ place: { at: { x, y }, beside }, far: dist({ x, y }, home) })
  }
  for (let i = 1; i < ps.length; i++) {
    const a = ps[i - 1]!
    const b = ps[i]!
    const steps = stepsOn(i)
    const upright = Math.abs(a.x - b.x) < 0.01
    const dx = upright ? w / 2 + BESIDE : 0
    const dy = upright ? 0 : LABEL_H / 2 + BESIDE
    for (let k = 0; k <= steps; k++) {
      const x = a.x + ((b.x - a.x) * k) / steps
      const y = a.y + ((b.y - a.y) * k) / steps
      add(x, y, false)
      add(x + dx, y + dy, true)
      add(x - dx, y - dy, true)
    }
  }
  return places.sort((p, q) => p.far - q.far).slice(0, MAX_LABEL_PLACES).map(p => p.place)
}

/**
 * [SP_VIS_02_08] Step 8: forward edges from the source's far side through the gaps and the points to the
 * target's near side; a labelled one gets its label job: the middle of its turn, then beside the far and the near bend of
 * the turn, then the places along the edge.
 */
function forwardRoutes(s: Steps, rects: readonly Rect[], links: readonly Link[], ports: Ports, tracks: ReadonlyMap<number, Tracks>, gaps: Gaps, channel: ReadonlyMap<Link, number>):
  { edges: RoutedEdge[]; jobs: LabelJob[] } {
  const edges: RoutedEdge[] = []
  const jobs: LabelJob[] = []
  const n = s.items.n
  let linkAt = 0
  s.g.edges.forEach((e, k) => {
    const chain = s.items.chains[k]
    if (!chain) return
    const pts: Point[] = [s.pt(meetsAt(s, rects, e.from, ports.out.get(k)!, true), ports.out.get(k)!)]
    let home: Point | null = null
    let bends: Place[] = []
    for (let i = 1; i < chain.length; i++) {
      const link = links[linkAt++]!
      const before = chain[i - 1]!
      const after = chain[i]!
      const l = s.items.layerOf[before]!
      if (before >= n) pts.push(s.pt(gaps.start[l]! + gaps.thick[l]!, link.a))
      const ch = channel.get(link)
      if (ch !== undefined) {
        pts.push(s.pt(ch, link.a), s.pt(ch, link.b))
        if (e.label !== null && tracks.get(l)?.edges.has(k)) {
          home = s.pt(ch, (link.a + link.b) / 2)
          const off = BESIDE + s.labelCross(e.label) / 2
          bends = [Math.max(link.a, link.b) + off, Math.min(link.a, link.b) - off].map(c => ({ at: s.pt(ch, c), beside: true }))
        }
      }
      pts.push(s.pt(after >= n ? gaps.start[l + 1]! : meetsAt(s, rects, after, link.b, false), link.b))
    }
    if (home && e.label !== null) {
      const at: Point = home
      const w = s.labelWidth(e.label)
      jobs.push({ edge: edges.length, text: e.label, home, first: [{ at, beside: false }, ...bends], along: pay => placesAlong(pts, at, w, pay), path: pts })
    }
    edges.push(routed(s.g, e, 'forward', pts))
  })
  return { edges, jobs }
}

/**
 * [SP_VIS_02_08] Step 8: self-loops — a small arc at the top right corner of the shape, out of the right
 * side and into the top, the arrowhead pointing down; the label at its own place beside it (`labelsAtLoop`).
 * Gives the labels by node.
 */
function loopRoutes(s: Steps, rects: readonly Rect[], edges: RoutedEdge[]): Rect[][] {
  const labels: Rect[][] = s.g.ids.map(() => [])
  s.g.edges.forEach((e, k) => {
    if (e.from !== e.to) return
    const r = rects[e.from]!
    const [top, side] = loopEnds(r, s.g.looks[e.from]!.shape)
    const edge = routed(s.g, e, 'loop', [side, { x: side.x + LOOP, y: side.y }, { x: top.x, y: top.y - LOOP }, top])
    const label = s.loopLabels.get(k)
    if (label) {
      edge.labelRect = { ...label, x: r.x + label.x, y: r.y + label.y }
      labels[e.from]!.push(edge.labelRect)
    }
    edges.push(edge)
  })
  return labels
}

/** The back edges in the order their legs and lanes are given: shorter spans first, then by edge. */
function backOrder(s: Steps): { e: Edge; k: number }[] {
  const span = (e: Edge): number => s.items.layerOf[e.from]! - s.items.layerOf[e.to]!
  return s.g.edges
    .map((e, k) => ({ e, k }))
    .filter(({ e, k }) => s.back[k] && e.from !== e.to)
    .sort((p, q) => span(p.e) - span(q.e) || p.k - q.k)
}

/**
 * [SP_VIS_02_08] Step 8: the legs of back edges — in the leg zones of the gap after the source and before
 * the target, 8 from the layer, then 6 apart — known before the labels, which keep off them: each as a
 * line from the port to the far side of the drawing (`far`), where the lane will lie.
 */
function backLegs(s: Steps, rects: readonly Rect[], ports: Ports, gaps: Gaps, far: number): { at: Map<number, [number, number]>; paths: Point[][] } {
  const counts = new Map<string, number>()
  const leg = (key: string): number => {
    const k = counts.get(key) ?? 0
    counts.set(key, k + 1)
    return LEG_FIRST + LEG_STEP * k
  }
  const at = new Map<number, [number, number]>()
  const paths: Point[][] = []
  for (const { e, k } of backOrder(s)) {
    const lu = s.items.layerOf[e.from]!
    const lv = s.items.layerOf[e.to]!
    const legA = gaps.start[lu]! + gaps.thick[lu]! + leg(`a${lu}`)
    const legB = gaps.start[lv]! - gaps.band[lv]! - leg(`b${lv}`)
    at.set(k, [legA, legB])
    paths.push([s.pt(meetsAt(s, rects, e.from, ports.out.get(k)!, true), ports.out.get(k)!), s.pt(legA, ports.out.get(k)!), s.pt(legA, far)])
    paths.push([s.pt(legB, far), s.pt(legB, ports.in.get(k)!), s.pt(meetsAt(s, rects, e.to, ports.in.get(k)!, false), ports.in.get(k)!)])
  }
  return { at, paths }
}

/**
 * [SP_VIS_02_08] [SP_VIS_DEC_23] Step 10: a frame around the members and the labels of their loops, padded 12, room for
 * its label on top; the group's band keeps every other node and frame out of it. The label sits inside by 10, cut to the
 * frame's width − 20.
 */
function framesOf(s: Steps, rects: readonly Rect[], labels: readonly Rect[][], gaps: Gaps, theme: Theme): GroupFrame[] {
  return s.g.groups.map((group, gi) => {
    const b = bounds(group.members.flatMap(v => [rects[v]!, ...labels[v]!]))!
    const top = FRAME_PAD + GROUP_LABEL_H
    const rect = { x: b.x - FRAME_PAD, y: b.y - top, w: b.w + 2 * FRAME_PAD, h: b.h + FRAME_PAD + top }
    // `right`: the label ends with the column of the group's first layer, so it never reaches a gap.
    const first = s.items.spans[gi]!.lo
    const end = s.right ? gaps.start[first]! + gaps.thick[first]! + FRAME_PAD - GROUP_LABEL_INSET : Infinity
    return { label: group.label, color: paletteColor(theme, gi), rect, labelRect: groupLabelRect(group.label, rect, end), members: group.members.map(v => s.g.ids[v]!) }
  })
}

/**
 * [SP_VIS_02_08] Step 10: where a group's label text goes on its frame: inside by 10, its width at
 * most the frame's − 20 and, for `right`, ending by `end`.
 */
function groupLabelRect(label: string, r: Rect, end: number): Rect | null {
  if (label === '') return null
  const x = r.x + GROUP_LABEL_INSET
  const w = Math.max(0, Math.min(textWidth(label, GROUP_LABEL_SIZE), r.w - 2 * GROUP_LABEL_INSET, end - x))
  return { x, y: r.y + 2, w, h: GROUP_LABEL_H - 4 }
}

/** The cells of the grid a box covers: what putting it in, or looking near it, costs. */
function cellsOf(box: Rect): number {
  return (Math.floor((box.x + box.w) / CELL) - Math.floor(box.x / CELL) + 1) * (Math.floor((box.y + box.h) / CELL) - Math.floor(box.y / CELL) + 1)
}

/** The box of a segment. */
function boxOf(a: Point, b: Point): Rect {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }
}

/** A uniform grid of what the label search must keep off: rectangles and segments, by cell. */
class Grid {
  private cells = new Map<number, number[]>()
  readonly rects: Rect[] = []
  readonly segs: [Point, Point][] = []
  /** Ids ≥ 0 are rectangles, < 0 segments (−1 − index). */
  private put(box: Rect, id: number): void {
    const x0 = Math.floor(box.x / CELL)
    const x1 = Math.floor((box.x + box.w) / CELL)
    const y0 = Math.floor(box.y / CELL)
    const y1 = Math.floor((box.y + box.h) / CELL)
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const key = cx * 1_000_003 + cy
        const list = this.cells.get(key)
        if (list) list.push(id)
        else this.cells.set(key, [id])
      }
    }
  }
  rect(r: Rect): number {
    this.rects.push(r)
    this.put(r, this.rects.length - 1)
    return this.rects.length - 1
  }
  seg(a: Point, b: Point): void {
    this.segs.push([a, b])
    this.put(boxOf(a, b), -this.segs.length)
  }
  /** The ids near a rectangle, each once. */
  near(r: Rect): Set<number> {
    const out = new Set<number>()
    const x0 = Math.floor(r.x / CELL)
    const x1 = Math.floor((r.x + r.w) / CELL)
    const y0 = Math.floor(r.y / CELL)
    const y1 = Math.floor((r.y + r.h) / CELL)
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) for (const id of this.cells.get(cx * 1_000_003 + cy) ?? []) out.add(id)
    }
    return out
  }
}

/**
 * [SP_VIS_02_08] Step 9: each label of a forward edge at the first free place among its home (the middle of its turn)
 * and its other places. A place over a node, a placed label, a loop's label, a group label or the home of a label still
 * to place is none, and so is a place beside its line that lies on a foreign segment (an edge or a back edge's leg): the
 * label would read as that line's. The fault of a place: 2 for each foreign segment under the label and for its own
 * arrowhead, 1 for each of its own bends and for each foreign segment nearer than APART to a label beside its line.
 * Free is a fault of 0; none free — the first of the least fault. The search pays from the drawing's budget the cells
 * of its grid (none fit — no search, every label goes home), the cells it looks near, each test and the places it
 * makes along an edge. A label has an equal share of what the labels before it left; with its share spent it takes the
 * best place it looked at, its home when that is none.
 */
function placeLabels(jobs: readonly LabelJob[], edges: RoutedEdge[], obstacles: { rects: Rect[]; paths: Point[][] }, width: (text: string) => number, budget: LayoutBudget): Rect[] {
  // Each label measured once: its plate's width, the rectangle centred at a point.
  const widths = jobs.map(job => width(job.text))
  const rectAt = (j: number, at: Point): Rect => ({ x: at.x - widths[j]! / 2, y: at.y - LABEL_H / 2, w: widths[j]!, h: LABEL_H })
  const homeRects = jobs.map((job, j) => rectAt(j, job.home))
  const placeAll = (rects: readonly Rect[]): Rect[] => {
    jobs.forEach((job, j) => (edges[job.edge]!.labelRect = rects[j]!))
    return [...rects]
  }
  if (jobs.length === 0) return []
  const paths = [...obstacles.paths]
  const pathOfEdge = new Map<number, number>()
  edges.forEach((e, i) => {
    if (e.kind !== 'forward') return
    pathOfEdge.set(i, paths.length)
    paths.push(e.points)
  })
  // The grid costs its cells: when they do not fit in the budget there is no search, every label goes home.
  let cost = 0
  for (const r of [...obstacles.rects, ...homeRects]) cost += cellsOf(r)
  for (const ps of paths) for (let i = 1; i < ps.length; i++) cost += cellsOf(boxOf(ps[i - 1]!, ps[i]!))
  if (cost > budget.tests) return placeAll(homeRects)
  budget.tests -= cost
  const grid = new Grid()
  for (const r of obstacles.rects) grid.rect(r)
  const owner: number[] = []
  paths.forEach((ps, j) => {
    for (let i = 1; i < ps.length; i++) {
      grid.seg(ps[i - 1]!, ps[i]!)
      owner.push(j)
    }
  })
  // Every home is reserved until its label is placed: a label placed elsewhere never takes a later one's home.
  const homes = homeRects.map(r => grid.rect(r))
  const released = new Set<number>()
  const out: Rect[] = []
  jobs.forEach((job, j) => {
    const own = pathOfEdge.get(job.edge)
    const marks = ownMarks(job.path)
    let share = Math.min(1, 2 / (jobs.length - j)) * budget.tests
    const pay: Pay = cost => {
      if (cost > share) return false
      share -= cost
      budget.tests -= cost
      return true
    }
    /** The fault of a place, Infinity for none, counted no further than `least`; null — the share is spent. */
    const faultOf = (r: Rect, apart: number, least: number): number | null => {
      const wide = { x: r.x - apart, y: r.y - apart, w: r.w + 2 * apart, h: r.h + 2 * apart }
      if (!pay(cellsOf(wide))) return null
      let fault = 0
      for (const id of grid.near(wide)) {
        if (!pay(1)) return null
        if (id === homes[j] || released.has(id)) continue
        if (id >= 0) {
          if (overlaps(grid.rects[id]!, r)) return Infinity
        } else if (owner[-1 - id] !== own) {
          const [a, b] = grid.segs[-1 - id]!
          if (crosses(a, b, wide)) fault += apart === 0 ? 2 : crosses(a, b, r) ? Infinity : 1
        }
        if (fault >= least) return fault
      }
      for (const [i, p] of marks.entries()) {
        if (!pay(1)) return null
        if (inside(p, r)) fault += i === marks.length - 1 ? 2 : 1
      }
      return fault
    }
    const home = homeRects[j]!
    let r = home
    let least = Infinity
    /** Looks at a place; true — the search is over. */
    const look = (place: Place): boolean => {
      const candidate = rectAt(j, place.at)
      const fault = faultOf(candidate, place.beside ? APART : 0, least)
      if (fault !== null && fault < least) {
        least = fault
        r = candidate
      }
      return fault === null || fault === 0
    }
    if (!job.first.some(look)) job.along(pay).some(look)
    out.push(r)
    // Placed at home, the reserved rectangle is the label; placed elsewhere, the home is free again.
    if (r.x !== home.x || r.y !== home.y) {
      released.add(homes[j]!)
      grid.rect(r)
    }
    edges[job.edge]!.labelRect = r
  })
  return out
}

/**
 * [SP_VIS_02_08] Step 8: back edges — down a leg in the gap after the source, along a lane beyond the
 * nodes, group frames and labels of the layers they span (and of any layer their label reaches), up a leg
 * in the gap before the target; the label in the middle of the lane.
 */
function backRoutes(s: Steps, rects: readonly Rect[], ports: Ports, gaps: Gaps, crossEnd: readonly number[], legs: Map<number, [number, number]>, placed: readonly Rect[], edges: RoutedEdge[]): void {
  const mainOfRect = (r: Rect): [number, number] => (s.right ? [r.x, r.x + r.w] : [r.y, r.y + r.h])
  const crossOfRect = (r: Rect): number => (s.right ? r.y + r.h : r.x + r.w)
  const lanes: { lo: number; hi: number; at: number; half: number }[] = []
  const routes = new Map<number, { pts: Point[]; anchor: Point | null }>()
  for (const { e, k } of backOrder(s)) {
    const lu = s.items.layerOf[e.from]!
    const lv = s.items.layerOf[e.to]!
    const [legA, legB] = legs.get(k)!
    const half = e.label === null ? 0 : s.labelCross(e.label) / 2
    const mid = (legA + legB) / 2
    const reach = e.label === null ? 0 : s.labelMain(e.label) / 2
    const lo = Math.min(legA, legB, mid - reach)
    const hi = Math.max(legA, legB, mid + reach)
    let edge = -Infinity
    for (let l = 0; l < s.depth; l++) {
      if ((l >= lv && l <= lu) || (gaps.start[l]! < hi && gaps.start[l]! + gaps.thick[l]! > lo)) edge = Math.max(edge, crossEnd[l]!)
    }
    for (const r of placed) {
      const [a, b] = mainOfRect(r)
      if (a < hi && b > lo) edge = Math.max(edge, crossOfRect(r))
    }
    let at = edge + LANE_GAP + half
    for (const lane of lanes) {
      if (lane.lo < hi && lo < lane.hi) at = Math.max(at, lane.at + lane.half + LANE_GAP + half)
    }
    lanes.push({ lo, hi, at, half })
    const pts = [
      s.pt(meetsAt(s, rects, e.from, ports.out.get(k)!, true), ports.out.get(k)!),
      s.pt(legA, ports.out.get(k)!),
      s.pt(legA, at),
      s.pt(legB, at),
      s.pt(legB, ports.in.get(k)!),
      s.pt(meetsAt(s, rects, e.to, ports.in.get(k)!, false), ports.in.get(k)!),
    ]
    routes.set(k, { pts, anchor: e.label === null ? null : s.pt(mid, at) })
  }
  s.g.edges.forEach((e, k) => {
    const route = routes.get(k)
    if (!route) return
    const edge = routed(s.g, e, 'back', route.pts)
    if (route.anchor && e.label !== null) edge.labelRect = labelRect(e.label, route.anchor)
    edges.push(edge)
  })
}

/** The layout moved to start at MARGIN, with its size. */
function normalized(direction: Direction, nodes: PlacedNode[], edges: RoutedEdge[], frames: GroupFrame[]): FlowLayout {
  const box = bounds(
    [...nodes.map(n => n.rect), ...edges.flatMap(e => (e.labelRect ? [e.labelRect] : [])), ...frames.map(f => f.rect)],
    edges.flatMap(e => e.points),
  )!
  const dx = MARGIN - box.x
  const dy = MARGIN - box.y
  const move = (p: Point): Point => ({ x: p.x + dx, y: p.y + dy })
  const moveRect = (r: Rect): Rect => ({ ...r, x: r.x + dx, y: r.y + dy })
  return {
    direction,
    w: box.w + 2 * MARGIN,
    h: box.h + 2 * MARGIN,
    nodes: nodes.map(node => ({ ...node, rect: moveRect(node.rect) })),
    edges: edges.map(e => ({ ...e, points: e.points.map(move), labelRect: e.labelRect ? moveRect(e.labelRect) : null })),
    frames: frames.map(f => ({ ...f, rect: moveRect(f.rect), labelRect: f.labelRect ? moveRect(f.labelRect) : null })),
  }
}

/** [SP_VIS_02_08] Steps 7–10 in one direction: the steps in their order. */
function place(g: Graph, items: Items, order: Order, back: readonly boolean[], direction: Direction, theme: Theme, budget: LayoutBudget): FlowLayout {
  const s = stepsOf(g, items, order, back, direction)
  const { at: crossAt, ends } = crossPlaces(s)
  const ports = portsOf(s, crossAt)
  const links = linksOf(s, crossAt, ports)
  const tracks = labelTracks(s, crossAt, links.of)
  const gaps = gapsOf(s, links.list, tracks)
  const rects = g.ids.map((_, v) => {
    const p = s.pt(mainAt(s, gaps, v), crossAt[v]!)
    return s.right ? { ...p, w: s.mainSize(v), h: s.crossSize(v) } : { ...p, w: s.crossSize(v), h: s.mainSize(v) }
  })
  const channel = channelsOf(s, links.list, tracks, gaps)
  const { edges, jobs } = forwardRoutes(s, rects, links.list, ports, tracks, gaps, channel)
  const byNode = loopRoutes(s, rects, edges)
  const loopLabels = byNode.flat()
  const frames = framesOf(s, rects, byNode, gaps, theme)
  // The far side of the drawing across, beyond any node, loop and label: where the lanes of back edges lie.
  const crossMax = Math.max(0, ...rects.map(r => (s.right ? r.y + r.h : r.x + r.w)))
  const far = crossMax + LOOP + Math.max(0, ...jobs.map(job => s.labelWidth(job.text)), ...loopLabels.map(r => r.w)) + 2 * LANE_GAP
  const legs = backLegs(s, rects, ports, gaps, far)
  const groupLabels = frames.flatMap(f => (f.labelRect ? [f.labelRect] : []))
  const placed = placeLabels(jobs, edges, { rects: [...rects, ...groupLabels, ...loopLabels], paths: legs.paths }, s.labelWidth, budget)
  backRoutes(s, rects, ports, gaps, ends, legs.at, [...placed, ...loopLabels], edges)
  const nodes: PlacedNode[] = g.ids.map((id, v) => ({ id, label: g.labels[v]!, look: g.looks[v]!, rect: rects[v]!, layer: items.layerOf[v]! }))
  return normalized(direction, nodes, edges, frames)
}

/**
 * [SP_VIS_02_08] Step 8: where a self-loop meets its node — the top point and the side point of the
 * outline around its top right corner: the corner of a box, the rounded end of `round`, the upper right
 * side of a diamond, the ellipse of a cloud, the top ellipse and the side of a cylinder.
 */
function loopEnds(r: Rect, shape: Shape): [Point, Point] {
  const cx = r.x + r.w / 2
  const cy = r.y + r.h / 2
  switch (shape) {
    case 'round':
      return [{ x: r.x + r.w - Math.min(r.h, r.w) / 2, y: r.y }, { x: r.x + r.w, y: cy }]
    case 'diamond':
      return [{ x: cx + r.w / 8, y: r.y + r.h / 8 }, { x: cx + (3 * r.w) / 8, y: r.y + (3 * r.h) / 8 }]
    case 'cloud': {
      const at = (deg: number): Point => ({ x: cx + (r.w / 2) * Math.cos((deg * Math.PI) / 180), y: cy - (r.h / 2) * Math.sin((deg * Math.PI) / 180) })
      return [at(70), at(20)]
    }
    case 'cylinder':
      return [{ x: r.x + r.w - 12, y: r.y + outlineDepth('cylinder', r, false, r.x + r.w - 12) }, { x: r.x + r.w, y: r.y + 17 }]
    default:
      return [{ x: r.x + r.w - 12, y: r.y }, { x: r.x + r.w, y: r.y + 12 }]
  }
}

function routed(g: Graph, e: Edge, kind: RoutedEdge['kind'], points: Point[]): RoutedEdge {
  return { from: g.ids[e.from]!, to: g.ids[e.to]!, label: e.label, labelRect: null, dashed: e.dashed, kind, points }
}

/** No limit: what a layout outside a drawing (a test) works with. */
function unlimited(): LayoutBudget {
  return { items: Infinity, tests: Infinity, need: 0 }
}

/**
 * [SP_VIS_02_08] The layout of a Flow at a width: steps 1–10 in the direction asked; when that one
 * needs a scale below 0.75 to fit, the direction whose scale is larger. Each layout pays its nodes and
 * points from the drawing's budget (§02_07) before step 4; null when the first one does not fit (the
 * need is left in `budget.need`); the turned one that does not fit is not made.
 */
export function layoutFlow(flow: TreeNode, width: number, theme: Theme, budget: LayoutBudget = unlimited()): FlowLayout | null {
  const g = readFlow(flow)
  const back = backEdges(g.ids.length, g.edges)
  const layer = layersOf(g.ids.length, g.edges, back)
  const spans = spansOf(g, layer)
  const count = itemCount(g, back, layer, spans)
  if (count > budget.items) {
    budget.need = count
    return null
  }
  budget.items -= count
  const items = itemsOf(g, back, layer, spans)
  const depth = g.ids.length === 0 ? 0 : Math.max(...layer) + 1
  const order = orderOf(g, items, depth)
  const asked: Direction = flow.args.direction === 'down' ? 'down' : 'right'
  const scaleOf = (l: FlowLayout): number => (l.w > width ? width / l.w : 1)
  // The direction is chosen with the labels at home, so the search is paid only for the layout that is drawn.
  const plain = (direction: Direction): FlowLayout => place(g, items, order, back, direction, theme, { items: 0, tests: 0, need: 0 })
  let chosen = plain(asked)
  if (scaleOf(chosen) < TURN_BELOW && count <= budget.items) {
    budget.items -= count
    const other = plain(asked === 'right' ? 'down' : 'right')
    if (scaleOf(other) > scaleOf(chosen)) chosen = other
  }
  const searched = g.edges.some((e, k) => e.label !== null && !back[k] && e.from !== e.to)
  return searched ? place(g, items, order, back, chosen.direction, theme, budget) : chosen
}

/**
 * [SP_SESS_02_12] Attributes of the groups a drawing wraps around each node and each edge (with its label): the
 * session map's `data-sv-node`, `data-sv-edge` and its action. Null: no group; with none the markup is `drawFlow`'s.
 */
export type FlowMarks = {
  node(id: string): Record<string, string> | null
  edge(from: string, to: string): Record<string, string> | null
}

/** Markup in a group with attributes, or as it is. */
function marked(attrs: Record<string, string> | null | undefined, body: string): string {
  return attrs ? el('g', attrs, body) : body
}

/**
 * [SP_VIS_02_08] Flow drawn: frames under the nodes, lines of edges, group labels on their plates, nodes, arrowheads,
 * edge labels; centred when narrower than the width. Beyond the drawing's budget — the frame `too large to
 * lay out` and `limit-exceeded`.
 */
export const drawFlow: Drawer = (node, width, ctx) => flowBlock(node, width, ctx, null)

/** [SP_VIS_02_07] A Flow laid out for one drawing: its layout, or null with what it needed and what the budget had left. */
type FlowPlace = { layout: FlowLayout | null; need: number; left: number }

/**
 * [SP_VIS_01_15] The place of a Flow: at a given width laid out for it; at the content's width once per drawing, against
 * CONTENT_MAX, so the layout made to count the need is the one drawn and the budget pays once.
 */
function flowPlace(node: TreeNode, width: number, ctx: DrawCtx): FlowPlace {
  const place = (room: number): FlowPlace => {
    const layout = layoutFlow(node, room, ctx.theme, ctx.budget)
    return { layout, need: ctx.budget.need, left: ctx.budget.items }
  }
  return ctx.fit ? once(ctx, node, () => place(CONTENT_MAX)) : place(width)
}

/** [SP_VIS_01_15] A Flow needs its layout whole. */
export const flowNeed: Needer = (node, ctx) => {
  const layout = nodesOf(node.args.nodes).length === 0 ? null : flowPlace(node, CONTENT_MAX, ctx).layout
  return layout ? exactly(roomy(layout.w)) : NOTICE_NEED
}

/** [SP_VIS_02_08] The Flow drawing of `drawFlow`; `marks` wraps nodes and edges for the session map ([SP_SESS_02_12]). */
export function flowBlock(node: TreeNode, width: number, ctx: DrawCtx, marks: FlowMarks | null): Block {
  const t = ctx.theme
  if (nodesOf(node.args.nodes).length === 0) return noticeBlock('empty', width, t)
  const { layout, need, left } = flowPlace(node, width, ctx)
  if (!layout) {
    ctx.report(node, 'limit-exceeded', 'warning', null,
      `flow too large to lay out: it needs ${need} layout items, ${left} of MAX_LAYOUT_ITEMS ${MAX_LAYOUT_ITEMS} left`)
    return noticeBlock('too large to lay out', width, t)
  }
  if (ctx.fit && marks === null) adviseLabels(node, layout, ctx)
  const dx = layout.w < width ? (width - layout.w) / 2 : 0
  let svg = ''
  for (const frame of layout.frames) {
    const r = frame.rect
    svg += el('rect', { x: r.x, y: r.y, width: r.w, height: r.h, rx: 10, fill: tint(frame.color, GROUP_FILL), stroke: tint(frame.color, GROUP_STROKE) })
  }
  if (marks) {
    // A marked edge keeps its label in its own group, so the page lights both.
    for (const edge of layout.edges) {
      const label = edge.labelRect && edge.label !== null ? labelSvg(edge.label, edge.labelRect, t) : ''
      svg += marked(marks.edge(edge.from, edge.to), edgeLine(edge, t) + edgeHead(edge, t) + label)
    }
  } else {
    for (const edge of layout.edges) svg += edgeLine(edge, t)
  }
  for (const frame of layout.frames) {
    const r = frame.labelRect
    if (!r) continue
    svg += el('rect', { x: r.x - 3, y: r.y, width: r.w + 6, height: r.h, rx: 3, fill: tint(frame.color, GROUP_FILL) })
    svg += textLines(r.x, r.y + 2, [ellipsize(frame.label, r.w, GROUP_LABEL_SIZE)], { size: GROUP_LABEL_SIZE, fill: frame.color, bold: true })
  }
  for (const placed of layout.nodes) svg += marked(marks?.node(placed.id), nodeSvg(placed.rect, placed.look, t))
  if (!marks) {
    // Over the nodes: where an outline slopes, a wing of the arrowhead lies inside the shape.
    for (const edge of layout.edges) svg += edgeHead(edge, t)
    for (const edge of layout.edges) if (edge.labelRect && edge.label !== null) svg += labelSvg(edge.label, edge.labelRect, t)
  }
  const nodes: NodeBox[] = layout.nodes.map(p => ({
    key: `${node.path}#${p.id}`, id: p.id, label: p.label, x: p.rect.x + dx, y: p.rect.y, w: p.rect.w, h: p.rect.h,
  }))
  return { w: Math.max(width, layout.w), h: layout.h, svg: translate(dx, 0, svg), nodes }
}

/** The first characters of a text, whole ones. */
function firstOf(text: string, count: number): string {
  return [...text].slice(0, count).join('')
}

/**
 * [SP_VIS_02_08] [C_VIS_DEC_25] The checked advice: a flow within the vocabulary's budget that is hard to read and has
 * edge labels over EDGE_LABEL_READABLE is laid out once more with those labels cut; fewer defects — one warning
 * `hard-to-read` that names them; else silence. The trial pays from the drawing's budget; the picture stays as it is.
 */
function adviseLabels(flow: TreeNode, layout: FlowLayout, ctx: DrawCtx): void {
  if (budgetCounts(flow, VOCAB_V1.byName.get('Flow')!)?.over) return
  const isLong = (label: string | null): label is string => label !== null && [...label].length > EDGE_LABEL_READABLE
  const long = nodesOf(flow.args.edges).map(e => optText(e.args.label)).filter(isLong)
  if (long.length === 0) return
  const defects = flowReadability(layout).length
  if (defects === 0) return
  const edges = nodesOf(flow.args.edges).map(e => {
    const label = optText(e.args.label)
    return isLong(label) ? { ...e, args: { ...e.args, label: `${firstOf(label, EDGE_LABEL_READABLE - 1)}…` } } : e
  })
  const trial = layoutFlow({ ...flow, args: { ...flow.args, edges } }, CONTENT_MAX, ctx.theme, ctx.budget)
  const left = trial === null ? defects : flowReadability(trial).length
  if (left >= defects) return
  ctx.report(flow, 'hard-to-read', 'warning', null,
    `${defects} ${defects === 1 ? 'place of this Flow is' : 'places of this Flow are'} hard to read (a line under a label, a shared line); with edge labels of at most ${EDGE_LABEL_READABLE} characters: ${left}`,
    shortenHint(long))
}

/**
 * [SP_VIS_02_08] The hint of `hard-to-read`, one line: the long labels in the order of the edges, as many as MAX_MESSAGE
 * holds; the first always fits.
 */
function shortenHint(labels: readonly string[]): string {
  const named = labels.map(label => `"${firstOf(label, EDGE_LABEL_READABLE).replace(/\s/g, ' ')}…" (${[...label].length})`)
  const hint = (shown: number): string =>
    `shorten: ${named.slice(0, shown).join(', ')}${shown < named.length ? ` and ${named.length - shown} more` : ''}`
  let shown = named.length
  while (shown > 1 && hint(shown).length > MAX_MESSAGE) shown--
  return hint(shown)
}

/** [SP_VIS_02_08] Step 8: the line of an edge, its bends rounded; a loop is a curve. */
function edgeLine(edge: RoutedEdge, theme: Theme): string {
  const ps = edge.points
  const [a, b, c, d] = ps.map(p => `${num(p.x)},${num(p.y)}`)
  return lineSvg(edge.kind === 'loop' ? `M${a}C${b} ${c} ${d}` : roundedPath(ps), theme.muted, edge.dashed)
}

/** [SP_VIS_02_08] Step 8: the arrowhead of an edge, a filled triangle of 8 at the target. */
function edgeHead(edge: RoutedEdge, theme: Theme): string {
  const tip = edge.points[edge.points.length - 1]!
  return arrowSvg(tip, edge.points[edge.points.length - 2] ?? tip, theme.muted)
}
