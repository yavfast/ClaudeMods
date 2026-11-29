// [SP_VIS_02_08] Flow: the layered layout of steps 1–11 and its drawing. `layoutFlow` gives the geometry
// (pure; the tests check the invariants of §05_02 on it), `drawFlow` turns it into SVG. One code serves
// both directions: the main axis runs along the layers (x for `right`, y for `down`), the cross axis
// along the order inside a layer.

import type { TreeNode } from '../notation/validate'
import { noticeBlock } from './blocks'
import type { Drawer, NodeBox } from './draw'
import { listOf, nodesOf, optText, textOf } from './nodes'
import {
  LABEL_H, arrowSvg, bounds, labelRect, labelSvg, labelWidth, lineSvg, nodeLook, nodeSvg, overlaps, pointAt, roundedPath,
  shapeOf, toneOf, dist, type NodeLook, type Point, type Rect, type Shape,
} from './shapes'
import { el, num, translate } from './svg'
import { textLines } from './text'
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

/** A group frame: one rectangle, or one per layer when a node outside the group falls inside; the label sits on the first. */
export type GroupFrame = { label: string; color: string; rects: Rect[] }

/** [SP_VIS_02_08] The layout of a Flow, from the origin: what `drawFlow` draws and the tests measure. */
export type FlowLayout = { direction: Direction; w: number; h: number; nodes: PlacedNode[]; edges: RoutedEdge[]; frames: GroupFrame[] }

/** [SP_VIS_02_08] Step 7: gaps between layers and between nodes of a layer. */
const LAYER_GAP = { right: 64, down: 56 } as const
const LABEL_EXTRA_DOWN = 24
const LABEL_MARGIN = 16
const NODE_GAP = 24
/** A point of a long edge keeps half the gap of a node from its neighbours. */
const POINT_GAP = 12
/** [SP_VIS_02_08] Step 8: lanes of back edges, 16 apart. */
const LANE_GAP = 16
/** Where the legs of back edges go down a gap: the first one 8 from the layer, then 6 apart. */
const LEG_FIRST = 8
const LEG_STEP = 6
/** [SP_VIS_02_08] Step 10: the padding of a group frame and its label, 12 bold. */
const FRAME_PAD = 12
const GROUP_LABEL_SIZE = 12
const GROUP_LABEL_H = GROUP_LABEL_SIZE * 1.4 + 4
/** [SP_VIS_02_08] Step 7: below this scale the other direction is tried. */
const TURN_BELOW = 0.75
/** [SP_VIS_02_08] Step 5: passes of the barycentre sweep. */
const PASSES = 4
/** Room around the drawing for the strokes. */
const MARGIN = 4
/** [SP_VIS_02_08] Step 8: how far a self-loop reaches out of its node. */
const LOOP = 24
/** Labels of one track keep this apart across. */
const LABEL_SPACE = 4
/** [SP_VIS_02_08] Step 9: shifts along the edge tried when a label covers a node. */
const LABEL_SHIFTS = [0.25, -0.25, 0.4, -0.4]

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

/** The items of the layers: nodes are 0..n−1, the points of long edges follow. */
type Items = {
  n: number
  layerOf: number[]
  /** The edge of a point; −1 for a node. */
  edgeOf: number[]
  /** Neighbours in the layer before and after. */
  up: number[][]
  down: number[][]
  /** Per forward edge: source, its points, target. */
  chains: (number[] | null)[]
}

/** [SP_VIS_02_08] Step 4: an edge across k > 1 layers gets k − 1 points, one per layer between. */
function itemsOf(g: Graph, back: readonly boolean[], layer: readonly number[]): Items {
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
  return { n, layerOf, edgeOf, up, down, chains }
}

/**
 * [SP_VIS_02_08] Step 5: the first order is the order of first appearance — nodes by description, a
 * point after the source of its edge — with the members of a group together; then PASSES sweeps down
 * and up by the barycentre of the neighbours in the layer before (after). An item without neighbours
 * keeps its place, a tie keeps the current order, a group moves as one block by its members' mean.
 */
function orderOf(g: Graph, items: Items, depth: number): number[][] {
  const groupOf = (item: number): number => (item < items.n ? g.groupOf[item]! : -1)
  const key = (item: number): number => (item < items.n ? 2 * item : 2 * g.edges[items.edgeOf[item]!]!.from + 1)
  const layers: number[][] = Array.from({ length: depth }, () => [])
  const all = items.layerOf.map((_, item) => item).sort((a, b) => key(a) - key(b) || a - b)
  for (const item of all) layers[items.layerOf[item]!]!.push(item)
  const position = new Array<number>(items.layerOf.length).fill(0)
  const place = (l: number): void => layers[l]!.forEach((item, k) => (position[item] = k))
  for (let l = 0; l < depth; l++) {
    layers[l] = blocks(layers[l]!, groupOf).flat()
    place(l)
  }
  const sweep = (l: number, neighbours: number[][]): void => {
    const current = layers[l]!
    const bc = new Map<number, number>()
    current.forEach((item, k) => {
      const ns = neighbours[item]!
      bc.set(item, ns.length === 0 ? k : ns.reduce((s, x) => s + position[x]!, 0) / ns.length)
    })
    const units = blocks(current, groupOf).map(unit => {
      const members = [...unit].sort((a, b) => bc.get(a)! - bc.get(b)! || position[a]! - position[b]!)
      return { members, key: members.reduce((s, x) => s + bc.get(x)!, 0) / members.length, first: position[unit[0]!]! }
    })
    units.sort((a, b) => a.key - b.key || a.first - b.first)
    layers[l] = units.flatMap(u => u.members)
    place(l)
  }
  for (let pass = 0; pass < PASSES; pass++) {
    for (let l = 1; l < depth; l++) sweep(l, items.up)
    for (let l = depth - 2; l >= 0; l--) sweep(l, items.down)
  }
  return layers
}

/** The items of a layer in blocks: the members of one group together (at the first member's place), every other item alone. */
function blocks(layer: readonly number[], groupOf: (item: number) => number): number[][] {
  const out: number[][] = []
  const byGroup = new Map<number, number[]>()
  for (const item of layer) {
    const g = groupOf(item)
    if (g < 0) {
      out.push([item])
      continue
    }
    const block = byGroup.get(g)
    if (block) block.push(item)
    else {
      const fresh = [item]
      byGroup.set(g, fresh)
      out.push(fresh)
    }
  }
  return out
}

/** A label waiting for its place in a gap: its cross interval and its extent along the main axis. */
type Wanted = { edge: number; lo: number; hi: number; main: number }

/**
 * [SP_VIS_02_08] Steps 7 and 9: the labels of one gap in tracks — a track holds labels (with the turn of
 * their edge) whose cross intervals do not meet; each track adds the widest label + 16 (`right`) or 24
 * (`down`) to the gap, so no two labels overlap and every label is seen whole (§05_05).
 */
function tracksOf(wanted: Wanted[], extra: (main: number) => number): { sizes: number[]; edges: Map<number, number> } {
  wanted.sort((p, q) => p.lo - q.lo || p.edge - q.edge)
  const ends: number[] = []
  const sizes: number[] = []
  const edges = new Map<number, number>()
  for (const w of wanted) {
    let t = ends.findIndex(end => end <= w.lo)
    if (t < 0) {
      t = ends.length
      ends.push(-Infinity)
      sizes.push(0)
    }
    ends[t] = w.hi + LABEL_SPACE
    sizes[t] = Math.max(sizes[t]!, extra(w.main))
    edges.set(w.edge, t)
  }
  return { sizes, edges }
}

/** One direction's layout of a read graph. */
function place(g: Graph, items: Items, order: number[][], back: readonly boolean[], direction: Direction, theme: Theme): FlowLayout {
  const right = direction === 'right'
  const n = items.n
  const depth = order.length
  const look = (item: number): NodeLook | null => (item < n ? g.looks[item]! : null)
  const mainSize = (item: number): number => {
    const l = look(item)
    return l ? (right ? l.w : l.h) : 0
  }
  const crossSize = (item: number): number => {
    const l = look(item)
    return l ? (right ? l.h : l.w) : 0
  }
  /** The extent of a label along the main axis (its width for `right`, its height for `down`) and across. */
  const labelMain = (text: string): number => (right ? labelWidth(text) : LABEL_H)
  const labelCross = (text: string): number => (right ? LABEL_H : labelWidth(text))
  const groupOf = (item: number): number => (item < n ? g.groupOf[item]! : -1)

  // Items along the cross axis, a group's members apart from strangers by the frame and its label;
  // every layer centred on the longest.
  const gapBetween = (a: number, b: number): number => {
    let gap = a < n && b < n ? NODE_GAP : POINT_GAP
    const ga = groupOf(a)
    const gb = groupOf(b)
    if (ga !== gb) gap += (ga >= 0 ? FRAME_PAD : 0) + (gb >= 0 ? FRAME_PAD + (right ? GROUP_LABEL_H : 0) : 0)
    return gap
  }
  const crossAt = new Array<number>(items.layerOf.length).fill(0)
  const length = order.map(layer => {
    let c = 0
    layer.forEach((item, k) => {
      if (k > 0) c += gapBetween(layer[k - 1]!, item)
      crossAt[item] = c
      c += crossSize(item)
    })
    return c
  })
  const longest = Math.max(0, ...length)
  order.forEach((layer, l) => {
    const shift = (longest - length[l]!) / 2
    for (const item of layer) crossAt[item]! += shift
  })

  // [SP_VIS_02_08] Step 8: ports spread evenly on a side in the order of the other end.
  type End = { edge: number; other: number }
  const outs: End[][] = g.ids.map(() => [])
  const ins: End[][] = g.ids.map(() => [])
  const center = (item: number): number => crossAt[item]! + crossSize(item) / 2
  g.edges.forEach((e, k) => {
    if (e.from === e.to) return
    const chain = items.chains[k]
    outs[e.from]!.push({ edge: k, other: chain ? center(chain[1]!) : Infinity })
    ins[e.to]!.push({ edge: k, other: chain ? center(chain[chain.length - 2]!) : Infinity })
  })
  const portOut = new Map<number, number>()
  const portIn = new Map<number, number>()
  const spread = (ends: End[], node: number, into: Map<number, number>): void => {
    ends.sort((a, b) => a.other - b.other || a.edge - b.edge)
    ends.forEach((end, i) => into.set(end.edge, crossAt[node]! + (crossSize(node) * (i + 1)) / (ends.length + 1)))
  }
  outs.forEach((ends, v) => spread(ends, v, portOut))
  ins.forEach((ends, v) => spread(ends, v, portIn))

  // Links of forward edges, one per gap they cross (gap l lies after layer l), with their cross ends.
  type Link = { edge: number; gap: number; a: number; b: number }
  const links: Link[] = []
  const linkOf = new Map<string, Link>()
  items.chains.forEach((chain, k) => {
    if (!chain) return
    const at = (i: number): number => (i === 0 ? portOut.get(k)! : i === chain.length - 1 ? portIn.get(k)! : crossAt[chain[i]!]!)
    for (let i = 1; i < chain.length; i++) {
      const link = { edge: k, gap: items.layerOf[chain[i - 1]!]!, a: at(i - 1), b: at(i) }
      links.push(link)
      linkOf.set(`${k}/${link.gap}`, link)
    }
  })

  // Labels by gap: a forward edge's in the middle gap of its span, with the whole turn there; a loop's
  // after its layer (`right`) or before it (`down`; −1 is before the first layer).
  const wanted = new Map<number, Wanted[]>()
  const want = (gap: number, w: Wanted): void => {
    wanted.set(gap, [...(wanted.get(gap) ?? []), w])
  }
  const loopCross = (v: number): number => (right ? crossAt[v]! - 2 : crossAt[v]! + crossSize(v))
  g.edges.forEach((e, k) => {
    if (e.label === null || back[k]) return
    const main = labelMain(e.label)
    const half = labelCross(e.label) / 2
    if (e.from === e.to) {
      const c = loopCross(e.from)
      want(items.layerOf[e.from]! - (right ? 0 : 1), { edge: k, lo: c - half, hi: c + half, main })
      return
    }
    const span = items.layerOf[e.to]! - items.layerOf[e.from]!
    const link = linkOf.get(`${k}/${items.layerOf[e.from]! + Math.floor((span - 1) / 2)}`)!
    const mid = (link.a + link.b) / 2
    want(link.gap, { edge: k, lo: Math.min(link.a, link.b, mid - half), hi: Math.max(link.a, link.b, mid + half), main })
  })
  const tracks = new Map<number, { sizes: number[]; edges: Map<number, number> }>()
  for (const [gap, list] of wanted) tracks.set(gap, tracksOf(list, m => (right ? m + LABEL_MARGIN : LABEL_EXTRA_DOWN)))
  const trackSum = (gap: number): number => (tracks.get(gap)?.sizes ?? []).reduce((s, x) => s + x, 0)

  // [SP_VIS_02_08] Step 7: layers along the main axis; a gap is the base gap plus its label tracks.
  const thick = order.map(layer => Math.max(0, ...layer.map(mainSize)))
  const base = LAYER_GAP[direction]
  const gapOf = (l: number): number => base + trackSum(l)
  const start: number[] = []
  let main = trackSum(-1)
  for (let l = 0; l < depth; l++) {
    start.push(main)
    main += thick[l]! + gapOf(l)
  }
  const gapStart = (gap: number): number => (gap < 0 ? 0 : start[gap]! + thick[gap]!)
  /** The main coordinate of a label track's middle: tracks sit in the middle of the gap. */
  const trackAt = (gap: number, t: number): number => {
    const sizes = tracks.get(gap)!.sizes
    const lead = gap < 0 ? 0 : base / 2
    return gapStart(gap) + lead + sizes.slice(0, t).reduce((s, x) => s + x, 0) + sizes[t]! / 2
  }
  const mainAt = (item: number): number => {
    const l = items.layerOf[item]!
    return start[l]! + (thick[l]! - mainSize(item)) / 2
  }
  const pt = (m: number, c: number): Point => (right ? { x: m, y: c } : { x: c, y: m })
  const rects = g.ids.map((_, v) => {
    const p = pt(mainAt(v), crossAt[v]!)
    return { x: p.x, y: p.y, w: g.looks[v]!.w, h: g.looks[v]!.h }
  })

  // Channels: a labelled link turns in its label's track; the others spread over the middle of the gap.
  const channel = new Map<Link, number>()
  const free = new Map<number, Link[]>()
  for (const link of links) {
    const t = tracks.get(link.gap)?.edges.get(link.edge)
    if (t !== undefined) {
      channel.set(link, trackAt(link.gap, t))
      continue
    }
    if (Math.abs(link.a - link.b) < 0.01) continue
    free.set(link.gap, [...(free.get(link.gap) ?? []), link])
  }
  for (const [gap, list] of free) {
    const lo = gapStart(gap) + LABEL_MARGIN
    const hi = start[gap + 1]! - LABEL_MARGIN
    list.sort((p, q) => Math.min(p.a, p.b) - Math.min(q.a, q.b) || Math.max(p.a, p.b) - Math.max(q.a, q.b) || p.edge - q.edge)
    list.forEach((link, i) => channel.set(link, lo + ((hi - lo) * (i + 1)) / (list.length + 1)))
  }

  const edges: RoutedEdge[] = []
  const anchors: (Point | null)[] = []
  const pathOf: Point[][] = []
  // Forward edges: from the source's far side through the gaps and the points to the target's near side.
  let linkAt = 0
  g.edges.forEach((e, k) => {
    const chain = items.chains[k]
    if (!chain) return
    const pts: Point[] = [pt(mainAt(e.from) + mainSize(e.from), portOut.get(k)!)]
    let anchor: Point | null = null
    for (let i = 1; i < chain.length; i++) {
      const link = links[linkAt++]!
      const before = chain[i - 1]!
      const after = chain[i]!
      const l = items.layerOf[before]!
      if (before >= n) pts.push(pt(start[l]! + thick[l]!, link.a))
      const ch = channel.get(link)
      if (ch !== undefined) {
        pts.push(pt(ch, link.a), pt(ch, link.b))
        if (e.label !== null && tracks.get(l)?.edges.has(k)) anchor = pt(ch, (link.a + link.b) / 2)
      }
      pts.push(pt(after >= n ? start[l + 1]! : mainAt(after), link.b))
    }
    edges.push(routed(g, e, 'forward', pts))
    anchors.push(anchor)
    pathOf.push(pts)
  })

  // Self-loops: a small arc at the top right corner of the shape; the label beside it, else in its track
  // after the layer (`right`) or before it (`down`).
  const loopTrack = new Map<number, Point>()
  g.edges.forEach((e, k) => {
    if (e.from !== e.to) return
    const [s0, s1] = loopEnds(rects[e.from]!, g.looks[e.from]!.shape)
    const pts = [s0, { x: s0.x, y: s0.y - LOOP }, { x: s1.x + LOOP, y: s1.y }, s1]
    let anchor: Point | null = null
    if (e.label !== null) {
      // Beside the loop when that place is free (step 9 checks it), else in the label's track.
      const gap = items.layerOf[e.from]! - (right ? 0 : 1)
      const r = rects[e.from]!
      const near = { x: Math.max(s1.x + LOOP * 0.75, r.x + r.w) + 4 + labelWidth(e.label) / 2, y: s0.y - LOOP * 0.75 }
      loopTrack.set(edges.length, pt(trackAt(gap, tracks.get(gap)!.edges.get(k)!), loopCross(e.from)))
      anchor = near
    }
    edges.push(routed(g, e, 'loop', pts))
    anchors.push(anchor)
    pathOf.push([])
  })

  // [SP_VIS_02_08] Step 9: a label at its anchor; over a node or another label — shifted along the edge
  // by ±25 %, ±40 %, the first free place wins.
  const placed: Rect[] = []
  const labelAt = (i: number): void => {
    const edge = edges[i]!
    const anchor = anchors[i]
    if (!anchor || edge.label === null) return
    const clear = (r: Rect): boolean => !rects.some(n => overlaps(n, r)) && !placed.some(p => overlaps(p, r))
    let r = labelRect(edge.label, anchor)
    const path = pathOf[i]!
    const track = loopTrack.get(i)
    if (track) {
      // Beside the loop only clear of every other loop label's track place, so a later fallback never meets it.
      const reserved = [...loopTrack].some(([j, p]) => j !== i && overlaps(labelRect(edges[j]!.label!, p), r))
      if (reserved || !clear(r)) r = labelRect(edge.label, track)
    }
    if (!clear(r) && path.length > 1) {
      const share = shareOf(path, anchor)
      for (const shift of LABEL_SHIFTS) {
        const s = share + shift
        if (s < 0 || s > 1) continue
        const moved = labelRect(edge.label, pointAt(path, s))
        if (clear(moved)) {
          r = moved
          break
        }
      }
    }
    edge.labelRect = r
    placed.push(r)
  }
  edges.forEach((_, i) => labelAt(i))

  // Back edges: down a leg in the gap after the source, along a lane beyond the nodes and labels of the
  // layers they span (and of any layer their label reaches), up a leg in the gap before the target.
  const legs = new Map<string, number>()
  const leg = (key: string, room: number): number => {
    const k = legs.get(key) ?? 0
    legs.set(key, k + 1)
    return Math.min(LEG_FIRST + LEG_STEP * k, room)
  }
  const crossEnd = (l: number): number =>
    Math.max(-Infinity, ...order[l]!.map(item => crossAt[item]! + crossSize(item) + (groupOf(item) >= 0 ? FRAME_PAD : 0)))
  const mainOfRect = (r: Rect): [number, number] => (right ? [r.x, r.x + r.w] : [r.y, r.y + r.h])
  const crossOfRect = (r: Rect): number => (right ? r.y + r.h : r.x + r.w)
  const lanes: { lo: number; hi: number; at: number; half: number }[] = []
  const backs = g.edges
    .map((e, k) => ({ e, k }))
    .filter(({ e, k }) => back[k] && e.from !== e.to)
    .sort((p, q) => items.layerOf[p.e.from]! - items.layerOf[p.e.to]! - (items.layerOf[q.e.from]! - items.layerOf[q.e.to]!) || p.k - q.k)
  const backRoutes = new Map<number, { pts: Point[]; anchor: Point | null }>()
  for (const { e, k } of backs) {
    const lu = items.layerOf[e.from]!
    const lv = items.layerOf[e.to]!
    const legA = start[lu]! + thick[lu]! + leg(`a${lu}`, lu + 1 < depth ? gapOf(lu) / 2 - 2 : Infinity)
    const legB = start[lv]! - leg(`b${lv}`, lv > 0 ? gapOf(lv - 1) / 2 - 2 : Infinity)
    const half = e.label === null ? 0 : labelCross(e.label) / 2
    const mid = (legA + legB) / 2
    const reach = e.label === null ? 0 : labelMain(e.label) / 2
    const lo = Math.min(legA, legB, mid - reach)
    const hi = Math.max(legA, legB, mid + reach)
    let edge = -Infinity
    for (let l = 0; l < depth; l++) {
      if ((l >= lv && l <= lu) || (start[l]! < hi && start[l]! + thick[l]! > lo)) edge = Math.max(edge, crossEnd(l))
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
      pt(mainAt(e.from) + mainSize(e.from), portOut.get(k)!),
      pt(legA, portOut.get(k)!),
      pt(legA, at),
      pt(legB, at),
      pt(legB, portIn.get(k)!),
      pt(mainAt(e.to), portIn.get(k)!),
    ]
    backRoutes.set(k, { pts, anchor: e.label === null ? null : pt(mid, at) })
  }
  g.edges.forEach((e, k) => {
    const route = backRoutes.get(k)
    if (!route) return
    const edge = routed(g, e, 'back', route.pts)
    if (route.anchor && e.label !== null) edge.labelRect = labelRect(e.label, route.anchor)
    edges.push(edge)
  })

  // [SP_VIS_02_08] Step 10: a frame around the members, padded 12, its label on top; a node from outside
  // inside it splits the frame by layer.
  const frames: GroupFrame[] = g.groups.map((group, gi) => {
    const color = paletteColor(theme, gi)
    const frameOf = (members: readonly number[], labelled: boolean): Rect => {
      const b = bounds(members.map(v => rects[v]!))!
      const top = FRAME_PAD + (labelled ? GROUP_LABEL_H : 0)
      return { x: b.x - FRAME_PAD, y: b.y - top, w: b.w + 2 * FRAME_PAD, h: b.h + FRAME_PAD + top }
    }
    const whole = frameOf(group.members, true)
    const member = new Set(group.members)
    if (!rects.some((r, v) => !member.has(v) && overlaps(r, whole))) return { label: group.label, color, rects: [whole] }
    const byLayer = new Map<number, number[]>()
    for (const v of group.members) {
      const l = items.layerOf[v]!
      byLayer.set(l, [...(byLayer.get(l) ?? []), v])
    }
    const parts = [...byLayer.entries()].sort((a, b) => a[0] - b[0]).map(([, vs], k) => frameOf(vs, k === 0))
    return { label: group.label, color, rects: parts }
  })

  // Everything moved to start at MARGIN.
  const nodes: PlacedNode[] = g.ids.map((id, v) => ({ id, label: g.labels[v]!, look: g.looks[v]!, rect: rects[v]!, layer: items.layerOf[v]! }))
  const box = bounds(
    [...rects, ...edges.flatMap(e => (e.labelRect ? [e.labelRect] : [])), ...frames.flatMap(f => f.rects)],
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
    frames: frames.map(f => ({ ...f, rects: f.rects.map(moveRect) })),
  }
}

/**
 * [SP_VIS_02_08] Step 8: where a self-loop leaves and meets its node — two points of the outline around
 * its top right corner: the corner of a box, the rounded end of `round`, the upper right side of a
 * diamond, the ellipse of a cloud, the top ellipse and the side of a cylinder.
 */
function loopEnds(r: Rect, shape: Shape): [Point, Point] {
  const cx = r.x + r.w / 2
  const cy = r.y + r.h / 2
  switch (shape) {
    case 'round':
      return [{ x: r.x + r.w - r.h / 2, y: r.y }, { x: r.x + r.w, y: cy }]
    case 'diamond':
      return [{ x: cx + r.w / 8, y: r.y + r.h / 8 }, { x: cx + (3 * r.w) / 8, y: r.y + (3 * r.h) / 8 }]
    case 'cloud': {
      const at = (deg: number): Point => ({ x: cx + (r.w / 2) * Math.cos((deg * Math.PI) / 180), y: cy - (r.h / 2) * Math.sin((deg * Math.PI) / 180) })
      return [at(70), at(20)]
    }
    case 'cylinder':
      return [{ x: r.x + r.w - 12, y: r.y + 5 - 5 * Math.sqrt(Math.max(0, 1 - ((r.w / 2 - 12) / (r.w / 2)) ** 2)) }, { x: r.x + r.w, y: r.y + 17 }]
    default:
      return [{ x: r.x + r.w - 12, y: r.y }, { x: r.x + r.w, y: r.y + 12 }]
  }
}

function routed(g: Graph, e: Edge, kind: RoutedEdge['kind'], points: Point[]): RoutedEdge {
  return { from: g.ids[e.from]!, to: g.ids[e.to]!, label: e.label, labelRect: null, dashed: e.dashed, kind, points }
}

/** The share (0–1) of a line's length at its point nearest to `p`. */
function shareOf(points: readonly Point[], p: Point): number {
  let total = 0
  let best = Infinity
  let at = 0
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!
    const b = points[i]!
    const len = dist(a, b)
    const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (len * len)))
    const q = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
    const d = dist(p, q)
    if (d < best) {
      best = d
      at = total + len * t
    }
    total += len
  }
  return total === 0 ? 0.5 : at / total
}

/**
 * [SP_VIS_02_08] The layout of a Flow at a width: steps 1–10 in the direction asked; when that one
 * needs a scale below 0.75 to fit, the direction whose scale is larger.
 */
export function layoutFlow(flow: TreeNode, width: number, theme: Theme): FlowLayout {
  const g = readFlow(flow)
  const back = backEdges(g.ids.length, g.edges)
  const layer = layersOf(g.ids.length, g.edges, back)
  const items = itemsOf(g, back, layer)
  const depth = g.ids.length === 0 ? 0 : Math.max(...layer) + 1
  const order = orderOf(g, items, depth)
  const asked: Direction = flow.args.direction === 'down' ? 'down' : 'right'
  const first = place(g, items, order, back, asked, theme)
  const scaleOf = (l: FlowLayout): number => (l.w > width ? width / l.w : 1)
  if (scaleOf(first) >= TURN_BELOW) return first
  const other = place(g, items, order, back, asked === 'right' ? 'down' : 'right', theme)
  return scaleOf(other) > scaleOf(first) ? other : first
}

/** [SP_VIS_02_08] Flow drawn: frames under the nodes, edges, nodes, labels; centred when narrower than the width. */
export const drawFlow: Drawer = (node, width, ctx) => {
  const t = ctx.theme
  if (nodesOf(node.args.nodes).length === 0) return noticeBlock('empty', width, t)
  const layout = layoutFlow(node, width, t)
  const dx = layout.w < width ? (width - layout.w) / 2 : 0
  let svg = ''
  for (const frame of layout.frames) {
    frame.rects.forEach((r, k) => {
      svg += el('rect', { x: r.x, y: r.y, width: r.w, height: r.h, rx: 10, fill: tint(frame.color, GROUP_FILL), stroke: tint(frame.color, GROUP_STROKE) })
      if (k === 0 && frame.label !== '') {
        svg += textLines(r.x + 10, r.y + 4, [frame.label], { size: GROUP_LABEL_SIZE, fill: frame.color, bold: true })
      }
    })
  }
  for (const edge of layout.edges) svg += edgeSvg(edge, t)
  for (const placed of layout.nodes) svg += nodeSvg(placed.rect, placed.look, t)
  for (const edge of layout.edges) if (edge.labelRect && edge.label !== null) svg += labelSvg(edge.label, edge.labelRect, t)
  const nodes: NodeBox[] = layout.nodes.map(p => ({
    key: `${node.path}#${p.id}`, id: p.id, label: p.label, x: p.rect.x + dx, y: p.rect.y, w: p.rect.w, h: p.rect.h,
  }))
  return { w: Math.max(width, layout.w), h: layout.h, svg: translate(dx, 0, svg), nodes }
}

/** [SP_VIS_02_08] Step 8: a line with rounded bends and a filled arrowhead of 8 at the target; a loop is a curve. */
function edgeSvg(edge: RoutedEdge, theme: Theme): string {
  const color = theme.muted
  const ps = edge.points
  if (edge.kind === 'loop') {
    const [s, c1, c2, e] = ps as [Point, Point, Point, Point]
    const d = `M${num(s.x)},${num(s.y)}C${num(c1.x)},${num(c1.y)} ${num(c2.x)},${num(c2.y)} ${num(e.x)},${num(e.y)}`
    return lineSvg(d, color, edge.dashed) + arrowSvg(e, c2, color)
  }
  const tip = ps[ps.length - 1]!
  const from = ps[ps.length - 2] ?? tip
  return lineSvg(roundedPath(ps), color, edge.dashed) + arrowSvg(tip, from, color)
}
