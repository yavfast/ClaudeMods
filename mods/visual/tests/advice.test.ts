// [PL_VIS_P22] [SP_VIS_02_08] [C_VIS_DEC_25] The checked advice `hard-to-read`: given when shorter edge labels make a flow
// easier to read, silent in every other case of §02_08.

import { expect, test } from 'claude-code/testing'
import { EDGE_LABEL_READABLE } from '../hooks/constants'
import { MAX_MESSAGE, type VisError } from '../hooks/errors'
import { draw, type DrawCtx } from '../hooks/draw/draw'
import { flowBlock, layoutFlow, type FlowMarks } from '../hooks/draw/flow'
import { flowReadability } from '../hooks/draw/readability'
import { THEME } from '../hooks/draw/theme'
import { parse } from '../hooks/notation/parse'
import { validate, type TreeNode } from '../hooks/notation/validate'
import { VOCAB_V1 } from '../hooks/notation/vocab'

const LONG = 'own connection: the list, the tools of a view'

/** The picture of a live session (2026-12-15) the advice came from: 8 nodes, 10 edges, one label of 45 characters. */
function app(label: string, extra = ''): string {
  return `Flow([Node("model", "Model", "round"), Node("host", "Host Claude Code"), Node("server", "HTTP server of MCP", "cylinder"), Node("mod", "The visual mod"), Node("card", "A card in the chat: «Open the view»"), Node("tab", "The tab «Applications»"), Node("sandbox", "A sandbox of another origin"), Node("view", "The view", "round")], [["model", "host", "a call"], ["host", "server", "session link"], ["host", "mod", "input and result"], ["mod", "card", "under the call"], ["mod", "server", "${label}"], ["mod", "tab", "call record, HTML"], ["tab", "sandbox"], ["sandbox", "view", "input, result"], ["view", "tab", "requests"], ["tab", "mod", "calls, messages"]${extra}], "right", [Group("The page of the mod", ["tab", "sandbox", "view"])])`
}

function treeOf(source: string): TreeNode {
  const { tree, problems } = validate(parse(source), VOCAB_V1)
  if (!tree) throw new Error(`no tree: ${JSON.stringify(problems)}`)
  return tree
}

function advice(source: string, width: number | null = null): VisError[] {
  return draw(treeOf(source), THEME, width).problems.filter(p => p.code === 'hard-to-read')
}

function defects(source: string): number {
  return flowReadability(layoutFlow(treeOf(source), 960, THEME)!).length
}

test('a flow hard to read whose trial with short labels is better gets one warning with both counts and the long labels; the picture is the same [SP_VIS_02_08]', () => {
  const cut = `${LONG.slice(0, EDGE_LABEL_READABLE - 1)}…`
  const [before, after] = [defects(`root = ${app(LONG)}`), defects(`root = ${app(cut)}`)]
  expect([before, after]).toEqual([1, 0])
  expect(advice(`root = ${app(LONG)}`)).toEqual([{
    source: 'draw', code: 'hard-to-read', severity: 'warning', statement: 'root', component: 'Flow', path: null,
    message: '1 place of this Flow is hard to read (a line under a label, a shared line); with edge labels of at most 24 characters: 0',
    hint: `shorten: "${LONG.slice(0, 24)}…" (${LONG.length})`,
  }])
  // Used twice, a statement is advised once.
  expect(advice(`root = Card("twice", [f, f])\nf = ${app(LONG)}`).length).toBe(1)
  // Two flows written in one statement, with the same long labels: each has its own advice.
  const L = 'a label of this edge that is long'
  const two = `root = Column([Flow([], [["d", "b", "${L}"], ["a", "b", "${L}"], ["c", "b", "${L}"], ["c", "b", "${L}"]], "down"), Flow([], [["c", "b", "${L}"], ["a", "b"], ["d", "b", "${L}"], ["d", "b", "${L}"]], "down")])`
  expect(advice(two).length).toBe(2)
})

test('many long labels: the hint names those that fit in its limit and counts the rest [SP_VIS_02_08]', () => {
  const label = 'a label of this edge that is long'
  const edges = [['d', 'b', label], ['a', 'b', label], ['c', 'b', label], ['c', 'b', label]]
  const source = (name: string): string => `root = Flow([], ${JSON.stringify(edges.map(([a, b, l]) => [a, b, name + l]))}, "down")`
  const [found] = advice(source(''))
  expect(found!.hint).toBe(`shorten: ${Array.from({ length: 4 }, () => '"a label of this edge tha…" (33)').join(', ')}`)
  // Wide characters outside the BMP count as one each and are never halved.
  expect(advice(source('😀'))[0]!.hint).toContain('"😀a label of this edge th…" (34)')
  // A line break in a label does not break the line of the result.
  expect(advice(source('two\n'))[0]!.hint).toContain('"two a label of this edge…" (37)')
  const fan = `root = Flow([], ${JSON.stringify([...edges, ...edges.slice(0, 3)])}, "down")`
  const wide = advice(fan)[0]
  const shown = defects(fan)
  expect(shown).toBeGreaterThan(1)
  expect(wide!.message.startsWith(`${shown} places of this Flow are hard to read (`)).toBe(true)
  expect(wide!.hint!.length).toBeLessThanOrEqual(MAX_MESSAGE)
  expect(wide!.hint).toMatch(/^shorten: ("a label of this edge tha…" \(33\)(, )?)+ and \d+ more$/)
})

test('no advice: short labels, a flow that reads well, a trial no better, past the complexity budget, a given width [SP_VIS_02_08]', () => {
  expect(advice(`root = ${app('own connection')}`)).toEqual([])
  const clear = `root = Flow(["a", "b"], [["a", "b", "${LONG}"]])`
  expect([defects(clear), advice(clear)]).toEqual([0, []])
  const noBetter = 'root = Flow([], [["a", "b"], ["a", "b", "a label of this edge that is long"], ["a", "b"], ["a", "b", "a label of this edge that is long"]], "down")'
  expect(defects(noBetter)).toBeGreaterThan(0)
  expect(advice(noBetter)).toEqual([])
  const over = `root = ${app(LONG, ', ["model", "mod"], ["host", "card"], ["card", "view"]')}`
  expect(defects(over)).toBeGreaterThan(0)
  expect(advice(over)).toEqual([])
  expect(advice(`root = ${app(LONG)}`, 960)).toEqual([])
})

test('no advice on the session map, nor when the layout budget has no room for the trial [SP_VIS_02_08] [SP_VIS_02_07]', () => {
  const flow = treeOf(`root = ${app(LONG)}`)
  const run = (items: number, marks: FlowMarks | null): { codes: string[]; used: number; svg: string } => {
    const codes: string[] = []
    const ctx: DrawCtx = {
      theme: THEME, converted: new Map(), budget: { items, tests: 1e6, need: 0 }, fit: true, laid: new Map(),
      need: () => ({ min: 0, want: 0 }), child: () => null, report: (_, code) => codes.push(code),
    }
    const svg = flowBlock(flow, 960, ctx, marks).svg
    return { codes, used: items - ctx.budget.items, svg }
  }
  const map = run(1e5, { node: () => null, edge: () => null })
  expect(map.codes).toEqual([])
  const full = run(1e5, null)
  expect(full.codes).toEqual(['hard-to-read'])
  expect(full.used).toBeGreaterThan(map.used)
  const tight = run(map.used, null)
  expect(tight.codes).toEqual([])
  expect(tight.svg).toBe(full.svg)
})
