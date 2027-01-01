// [SP_MAIL_01_07] [SP_MAIL_03_04] The project's declaration of todo paths, `.claude/agent-mail.json`: the language of a
// pattern, the one reading rule for every reader, and the check of a path a triage session wants to write. The person
// of the project or its main agent writes the file; the mod only reads it.

import { DECLARATION_FILE, DECLARATION_MAX, NEWS_TEXT_MAX, PATH_MAX, PATTERN_MAX, TODO_PATHS_MAX } from './texts'
import type { Box, Id, NewsItem, Path, Time } from './types'

/**
 * Whether a pattern acts: not empty, within PATTERN_MAX, no leading slash, no `..` part, no backslash.
 */
export function patternActs(pattern: string): boolean {
  if (pattern === '' || pattern.length > PATTERN_MAX || pattern.startsWith('/') || pattern.includes('\\')) return false
  return !pattern.split('/').includes('..')
}

type Token = { any: 'part' | 'all' } | { char: string }

/** `**` is any run of characters, `*` any run without a slash, every other character itself; a trailing slash adds `**`. */
function tokens(pattern: string): Token[] {
  const source = pattern.endsWith('/') ? `${pattern}**` : pattern
  const out: Token[] = []
  for (let i = 0; i < source.length; i++) {
    if (source[i] !== '*') out.push({ char: source[i]! })
    else if (source[i + 1] === '*') {
      out.push({ any: 'all' })
      i++
    } else out.push({ any: 'part' })
  }
  return out
}

/**
 * Whether the whole relative path matches the pattern. A table over the positions of the path, one row per token
 * (PERF-01: no regex is built from a text a person wrote); a path over PATH_MAX matches nothing.
 */
export function matchPattern(pattern: string, path: string): boolean {
  if (!patternActs(pattern) || path.length > PATH_MAX) return false
  // reach[j]: the tokens so far can end exactly before path[j]
  let reach = new Array<boolean>(path.length + 1).fill(false)
  reach[0] = true
  for (const token of tokens(pattern)) {
    const next = new Array<boolean>(path.length + 1).fill(false)
    if ('char' in token) {
      for (let j = 0; j < path.length; j++) next[j + 1] = reach[j]! && path[j] === token.char
    } else {
      let open = false
      for (let j = 0; j <= path.length; j++) {
        if (reach[j]) open = true
        next[j] = open
        if (token.any === 'part' && path[j] === '/') open = false
      }
    }
    reach = next
  }
  return reach[path.length]!
}

export type Declaration = { kind: 'missing' } | { kind: 'ok'; patterns: string[] } | { kind: 'bad'; why: string }

/**
 * The declaration in a file's text (null: no file), `bytes` being the file's size. A file over DECLARATION_MAX, not
 * JSON, not an object, or with `todoPaths` that is no list is `bad`: no paths. An item that is no text or does not act
 * as a pattern is skipped; the first TODO_PATHS_MAX acting patterns count.
 */
export function parseDeclaration(text: string | null, bytes: number): Declaration {
  if (text === null) return { kind: 'missing' }
  if (bytes > DECLARATION_MAX) return { kind: 'bad', why: `the file is larger than ${DECLARATION_MAX} bytes` }
  let v: unknown
  try {
    v = JSON.parse(text)
  } catch {
    return { kind: 'bad', why: 'the file is not JSON' }
  }
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return { kind: 'bad', why: 'the file is not a JSON object' }
  const paths = (v as { todoPaths?: unknown }).todoPaths
  if (paths === undefined) return { kind: 'ok', patterns: [] }
  if (!Array.isArray(paths)) return { kind: 'bad', why: '"todoPaths" is not a list' }
  const patterns: string[] = []
  for (const item of paths) {
    if (patterns.length === TODO_PATHS_MAX) break
    if (typeof item === 'string' && patternActs(item)) patterns.push(item)
  }
  return { kind: 'ok', patterns }
}

/**
 * [SP_MAIL_03_04] Whether a triage session may write the file at the canonical path `file` of the project `root`: the
 * path lies under the root, is not the declaration itself, and matches a declared pattern.
 */
export function todoPathAllowed(patterns: readonly string[], root: Path, file: Path): boolean {
  if (!file.startsWith(`${root}/`)) return false
  const relative = file.slice(root.length + 1)
  return relative !== DECLARATION_FILE && patterns.some(pattern => matchPattern(pattern, relative))
}

/** The file as the host gives it; bound in register.ts. */
export type DeclarationIO = {
  /** The size and the change time of a file; null when there is none. */
  stat(path: string): Promise<{ size: number; mtimeMs: number } | null>
  /** The text, or null when there is no file. */
  read(path: string): Promise<string | null>
}

export type DeclarationRead = { patterns: string[]; /** not null: the file is there and unreadable, with this print and reason */ bad: { print: string; why: string } | null }

export type DeclarationReader = (root: Path) => Promise<DeclarationRead>

/**
 * [SP_MAIL_03_04] The reader of one process: the declaration is read anew at each use, by the file's print (change
 * time and size), so an unchanged file is parsed once and a change acts from the next check.
 */
export function declarationReader(io: DeclarationIO): DeclarationReader {
  let last: { root: Path; print: string; read: DeclarationRead } | null = null
  return async root => {
    const path = `${root}/${DECLARATION_FILE}`
    const stat = await io.stat(path)
    if (stat === null) return { patterns: [], bad: null }
    const print = `${stat.mtimeMs}:${stat.size}`
    if (last !== null && last.root === root && last.print === print) return last.read
    const parsed = parseDeclaration(stat.size > DECLARATION_MAX ? '' : await io.read(path), stat.size)
    const read: DeclarationRead = parsed.kind === 'ok' ? { patterns: parsed.patterns, bad: null } : { patterns: [], bad: parsed.kind === 'bad' ? { print, why: parsed.why } : null }
    last = { root, print, read }
    return read
  }
}

/**
 * [SP_MAIL_01_07] One news item `declaration` per print of an unreadable file: the box with the print noted and the
 * item to append, or null when the news of this print exists already (`Box.declarationSeen`). Under the box lock.
 */
export function declarationNews(box: Box, bad: { print: string; why: string }, id: Id, now: Time): { box: Box; item: NewsItem } | null {
  if (box.declarationSeen === bad.print) return null
  return {
    box: { ...box, declarationSeen: bad.print },
    item: { id, kind: 'declaration', request: null, letter: null, run: null, text: bad.why.slice(0, NEWS_TEXT_MAX), at: now, state: 'pending', carriedBy: null },
  }
}
