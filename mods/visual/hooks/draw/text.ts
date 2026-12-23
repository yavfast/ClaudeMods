// [SP_VIS_01_08] [SP_VIS_02_07] Text without font metrics: the width model of §01_08, greedy wrapping by
// words (a word longer than the line is cut by characters), cutting with `…`, and text elements.

import { el, esc, type AttrValue } from './svg'
import { LINE_HEIGHT } from './theme'

const NARROW = new Set([...' .,:;\'!|il'])
/** Letters and signs drawn about 1.5 × as wide as the others: a word of them would run out of its table column. */
const BROAD = new Set([...'MWmw@%МШЩЖЮФЫмшщжюф'])

/** True for a Latin or Cyrillic capital: wider than a small letter. */
function isCapital(cp: number): boolean {
  return (cp >= 0x41 && cp <= 0x5a) || (cp >= 0x0400 && cp <= 0x042f) || cp === 0x0490
}

/** True for a character drawn about as wide as the font size: CJK, Hangul, full-width forms, emoji. */
function isWide(cp: number): boolean {
  return (
    (cp >= 0x1100 && cp <= 0x115f) ||
    (cp >= 0x2e80 && cp <= 0xa4cf) ||
    (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xfe30 && cp <= 0xfe4f) ||
    (cp >= 0xff00 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6) ||
    (cp >= 0x1f300 && cp <= 0x1faff) ||
    (cp >= 0x20000 && cp <= 0x3fffd)
  )
}

/** A mark drawn over the character before it: combining marks, joiners, variation selectors. */
function isZeroWidth(cp: number): boolean {
  return (cp >= 0x0300 && cp <= 0x036f) || cp === 0x200b || cp === 0x200c || cp === 0x200d || (cp >= 0xfe00 && cp <= 0xfe0f)
}

/** [SP_VIS_01_08] Width of one character in font sizes; `broad`: broad letters and capitals counted as wide as they are. */
function charWidth(ch: string, mono: boolean, broad = false): number {
  const cp = ch.codePointAt(0)!
  if (isZeroWidth(cp)) return 0
  if (isWide(cp)) return 1
  if (mono) return 0.6
  if (NARROW.has(ch)) return 0.3
  if (!broad) return 0.6
  return BROAD.has(ch) ? 0.9 : isCapital(cp) ? 0.7 : 0.6
}

/**
 * [SP_VIS_01_08] Width of a text at a font size: 0.3 for a space and `.,:;'!|il`, 1.0 for wide
 * characters, 0.6 for the rest; in code 0.6 for all but wide ones (1.0); 0 for a mark drawn over the
 * character before it.
 */
export function textWidth(text: string, size: number, mono = false): number {
  let w = 0
  for (const ch of text) w += charWidth(ch, mono)
  return w * size
}

/** [SP_VIS_01_08] How much wider than the model bold text may be: a need of bold text is counted at its size × this. */
export const BOLD_ROOM = 1.1

/**
 * [SP_VIS_01_08] The room a text takes, an estimate from above for ordinary text (a few signs, `№` and `—`, are drawn
 * wider): as `textWidth`, with 0.9 for broad letters
 * (`MWmwШЩЖЮ…`) and 0.7 for the other capitals. For the needs of a picture ([SP_VIS_01_15]) and what wraps by them; what
 * is laid out at a given width (the session page) keeps `textWidth`.
 */
export function roomWidth(text: string, size: number, bold = false): number {
  let w = 0
  for (const ch of text) w += charWidth(ch, false, true)
  return w * (bold ? size * BOLD_ROOM : size)
}

/** [SP_VIS_01_08] Height of one line at a font size. */
export function lineHeight(size: number): number {
  return size * LINE_HEIGHT
}

/** A text cut to a width with `…` at the end; unchanged when it fits. */
export function ellipsize(text: string, width: number, size: number, mono = false): string {
  if (textWidth(text, size, mono) <= width) return text
  const room = width - textWidth('…', size, mono)
  let out = ''
  let w = 0
  for (const ch of text) {
    const cw = charWidth(ch, mono) * size
    if (w + cw > room) break
    out += ch
    w += cw
  }
  return `${out.trimEnd()}…`
}

/**
 * [SP_VIS_02_07] Greedy wrapping by words at a width; a word longer than the line is cut by
 * characters. A line feed starts a new line; a tab is a space. With `maxLines`, the last kept line
 * ends with `…` when text is left over. An empty text is one empty line. `room`: the words are measured by `roomWidth`
 * (`bold`: as bold), so a line of broad letters does not run past the width.
 */
export function wrap(text: string, width: number, size: number, maxLines = Infinity, mono = false, room: { bold: boolean } | null = null): string[] {
  const lines: string[] = []
  const measure = (part: string): number => (room ? roomWidth(part, size, room.bold) : textWidth(part, size, mono))
  const space = measure(' ')
  for (const paragraph of text.replaceAll('\r\n', '\n').replaceAll('\t', ' ').split('\n')) {
    let line = ''
    let lineW = 0
    for (const word of paragraph.split(' ')) {
      if (word === '') continue
      const wordW = measure(word)
      if (line !== '' && lineW + (space + wordW) <= width) {
        line += ` ${word}`
        lineW += space + wordW
        continue
      }
      if (line !== '') lines.push(line)
      if (wordW <= width) {
        line = word
        lineW = wordW
        continue
      }
      // A word longer than the line: cut by characters, the rest starts the next line.
      line = ''
      lineW = 0
      for (const ch of word) {
        const cw = measure(ch)
        if (line !== '' && lineW + cw > width) {
          lines.push(line)
          line = ''
          lineW = 0
        }
        line += ch
        lineW += cw
      }
    }
    lines.push(line)
  }
  if (lines.length <= maxLines) return lines
  const kept = lines.slice(0, maxLines)
  const last = kept.length - 1
  kept[last] = ellipsize(`${kept[last]!}…`, width, size, mono)
  return kept
}

/**
 * [SP_VIS_01_15] What a text needs to stand whole: its longest line and its longest word, counted as `wrap` with `room`
 * adds them up, so a text wrapped at `line` keeps its lines and one wrapped at `word` cuts no word.
 */
export function textExtent(text: string, size: number, bold = false): { line: number; word: number } {
  const space = roomWidth(' ', size, bold)
  let line = 0
  let word = 0
  for (const paragraph of text.replaceAll('\r\n', '\n').replaceAll('\t', ' ').split('\n')) {
    let w = 0
    for (const part of paragraph.split(' ')) {
      if (part === '') continue
      const partW = roomWidth(part, size, bold)
      word = Math.max(word, partW)
      w = w === 0 ? partW : w + (space + partW)
    }
    line = Math.max(line, w)
  }
  return { line, word }
}

/** How a block of text lines is drawn. */
export type TextStyle = {
  size: number
  fill: string
  bold?: boolean
  /** Font family other than the document's (code). */
  family?: string
  /** `start` (default), `middle` or `end`: x is the left edge, the middle or the right edge. */
  anchor?: 'start' | 'middle' | 'end'
  /** Keep runs of spaces (code). */
  preserve?: boolean
  /** Distance between lines; default `lineHeight(size)`. */
  lineHeight?: number
}

/**
 * Text lines from a top edge: one `text` element per line, the baseline centred in the line height so
 * that lines of one block and blocks of one size stack by `lineHeight`.
 */
export function textLines(x: number, top: number, lines: readonly string[], style: TextStyle): string {
  const lh = style.lineHeight ?? lineHeight(style.size)
  let out = ''
  lines.forEach((line, k) => {
    const list: Record<string, AttrValue> = {
      x,
      y: top + k * lh + (lh + style.size * 0.7) / 2,
      'font-size': style.size,
      fill: style.fill,
      'font-weight': style.bold ? 'bold' : null,
      'font-family': style.family ?? null,
      'text-anchor': style.anchor && style.anchor !== 'start' ? style.anchor : null,
      'xml:space': style.preserve ? 'preserve' : null,
    }
    out += el('text', list, esc(line))
  })
  return out
}

