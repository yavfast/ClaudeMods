// [SP_VIS_02_07] The drawing contract: Draw(tree, theme, width) → Drawing. A block model: each pictured
// component gets the width it may take and gives back its size and markup; the tree is drawn top down.
// Controls go to `controls`, not into the SVG ([SP_VIS_DEC_02]). The same input gives the same bytes:
// no randomness, no clock, no environment, the order of the tree.

import { CONTENT_MAX, MAX_LABEL_TESTS, MAX_LAYOUT_ITEMS } from '../constants'
import { clip, type VisError } from '../errors'
import type { TreeNode, Value } from '../notation/validate'
import { BLOCK_DRAWERS, BLOCK_NEEDS, noticeBlock } from './blocks'
import { CHART_DRAWERS, CHART_NEEDS } from './charts'
import { contentWidth, type Need, type Needer, NOTICE_NEED } from './need'
import { classOf, isNode, pictured } from './nodes'
import { READY_DRAWERS, READY_NEEDS } from './ready'
import { drawFlow, flowNeed } from './flow'
import { drawSequence, sequenceNeed } from './sequence'
import { drawTree, treeNeed } from './tree'
import { reportUnfit } from './views'
import { SESSION_DRAWERS } from './session'
import type { SessionDraw } from '../session/expand'
import { MIN_SCALE, scale, svgDocument } from './svg'
import { THEME, type Theme } from './theme'

/** [SP_VIS_01_08] A node of a flow on the page: its rectangle in the drawing, `key` = `<Flow path>#<node id>`. */
export type NodeBox = { key: string; id: string; label: string; x: number; y: number; w: number; h: number }

/** [SP_VIS_01_08] A control for the places of display (§02_12): `key` is `form:<path>` or `choices:<path>`. */
export type ControlRef = { component: 'Form' | 'Choices'; key: string; path: string; node: TreeNode }

/** [SP_VIS_01_08] The result of drawing; kept in memory, never written to disk. */
export type Drawing = {
  /** SVG 1.1 with a viewBox; empty when no component is pictured. */
  svg: string
  /** ≥ the width drawn at: the content's ([SP_VIS_01_15]) or a given one; larger when what is drawn is wider. */
  width: number
  height: number
  controls: ControlRef[]
  nodes: NodeBox[]
  /** Problems of drawing and of converters. */
  problems: VisError[]
}

/**
 * A drawn component: its size and its markup from the origin (0, 0). `w` may exceed the width given.
 * `nodes`: the rectangles of Flow nodes inside it, from the same origin; a parent moves them with the
 * child, since only the parents know the offsets.
 */
export type Block = { w: number; h: number; svg: string; nodes?: readonly NodeBox[] }

/** [SP_VIS_02_09] What a converter gave for one `Diagram`: its SVG, or why there is none. */
export type DiagramOutcome = { svg: string } | { reason: string }

/** [SP_VIS_02_09] Converter outcomes by `<format>\n<source>`; the drawing never runs a program. */
export type Converted = ReadonlyMap<string, DiagramOutcome>

/**
 * [SP_VIS_02_07] The work left to the flow layouts of one drawing: items of layouts and tests of the
 * label search; `need` — what the last layout refused asked for.
 */
export type LayoutBudget = { items: number; tests: number; need: number }

/** What a drawer may use: the theme, the converter outcomes, the layout budget, drawing a child, reporting a problem. */
export type DrawCtx = {
  theme: Theme
  converted: Converted
  budget: LayoutBudget
  /** [SP_VIS_02_07] The picture is as wide as its content needs; false: at a given width (a section of the session page). */
  fit: boolean
  /** [SP_VIS_01_15] The need of a node, counted once per drawing. */
  need(node: TreeNode): Need
  /** [SP_VIS_01_15] What was laid out to count the needs, drawn as it is (`once`). */
  laid: Map<TreeNode, object>
  /**
   * [SP_SESS_02_12] A section of the session layout: the session data, the labels and the formatter of the page's
   * language the components of the class `session` draw from (types only: drawing imports no value of the part).
   */
  view?: SessionDraw
  /** A child drawn at a width; null when the child was removed (its problem reported). */
  child(node: TreeNode, width: number): Block | null
  /** A problem of a node: `path` inside the component (`/max`), `hint` as in VisError. */
  report(node: TreeNode, code: string, severity: 'error' | 'warning', path: string | null, message: string, hint?: string): void
}

/** Draws one component at a width; null removes it (after reporting why). May throw: see `draw-failed`. */
export type Drawer = (node: TreeNode, width: number, ctx: DrawCtx) => Block | null

/** [SP_VIS_02_07] The smallest scale of the content (its home: `svg.ts`, free of import cycles). */
export { MIN_SCALE }

/** Drawers by component name. */
const DRAWERS: Readonly<Record<string, Drawer>> = {
  ...BLOCK_DRAWERS, ...CHART_DRAWERS, ...READY_DRAWERS, ...SESSION_DRAWERS, Flow: drawFlow, Sequence: drawSequence, Tree: drawTree,
}

/** [SP_VIS_01_15] Needs by component name; the components of the session page have none (their sections have a given width). */
const NEEDS: Readonly<Record<string, Needer>> = {
  ...BLOCK_NEEDS, ...CHART_NEEDS, ...READY_NEEDS, Flow: flowNeed, Sequence: sequenceNeed, Tree: treeNeed,
}

/** [SP_VIS_01_15] The need of one component; one that throws takes a notice's: its drawing throws the same and reports it. */
function needOf(node: TreeNode, ctx: DrawCtx): Need {
  try {
    return NEEDS[node.component]?.(node, ctx) ?? NOTICE_NEED
  } catch {
    return NOTICE_NEED
  }
}

/**
 * [SP_VIS_02_07] Draw(tree, theme, width?) → Drawing. With no width the picture is as wide as its content needs
 * ([SP_VIS_01_15]) and never scaled: what is drawn wider widens it. A component that throws is replaced by a frame
 * `draw failed: <Component>` with an error `draw-failed`; the rest is drawn. At a given width content wider than the
 * width is scaled down to it, not below MIN_SCALE; wider still, the drawing is the content's width at
 * that scale. `converted` holds what the converters gave for each `Diagram` (§02_09). `view`: the session data of a
 * layout section ([SP_SESS_02_12]).
 */
export function draw(tree: TreeNode, theme: Theme = THEME, width: number | null = null, converted: Converted = new Map(), view?: SessionDraw): Drawing {
  const problems: VisError[] = []
  const seen = new Set<string>()
  const needs = new Map<TreeNode, Need>()
  const ctx: DrawCtx = {
    theme,
    converted,
    budget: { items: MAX_LAYOUT_ITEMS, tests: MAX_LABEL_TESTS, need: 0 },
    view,
    fit: width === null,
    laid: new Map(),
    need: node => {
      let need = needs.get(node)
      if (!need) needs.set(node, (need = needOf(node, ctx)))
      return need
    },
    child: (node, w) => drawNode(node, w, ctx),
    report: (node, code, severity, path, message, hint) => {
      const problem: VisError = {
        source: 'draw', code, severity, statement: node.statement, component: node.component, path, message: clip(message), hint: hint === undefined ? null : clip(hint),
      }
      // A statement referenced twice is drawn twice; its problem is reported once.
      const key = JSON.stringify([code, severity, problem.statement, problem.component, path, problem.message, problem.hint])
      if (seen.has(key)) return
      seen.add(key)
      problems.push(problem)
    },
  }
  const controls = controlsOf(tree)
  if (!pictured(tree)) return { svg: '', width: width ?? 0, height: 0, controls, nodes: [], problems }
  const room = width ?? contentWidth(ctx.need(tree))
  const root = drawNode(tree, room, ctx) ?? { w: room, h: 0, svg: '' }
  // One decimal, as every number of the document; rounded down, so the content never outgrows the width.
  const s = width !== null && root.w > width ? Math.max(Math.floor((width / root.w) * 10) / 10, MIN_SCALE) : 1
  // The size as the document's viewBox gives it: one decimal.
  const w = Math.round(Math.max(room, root.w * s) * 10) / 10
  const h = Math.round(root.h * s * 10) / 10
  const svg = svgDocument(w, h, scale(s, root.svg), { background: theme.background, fontFamily: theme.font.family, fontSize: theme.font.size, dark: theme.dark })
  // [SP_VIS_01_08] Node rectangles in the drawing's units: scaled as the content, one decimal.
  const at = (v: number): number => Math.round(v * s * 10) / 10
  const nodes = (root.nodes ?? []).map(n => ({ ...n, x: at(n.x), y: at(n.y), w: at(n.w), h: at(n.h) }))
  return { svg, width: w, height: h, controls, nodes, problems }
}

/** One component, its failure contained: a throw becomes the `draw failed` frame and `draw-failed`. */
function drawNode(node: TreeNode, width: number, ctx: DrawCtx): Block | null {
  try {
    const drawer = DRAWERS[node.component]
    if (!drawer) throw new Error(`no drawing for ${node.component} yet`)
    // [SP_VIS_02_08] A chart beside something wider than CONTENT_MAX does not stretch to it.
    const block = drawer(node, ctx.fit && classOf(node) === 'chart' ? Math.min(width, CONTENT_MAX) : width, ctx)
    // [SP_VIS_02_20] A chart's listed representations that its data does not fit.
    reportUnfit(node, ctx)
    return block
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e)
    ctx.report(node, 'draw-failed', 'error', null, `${node.component} could not be drawn: ${reason}`)
    // [SP_VIS_02_07] The frame in place of a component whose drawing failed.
    return noticeBlock(`draw failed: ${node.component}`, width, ctx.theme, true)
  }
}

/** [SP_VIS_01_08] The controls of a tree in tree order (depth first, arguments in signature order). */
function controlsOf(tree: TreeNode): ControlRef[] {
  const out: ControlRef[] = []
  const visit = (value: Value | undefined): void => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item)
      return
    }
    if (!isNode(value)) return
    if (classOf(value) === 'control') {
      const component = value.component as 'Form' | 'Choices'
      out.push({ component, key: `${component === 'Form' ? 'form' : 'choices'}:${value.path}`, path: value.path, node: value })
      return
    }
    for (const arg of Object.values(value.args)) visit(arg)
  }
  visit(tree)
  return out
}
