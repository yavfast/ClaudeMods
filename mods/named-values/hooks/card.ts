// [SP_NVAL_02_11] ValuesCard: the card the mod draws for the person under each `values` call. The host's card of
// a plugin's MCP tool shows only the answer in VS Code, so the person never saw what a call wrote. The model never
// sees the card. Pure: the lines come from the call's input, its stored result and state; the tree is built from
// the surface's elements with the global factory `h` (no JSX, plugin-hooks-ui 107).
import type { RenderElement } from 'claude-code'
import { maskText, type Pair } from './mask'
import { refText } from './refs'
import { isObject } from './space'
import { signature } from './templates'
import { codePoints, cutCodePoints } from './measure'
import {
  CARD_LINES_MAX,
  CARD_VALUE_MAX,
  cardHidden,
  cardMore,
  cardNote,
  cardParams,
  FLAGS,
  MARK,
  parseWritten,
  READ_MAX,
  SPACE_SET,
  type Space,
} from './texts'

export type CardState = 'running' | 'failed' | 'done'

const textOf = (v: Record<string, unknown>, key: string): string | undefined => (typeof v[key] === 'string' ? (v[key] as string) : undefined)

// The text a stored result carries: a string, text blocks, or an object holding text blocks in `content`.
export function outputText(output: unknown): string | null {
  if (typeof output === 'string') return output
  const blocks = Array.isArray(output) ? output : isObject(output) && Array.isArray(output.content) ? output.content : null
  if (blocks === null) return null
  const texts = blocks.filter((b): b is { type: 'text'; text: string } => isObject(b) && b.type === 'text' && typeof b.text === 'string')
  return texts.length === 0 ? null : texts.map(b => b.text).join('\n')
}

export const cardState = (p: { isRunning?: boolean; isErrored?: boolean; isInterrupted?: boolean }): CardState =>
  p.isRunning === true ? 'running' : p.isErrored === true || p.isInterrupted === true ? 'failed' : 'done'

// The value masked before the cut, but only its window: the first `limit` characters plus the longest pair, grown
// until the masked window holds `limit` characters before its last `longest` ones (a hidden content cut by the window's
// end lies in those, so it is never shown) or the whole value. Masking the whole value (up to VALUE_MAX) with every
// pair on each draw was the cost. Gives the masked window and the code points of the value after it, unmasked.
function maskedWindow(value: string, limit: number, pairs: readonly Pair[]): { text: string; after: number } {
  const longest = pairs.reduce((n, [c]) => Math.max(n, codePoints(c)), 0)
  const total = codePoints(value)
  for (let w = limit + longest; ; w *= 2) {
    if (w >= total) return { text: maskText(value, pairs), after: 0 }
    const text = maskText(cutCodePoints(value, w), pairs)
    if (codePoints(text) >= limit + longest) return { text, after: total - w }
  }
}

// The first CARD_LINES_MAX lines (all of them in an expanded card), then the character limit; the rest is counted.
// A final newline ends the last line: it opens no empty line and is not counted as more.
function cut(value: string, expanded: boolean, pairs: readonly Pair[]): string[] {
  const limit = expanded ? READ_MAX : CARD_VALUE_MAX
  const m = maskedWindow(value, limit, pairs)
  const text = m.after === 0 && m.text.endsWith('\n') ? m.text.slice(0, -1) : m.text
  let shown = text
  if (!expanded) {
    let at = -1
    for (let n = 0; n < CARD_LINES_MAX; n++) {
      at = shown.indexOf('\n', at + 1)
      if (at < 0) break
    }
    if (at >= 0) shown = shown.slice(0, at)
  }
  shown = cutCodePoints(shown, limit)
  // a final newline past the window is not counted either
  const rest = codePoints(text) - codePoints(shown) + (m.after > 0 && value.endsWith('\n') ? m.after - 1 : m.after)
  const lines = shown.split('\n')
  if (rest > 0) lines.push(cardMore(rest))
  return lines
}

// ValuesCard: the card's lines, every one masked; none for an input it cannot read.
export function valuesCard(input: unknown, text: string | null, state: CardState, expanded: boolean, pairs: readonly Pair[]): string[] {
  if (!isObject(input)) return []
  const op = textOf(input, 'op')
  const name = textOf(input, 'name')
  const sp = textOf(input, 'space')
  const space = sp !== undefined && SPACE_SET.has(sp) ? (sp as Space) : undefined
  const target = name === undefined ? '' : space !== undefined ? refText(space, name) : `${MARK}${name}`
  const set = FLAGS.filter(k => input[k] === true)
  const flags = set.length === 0 ? '' : `  ${set.join(', ')}`
  const lines: string[] = []
  switch (op) {
    case 'list': {
      const prefix = textOf(input, 'prefix')
      lines.push(`list${space !== undefined ? ` ${space}` : ''}${prefix !== undefined ? ` prefix ${prefix}` : ''}`)
      break
    }
    case 'read': {
      if (name === undefined) return []
      const range = textOf(input, 'lines')
      const search = textOf(input, 'search')
      lines.push(`read ${target}${range !== undefined ? ` lines ${range}` : ''}${search !== undefined ? ` search ${JSON.stringify(search)}` : ''}`)
      break
    }
    case 'write':
      if (name === undefined) return []
      lines.push(`write ${refText(space ?? 'SESSION', name)}${flags}`)
      break
    case 'delete':
      if (name === undefined) return []
      lines.push(`delete ${target}${flags}`)
      break
    case 'share': {
      if (name === undefined) return []
      const to = textOf(input, 'to')
      lines.push(`share ${target}${to !== undefined ? ` → ${to}` : ''}${flags}`)
      break
    }
    case 'guide': {
      const topic = textOf(input, 'topic')
      lines.push(`guide${topic !== undefined ? ` ${topic}` : ''}`)
      break
    }
    default:
      return []
  }
  const note = textOf(input, 'note')
  if (note !== undefined && (op === 'write' || op === 'share')) lines.push(cardNote(note))
  if (op === 'write' && Array.isArray(input.params)) {
    // [SP_NVAL_02_11] the template's signature: the elements with a string name, a default only when a string
    const params = (input.params as readonly unknown[])
      .filter(isObject)
      .filter(x => typeof x.name === 'string')
      .map(x => ({ name: x.name as string, description: '', default: typeof x.default === 'string' ? x.default : null }))
    if (params.length > 0) lines.push(cardParams(signature(params)))
  }
  const out = lines.map(l => maskText(l, pairs))
  // [SP_NVAL_DEC_12] The content only once the answer says how the value ended: a write without `hidden` into a
  // hidden name keeps it hidden, so the input alone cannot tell.
  if (op !== 'write' || state !== 'done' || text === null) return out
  const w = parseWritten(text.trim().split('\n')[0] ?? '') // a second line names kept parameters
  if (w === null) return out
  if (w.hidden) return [...out, cardHidden(w.size)]
  const value = textOf(input, 'value')
  if (value === undefined) return out
  return [...out, ...cut(value, expanded, pairs)] // masked before the cut, so no piece of a hidden value shows
}

type Tag = Parameters<typeof h>[0]

// The host's row, then the card's lines under it. `h` of a `Box` gives an element; its declared result also
// covers text and nothing, hence the cast.
export const cardTree = (kit: { Box: Tag; Text: Tag }, row: unknown, lines: readonly string[]): RenderElement =>
  h(kit.Box, { flexDirection: 'column' }, row, h(kit.Box, { flexDirection: 'column', paddingLeft: 2 }, ...lines.map(l => h(kit.Text, null, l)))) as RenderElement
