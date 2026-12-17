// The text measures of the mod: lengths in code points ([SP_NVAL_01]), file sizes in UTF-8 bytes, the lines of a
// content ([SP_NVAL_01_04]). The base layer beside `texts.ts`: no import, so every module can measure, the pure
// `templates.ts` too ([PL_NVAL_DEC_10]). Pure: no host API.

// The hook runtime runs a loop over characters about fifty times slower than a native regex or replace, so these
// count with single-class regexes (no adjacent quantifiers: PERF-01) over the native string methods.

const PAIR = /[\ud800-\udbff][\udc00-\udfff]/g
const TWO_BYTES = /[\u0080-\u07ff]/g
const THREE_BYTES = /[\u0800-\ud7ff\ue000-\uffff]/g
const SURROGATE = /[\ud800-\udfff]/g
const NEWLINE = /\n/g

// How many characters `re` (a global, one-class regex) matches in `s`.
const count = (s: string, re: RegExp): number => s.length - s.replace(re, '').length

export const codePoints = (s: string): number => s.length - count(s, PAIR) / 2

// The first `max` code points of `s`; `s` itself when it is no longer.
export function cutCodePoints(s: string, max: number): string {
  if (s.length <= max) return s
  let end = max
  let n = codePoints(s.slice(0, end))
  while (n < max && end < s.length) {
    end = Math.min(s.length, end + (max - n))
    n = codePoints(s.slice(0, end))
  }
  // never end on the first half of a pair: a split pair counts as one code point, so take its second half
  const last = s.charCodeAt(end - 1)
  const next = s.charCodeAt(end)
  if (last >= 0xd800 && last < 0xdc00 && next >= 0xdc00 && next < 0xe000) end++
  return s.slice(0, end)
}

export const utf8Bytes = (s: string): number => s.length + count(s, TWO_BYTES) + 2 * count(s, THREE_BYTES) + count(s, SURROGATE)

// [SP_NVAL_01_04] lines of a content: its newlines, plus one for an unfinished last line.
export function lineCount(s: string): number {
  if (s === '') return 0
  const n = count(s, NEWLINE)
  return s.endsWith('\n') ? n : n + 1
}
