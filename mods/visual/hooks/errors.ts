// [SP_VIS_01_02] VisError: how the mod tells the agent and the person what went wrong (OpenUI 1.0 §8.3).
// Built by the parser and the validator (§02_04–02_05), and later by drawing, converters and the tools.
// The codes are the table of §01_02; with the session view part on, `show` also gives `layout-only`
// ([SP_SESS_02_16]), and the session layout the codes of [SP_SESS_03_04] (`session/layout.ts`, `catalog.ts`).

/** `theme`: a problem of the project's theme file (§02_21 of visual.draw.sp.md), only in a result's theme block, never in a record. */
export type ErrorSource = 'parser' | 'validator' | 'draw' | 'converter' | 'tool' | 'theme'

/** [SP_VIS_01_02] An error (`error`) or a warning (`warning`: the picture is whole, something was dropped or added implicitly). */
export type VisError = {
  source: ErrorSource
  code: string
  severity: 'error' | 'warning'
  /** Statement name. */
  statement: string | null
  /** Component name. */
  component: string | null
  /** Argument inside the component: `/<argument>[/<index>]…`. */
  path: string | null
  /** One phrase, ≤ MAX_MESSAGE characters. */
  message: string
  /** Short component signature or the available names, or the advice: to split for `over-budget`, to shorten for `hard-to-read`; ≤ MAX_MESSAGE characters. */
  hint: string | null
}

/** [SP_VIS_01_02] Limit of `message` and `hint`. */
export const MAX_MESSAGE = 200

/** Codes after which nothing is drawn (§02_01): with severity `error`. */
export const FATAL_CODES: readonly string[] = ['parse-failed', 'no-root']

/** A text cut to `max` characters with `…`, never inside a surrogate pair. */
export function cutText(text: string, max: number): string {
  if (text.length <= max) return text
  let end = max - 1
  const last = text.charCodeAt(end - 1)
  if (last >= 0xd800 && last <= 0xdbff) end--
  return `${text.slice(0, end)}…`
}

/** A text cut to MAX_MESSAGE characters, with `…` when cut. */
export function clip(text: string): string {
  return cutText(text, MAX_MESSAGE)
}

/** True when the error leaves nothing to draw. */
export function isFatal(error: VisError): boolean {
  return error.severity === 'error' && FATAL_CODES.includes(error.code)
}
