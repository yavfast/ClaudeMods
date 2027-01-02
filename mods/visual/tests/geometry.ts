// [PL_VIS_P5] [PL_VIS_P11] [SP_VIS_05_02] Geometry checks of the diagram layouts: nodes that overlap, a
// label over a node, an edge or a loop through a node, a group label over a node, a label or a foreign
// frame, a frame with a node of no member or over another frame; participants and tree items that overlap.
// The readability of a flow (§05_05) is the mod's own count, `hooks/draw/readability.ts`.

import type { FlowLayout, RoutedEdge } from '../hooks/draw/flow'
import { inner, nameOf } from '../hooks/draw/readability'
import type { SequenceLayout } from '../hooks/draw/sequence'
import { crosses, inside, overlaps, type Point, type Rect } from '../hooks/draw/shapes'
import type { TreeLayout } from '../hooks/draw/tree'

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

/** True when a stretch from `end` in a node's own rectangle to `away` outside it leaves by the near side: `end` is no farther than the middle. */
function reaches(end: Point, away: Point, r: Rect): boolean {
  if (inside(away, inner(r))) return false
  const middle = { x: r.x + r.w / 2, y: r.y + r.h / 2 }
  return Math.abs(end.x - away.x) < 0.01 ? (middle.y - end.y) * (end.y - away.y) >= 0 : (middle.x - end.x) * (end.x - away.x) >= 0
}

/**
 * [SP_VIS_05_02] Flow: nodes do not overlap; no label covers a node; no edge or loop goes through a node;
 * a group's frame holds no node from outside it and overlaps no other frame; its label covers no node or
 * edge label and stays inside its frame; a label over a foreign line lies on its own one too, and a loop's label lies on no line
 * and on no loop's arc. And the bar of §05_05, every label seen whole: no two labels overlap.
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
      const on = (e: RoutedEdge): boolean => e.kind !== 'loop' && e.points.some((p, i) => i > 0 && crosses(e.points[i - 1]!, p, inner(edge.labelRect!)))
      if (edge.kind === 'loop' || !on(edge)) for (const e of layout.edges) if (on(e)) out.push(`label of ${name} lies only on ${nameOf(e)}`)
      const arcs = edge.kind === 'loop' ? layout.edges.filter(e => e.kind === 'loop') : []
      for (const e of arcs) if (loopSamples(e).some(p => inside(p, inner(edge.labelRect!)))) out.push(`label of loop ${name} covers the arc of ${nameOf(e)}`)
    }
    if (edge.kind === 'loop') {
      const samples = loopSamples(edge)
      for (const n of nodes) if (n.name !== edge.from && samples.some(p => inside(p, inner(n.rect)))) out.push(`loop ${name} goes through ${n.name}`)
      continue
    }
    for (let i = 1; i < edge.points.length; i++) {
      for (const n of nodes) {
        // An edge ends on the outline of its own node, which may lie inside the rectangle: its first and last stretch up to the middle.
        const own = (i === 1 && n.name === edge.from && reaches(edge.points[0]!, edge.points[1]!, n.rect)) ||
          (i === edge.points.length - 1 && n.name === edge.to && reaches(edge.points[i]!, edge.points[i - 1]!, n.rect))
        if (!own && crosses(edge.points[i - 1]!, edge.points[i]!, inner(n.rect))) out.push(`edge ${name} goes through ${n.name}`)
      }
    }
  }
  out.push(...pairsOverlapping(layout.frames.map(f => ({ name: `«${f.label}»`, rect: f.rect })), 'frames'))
  layout.frames.forEach(frame => {
    for (const n of nodes) if (!frame.members.includes(n.name) && overlaps(inner(frame.rect), inner(n.rect))) out.push(`${n.name} lies in the frame of «${frame.label}»`)
    const r = frame.labelRect
    if (!r) return
    const name = `group label «${frame.label}»`
    for (const n of nodes) if (overlaps(inner(r), inner(n.rect))) out.push(`${name} covers ${n.name}`)
    for (const l of labels) if (overlaps(inner(r), inner(l.rect))) out.push(`${name} covers the label of ${l.name}`)
    const own = frame.rect
    if (r.x < own.x || r.x + r.w > own.x + own.w + 0.01) out.push(`${name} is wider than its frame`)
  })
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
