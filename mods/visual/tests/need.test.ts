// [PL_VIS_P20] The width a picture needs from its content (§01_15), the columns of a table and the shares of a Row
// (§02_08), and a representation kept with its card (§02_22 п. 5).
// Keep-Test: the contract of SP_VIS_05_01 «Потрібна ширина», «Стовпці таблиці» and «Представлення з пам'яті, збій» — a
// word cut in a cell or a picture tied to its place comes back unseen; a live run looks at one window.

import { expect, test } from 'claude-code/testing'
import { CHART_WIDTH, CONTENT_MAX, IMAGE_MAX, TEXT_MAX, WORD_MAX } from '../hooks/constants'
import { BLOCK_DRAWERS, BLOCK_NEEDS } from '../hooks/draw/blocks'
import { CHART_DRAWERS, CHART_NEEDS } from '../hooks/draw/charts'
import { draw } from '../hooks/draw/draw'
import { columnWidths, rowShares, sum } from '../hooks/draw/need'
import { READY_DRAWERS, READY_NEEDS } from '../hooks/draw/ready'
import { roomWidth, textWidth } from '../hooks/draw/text'
import { THEME } from '../hooks/draw/theme'
import type { VisError } from '../hooks/errors'
import { parse } from '../hooks/notation/parse'
import { validate, type TreeNode } from '../hooks/notation/validate'
import { VOCAB_V1 } from '../hooks/notation/vocab'
import { type CardEntry, inputRecord, recordState, repPicture } from '../hooks/places/cards'
import { NO_THEME } from '../hooks/projecttheme'
import type { CardPicture } from '../hooks/streams'

function treeOf(source: string): TreeNode {
  const { tree, problems } = validate(parse(source), VOCAB_V1)
  if (!tree) throw new Error(`no tree: ${JSON.stringify(problems)}`)
  return tree
}

/** The width of a picture and the lines of text in it. */
function shown(source: string, width?: number): { width: number; texts: string[] } {
  const d = draw(treeOf(source), THEME, width ?? null)
  return { width: d.width, texts: [...d.svg.matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map(m => m[1]!) }
}

const labels = (n: number): string => Array.from({ length: n }, (_, i) => `"m${i}"`).join(', ')
const values = (n: number): string => Array.from({ length: n }, (_, i) => i + 1).join(', ')
const image = (w: number): string => `Svg("<svg width='${w}' height='10'/>", "x")`

test('a picture is as wide as its content needs: texts and charts within their limits, a flow and an image whole, a Row as its children, past CONTENT_MAX a Column [SP_VIS_01_15] [SP_VIS_05_01]', () => {
  expect(shown('root = Metric("Files", 14)').width).toBe(120)
  const long = shown(`root = Text("${'word '.repeat(60)}")`)
  expect([long.width, long.texts.length > 1]).toEqual([TEXT_MAX, true])
  expect(shown(`root = BarChart([${labels(3)}], [Series("s", [${values(3)}])])`).width).toBe(CHART_WIDTH)
  expect(shown(`root = LineChart([${labels(40)}], [Series("s", [${values(40)}])])`).width).toBe(CONTENT_MAX)

  // A flow stands whole, past CONTENT_MAX too, and is not scaled; in a wider card a chart stops at CONTENT_MAX.
  const chain = Array.from({ length: 9 }, (_, i) => `"a step of the work ${i}"`)
  const flow = `Flow([${chain.join(', ')}], [${chain.slice(1).map((n, i) => `[${chain[i]}, ${n}]`).join(', ')}], "right", [Group("g", [${chain[0]}])])`
  const drawing = draw(treeOf(`root = Card("", [${flow}, Row([${image(600)}, Metric("m", 1)])])`))
  const right = Math.max(...drawing.nodes.map(n => n.x + n.w))
  expect([right + 16 <= drawing.width, drawing.svg.includes('scale(')]).toEqual([true, false])

  expect(shown(`root = Row([Metric("Files", 14), ${image(300)}])`).width).toBe(120 + 16 + 300)
  expect(shown(`root = Row([${image(600)}, ${image(500)}])`).width).toBe(600)
  expect(shown(`root = ${image(2000)}`).width).toBe(IMAGE_MAX)
  // The label of a wide axis moves the plot, not the labels under it; a long value of a Metric and the longest name of a
  // Gantt stay whole, whatever the rounding.
  const named = ['Середній розмір файлу журналу сесії', 'Найбільший розмір файлу журналу']
  expect(shown(`root = BarChart(["${named.join('", "')}"], [Series("b", [1073741824, 5368709120])])`).texts.filter(t => named.includes(t))).toEqual(named)
  expect(shown('root = Metric("Гілка", "feature/SP_VIS_01_15-content-width")').texts).toContain('feature/SP_VIS_01_15-content-width')
  for (const name of ['дрс', 'оуо', 'Код', 'API', 'Специфікація й план']) expect(shown(`root = Gantt([["${name}", 0, 14]])`).texts).toContain(name)
  // Labels in capitals have their room: past the edge of a pie, past the last column of a sequence, after a value.
  const pie = shown('root = PieChart(["Команди", "ШИРИНА КОНТЕЙНЕРА"], [1, 1])')
  expect(pie.width).toBeGreaterThanOrEqual(2 * (90 + 24 + roomWidth('ШИРИНА КОНТЕЙНЕРА 50%', 12)))
  const self = 'ПЕРЕМАЛЮВАТИ КАРТКУ ШИРШЕ'
  const seq = draw(treeOf(`root = Sequence(["Агент", "Мод"], [Msg("Мод", "Мод", "${self}")])`))
  const [, x] = seq.svg.match(new RegExp(`<text x="([\\d.]+)"[^>]*>${self}<`))!
  expect(seq.width).toBeGreaterThanOrEqual(Number(x) + roomWidth(self, 13))
  // A given width (a section of the session page) stays as given.
  expect(shown('root = Metric("Files", 14)', 720).width).toBe(720)
})

test('every component drawn from a description has its need; bold and broad letters get their room, and what is laid out at a given width keeps the plain model [SP_VIS_01_15] [SP_VIS_01_08]', () => {
  const pairs = [[BLOCK_DRAWERS, BLOCK_NEEDS], [CHART_DRAWERS, CHART_NEEDS], [READY_DRAWERS, READY_NEEDS]] as const
  for (const [drawers, needs] of pairs) expect(Object.keys(needs).sort()).toEqual(Object.keys(drawers).sort())
  // 8 letters of 0.6: the plain model gives 134.4 at 28; bold ones are drawn up to a tenth wider.
  expect(shown('root = Metric("Стан", "Виконано")').width).toBeGreaterThan(134.4 * 1.06)
  const [plain, strong] = ['normal', 'strong'].map(tone => shown(`root = Text("Надзвичайно Надзвичайно", "${tone}")`).width)
  expect(strong! / plain!).toBeGreaterThan(1.08)
  expect([textWidth('ШИРИНА', 10), roomWidth('ШИРИНА', 10) > 42]).toEqual([36, true])
})

test('ColumnWidths: every want, then min with a part of the rest, then min past the room; `fill` takes the room; a Row shares what is left equally [SP_VIS_02_08] [SP_VIS_05_01]', () => {
  const needs = [{ min: 60, want: 100 }, { min: 100, want: 400 }]
  expect(columnWidths(needs, 900)).toEqual([100, 400])
  expect(columnWidths(needs, 330)).toEqual([80, 250])
  expect(columnWidths(needs, 120)).toEqual([60, 100])
  expect(columnWidths(needs, 1000, true)).toEqual([200, 800])
  expect(columnWidths(needs, 80, true)).toEqual([30, 50])
  expect([sum(columnWidths(needs, 330, true)), rowShares(needs, 600)]).toEqual([330, [150, 450]])
})

test('a table keeps its words whole and is as wide as its content, alone and beside a Metric; only a word past WORD_MAX is cut; at a given width it fills it [SP_VIS_02_08] [SP_VIS_05_01]', () => {
  const words = ['PictureRepresentation', 'Перемикання представлень', 'hooks/places/cards.ts', 'ШИРИНА КОНТЕЙНЕРА']
  const table = `Table(["Component", "Purpose", "File", "ШИРИНА КОНТЕЙНЕРА"], [["${words[0]}", "${words[1]}", "${words[2]}", 1]])`
  for (const source of [`root = Row([${table}])`, `root = Card("T", [Row([Metric("Width", 720, null, "px"), ${table}])])`]) {
    const { width, texts } = shown(source)
    expect([width < CONTENT_MAX, words.filter(w => !texts.includes(w))]).toEqual([true, []])
  }
  // A long text gives way: it wraps between words, the short columns and the paths stay on one line.
  const sentence = 'the sentence of a cell that goes on for much longer than a line of the table has room for beside the others '.repeat(2).trim()
  const path = 'mods/visual/hooks/places/cards-of-calls.ts'
  const tight = shown(`root = Card("", [Row([Table(["n", "Text", "More", "Path"], [[1, "${sentence}", "${sentence}", "${path}"]])])])`)
  const cells = new Set(sentence.split(' '))
  expect([tight.width, tight.texts.includes(path)]).toEqual([CONTENT_MAX, true])
  expect(tight.texts.filter(t => t !== path && !['1', 'n', 'Text', 'More', 'Path'].includes(t)).every(line => line.split(' ').every(w => cells.has(w)))).toBe(true)

  // Ten long words do not fit: each column keeps WORD_MAX at most, and the word is cut there.
  const huge = 'x'.repeat(70)
  const row = Array.from({ length: 10 }, () => `"${huge}"`).join(', ')
  const cut = shown(`root = Row([Table([${labels(10)}], [[${row}]])])`)
  expect([cut.width, cut.texts.includes(huge)]).toEqual([10 * WORD_MAX, false])

  expect(shown('root = Table(["a", "b"], [["x", 1]])', 720).width).toBe(720)
})

function problem(code: string, severity: 'error' | 'warning', message = 'm'): VisError {
  return { source: 'draw', code, severity, statement: null, component: null, path: null, message, hint: null }
}

test('a representation is drawn once per card picture, as wide as it needs; a failed one leaves the call\'s picture and one debug line; the status line stays the record\'s [SP_VIS_02_22] [SP_VIS_02_20] [SP_VIS_05_01]', () => {
  const tree = treeOf(`root = BarChart([${labels(3)}], [Series("x", [1, 2, 3])], null, ["line"])`)
  const picture: CardPicture = { drawing: draw(tree), tree, alt: null, converted: new Map(), look: NO_THEME }
  const record = inputRecord('toolu_w', { title: 'W', source: '' }, 0)
  const entry: CardEntry = {
    record: { ...record, stage: 'shown', state: { ...record.state, rep: 'line' }, warnings: [problem('over-budget', 'warning')] }, picture, saved: true,
  }
  const first = recordState(entry, false)
  expect([first.rep, first.picture?.drawing === picture.drawing, first.status]).toEqual(['line', false, ['0 errors, 1 warning — see the tool result']])
  expect(recordState(entry, false).picture?.drawing).toBe(first.picture?.drawing)

  const lines: string[] = []
  let calls = 0
  const other: CardPicture = { ...picture }
  const failing = (): CardPicture => repPicture(other, 'line', line => lines.push(line), (...args) => {
    calls += 1
    return { ...draw(...args), problems: [problem('draw-failed', 'error', 'boom')] }
  })
  expect([failing(), failing()]).toEqual([other, other])
  expect([calls, lines]).toEqual([1, ['visual: representation line not drawn, the agent\'s picture stays: boom']])
})
