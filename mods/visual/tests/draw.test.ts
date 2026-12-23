// [PL_VIS_P4] Drawing (§02_07, §02_08, §02_10, §03_02): determinism of the probe descriptions, problems
// that never break the drawing, the `draw failed` frame, the text alternative of every class, controls
// outside the SVG, ready formats as images from data, the chart scale.

import { expect, test } from 'claude-code/testing'
import { MAX_TABLE_CELLS, VIEW_KINDS } from '../hooks/constants'
import { alternative, textAlternative } from '../hooks/draw/alt'
import { CHART_DRAWERS, ganttScale, niceScale, timeTick } from '../hooks/draw/charts'
import { draw, type DrawCtx, type Drawing } from '../hooks/draw/draw'
import { base64, svgDataUri } from '../hooks/draw/svg'
import { DARK, darkPairs, IMAGE_BACKING, THEME } from '../hooks/draw/theme'
import { parse } from '../hooks/notation/parse'
import { validate, type TreeNode } from '../hooks/notation/validate'
import { VOCAB_V1 } from '../hooks/notation/vocab'
import { fitOf, offeredOf, offeredViews, withRep } from '../hooks/draw/views'
import { ganttData } from '../hooks/notation/time'
import { PROBE } from './fixtures/probe'

function treeOf(source: string): TreeNode {
  const { tree, problems } = validate(parse(source), VOCAB_V1)
  if (!tree) throw new Error(`no tree: ${JSON.stringify(problems)}`)
  return tree
}

function drawn(source: string): Drawing {
  return draw(treeOf(source))
}

function codes(d: Drawing): string[] {
  return d.problems.map(p => `${p.code}${p.path ?? ''}`)
}

test('the probe descriptions draw the same SVG twice, a document with numbers of one decimal [SP_VIS_05_02]', () => {
  for (const [name, source] of Object.entries(PROBE)) {
    const a = drawn(source)
    const b = drawn(source)
    expect(a.svg).toBe(b.svg)
    expect(a.svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true)
    expect(a.svg.includes(`viewBox="0 0 ${a.width} ${a.height}"`)).toBe(true)
    expect(/\d\.\d\d/.test(a.svg) || a.svg.includes('NaN') || a.svg.includes('undefined')).toBe(false)
    expect([name, a.problems]).toEqual([name, []])
  }
})

test('a problem never breaks the drawing: limits, bad values, a removed Svg, a Diagram without converter [SP_VIS_05_02] [SP_VIS_03_02]', () => {
  const cases: { source: string; problems: string[]; contains: string[] }[] = [
    { source: 'root = Card("t", [Text("a"), Foo("x")])', problems: [], contains: ['>a</text>'] },
    { source: 'root = Progress("p", 5, 0)', problems: ['type-mismatch/max'], contains: ['5 / 100 (5%)'] },
    {
      source: 'root = PieChart(["a","b","c","d","e","f","g","h","i","j"], [1, -1, 3, 4, 5, 6, 7, 8, 9, 10])',
      problems: ['type-mismatch/values/1', 'limit-exceeded/values'],
      // Nine slices above 0 (sum 53): the two smallest (1 and 3) merge into "other", 4 of 53.
      contains: ['other 7.5%'],
    },
    { source: 'root = BarChart(["a","b","c"], [Series("s", [1, 2])])', problems: ['series-length/series/0'], contains: ['<rect'] },
    {
      source: 'root = Card("t", [Svg("<html/>", "x"), Text("after")])',
      problems: ['type-mismatch/source'],
      contains: ['>after</text>'],
    },
    { source: 'root = Diagram("mermaid", "graph TD; a-->b")', problems: [], contains: ['mermaid needs mmdc: not converted', 'graph TD; a--&gt;b'] },
    {
      source: `root = Table(["n", "v"], [${Array.from({ length: MAX_TABLE_CELLS / 2 + 1 }, (_, k) => `["r${k}", ${k}]`).join(', ')}])`,
      problems: ['limit-exceeded/rows'],
      contains: ['… 1 more rows', `>r${MAX_TABLE_CELLS / 2 - 1}</text>`],
    },
    // [SP_VIS_02_05] Nothing to draw is the `empty` frame; an empty list is the validator's report.
    { source: 'root = BarChart([], [Series("s", [1])])', problems: ['series-length/series/0'], contains: ['>empty</text>'] },
    { source: 'root = LineChart(["a"], [Series("s", [null])])', problems: ['empty/series'], contains: ['>empty</text>'] },
    { source: 'root = PieChart(["a", "b"], [0, -1])', problems: ['type-mismatch/values/0', 'type-mismatch/values/1', 'empty/values'], contains: ['>empty</text>'] },
    // Numbers past the double range (`1e999` is Infinity) and near its ends: drawn, never a hang or NaN.
    { source: 'root = BarChart(["a", "b"], [Series("s", [1e999, 2])])', problems: ['type-mismatch/series/0/values/0'], contains: ['<rect'] },
    { source: 'root = BarChart(["a", "b"], [Series("s", [-1e308, 1e308])])', problems: [], contains: ['<rect'] },
    { source: 'root = LineChart(["a"], [Series("s", [1.79e308])])', problems: [], contains: ['<circle'] },
    { source: 'root = PieChart(["a", "b", "c"], [1e999, 1, 2])', problems: ['type-mismatch/values/0'], contains: ['b 33.3%', 'c 66.7%'] },
    // [SP_VIS_DEC_11] A value the validation does not accept is a gap in its place: 3 stays under "c".
    { source: 'root = PieChart(["a", "b", "c"], [1, "x", 3])', problems: [], contains: ['a 25%', 'c 75%'] },
    { source: 'root = Progress("a", 5, 1e999)', problems: ['type-mismatch/max'], contains: ['5 / 100 (5%)'] },
    { source: 'root = Svg("<svg width=\'1e308\' viewBox=\'0 0 1 10\'/>", "x")', problems: [], contains: ['width="300" height="150"'] },
    // A frame at most 10 × its width high: a huge size stays finite, the picture fits in it whole.
    { source: 'root = Svg("<svg width=\'1\' height=\'1e308\'/>", "x")', problems: [], contains: ['width="1" height="10"'] },
    { source: 'root = Svg("<svg viewBox=\'0 0 1 1e308\'/>", "x")', problems: [], contains: ['width="1" height="10"'] },
    { source: 'root = LineChart(["a"], [Series("s", [1e-150])])', problems: [], contains: ['>1e-150</text>'] },
  ]
  for (const c of cases) {
    const d = drawn(c.source)
    expect(d.svg.length > 0).toBe(true)
    expect(codes(d)).toEqual(c.problems)
    for (const text of c.contains) expect(d.svg.includes(text)).toBe(true)
    expect(/NaN|Infinity|undefined/.test(d.svg)).toBe(false)
  }
})

test('a component whose drawing throws becomes the frame `draw failed` and `draw-failed`; the rest is drawn [SP_VIS_02_07]', () => {
  const bogus: TreeNode = { component: 'Bogus', args: {}, statement: 'b', path: '/children/0' }
  const text: TreeNode = { component: 'Text', args: { text: 'still here', tone: 'normal' }, statement: 'root', path: '/children/1' }
  const d = draw({ component: 'Card', args: { title: 'T', children: [bogus, text] }, statement: 'root', path: '/' })
  expect(d.svg.includes('draw failed: Bogus')).toBe(true)
  expect(d.svg.includes('>still here</text>')).toBe(true)
  expect(d.problems.map(p => [p.source, p.code, p.severity, p.statement, p.component])).toEqual([['draw', 'draw-failed', 'error', 'b', 'Bogus']])
})

test('the text alternative of every class follows §02_10; the agent alt replaces it [SP_VIS_05_01]', () => {
  const source = [
    'root = Card("Report", [row, table, code, flow, seq, tree, bars, pie, svg, gone, dia, form, pick], "end")',
    'row = Row([Metric("Applies", 42, "+5", "x"), Progress("Done", 150, 200), Text("plain")])',
    'table = Table(["Name", "Count"], [["a|b", 1], ["c", 2]])',
    'code = Code("let x = 1", "ts")',
    'flow = Flow(["a", Node("b", "Bee", "box", "active"), "c"], [["a", "b", "go"], ["b", "a"]], "right", [Group("G", ["a", "b"])])',
    'seq = Sequence(["A", "B"], [["A", "B", "hi"], Msg("B", "A", "ok", "reply"), Msg("A", "A", "think", "note")])',
    'tree = Tree(Item("top", [Item("x"), Item("y", [Item("z")])]))',
    'bars = BarChart(["Mon", "Tue"], [Series("s1", [1, 2]), Series("s2", [3])], "k")',
    'pie = PieChart(["p", "q"], [1, 3])',
    'svg = Svg("<svg width=\'10\' height=\'10\'/>", "a dot")',
    'gone = Svg("<html/>", "removed, so not in the text")',
    'dia = Diagram("dot", "digraph { a -> b }")',
    'form = Form("Send", [Field("comment", "Comment"), Select("pick", "Pick", ["x", "y"])])',
    'pick = Choices("c", ["A", "B", "C"])',
  ].join('\n')
  const tree = treeOf(source)
  const expected = [
    '**Report**',
    'Applies: 42 x (+5)',
    'Done: 150/200 (75%)',
    'plain',
    '| Name | Count |\n| --- | --- |\n| a\\|b | 1 |\n| c | 2 |',
    '```ts\nlet x = 1\n```',
    'Flow (3 nodes, 2 edges):\n- a → Bee (go)\n- Bee → a\n- c\nGroups: G: a, Bee\nNow: Bee',
    '1. A → B: hi\n2. B ⇢ A: ok\n3. note over A: think',
    '- top\n  - x\n  - y\n    - z',
    '| k | s1 | s2 |\n| --- | --- | --- |\n| Mon | 1 | 3 |\n| Tue | 2 |  |',
    '| label | value | percent |\n| --- | --- | --- |\n| p | 1 | 25% |\n| q | 3 | 75% |',
    'a dot',
    'dot diagram:\n\n```dot\ndigraph { a -> b }\n```',
    'Form «Send»: Comment, Pick',
    'Choices: A | B | C',
    '_end_',
  ].join('\n\n')
  expect(alternative(tree)).toBe(expected)
  expect(textAlternative(tree, null)).toBe(expected)
  expect(textAlternative(tree, 'the agent says')).toBe('the agent says')
  // A chart drawn as the `empty` frame says so.
  expect(alternative(treeOf('root = LineChart(["a"], [Series("s", [null])])'))).toBe('LineChart: empty')
  expect(alternative(treeOf('root = PieChart(["a", "b"], [0, -1])'))).toBe('PieChart: empty')
})

test('controls go to `controls` in tree order, not into the SVG; only controls draw nothing [SP_VIS_01_08] [SP_VIS_DEC_02]', () => {
  const only = drawn('root = Column([Form("Ask", [Field("q", "Question")]), Choices("c", ["A", "B"])])')
  expect(only.svg).toBe('')
  expect(only.controls.map(c => [c.component, c.key])).toEqual([['Form', 'form:/children/0'], ['Choices', 'choices:/children/1']])
  const mixed = drawn(PROBE.form!)
  expect(mixed.controls.map(c => c.key)).toEqual(['choices:/children/2', 'form:/children/3'])
  expect(mixed.svg.includes('Send a remark')).toBe(false)
})

test('Svg and Diagram are images from data: base64 of UTF-8, no markup of theirs in the drawing [SP_VIS_DEC_08]', () => {
  expect(base64(new TextEncoder().encode('✓'))).toBe('4pyT')
  expect(base64(new TextEncoder().encode('ab'))).toBe('YWI=')
  expect(svgDataUri('<svg/>')).toBe('data:image/svg+xml;base64,PHN2Zy8+')
  const raw = '<?xml version="1.0"?><!-- c --><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2000 1000"><script>alert(1)</script></svg>'
  const d = draw(treeOf(`root = Svg(${JSON.stringify(raw)}, "x")`))
  expect(d.svg.includes('<script')).toBe(false)
  // 2000 × 1000 fitted into IMAGE_MAX: 1600 × 800, never wider than the drawing.
  expect([d.width, d.svg.includes('<image x="0" y="0" width="1600" height="800"')]).toEqual([1600, true])
  const converted = new Map([['dot\na -> b', { svg: '<svg width="100" height="50"/>' }]])
  const diagram = draw(treeOf('root = Diagram("dot", "a -> b")'), undefined, undefined, converted)
  expect(diagram.svg.includes(`xlink:href="${svgDataUri('<svg width="100" height="50"/>')}"`)).toBe(true)
})

test('the chart scale runs from min(0, minimum) to a round maximum in at most 6 steps of 1, 2 or 5 × 10^k; past the double range, its ends and their middle; a wide axis widens the chart block [SP_VIS_02_08]', () => {
  expect(niceScale(30, 200)).toEqual({ lo: 0, hi: 200, step: 50, ticks: [0, 50, 100, 150, 200] })
  expect(niceScale(-30, 80)).toEqual({ lo: -40, hi: 80, step: 20, ticks: [-40, -20, 0, 20, 40, 60, 80] })
  expect(niceScale(0, 0).ticks).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1])
  // From 0 to above 12 and up to 15 × 10^k: no step of 1, 2 or 5 gives 4–6 divisions; 5 gives 3.
  expect(niceScale(0, 13).ticks).toEqual([0, 5, 10, 15])
  expect(niceScale(-1e308, 1e308).ticks).toEqual([-1e308, 0, 1e308])
  expect(niceScale(0, 1.79e308).ticks).toEqual([0, 1.79e308 / 2, 1.79e308])
  // A tick label wider than the narrow width: the plot stays inside the chart block, which grows past it.
  const ctx: DrawCtx = { theme: THEME, converted: new Map(), budget: { items: Infinity, tests: Infinity, need: 0 }, fit: false, need: () => ({ min: 1, want: 1 }), laid: new Map(), child: () => null, report: () => {} }
  const block = CHART_DRAWERS.BarChart!(treeOf('root = BarChart(["x", "y"], [Series("s", [1e20, 2e20])])'), 99.2, ctx)!
  const right = Math.max(...[...block.svg.matchAll(/ x2="([\d.]+)"/g)].map(m => Number(m[1])))
  expect(block.w > 99.2 && right <= block.w).toBe(true)
})

test('the dark palette: one dark pair per light colour; the drawing maps each colour it uses under prefers-color-scheme: dark, fill then stroke by value, right after the root tag [SP_VIS_01_08] [SP_VIS_DEC_03]', () => {
  expect(darkPairs(THEME, DARK).conflicts).toEqual([])
  // [SP_VIS_01_08] The backing under an embedded image has no dark pair: it stays light in a dark theme.
  expect(THEME.dark!.has(IMAGE_BACKING)).toBe(false)
  expect(drawn('root = Svg("<svg width=\'40\' height=\'20\'/>", "x")').svg).toContain(`fill="${IMAGE_BACKING}"/><image`)
  const source = 'root = Flow([Node("a", "A", "box", "active"), Node("b", "B", "round", "done")], [["a", "b", "go"]], "right", [Group("G", ["a", "b"])])'
  const d = drawn(source)
  const svg = d.svg
  expect(svg).toBe(drawn(source).svg)
  const head = svg.indexOf('>') + 1
  const style = /^<style>@media \(prefers-color-scheme: dark\)\{(.*)\}<\/style>/.exec(svg.slice(head))
  expect(style).not.toBeNull()
  const rules = [...style![1]!.matchAll(/\[(fill|stroke)="(#[0-9a-f]{6})"\]\{\1:(#[0-9a-f]{6})\}/g)].map(m => [m[1]!, m[2]!, m[3]!])
  // Every light colour of a `fill` or `stroke` with a pair has its rule, with the table's dark pair; fill first, then by value.
  const used = new Set([...svg.slice(head + style![0].length).matchAll(/ (fill|stroke)="(#[0-9a-f]{6})"/g)].map(m => `${m[1]} ${m[2]}`))
  expect(rules.map(([a, l]) => `${a} ${l}`)).toEqual([...used].filter(u => THEME.dark!.has(u.split(' ')[1]!)).sort((x, y) => (x.split(' ')[0] === y.split(' ')[0] ? (x < y ? -1 : 1) : x.startsWith('fill') ? -1 : 1)))
  expect(rules.every(([, l, dk]) => THEME.dark!.get(l!) === dk)).toBe(true)
  expect(rules.some(([a, l]) => a === 'fill' && l === THEME.background)).toBe(true)
  // A theme without dark pairs draws no style.
  expect(draw(treeOf(source), { ...THEME, dark: undefined }).svg.includes('<style>')).toBe(false)
})

test('representations: the fit of each kind, the union a visualization offers, the conversions of §02_20, view-unfit; null or a kind not offered draws the same bytes [SP_VIS_02_20] [SP_VIS_05_01] [SP_VIS_05_02]', () => {
  // [SP_VIS_02_20] C_VIS_DEC_16: the fit by the data as drawn; the first check that fails gives the reason.
  const two = treeOf('root = BarChart(["a", "b"], [Series("x", [1, 2]), Series("y", [3, -1])], "ms", ["line", "pie", "table", "line"])')
  expect(VIEW_KINDS.map(kind => fitOf(two, kind))).toEqual([null, null, 'it needs one series', null])
  expect(offeredOf(two)).toEqual(['line', 'table'])
  const d = draw(two)
  expect(codes(d)).toEqual(['view-unfit/views/1'])
  expect(d.problems[0]!.message).toBe('pie does not fit this BarChart: it needs one series')
  expect(fitOf(treeOf('root = BarChart(["a", "b"], [Series("x", [1, -2])])'), 'pie')).toBe('it needs values of 0 or more, one of them above 0')
  expect(fitOf(treeOf('root = BarChart(["a"], [Series("x", [1])])'), 'line')).toBe('it needs 2 labels or more')
  expect(fitOf(treeOf('root = BarChart(["a", "b"], [Series("x", [null, null])])'), 'line')).toBe('there is nothing to draw')
  // The conversions, by the table.
  expect(withRep(two, 'line')).toEqual({ ...two, component: 'LineChart', args: { labels: ['a', 'b'], series: two.args.series!, unit: 'ms' } })
  expect(withRep(two, 'table').args).toEqual({ columns: ['', 'x (ms)', 'y (ms)'], rows: [['a', 1, 3], ['b', 2, -1]] })
  const pie = treeOf('root = PieChart(["a", "b", "c"], [2, 2, 4], ["bar", "table"])')
  expect(withRep(pie, 'table').args).toEqual({ columns: ['', 'value', 'percent'], rows: [['a', 2, '25%'], ['b', 2, '25%'], ['c', 4, '50%']] })
  const bars = withRep(pie, 'bar')
  expect([bars.component, bars.args.labels, (bars.args.series as TreeNode[]).map(s => s.args)]).toEqual(['BarChart', ['a', 'b', 'c'], [{ name: '', values: [2, 2, 4] }]])
  const gantt = treeOf('root = Gantt([["a", "14:00", "15:30"], ["b", "15:30", "15:40"], ["c", "x", 1]], null, ["bar", "table"])')
  const durations = withRep(gantt, 'bar')
  expect([durations.component, durations.args.labels, (durations.args.series as TreeNode[])[0]!.args, durations.args.unit])
    .toEqual(['BarChart', ['a', 'b', 'c'], { name: 'duration', values: [90, 10, null] }, 'min'])
  expect(withRep(gantt, 'table').args).toEqual({ columns: ['', 'start', 'end', 'duration'], rows: [['a', '14:00', '15:30', '1 h 30 min'], ['b', '15:30', '15:40', '10 min'], ['c', 'x', '1', '']] })
  expect((withRep(treeOf('root = Gantt([["a", "2026-12-01", "2026-12-02 12:00"]], null, ["bar"])'), 'bar').args.series as TreeNode[])[0]!.args.values).toEqual([36])
  expect(withRep(treeOf('root = Gantt([["a", "2026-12-01", "2026-12-05"]], null, ["bar"])'), 'bar').args.unit).toBe('d')
  // A card of two charts offers the union in the order of first mention; the kind goes to each chart that offers it.
  const card = treeOf('root = Card("c", [BarChart(["a", "b"], [Series("x", [1, 2])], null, ["table"]), LineChart(["a", "b"], [Series("x", [1, 2])], null, ["bar", "table"])])')
  expect(offeredViews(card)).toEqual(['table', 'bar'])
  expect((withRep(card, 'bar').args.children as TreeNode[]).map(c => c.component)).toEqual(['BarChart', 'BarChart'])
  expect((withRep(card, 'table').args.children as TreeNode[]).map(c => c.component)).toEqual(['Table', 'Table'])
  // [SP_VIS_05_02] null, or a kind the visualization does not offer: the agent's tree, the same bytes.
  expect(withRep(two, null)).toBe(two)
  expect(withRep(two, 'pie')).toBe(two)
  expect(draw(withRep(two, 'bar')).svg).toBe(d.svg)
})

test('Gantt draws a bar per row with an interval, the durations as labels, a row without a bar by its name; its alternative is the table of §02_10 [SP_VIS_02_08] [SP_VIS_02_10]', () => {
  const d = drawn('root = Gantt([["Phase 1", "2026-11-30 14:06", "2026-11-30 15:28"], ["Phase 2", "2026-11-30 15:45", "2026-11-30 16:36"], ["bad", "x", 1]])')
  expect(codes(d)).toEqual([])
  expect(d.svg).toContain('1 h 22 min')
  expect(d.svg).toContain('51 min')
  // A bar at the right edge keeps its label on its left (live run of phase 15).
  const edge = drawn('root = Gantt([["a", "13:57", "15:28"], ["last", "23:15", "23:54"]])')
  expect(edge.svg).toContain('39 min')
  expect(d.svg).toContain('2026-11-30')
  expect(d.svg.match(/<rect /g)!.length).toBeGreaterThanOrEqual(2)
  expect(alternative(treeOf('root = Gantt([["a", 0, 82], ["b", 100, 161]], "min")'))).toBe('|  | start | end | duration |\n| --- | --- | --- | --- |\n| a | 0 | 82 | 82 min |\n| b | 100 | 161 | 61 min |')
  expect(codes(drawn('root = Gantt([["a", "x", 1]])'))).toEqual(['empty/rows'])
  expect(alternative(treeOf('root = Gantt([["a", "x", 1]])'))).toBe('Gantt: empty')
})

test('the axis of a Gantt: steps of time with at most 6 divisions (past 14 days a multiple of it), midnight and the year in the labels, 24:00, large numbers without NaN [SP_VIS_02_08]', () => {
  const axis = (rows: unknown[][]): { divisions: number; step: number; labels: string[] } => {
    const data = ganttData(rows as never)
    const sc = ganttScale(data)!
    const kind = data.kind!
    return { divisions: sc.ticks.length - 1, step: sc.step, labels: kind === 'number' ? sc.ticks.map(String) : sc.ticks.map(t => timeTick(t, sc, kind)) }
  }
  expect(axis([['a', '10:00', '12:00']])).toEqual({ divisions: 4, step: 1800, labels: ['10:00', '10:30', '11:00', '11:30', '12:00'] })
  expect(axis([['a', '08:00', '23:30']]).labels.at(-1)).toBe('24:00')
  expect(axis([['a', '2026-11-29 10:00', '2026-12-01 18:00']])).toEqual({ divisions: 6, step: 43200, labels: ['11-29', '12:00', '11-30', '12:00', '12-01', '12:00', '12-02'] })
  // Within one year (the axis rounded down to 28 days must not reach back into the year before).
  const quarter = axis([['a', '2026-04-01', '2026-06-30']])
  expect([quarter.step, quarter.divisions <= 6, quarter.labels.every(l => /^\d\d-\d\d$/.test(l))]).toEqual([28 * 86400, true, true])
  const years = axis([['a', '2025-01-01', '2026-12-31']])
  expect([years.step % (14 * 86400), years.divisions <= 6, years.labels.every(l => /^\d{4}-\d\d-\d\d$/.test(l))]).toEqual([0, true, true])
  const big = ganttScale(ganttData([['a', 1764600000000, 1764600000003]]))!
  expect(big.ticks.every((t, i) => i === 0 || t > big.ticks[i - 1]!)).toBe(true)
  expect(drawn('root = Gantt([["a", 1764600000000, 1764600000003]])').svg).not.toContain('NaN')
})
