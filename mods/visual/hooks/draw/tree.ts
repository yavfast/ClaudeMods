// [SP_VIS_02_08] Tree: top down, leaves in slots one after another, a parent centred over its children;
// when that needs a scale below 0.6, an indented list. The layout (`layoutTree`, pure; the tests check
// §05_02 on it) and its drawing (`drawTree`).

import { CONTENT_MAX } from '../constants'
import type { TreeNode } from '../notation/validate'
import type { DrawCtx, Drawer } from './draw'
import { exactly, type Needer, once, roomy } from './need'
import { nodesOf, textOf } from './nodes'
import { nodeLook, nodeSvg, roundedPath, straightPath, toneOf, type NodeLook, type Point, type Rect, type Tone } from './shapes'
import { MIN_SCALE, el, translate } from './svg'
import { ellipsize, textLines, textWidth } from './text'
import type { Theme } from './theme'

/** [SP_VIS_02_08] Levels 56 apart; slots of `max(96, label + 24)`, 16 between them. */
const LEVEL_GAP = 56
const SLOT_GAP = 16
/** [SP_VIS_02_08] The indented view: rows of 28, 24 per level, lines on the left. */
const ROW = 28
const INDENT = 24
const INDENT_SIZE = 14
const INDENT_TEXT_H = 20
const MARGIN = 4
/** [SP_VIS_02_08] The least room of an indented label: a deep item widens the list rather than lose its text. */
const INDENT_MIN_TEXT = 60

/** An item placed: its label, look and rectangle, its depth. */
export type PlacedItem = { label: string; look: NodeLook; rect: Rect; depth: number }

/** [SP_VIS_02_08] The layout of a Tree, from the origin: boxes and their links, or the indented list. */
export type TreeLayout = { mode: 'tree' | 'indent'; w: number; h: number; items: PlacedItem[]; links: Point[][] }

type Laid = { item: TreeNode; look: NodeLook; depth: number; x: number; children: Laid[] }

/** A subtree laid out from its left edge: its width and the centre of its root. */
function lay(item: TreeNode, depth: number, heights: number[]): { laid: Laid; w: number; center: number } {
  const look = nodeLook(textOf(item.args.label), 'box', toneOf(item.args.tone))
  heights[depth] = Math.max(heights[depth] ?? 0, look.h)
  const kids = nodesOf(item.args.children).map(child => lay(child, depth + 1, heights))
  if (kids.length === 0) return { laid: { item, look, depth, x: 0, children: [] }, w: look.w, center: look.w / 2 }
  let x = 0
  const centers: number[] = []
  for (const kid of kids) {
    shift(kid.laid, x)
    centers.push(x + kid.center)
    x += kid.w + SLOT_GAP
  }
  const span = x - SLOT_GAP
  let center = (centers[0]! + centers[centers.length - 1]!) / 2
  // A parent wider than its children's span moves them right, so nothing sticks out on the left.
  const left = center - look.w / 2
  if (left < 0) {
    for (const kid of kids) shift(kid.laid, -left)
    center -= left
  }
  const w = Math.max(span + Math.max(0, -left), center + look.w / 2)
  return { laid: { item, look, depth, x: center - look.w / 2, children: kids.map(k => k.laid) }, w, center }
}

function shift(laid: Laid, dx: number): void {
  laid.x += dx
  for (const child of laid.children) shift(child, dx)
}

/**
 * [SP_VIS_02_08] The layout of a Tree at a width: the tree when its scale stays ≥ `least`, else the indented list, as wide
 * as its rows.
 */
export function layoutTree(tree: TreeNode, width: number, least: number = MIN_SCALE): TreeLayout {
  const root = nodesOf([tree.args.root ?? null])[0]
  if (!root) return { mode: 'tree', w: 0, h: 0, items: [], links: [] }
  const heights: number[] = []
  const { laid, w } = lay(root, 0, heights)
  if (width / (w + 2 * MARGIN) >= least) return boxes(laid, w, heights)
  return indented(root, width)
}

function boxes(root: Laid, w: number, heights: readonly number[]): TreeLayout {
  const tops: number[] = []
  let y = MARGIN
  for (const h of heights) {
    tops.push(y)
    y += h + LEVEL_GAP
  }
  const items: PlacedItem[] = []
  const links: Point[][] = []
  const visit = (laid: Laid): Rect => {
    const rect = { x: laid.x + MARGIN, y: tops[laid.depth]!, w: laid.look.w, h: laid.look.h }
    items.push({ label: textOf(laid.item.args.label), look: laid.look, rect, depth: laid.depth })
    const mid = tops[laid.depth]! + heights[laid.depth]! + LEVEL_GAP / 2
    for (const child of laid.children) {
      const c = visit(child)
      const px = rect.x + rect.w / 2
      const cx = c.x + c.w / 2
      links.push([{ x: px, y: rect.y + rect.h }, { x: px, y: mid }, { x: cx, y: mid }, { x: cx, y: c.y }])
    }
    return rect
  }
  visit(root)
  return { mode: 'tree', w: w + 2 * MARGIN, h: y - LEVEL_GAP + MARGIN, items, links }
}

/** [SP_VIS_02_08] The indented list: a row of 28 per item, 24 per level, the label cut to the width. */
function indented(root: TreeNode, width: number): TreeLayout {
  const items: PlacedItem[] = []
  const links: Point[][] = []
  let row = 0
  // Returns the row the item took; its children follow it.
  const visit = (item: TreeNode, depth: number): number => {
    const mine = row++
    const tone = toneOf(item.args.tone)
    const x = MARGIN + depth * INDENT + 14
    const text = ellipsize(indentText(textOf(item.args.label), tone), Math.max(INDENT_MIN_TEXT, width - x - MARGIN), INDENT_SIZE)
    const look: NodeLook = { lines: [text], w: textWidth(text, INDENT_SIZE), h: INDENT_TEXT_H, shape: 'box', tone }
    const top = MARGIN + mine * ROW
    items.push({ label: textOf(item.args.label), look, rect: { x, y: top + (ROW - INDENT_TEXT_H) / 2, w: look.w, h: INDENT_TEXT_H }, depth })
    const lineX = MARGIN + depth * INDENT + 6
    for (const child of nodesOf(item.args.children)) {
      const y = MARGIN + visit(child, depth + 1) * ROW + ROW / 2
      links.push([{ x: lineX, y: top + ROW - 4 }, { x: lineX, y }, { x: lineX + INDENT - 2, y }])
    }
    return mine
  }
  visit(root, 0)
  const w = Math.max(...items.map(item => item.rect.x + item.rect.w + MARGIN))
  return { mode: 'indent', w, h: MARGIN * 2 + row * ROW, items, links }
}

function indentText(label: string, tone: Tone): string {
  return tone === 'done' ? `✓ ${label}` : label
}

/** [SP_VIS_01_15] A Tree at the content's width: the tree within CONTENT_MAX at full size, else the indented list. */
const fittedTree = (node: TreeNode, ctx: DrawCtx): TreeLayout => once(ctx, node, () => layoutTree(node, CONTENT_MAX, 1))

export const treeNeed: Needer = (node, ctx) => exactly(roomy(fittedTree(node, ctx).w))

/** [SP_VIS_02_08] Tree drawn: links under the items; items as Flow nodes, or the indented rows in the tone's colour. */
export const drawTree: Drawer = (node, width, ctx) => {
  const t = ctx.theme
  const layout = ctx.fit ? fittedTree(node, ctx) : layoutTree(node, width)
  let svg = ''
  for (const link of layout.links) svg += el('path', { d: layout.mode === 'tree' ? roundedPath(link) : straightPath(link), fill: 'none', stroke: t.muted, 'stroke-width': 1.5 })
  for (const item of layout.items) svg += layout.mode === 'tree' ? nodeSvg(item.rect, item.look, t) : rowSvg(item, t)
  const dx = layout.mode === 'tree' && layout.w < width ? (width - layout.w) / 2 : 0
  return { w: Math.max(width, layout.w), h: layout.h, svg: translate(dx, 0, svg) }
}

/** An indented row: the label in its tone's colour, bold when `active`. */
function rowSvg(item: PlacedItem, t: Theme): string {
  const tone = item.look.tone
  const fill = tone === 'normal' ? t.text : tone === 'muted' ? t.muted : t.tones[tone]
  return textLines(item.rect.x, item.rect.y, item.look.lines, { size: INDENT_SIZE, fill, bold: tone === 'active', lineHeight: INDENT_TEXT_H })
}
