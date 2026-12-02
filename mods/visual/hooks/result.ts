// [SP_VIS_02_01] [SP_VIS_02_02] The result text of the tools `show` and `export`: the first line, the theme block
// when due (§02_21 of visual.draw.sp.md), then the sections `errors (<k>):` and `warnings (<m>):`, each at most
// MAX_REPORTED items and `- … and <n> more`.
// Empty parts of an item (statement, component, path, hint) go with their separator.

import { MAX_REPORTED } from './constants'
import { clip, type VisError } from './errors'
import { type ProjectTheme, THEME_PATH, type ThemeMemory } from './projecttheme'

/** A problem the tools report themselves (source `tool`). */
export function toolError(code: string, severity: 'error' | 'warning', message: string, path: string | null = null, hint: string | null = null): VisError {
  return { source: 'tool', code, severity, statement: null, component: null, path, message: clip(message), hint: hint === null ? null : clip(hint) }
}

/** `<statement>.<Component><path>`, its empty parts left out. */
function placeOf(p: VisError): string {
  return [p.statement, p.component].filter(part => part).join('.') + (p.path ?? '')
}

/** `<message>[ — <hint>]`. */
function said(p: VisError): string {
  return p.hint ? `${p.message} — ${p.hint}` : p.message
}

/** [SP_VIS_02_01] One item: `- <code> <statement>.<Component><path>: <message> — <hint>`. */
export function problemLine(p: VisError): string {
  const place = placeOf(p)
  return `- ${p.code}${place ? ` ${place}` : ''}: ${said(p)}`
}

/** [SP_VIS_02_01] The sections of errors and warnings; none for an empty list. */
export function sections(problems: readonly VisError[]): string[] {
  const out: string[] = []
  for (const severity of ['error', 'warning'] as const) {
    const list = problems.filter(p => p.severity === severity)
    if (list.length === 0) continue
    out.push(`${severity}s (${list.length}):`)
    for (const p of list.slice(0, MAX_REPORTED)) out.push(problemLine(p))
    if (list.length > MAX_REPORTED) out.push(`- … and ${list.length - MAX_REPORTED} more`)
  }
  return out
}

/** [SP_VIS_02_21] The state line of the theme block by status. */
const THEME_STATES: Readonly<Record<ProjectTheme['status'], (pt: ProjectTheme) => string>> = {
  used: pt => `the project's palette, ${counted(pt.theme.palette.length, 'colour')}`,
  rejected: () => "not used, the mod's palette is drawn",
  none: () => "no file, the mod's palette is drawn",
}

/**
 * [SP_VIS_02_01] [SP_VIS_02_21] The theme block of a drawn result: `theme (.session-view/theme.json): <state>` and the
 * theme's problems (at most MAX_REPORTED, then `- … and <n> more`) when the theme's key differs from the session's
 * `reported` — compared and set in one synchronous step, so of parallel calls only the first to compose its text
 * carries it; else none.
 */
export function themeBlock(memory: ThemeMemory, session: string, pt: ProjectTheme): string[] {
  if (!memory.claim(session, pt.key)) return []
  const out = [`theme (${THEME_PATH}): ${THEME_STATES[pt.status](pt)}`]
  for (const p of pt.problems.slice(0, MAX_REPORTED)) out.push(problemLine(p))
  if (pt.problems.length > MAX_REPORTED) out.push(`- … and ${pt.problems.length - MAX_REPORTED} more`)
  return out
}

/** [SP_VIS_02_01] The head of a refusal line, before `<code>: <message>`; a card reads its tail (§02_18). */
export function refusalPrefix(verb: 'drawn' | 'exported'): string {
  return `visual: nothing ${verb} — `
}

/** [SP_VIS_02_01] A refusal: `visual: nothing <drawn|exported> — <code>: <message>[ — <hint>]`. */
export function refusalLine(verb: 'drawn' | 'exported', p: VisError): string {
  return `${refusalPrefix(verb)}${p.code}: ${said(p)}`
}

/** [SP_VIS_02_01] A refusal for a fatal problem, then the sections of the other problems. */
export function fatalText(verb: 'drawn' | 'exported', fatal: VisError, problems: readonly VisError[]): string {
  return [refusalLine(verb, fatal), ...sections(problems.filter(p => p !== fatal))].join('\n')
}

/** `1 error`, `2 errors`: a count with its noun, singular for one (the tool results and the card's lines). */
export function counted(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? '' : 's'}`
}
