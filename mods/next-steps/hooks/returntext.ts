// [PL_NEXT_P4] [SP_NEXT_02_07] [SP_NEXT_01_06] ReturnText: what the model reads about the end of its plan — the header
// (ENDED, THREW, THREW_VALUE, STOPPED, STOPPED_BARE), DROPPED, the UNAWAITED and UNAWAITED_TASK lines, the LOGGED
// block and, for ENDED only, the RETURNED block; a text over MAX_RETURN_CHARS is cut with the CUT line.
//
// Lengths are code points, as MAX_STRING_CHARS counts them. Every log line, and a returned value that is not a string,
// is built to BUILD_BOUND code points (values.ts): past MAX_RETURN_CHARS nothing more can be shown, so a part at its
// bound makes the CUT count a lower bound (`cutAtLeast`). A returned string is counted whole.

import {
  type CallRef,
  cut,
  cutAtLeast,
  dropped,
  ended,
  LOGGED,
  MAX_RETURN_CHARS,
  moreLines,
  PREVIEW_CHARS,
  RETURNED,
  RETURNED_NOTHING,
  STOP_REASONS,
  type StopKind,
  type StopPlace,
  stopped,
  stoppedBare,
  threw,
  threwValue,
  unawaited,
  unawaitedTask,
  where,
} from './texts'
import { BUILD_BOUND, codePoints, ErrorValue, headOf, preview, represent, type Value } from './values'

/** Why a plan stopped (SP_NEXT_01_04 StopReason). */
export interface StopReason {
  readonly kind: StopKind
  /** null only when there is no call to tie the stop to. */
  readonly place: StopPlace | null
  readonly no: number | null
  readonly tool: string | null
  /** The full reason of `refused` (NO_TOOL or REFUSED_CHECK); null for the other kinds. */
  readonly reason: string | null
}

/** How the plan ended. */
export type PlanEnd =
  | { readonly kind: 'ended'; readonly value: Value }
  | { readonly kind: 'threw'; readonly value: Value; readonly line: number; readonly dropped: readonly CallRef[] }
  | { readonly kind: 'stopped'; readonly stop: StopReason }

export interface ReturnInput {
  readonly end: PlanEnd
  /** The steps the plan gave (PlanRun `calls`). */
  readonly calls: number
  /** The UNAWAITED and UNAWAITED_TASK lines (PlanRun `unawaited`). */
  readonly unawaited: readonly string[]
  /** The kept log lines and the count of those not kept (PlanRun `logs`, `logsDropped`). */
  readonly logs: readonly string[]
  readonly logsDropped: number
}

/** STOPPED, or STOPPED_BARE for a stop with no place. */
export function stopHeader(s: StopReason): string {
  const reason = s.reason ?? STOP_REASONS.get(s.kind) ?? s.kind
  if (s.place === null || s.no === null || s.tool === null) return stoppedBare(reason)
  return stopped(where(s.place, s.no, s.tool), reason)
}

/** The UNAWAITED lines of the calls, then the UNAWAITED_TASK lines of the async values, each text cut to
 *  PREVIEW_CHARS (an error shows as `name: message`). */
export function unawaitedLines(
  calls: readonly { readonly no: number; readonly tool: string; readonly error: Value }[],
  tasks: readonly { readonly line: number; readonly error: Value }[],
): string[] {
  return [
    ...calls.map(c => unawaited(c.no, c.tool, preview(c.error, PREVIEW_CHARS))),
    ...tasks.map(t => unawaitedTask(t.line, preview(t.error, PREVIEW_CHARS))),
  ]
}

function header(input: ReturnInput): string {
  const end = input.end
  if (end.kind === 'ended') return ended(input.calls)
  if (end.kind === 'stopped') return stopHeader(end.stop)
  const v = end.value
  if (v instanceof ErrorValue) return threw(input.calls, v.name, v.message, end.line)
  return threwValue(input.calls, preview(v, PREVIEW_CHARS), end.line)
}

/** A line of the text: `part` says what is cut first (the value, then the log lines); `kept` lines go only when they
 *  alone are over the limit. */
interface Line {
  text: string
  readonly part: 'value' | 'log' | 'kept'
  size: number
  /** Built only to BUILD_BOUND: what was cut of it may be more than the text holds. */
  readonly bounded: boolean
}

/** The returned text (SP_NEXT_02_07). */
export function returnText(input: ReturnInput): string {
  const lines: Line[] = []
  const add = (text: string, part: Line['part'], built = false): void => {
    const size = codePoints(text)
    lines.push({ text, part, size, bounded: built && size > MAX_RETURN_CHARS })
  }
  add(header(input), 'kept')
  const end = input.end
  if (end.kind === 'threw' && end.dropped.length > 0) add(dropped(end.dropped), 'kept')
  for (const u of input.unawaited) add(u, 'kept')
  if (input.logs.length > 0) {
    add(LOGGED, 'kept')
    for (const l of input.logs) add(l, 'log', true)
    if (input.logsDropped > 0) add(moreLines(input.logsDropped), 'kept')
  }
  if (end.kind === 'ended') {
    if (end.value === undefined) add(RETURNED_NOTHING, 'kept')
    else {
      add(RETURNED, 'kept')
      // a string is shown as it is and counted whole; any other value is built to its bound
      const v = end.value
      if (typeof v === 'string') add(v, 'value')
      else add(headOf(represent(v, 2, 2 * BUILD_BOUND + 2), BUILD_BOUND), 'value', true)
    }
  }
  const total = lines.reduce((n, l) => n + l.size, 0) + lines.length - 1
  if (total <= MAX_RETURN_CHARS) return lines.map(l => l.text).join('\n')

  // A part longer than MAX_RETURN_CHARS may have been built only to its bound: the count is then a lower bound.
  const atLeast = lines.some(l => l.bounded)
  const room = MAX_RETURN_CHARS - codePoints(cutAtLeast(total)) - 1
  let need = total - room
  for (const part of ['value', 'log'] as const) {
    for (let i = lines.length - 1; i >= 0 && need > 0; i--) {
      const l = lines[i] as Line
      if (l.part !== part) continue
      if (l.size <= need) {
        need = Math.max(0, need - l.size - 1)
        lines.splice(i, 1)
      } else {
        l.text = headOf(l.text, l.size - need)
        l.size -= need
        need = 0
      }
    }
  }
  // Still over (the header, DROPPED and the UNAWAITED lines alone): the rest is cut from its end.
  let kept = lines.map(l => l.text).join('\n')
  let size = codePoints(kept)
  if (size > room) {
    kept = headOf(kept, room)
    size = codePoints(kept)
  }
  const m = total - size
  return `${kept}\n${atLeast ? cutAtLeast(m) : cut(m)}`
}
