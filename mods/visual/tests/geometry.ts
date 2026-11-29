// [PL_VIS_P5] [PL_VIS_P11] [SP_VIS_05_02] Geometry checks of the diagram layouts: nodes that overlap, a
// label over a node, an edge or a loop through a node, a group label over a node, a label or a foreign
// frame; participants and tree items that overlap. And the readability of a flow (§05_05): a segment
// under a foreign label, a label over its own bend, a segment two edges share.

import type { FlowLayout, RoutedEdge } from '../hooks/draw/flow'
import type { SequenceLayout } from '../hooks/draw/sequence'
import { cornersOf, crosses, inside, overlaps, type Point, type Rect } from '../hooks/draw/shapes'
import type { TreeLayout } from '../hooks/draw/tree'

/** A rectangle shrunk by half a unit: touching edges and rounding are not an overlap. */
function inner(r: Rect): Rect {
  return { x: r.x + 0.5, y: r.y + 0.5, w: Math.max(0, r.w - 1), h: Math.max(0, r.h - 1) }
}

function pairsOverlapping(rects: readonly { name: string; rect: Rect }[], what: string): string[] {
  const out: string[] = []
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      if (overlaps(inner(rects[i]!.rect), inner(rects[j]!.rect))) out.push(`${what} ${rects[i]!.name} and ${rects[j]!.name} overlap`)
    }
  }
  return out
}

/** LOOP_SAMPLES points along a loop's curve (start, two control points, end). */
const LOOP_SAMPLES = 50
function loopSamples(e: RoutedEdge): Point[] {
  const [p0, p1, p2, p3] = e.points as [Point, Point, Point, Point]
  return Array.from({ length: LOOP_SAMPLES }, (_, i) => {
    const t = i / (LOOP_SAMPLES - 1)
    const u = 1 - t
    const [a, b, c, d] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
    return { x: a * p0.x + b * p1.x + c * p2.x + d * p3.x, y: a * p0.y + b * p1.y + c * p2.y + d * p3.y }
  })
}

const nameOf = (e: RoutedEdge): string => `${e.from}→${e.to}`

/**
 * [SP_VIS_05_02] Flow: nodes do not overlap; no label covers a node; no edge or loop goes through a node;
 * a group's label covers no node, edge label or other group's frame and stays inside its frame. And the
 * bar of §05_05, every label seen whole: no two labels overlap.
 */
export function flowViolations(layout: FlowLayout): string[] {
  const nodes = layout.nodes.map(n => ({ name: n.id, rect: n.rect }))
  const out = pairsOverlapping(nodes, 'nodes')
  const labels = layout.edges.flatMap(e => (e.labelRect ? [{ name: `${nameOf(e)} «${e.label}»`, rect: e.labelRect }] : []))
  out.push(...pairsOverlapping(labels, 'labels'))
  for (const edge of layout.edges) {
    const name = nameOf(edge)
    if (edge.labelRect) {
      for (const n of nodes) if (overlaps(inner(edge.labelRect), inner(n.rect))) out.push(`label of ${name} covers ${n.name}`)
    }
    if (edge.kind === 'loop') {
      const samples = loopSamples(edge)
      for (const n of nodes) if (n.name !== edge.from && samples.some(p => inside(p, inner(n.rect)))) out.push(`loop ${name} goes through ${n.name}`)
      continue
    }
    for (let i = 1; i < edge.points.length; i++) {
      for (const n of nodes) {
        if (crosses(edge.points[i - 1]!, edge.points[i]!, inner(n.rect))) out.push(`edge ${name} goes through ${n.name}`)
      }
    }
  }
  layout.frames.forEach((frame, gi) => {
    const r = frame.labelRect
    if (!r) return
    const name = `group label «${frame.label}»`
    for (const n of nodes) if (overlaps(inner(r), inner(n.rect))) out.push(`${name} covers ${n.name}`)
    for (const l of labels) if (overlaps(inner(r), inner(l.rect))) out.push(`${name} covers the label of ${l.name}`)
    layout.frames.forEach((other, gj) => {
      if (gj !== gi && other.rects.some(f => overlaps(inner(r), inner(f)))) out.push(`${name} lies in the frame of «${other.label}»`)
    })
    const own = frame.rects[0]!
    if (r.x < own.x || r.x + r.w > own.x + own.w + 0.01) out.push(`${name} is wider than its frame`)
  })
  return out
}

/**
 * [SP_VIS_05_05] Flow readability: a segment under the label of another edge or under a group's label
 * (an edge's last segment into a member of that group passes under it by design); a label over a bend of
 * its own line; a stretch longer than 2 that segments of two edges share.
 */
export function flowReadability(layout: FlowLayout): string[] {
  const out: string[] = []
  const lines = layout.edges.map(e => (e.kind === 'loop' ? [] : cornersOf(e.points)))
  layout.edges.forEach((edge, i) => {
    const ps = lines[i]!
    const name = nameOf(edge)
    layout.edges.forEach((other, j) => {
      if (j === i || !other.labelRect) return
      for (let k = 1; k < ps.length; k++) {
        if (crosses(ps[k - 1]!, ps[k]!, inner(other.labelRect))) {
          out.push(`${edge.kind} ${name} goes under the label of ${nameOf(other)}`)
          break
        }
      }
    })
    for (const frame of layout.frames) {
      const r = frame.labelRect
      if (!r) continue
      const into = frame.members.includes(edge.to)
      for (let k = 1; k < ps.length; k++) {
        if (into && k === ps.length - 1) continue
        if (crosses(ps[k - 1]!, ps[k]!, inner(r))) {
          out.push(`${edge.kind} ${name} goes under the group label «${frame.label}»`)
          break
        }
      }
    }
    if (edge.labelRect && ps.slice(1, -1).some(p => inside(p, inner(edge.labelRect!)))) out.push(`the label of ${name} covers its own bend`)
  })
  type Seg = { edge: number; a: Point; b: Point; vertical: boolean; at: number; lo: number; hi: number }
  const segs: Seg[] = []
  lines.forEach((ps, edge) => {
    for (let k = 1; k < ps.length; k++) {
      const [a, b] = [ps[k - 1]!, ps[k]!]
      const vertical = Math.abs(a.x - b.x) < 0.01
      if (!vertical && Math.abs(a.y - b.y) >= 0.01) continue
      segs.push({ edge, a, b, vertical, at: vertical ? a.x : a.y, lo: vertical ? Math.min(a.y, b.y) : Math.min(a.x, b.x), hi: vertical ? Math.max(a.y, b.y) : Math.max(a.x, b.x) })
    }
  })
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const [s, t] = [segs[i]!, segs[j]!]
      if (s.edge === t.edge || s.vertical !== t.vertical || Math.abs(s.at - t.at) >= 0.5) continue
      if (Math.min(s.hi, t.hi) - Math.max(s.lo, t.lo) > 2) out.push(`${nameOf(layout.edges[s.edge]!)} and ${nameOf(layout.edges[t.edge]!)} share a segment`)
    }
  }
  return out
}

/** [SP_VIS_05_02] Sequence: the participants' headers do not overlap. */
export function sequenceViolations(layout: SequenceLayout): string[] {
  return pairsOverlapping(layout.headers.map(h => ({ name: h.name, rect: h.rect })), 'participants')
}

/** [SP_VIS_05_02] Tree: the items do not overlap. */
export function treeViolations(layout: TreeLayout): string[] {
  return pairsOverlapping(layout.items.map((item, k) => ({ name: `${item.label}#${k}`, rect: item.rect })), 'items')
}
