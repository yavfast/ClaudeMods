// [SP_VIS_01_05] Reading the validated tree for drawing and the text alternative: values by kind, the
// class of a component from the vocabulary (§01_07: the one source of the choice of drawing), whether a
// node gives anything to the picture, and the path of a part inside its component.

import { listOf, relative, type TreeNode, type Value } from '../notation/validate'
import { PAGE_PARTS, VOCAB_V1, type ComponentClass } from '../notation/vocab'

/** The items of a list value, and the path of a part inside its component (§01_02): the validator's own. */
export { listOf, relative as relativePath }

/** True for a component node (not a list, not a scalar, not null). */
export function isNode(value: Value | undefined): value is TreeNode {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * [SP_VIS_02_08] A number as drawn: a finite one, else null. A written number past the double range
 * (`1e999` reads as Infinity) is drawn as nothing.
 */
export function numberOf(value: Value | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/** True for a written number that is not finite: a drawer reports it before drawing it as nothing. */
export function isInfinite(value: Value | undefined): boolean {
  return typeof value === 'number' && !Number.isFinite(value)
}

/** The component nodes of a list, in order; an explicit `null` draws nothing and is left out. */
export function nodesOf(value: Value | undefined): TreeNode[] {
  return listOf(value).filter(isNode)
}

/** A string or a number as text; anything else (absent, null) is the empty text. */
export function textOf(value: Value | undefined): string {
  return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : ''
}

/** A string argument, or null when absent. */
export function optText(value: Value | undefined): string | null {
  return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : null
}

/** [SP_VIS_01_06] The class of a component by the vocabulary v1; null for a name it does not know. */
export function classOf(node: TreeNode): ComponentClass | null {
  return VOCAB_V1.byName.get(node.component)?.class ?? null
}

/**
 * [SP_VIS_01_08] [SP_VIS_DEC_02] Whether a node puts anything into the SVG: controls (`Form`, `Choices`)
 * never do, nor the page's own parts of the session layout ([SP_SESS_02_12]); `Row` and `Column` only through a
 * child that does; any other component does.
 */
export function pictured(node: TreeNode): boolean {
  const cls = classOf(node)
  if (cls === 'control' || PAGE_PARTS.has(node.component)) return false
  if (node.component === 'Row' || node.component === 'Column') return nodesOf(node.args.children).some(pictured)
  return true
}

/** The pictured children of a layout node, in order. */
export function picturedChildren(node: TreeNode): TreeNode[] {
  return nodesOf(node.args.children).filter(pictured)
}
