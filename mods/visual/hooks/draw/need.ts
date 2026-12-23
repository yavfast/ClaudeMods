// [SP_VIS_01_15] The width a picture needs, from its content alone: each component gives the least width that breaks
// nothing (`min`) and the width with no needless wrapping (`want`); the picture takes the root's. The needs of the
// components stand beside their drawers; here are their form, the shares of a room and the picture's width. Pure.

import { CONTENT_MAX } from '../constants'
import type { TreeNode } from '../notation/validate'
import type { DrawCtx } from './draw'

/** [SP_VIS_01_15] The width need of a node in SVG units, whole numbers: `min` ≤ `want`. */
export type Need = { readonly min: number; readonly want: number }

/** [SP_VIS_01_15] The need of one component. May throw, as its drawer: the drawing then reports it. */
export type Needer = (node: TreeNode, ctx: DrawCtx) => Need

/** [SP_VIS_01_15] The need of a frame in place of a component: `empty`, `draw failed`, `too large to lay out`. */
export const NOTICE_NEED: Need = { min: 240, want: 240 }

/**
 * [SP_VIS_01_15] What a component laid out to count its need, made once per drawing and drawn as it is. A node has one
 * component, so one kind of value.
 */
export function once<T extends object>(ctx: DrawCtx, node: TreeNode, make: () => T): T {
  const made = ctx.laid.get(node) as T | undefined
  if (made) return made
  const value = make()
  ctx.laid.set(node, value)
  return value
}

/** x within [lo, hi]. */
export function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x))
}

/** A measured width as a whole number with room for the rounding of its sums: text that needs `x` fits in it. */
export function roomy(x: number): number {
  return Math.ceil(x + 0.01)
}

/** A need of one width. */
export function exactly(width: number): Need {
  return { min: width, want: width }
}

/** The sum of a list of numbers. */
export function sum(values: readonly number[]): number {
  return values.reduce((a, b) => a + b, 0)
}

/** [SP_VIS_01_15] The width of a picture whose root has this need. */
export function contentWidth(need: Need): number {
  return Math.ceil(Math.max(need.min, Math.min(need.want, CONTENT_MAX)))
}

/**
 * [SP_VIS_02_08] ColumnWidths: a room shared by needs. Everyone's `want` when it fits; else `min` and a part of the rest
 * by what each lacks to its `want`; else `min`, past the room. `fill` (a given width, [SP_VIS_02_07]): the widths take the
 * whole room, stretched or shrunk in proportion.
 */
export function columnWidths(needs: readonly Need[], room: number, fill = false): number[] {
  const wants = sum(needs.map(n => n.want))
  const mins = sum(needs.map(n => n.min))
  if (wants <= room) return needs.map(n => (fill ? (n.want * room) / wants : n.want))
  if (mins < room) return needs.map(n => n.min + ((n.want - n.min) * (room - mins)) / (wants - mins))
  return needs.map(n => (fill ? (n.min * room) / mins : n.min))
}

/** [SP_VIS_02_08] The shares of a Row's children: ColumnWidths, and what every `want` leaves goes equally. */
export function rowShares(needs: readonly Need[], room: number): number[] {
  const left = Math.max(0, room - sum(needs.map(n => n.want)))
  return columnWidths(needs, room).map(w => w + left / needs.length)
}
