// [PL_VIS_P19] The native table (§02_23): which tree the card and the pane show as the host's Markdown table, and the
// markup they show.
// Keep-Test: the contract of SP_VIS_05_01 «Рідна таблиця: дерево» and «Рідна таблиця: розмітка» — the rule that decides
// picture or table in every card, and the escaping that keeps a cell's text literal; no live run checks them all.

import { expect, test } from 'claude-code/testing'
import { MAX_TABLE_CELLS } from '../hooks/constants'
import { isNativeTable, nativeText } from '../hooks/draw/native'
import { withRep } from '../hooks/draw/views'
import { parse } from '../hooks/notation/parse'
import { validate, type TreeNode } from '../hooks/notation/validate'
import { VOCAB_V1 } from '../hooks/notation/vocab'

function treeOf(source: string): TreeNode {
  const { tree, problems } = validate(parse(source), VOCAB_V1)
  if (!tree) throw new Error(`no tree: ${JSON.stringify(problems)}`)
  return tree
}

const T = 'Table(["a"], [["1"]])'

test('a native table is a tree of Tables with text in Cards and Columns, controls beside; a Row, a chart or no Table is a picture [SP_VIS_02_23] [SP_VIS_05_01]', () => {
  const cases: [string, boolean][] = [
    [`root = ${T}`, true],
    [`root = Card("C", [Text("t"), ${T}])`, true],
    [`root = Column([${T}, Table(["b"], [["2"]]), Form("F", [Field("x", "X")])])`, true],
    [`root = Column([Card("C", [${T}])])`, true],
    [`root = Row([${T}])`, false],
    [`root = Card("C", [${T}, BarChart(["x"], [Series("s", [1])])])`, false],
    ['root = Card("C", [Text("only")])', false],
    ['root = Card("C", [Text("t"), Table([], [["1"]])])', false],
  ]
  expect(cases.map(([source]) => isNativeTable(treeOf(source)))).toEqual(cases.map(([, native]) => native))
  // A chart switched to its table is a native table when it is the whole picture.
  const chart = treeOf('root = BarChart(["a", "b"], [Series("x", [1, 2])], null, ["table"])')
  expect([isNativeTable(chart), isNativeTable(withRep(chart, 'table'))]).toEqual([false, true])
})

test('the markup: the title and the strong text in bold, a column of numbers aligned right, rows padded, cut and skipped, every punctuation escaped, the rows past the limit counted [SP_VIS_02_23] [SP_VIS_05_01]', () => {
  const tree = treeOf('root = Card(" T ", [Text("a*b", "strong"), Table(["name", "n"], [["x_y", 1], ["z", null], null, ["w", 2, "extra"], ["v"]])], "note")')
  expect(nativeText(tree)).toBe([
    '**T**',
    '**a\\*b**',
    '| name | n |\n| --- | ---: |\n| x\\_y | 1 |\n| z |  |\n| w | 2 |\n| v |  |',
    '_note_',
  ].join('\n\n'))
  // A line break in a Text is a hard break; in a cell a space; the markup characters stay literal.
  expect(nativeText(treeOf('root = Column([Text("one\\ntwo"), Table(["h|1"], [["a\\nb <#>`"]])])')))
    .toBe('one\\\ntwo\n\n| h\\|1 |\n| --- |\n| a b \\<\\#\\>\\` |')
  const rows = MAX_TABLE_CELLS + 5
  const big = treeOf(`root = Table(["n"], [${Array.from({ length: rows }, (_, i) => `[${i}]`).join(', ')}])`)
  const text = nativeText(big)
  expect([text.split('\n').length, text.endsWith(`\n\n… 5 more rows`)]).toEqual([2 + MAX_TABLE_CELLS + 2, true])
})
