// [PL_VIS_P5] [SP_VIS_05_02] Geometry checks of the diagram layouts: nodes that overlap, a label over a
// node, an edge through a node; participants and tree items that overlap.

import type { FlowLayout } from '../hooks/draw/flow'
import type { SequenceLayout } from '../hooks/draw/sequence'
import { overlaps, type Point, type Rect } from '../hooks/draw/shapes'
import type { TreeLayout } from '../hooks/draw/tree'

/** A rectangle shrunk by half a unit: touching edges and rounding are not an overlap. */
function inner(r: Rect): Rect {
  return { x: r.x + 0.5, y: r.y + 0.5, w: Math.max(0, r.w - 1), h: Math.max(0, r.h - 1) }
}

/** True when a segment enters a rectangle (Liang–Barsky clipping). */
export function crosses(p: Point, q: Point, r: Rect): boolean {
  let t0 = 0
  let t1 = 1
  const dx = q.x - p.x
  const dy = q.y - p.y
  const edges: [number, number][] = [[-dx, p.x - r.x], [dx, r.x + r.w - p.x], [-dy, p.y - r.y], [dy, r.y + r.h - p.y]]
  for (const [a, b] of edges) {
    if (a === 0) {
      if (b < 0) return false
      continue
    }
    const t = b / a
    if (a < 0) t0 = Math.max(t0, t)
    else t1 = Math.min(t1, t)
    if (t0 > t1) return false
  }
  return true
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

/**
 * [SP_VIS_05_02] Flow: nodes do not overlap; no label covers a node; no edge goes through a node. And the
 * bar of §05_05, every label seen whole: no two labels overlap.
 */
export function flowViolations(layout: FlowLayout): string[] {
  const nodes = layout.nodes.map(n => ({ name: n.id, rect: n.rect }))
  const out = pairsOverlapping(nodes, 'nodes')
  const labels = layout.edges.flatMap(e => (e.labelRect ? [{ name: `${e.from}→${e.to} «${e.label}»`, rect: e.labelRect }] : []))
  out.push(...pairsOverlapping(labels, 'labels'))
  for (const edge of layout.edges) {
    const name = `${edge.from}→${edge.to}`
    if (edge.labelRect) {
      for (const n of nodes) if (overlaps(inner(edge.labelRect), inner(n.rect))) out.push(`label of ${name} covers ${n.name}`)
    }
    if (edge.kind === 'loop') continue
    for (let i = 1; i < edge.points.length; i++) {
      for (const n of nodes) {
        if (crosses(edge.points[i - 1]!, edge.points[i]!, inner(n.rect))) out.push(`edge ${name} goes through ${n.name}`)
      }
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
