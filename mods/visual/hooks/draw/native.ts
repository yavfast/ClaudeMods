// [SP_VIS_02_23] The native table: a picture that is a table (Tables with text around them, in a Card or a Column) is
// shown in the card and the pane as the host's own Markdown table, which the surface lays out to its width itself
// (C_VIS_DEC_22). Pure and deterministic: the same tree gives the same text. The data is the drawing's (`tableOf`: the
// MAX_TABLE_CELLS limit, the numbers aligned right), so the table shows what the picture would.

import type { TreeNode } from '../notation/validate'
import { paragraphs } from './alt'
import { tableOf } from './blocks'
import { listOf, nodesOf, optText, textOf } from './nodes'

const CONTROLS = new Set(['Form', 'Choices'])

/** [SP_VIS_02_23] A node a native table may hold: a Table with a column, a Text, a Card or Column of such nodes and controls. */
function tableish(node: TreeNode): boolean {
  switch (node.component) {
    case 'Table':
      // The columns counted, not the cells built (tableOf builds them for the markup).
      return listOf(node.args.columns).length > 0
    case 'Text':
      return true
    case 'Card':
    case 'Column':
      return nodesOf(node.args.children).every(child => CONTROLS.has(child.component) || tableish(child))
    default:
      return false
  }
}

/** Whether a tree holds a Table anywhere among the children of its Cards and Columns. */
function holdsTable(node: TreeNode): boolean {
  if (node.component === 'Table') return true
  return node.component === 'Card' || node.component === 'Column' ? nodesOf(node.args.children).some(holdsTable) : false
}

/** [SP_VIS_02_23] Whether the tree drawn is a native table: tableish as a whole, with at least one Table. */
export function isNativeTable(tree: TreeNode): boolean {
  return tableish(tree) && holdsTable(tree)
}

/** [SP_VIS_02_23] Text shown literally: each ASCII punctuation character gets a backslash (CommonMark allows it for all). */
function escaped(text: string): string {
  return text.replace(/[!-/:-@[-`{-~]/g, ch => `\\${ch}`)
}

/** A header or a cell: a line break is a space, then escaped. */
function cellText(text: string): string {
  return escaped(text.replace(/\r\n|\r|\n/g, ' '))
}

/** A Text: escaped lines joined by hard breaks; `strong` in bold, other tones plain (the markup has no colours). */
function textBlock(node: TreeNode): string {
  const text = textOf(node.args.text).trim()
  if (text === '') return ''
  const lines = text.split(/\r\n|\r|\n/).map(escaped).join('\\\n')
  return optText(node.args.tone) === 'strong' ? `**${lines}**` : lines
}

/** A Table as GFM: the header, the alignment (`---:` for a column of numbers only), the rows, the left-out rows. */
function tableBlock(node: TreeNode): string {
  const data = tableOf(node)
  const line = (cells: readonly string[]): string => `| ${cells.join(' | ')} |`
  const align = data.columns.map((_, k) => {
    const cells = data.rows.map(row => row[k])
    const numbers = cells.some(c => c?.number === true) && cells.every(c => c === undefined || c.text === '' || c.number)
    return numbers ? '---:' : '---'
  })
  const table = [line(data.columns.map(cellText)), line(align), ...data.rows.map(row => line(row.map(c => cellText(c.text))))].join('\n')
  return data.more > 0 ? `${table}\n\n… ${data.more} more rows` : table
}

/** [SP_VIS_02_23] The Markdown of a native table tree: parts joined by an empty line, empty parts left out. */
export function nativeText(node: TreeNode): string {
  switch (node.component) {
    case 'Card': {
      // One line each, trimmed: a space or a line break inside the marks would show them literally.
      const title = cellText(textOf(node.args.title)).trim()
      const note = cellText(optText(node.args.note) ?? '').trim()
      return paragraphs([title === '' ? '' : `**${title}**`, ...nodesOf(node.args.children).map(nativeText), note === '' ? '' : `_${note}_`])
    }
    case 'Column':
      return paragraphs(nodesOf(node.args.children).map(nativeText))
    case 'Text':
      return textBlock(node)
    case 'Table':
      return tableBlock(node)
    default:
      return ''
  }
}
