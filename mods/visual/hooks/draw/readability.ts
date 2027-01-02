// [SP_VIS_05_05] [SP_VIS_02_08] What is hard to read in a flow laid out: the count behind the mod's advice
// `hard-to-read` (C_VIS_DEC_25) and the measure of the tests (rule STRUCT-01: one home for both). Pure.

import type { FlowLayout, RoutedEdge } from './flow'
import { cornersOf, crosses, inside, ownMarks, type Point, type Rect } from './shapes'

/** A rectangle shrunk by half a unit: touching edges and rounding are not an overlap. */
export function inner(r: Rect): Rect {
  return { x: r.x + 0.5, y: r.y + 0.5, w: Math.max(0, r.w - 1), h: Math.max(0, r.h - 1) }
}

/** An edge as the problems name it. */
export const nameOf = (e: RoutedEdge): string => `${e.from}→${e.to}`

/**
 * [SP_VIS_05_05] FlowDefects, each named: a segment under the label of another edge or under a group's label
 * (an edge's last segment into a member of that group passes under it by design); a label over a bend
 * or the arrowhead of its own line; a stretch longer than 2 that segments of two edges share.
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
    if (edge.labelRect && edge.kind !== 'loop' && ownMarks(ps).some(p => inside(p, inner(edge.labelRect!)))) out.push(`the label of ${name} covers its own bend or arrowhead`)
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
