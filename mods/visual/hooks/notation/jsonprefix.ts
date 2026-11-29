// [SP_VIS_02_06] Partial reading of the input: `title`, `target` and `source` of `show` from a prefix of
// its JSON input, while the agent writes it.

import { HEX4, JSON_ESCAPES } from './lex'

/** Values read from a prefix of the input; a key not seen yet reads as ''; `target` only once its string closed. */
export type InputPrefix = { title: string; target: string; source: string }

type Wanted = keyof InputPrefix

/** Where the scan stands inside the top-level object: before a key, before its `:`, before its value. */
type Slot = 'key' | 'colon' | 'value' | 'after'

/**
 * [SP_VIS_02_06] `title` and `source` from a prefix of the JSON input. A key counts at depth 1 outside
 * strings; its string value is decoded to its closing quote or to the end of the prefix. Of a repeated
 * key the first one counts, and a value that is no string reads as '': the value read only grows as the
 * prefix grows, so a reader can push its new part to the stream. One pass by index.
 */
export function inputPrefix(json: string): InputPrefix {
  const found: Partial<Record<Wanted, string>> = {}
  let depth = 0
  let slot: Slot = 'after'
  let key: string | null = null
  let i = 0
  while (i < json.length) {
    const c = json.charAt(i)
    if (c === '"') {
      const read = jsonString(json, i)
      if (depth === 1 && slot === 'key') {
        key = read.value
        slot = 'colon'
      } else if (depth === 1 && slot === 'value') {
        if (isWanted(key) && found[key] === undefined && (key !== 'target' || read.closed)) found[key] = read.value
        slot = 'after'
      }
      if (!read.closed) break
      i = read.end
      continue
    }
    if (c === '{' || c === '[') {
      if (depth === 1 && slot === 'value') slot = notString(found, key)
      depth++
      if (depth === 1) slot = c === '{' ? 'key' : 'after'
    } else if (c === '}' || c === ']') {
      depth--
    } else if (depth === 1 && c === ',') {
      slot = 'key'
    } else if (depth === 1 && c === ':' && slot === 'colon') {
      slot = 'value'
    } else if (depth === 1 && slot === 'value' && !isSpace(c)) {
      slot = notString(found, key)
    }
    i++
  }
  return { title: found.title ?? '', target: found.target ?? '', source: found.source ?? '' }
}

/** A value that is no string: a wanted key seen the first time reads as ''. The scan moves past the value. */
function notString(found: Partial<Record<Wanted, string>>, key: string | null): Slot {
  if (isWanted(key) && found[key] === undefined) found[key] = ''
  return 'after'
}

function isWanted(key: string | null): key is Wanted {
  return key === 'title' || key === 'target' || key === 'source'
}

function isSpace(c: string): boolean {
  return c === ' ' || c === '\t' || c === '\n' || c === '\r'
}

/**
 * A JSON string from its opening quote at `start`, decoded to its closing quote or to the end of the
 * text. At the end of the text an unfinished escape is dropped (a lone `\`, a `\u` with fewer than four
 * hex digits so far), and so is a high surrogate whose low half has not come yet. An unknown escape
 * keeps the escaped character, `\u` with a non-hex digit keeps `u`.
 */
function jsonString(text: string, start: number): { value: string; closed: boolean; end: number } {
  const parts: string[] = []
  let from = start + 1
  let i = from
  while (i < text.length) {
    const c = text.charAt(i)
    if (c === '"') {
      parts.push(text.slice(from, i))
      return { value: parts.join(''), closed: true, end: i + 1 }
    }
    if (c !== '\\') {
      i++
      continue
    }
    parts.push(text.slice(from, i))
    if (i + 1 >= text.length) {
      from = i = text.length
      break
    }
    const e = text.charAt(i + 1)
    if (e === 'u') {
      const hex = text.slice(i + 2, i + 6)
      if (/^[0-9a-fA-F]*$/.test(hex) && hex.length < 4) {
        from = i = text.length
        break
      }
      if (HEX4.test(hex)) {
        parts.push(String.fromCharCode(parseInt(hex, 16)))
        from = i = i + 6
        continue
      }
    }
    parts.push(JSON_ESCAPES[e] ?? e)
    from = i = i + 2
  }
  parts.push(text.slice(from))
  const value = parts.join('')
  const last = value.charCodeAt(value.length - 1)
  return { value: last >= 0xd800 && last <= 0xdbff ? value.slice(0, -1) : value, closed: false, end: text.length }
}
