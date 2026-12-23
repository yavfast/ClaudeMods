// [PL_VIS_P7] The card under a `show` row (§02_12), mounted through the plugin on `vscode` and `terminal`:
// the stages and their status lines, the picture by surface (§02_11), the views, the keys `<id>-<role>`.
// The tests have no file system, so each card is drawn from its call's input (§02_18).
// Keep-Test: the card is what the person sees of every call; these mounts are the only check of the
// element tree each surface takes, short of a live run.

import { expect, test } from 'claude-code/testing'
import { CARD_ERROR_LINES, CHART_WIDTH, FRAME_CELLS, REPS_CELLS, SVG_WIDTH_LIMIT } from '../hooks/constants'
import {
  NO_TITLE, TEXT_SURFACE_NOTE, UI_DRAWING, UI_GROUP_SEP, UI_INTERRUPTED, UI_ON_PANE, UI_TOO_LARGE,
} from '../hooks/places/texts'

const SURFACES = ['vscode', 'terminal'] as const
type Surface = (typeof SURFACES)[number]

/** The props of a `show` row: its id, input and state. */
/** `output: null`: the call has no output yet (its input still written). */
function row(id: string, input: unknown, state: { output?: string | null; isRunning?: boolean; isInterrupted?: boolean } = {}) {
  return {
    tool_use_id: id, tool: 'mcp__visual__show', input,
    isRunning: state.isRunning ?? false, isErrored: false, isInterrupted: state.isInterrupted ?? false,
    output: state.output === null ? undefined : state.output ?? (state.isRunning ? undefined : 'visual: shown'),
  }
}

/** The `Svg` of a picture: in a Box of its own size within the keyed row. */
function svgOf(picture: { children: unknown[] } | undefined): { type: string; props: Record<string, unknown> } {
  const own = picture?.children[0] as { children: unknown[] }
  return own.children[0] as { type: string; props: Record<string, unknown> }
}

const HELLO = 'root = Card("Hello", [Text("one"), Text("two")])'

test('a shown card: the title, the picture by surface, the button row, no status; the views show the source and the data; target pane: the short card [SP_VIS_02_12] [SP_VIS_02_11] [SP_VIS_05_03]', { timeoutMs: 20_000 }, async $ => {
  for (const surface of SURFACES) {
    // [SP_VIS_02_12] `target: pane`: the title and UI_ON_PANE with `to-pane`, no picture and no views. The
    // terminal has no title row: the host's call row carries the title.
    const title = (text: string): string | undefined => (surface === 'terminal' ? undefined : text)
    const onPane = `toolu_pane_${surface}`
    const short = await $.ui.mount({ plugin: 'visual', surface, component: 'ToolUse', requestId: onPane, props: row(onPane, { title: 'Hello', target: 'pane', source: HELLO }) })
    expect([(await short.find({ key: `${onPane}-title` }))?.text, (await short.find({ key: `${onPane}-status` }))?.text]).toEqual([title('Hello'), UI_ON_PANE])
    expect([await short.find({ key: `${onPane}-to-pane` }) !== undefined, await short.find({ key: `${onPane}-picture` }), await short.find({ key: `${onPane}-view-source` })])
      .toEqual([true, undefined, undefined])

    const id = `toolu_shown_${surface}`
    const ui = await $.ui.mount({ plugin: 'visual', surface, component: 'ToolUse', requestId: id, props: row(id, { title: 'Hello', source: HELLO }) })
    expect((await ui.find({ key: `${id}-title` }))?.text).toBe(title('Hello'))
    const picture = await ui.find({ key: `${id}-picture` })
    if (surface === 'vscode') {
      const svg = svgOf(picture)
      expect([svg.type, svg.props.width, String(svg.props.source).startsWith('<svg'), svg.props.alt]).toEqual(['Svg', 92, true, '**Hello**\n\none\n\ntwo'])
      expect(await ui.find({ key: `${id}-note` })).toBeUndefined()
    } else {
      expect([picture?.type, picture?.props.text]).toEqual(['Markdown', '**Hello**\n\none\n\ntwo'])
      expect((await ui.find({ key: `${id}-note` }))?.text).toBe(TEXT_SURFACE_NOTE)
    }
    const buttons = await ui.findAll({ type: 'Button' })
    expect(buttons.map(b => b.key)).toEqual(['view-picture', 'view-source', 'view-data', 'to-pane', 'open-page', 'save', 'ask'].map(role => `${id}-${role}`))
    // [SP_VIS_02_12] п. 2: icons in VS Code, words in the terminal; the separator between the groups; the row above the picture.
    // VS Code: the icon and the word, the current view's word in Unicode sans-serif bold; the terminal: words, `• ` on the current.
    expect(buttons.map(b => b.props.label)).toEqual(surface === 'vscode'
      ? ['\u{1F5BC}\u{FE0F} \u{1D5E3}\u{1D5F6}\u{1D5F0}\u{1D601}\u{1D602}\u{1D5FF}\u{1D5F2}', '</> Source', '\u{1F4CB} Data', '\u{1F4CC} Pane', '\u{1F310} Page', '\u{1F4BE} Save', '\u{1F4AC} Ask']
      : ['• Picture', 'Source', 'Data', 'Pane', 'Page', 'Save', 'Ask'])
    expect((await ui.find({ key: `${id}-actions` }))?.text).toContain(UI_GROUP_SEP)
    const boxes = (await ui.findAll({ type: 'Box' })).map(b => b.key)
    expect(boxes.indexOf(`${id}-actions`)).toBeLessThan(boxes.indexOf(surface === 'vscode' ? `${id}-picture` : `${id}-note`))
    expect(await ui.find({ key: `${id}-status` })).toBeUndefined()

    await ui.press({ key: `${id}-view-source` })
    expect((await ui.find({ key: `${id}-source` }))?.text).toBe(HELLO)
    expect(await ui.find({ key: `${id}-picture` })).toBeUndefined()
    await ui.press({ key: `${id}-view-data` })
    expect((await ui.find({ key: `${id}-data` }))?.props.text).toBe('**Hello**\n\none\n\ntwo')
    await ui.press({ key: `${id}-view-picture` })
    expect(await ui.find({ key: `${id}-picture` })).toBeDefined()
    await ui.unmount()
  }
})

test('failed, with problems, refused, interrupted and running cards: their status lines [SP_VIS_02_12] [SP_VIS_04_01] [SP_VIS_05_04]', { timeoutMs: 20_000 }, async $ => {
  for (const surface of SURFACES) {
    const title = (text: string): string | undefined => (surface === 'terminal' ? undefined : text)
    const mount = (id: string, input: unknown, state?: Parameters<typeof row>[2]) =>
      $.ui.mount({ plugin: 'visual', surface, component: 'ToolUse', requestId: id, props: row(id, input, state) })

    // Failed: the fatal error first, then the rest as result lines; no picture, the source view has the description.
    // The refusal line of a `failed` call has a record: the card reads it (here: from the input), not the line.
    const failedId = `toolu_failed_${surface}`
    // Seven unknown cells, then rows of the wrong type remove the root: `no-root` is fatal.
    const failedSource = `root = Table([${Array.from({ length: CARD_ERROR_LINES + 2 }, (_, i) => `Nope${i}()`).join(', ')}], 5)`
    const failedOutput = 'visual: nothing drawn — no-root: nothing to draw: Table was removed'
    const failed = await mount(failedId, { title: 'Broken', source: failedSource }, { output: failedOutput })
    expect((await failed.find({ key: `${failedId}-status` }))?.text).toBe('Nothing drawn: no-root: nothing to draw: Table was removed')
    expect((await failed.find({ key: `${failedId}-status/1` }))?.text).toMatch(/^- unknown-component root/)
    expect(await failed.find({ key: `${failedId}-status/${CARD_ERROR_LINES}` })).toBeDefined()
    expect(await failed.find({ key: `${failedId}-status/${CARD_ERROR_LINES + 1}` })).toBeUndefined()
    expect(await failed.find({ key: `${failedId}-picture` })).toBeUndefined()
    await failed.press({ key: `${failedId}-view-source` })
    expect((await failed.find({ key: `${failedId}-source` }))?.text).toBe(failedSource)

    const problemsId = `toolu_problems_${surface}`
    const problems = await mount(problemsId, { title: 'Partly', source: 'root = Card("Partly", [Text("ok"), Nope()])' })
    expect((await problems.find({ key: `${problemsId}-status` }))?.text).toBe('1 error, 0 warnings — see the tool result')
    expect(await problems.find({ key: `${problemsId}-picture` })).toBeDefined()

    const refusedId = `toolu_refused_${surface}`
    const refused = await mount(refusedId, { source: HELLO }, { output: 'visual: nothing drawn — title-missing: title is missing or empty' })
    expect((await refused.find({ key: `${refusedId}-status` }))?.text).toBe('Nothing drawn: title-missing: title is missing or empty')
    expect([(await refused.find({ key: `${refusedId}-title` }))?.text, await refused.find({ key: `${refusedId}-picture` })]).toEqual([title(NO_TITLE), undefined])

    // Interrupted mid-description: the partial picture and UI_INTERRUPTED.
    const cutId = `toolu_cut_${surface}`
    const cut = await mount(cutId, { title: 'Part', source: 'root = Card("Part", [Text("one"), Text("tw' }, { isInterrupted: true, output: 'Interrupted' })
    expect((await cut.find({ key: `${cutId}-status` }))?.text).toBe(UI_INTERRUPTED)
    expect(await cut.find({ key: `${cutId}-picture` })).toBeDefined()

    const runId = `toolu_running_${surface}`
    const running = await mount(runId, {}, { isRunning: true })
    expect([(await running.find({ key: `${runId}-title` }))?.text, (await running.find({ key: `${runId}-status` }))?.text]).toEqual([title(NO_TITLE), UI_DRAWING])
    // No output yet and not running: the input is still written, so the card waits rather than drawing a partial input.
    const writtenId = `toolu_written_${surface}`
    const written = await mount(writtenId, { title: 'Wri' }, { output: null })
    expect((await written.find({ key: `${writtenId}-status` }))?.text).toBe(UI_DRAWING)
  }
})

test('a drawing over SVG_HOST_LIMIT shows the text alternative and UI_TOO_LARGE; a picture keeps its own size in a Box that does not shrink [SP_VIS_02_11] [SP_VIS_02_22] [SP_VIS_03_02]', { timeoutMs: 20_000 }, async $ => {
  const surface: Surface = 'vscode'
  const cols = Array.from({ length: 10 }, (_, c) => `"col ${c}"`).join(', ')
  const rows = Array.from({ length: 199 }, (_, r) => `[${Array.from({ length: 10 }, (_, c) => `"r${r}c${c} value"`).join(', ')}]`).join(', ')
  const largeId = 'toolu_large'
  // In a Row, so it stays a picture (a table alone is the host's own table, §02_23).
  const large = await $.ui.mount({ plugin: 'visual', surface, component: 'ToolUse', requestId: largeId,
    props: row(largeId, { title: 'Large', source: `root = Row([Table([${cols}], [${rows}])])` }) })
  expect((await large.find({ key: `${largeId}-picture` }))?.type).toBe('Markdown')
  expect((await large.find({ key: `${largeId}-note` }))?.text).toBe(UI_TOO_LARGE)
  expect((await large.find({ key: `${largeId}-status` }))?.text).toBe('0 errors, 1 warning — see the tool result')

  const people = (n: number): string => Array.from({ length: n }, (_, c) => `"participant ${c}"`).join(', ')
  const wideId = 'toolu_wide'
  const wide = await $.ui.mount({ plugin: 'visual', surface, component: 'ToolUse', requestId: wideId,
    props: row(wideId, { title: 'Wide', source: `root = Sequence([${people(20)}], [["participant 0", "participant 19", "hi"]])` }) })
  const box = await wide.find({ key: `${wideId}-picture` })
  const own = box?.children[0] as { props: Record<string, unknown> }
  expect([svgOf(box).props.width, box?.props.flexWrap, own.props.flexShrink]).toEqual([32 + 20 * 140, 'nowrap', 0])
  await wide.unmount()
  // Past the host's limit of an element's width the picture is shown smaller, not refused.
  const hugeId = 'toolu_huge'
  const huge = await $.ui.mount({ plugin: 'visual', surface, component: 'ToolUse', requestId: hugeId,
    props: row(hugeId, { title: 'Huge', source: `root = Sequence([${people(30)}], [["participant 0", "participant 29", "hi"]])` }) })
  expect(svgOf(await huge.find({ key: `${hugeId}-picture` })).props.width).toBe(SVG_WIDTH_LIMIT)
})

test('the row of a card takes the whole conversation where the surface draws Svg; the picture does not follow the measured width; a table picture is the host\'s Markdown; the terminal is as before [SP_VIS_02_22] [SP_VIS_02_23] [SP_VIS_05_01]', { timeoutMs: 20_000 }, async $ => {
  const CHART = 'root = BarChart(["a", "b", "c"], [Series("x", [1, 2, 3])])'
  const TABLE = 'root = Card("People", [Table(["name", "n"], [["a_b", 1]])])'
  for (const columns of [30, 200]) {
    const id = `toolu_width_chart_${columns}`
    const chart = await $.ui.mount({ plugin: 'visual', surface: 'vscode', component: 'ToolUse', requestId: id,
      viewport: { columns, rows: 40, isFullscreen: false }, props: row(id, { title: 'Bars', source: CHART }) })
    expect(svgOf(await chart.find({ key: `${id}-picture` })).props.width).toBe(CHART_WIDTH)
    await chart.unmount()
  }
  for (const surface of SURFACES) {
    const id = `toolu_width_table_${surface}`
    const ui = await $.ui.mount({ plugin: 'visual', surface, component: 'ToolUse', requestId: id,
      viewport: { columns: 53, rows: 40, isFullscreen: false }, props: row(id, { title: 'People', source: TABLE }) })
    const picture = await ui.find({ key: `${id}-picture` })
    expect([picture?.type, picture?.props.text]).toEqual(['Markdown', surface === 'vscode'
      ? '**People**\n\n| name | n |\n| --- | ---: |\n| a\\_b | 1 |'
      : '**People**\n\n| name | n |\n| --- | --- |\n| a_b | 1 |'])
    expect((await ui.find({ key: `${id}-note` }))?.text).toBe(surface === 'vscode' ? undefined : TEXT_SURFACE_NOTE)
    // [SP_VIS_02_22] п. 1 The frame: a Box wider than any conversation that may shrink; none in the terminal.
    const frame = (await ui.findAll({ type: 'Box' })).find(b => b.props.width === FRAME_CELLS)
    expect(frame?.props.flexShrink).toBe(surface === 'vscode' ? 1 : undefined)
    await ui.unmount()
  }
})

test('the list of representations: a drop-down of As drawn and the offered kinds, the drawn one chosen; a choice redraws the picture; none in the terminal, none without views [SP_VIS_02_12] [SP_VIS_02_20]', { timeoutMs: 20_000 }, async $ => {
  const CHART = 'root = BarChart(["a", "b"], [Series("x", [1, 2])], null, ["line", "table"])'
  const sourceOf = async (ui: { find(q: { key: string }): Promise<{ children: unknown[] } | undefined> }, id: string): Promise<unknown> =>
    svgOf(await ui.find({ key: `${id}-picture` })).props.source
  for (const surface of SURFACES) {
    const id = `toolu_reps_${surface}`
    const ui = await $.ui.mount({ plugin: 'visual', surface, component: 'ToolUse', requestId: id, props: row(id, { title: 'Bars', source: CHART }) })
    if (surface === 'terminal') {
      expect(await ui.find({ key: `${id}-reps` })).toBeUndefined()
      await ui.unmount()
      continue
    }
    const list = async (): Promise<{ type: string; props: Record<string, unknown> } | undefined> => ui.find({ key: `${id}-reps` })
    // [SP_VIS_02_12] п. 3: a row of its own between the button row and the picture, in a Box REPS_CELLS wide.
    expect(JSON.stringify((await ui.find({ key: `${id}-actions` }))?.children).includes(`"${id}-reps"`)).toBe(false)
    const boxes = await ui.findAll({ type: 'Box' })
    const at = (pred: (b: { key: string | undefined; props: Record<string, unknown> }) => boolean): number => boxes.findIndex(pred)
    const reps = at(b => b.props.width === REPS_CELLS)
    expect([at(b => b.key === `${id}-actions`) < reps, reps < at(b => b.key === `${id}-picture`)]).toEqual([true, true])
    const first = await list()
    expect([first?.type, first?.props.label, first?.props.value, first?.props.options]).toEqual(['Select', 'Show as', 'drawn', [
      { value: 'drawn', label: 'As drawn' }, { value: 'line', label: 'Line' }, { value: 'table', label: 'Table' },
    ]])
    const agents = await sourceOf(ui, id)
    await ui.select({ key: `${id}-reps`, value: 'line' })
    expect((await list())?.props.value).toBe('line')
    expect(await sourceOf(ui, id)).not.toBe(agents)
    await ui.select({ key: `${id}-reps`, value: 'drawn' })
    expect(await sourceOf(ui, id)).toBe(agents)
    await ui.unmount()
  }
  const plain = 'toolu_reps_none'
  const ui = await $.ui.mount({ plugin: 'visual', surface: 'vscode', component: 'ToolUse', requestId: plain, props: row(plain, { title: 'Hello', source: HELLO }) })
  expect(await ui.find({ key: `${plain}-reps` })).toBeUndefined()
  await ui.unmount()
})
