// [PL_NEXT_P5] [SP_NEXT_02_05] [SP_NEXT_DEC_18] StepReceipt: the mod's `tool.call` turns the result of its own step into
// the outcome of the call, moves the script on and, when the script ended, gives the model the returned text. A
// refusal is told from the tool's own error by the verdict the mod's check returned on the step (`current.verdict`):
// an error under any verdict but `allow` stops the plan (`denied`, `asked`, `unjudged`), and the model reads the
// host's reason with STOPPED in a `deny`.

import { alive, type HostPort, hookFailed, type Memory, runOfCurrent, settleAndAdvance, stopAt, stopped, sweepStale } from './run'
import { returnText } from './returntext'
import type { StopKind } from './texts'

/** The fields of the `tool.call` event the mod reads. */
export interface ReceiptEvent {
  readonly tool_use_id: string
  readonly agentId?: string
}

/** The result of `tool.call` as the mod reads and returns it (the host's ToolCallResult). */
export interface CallResult {
  readonly deny?: string
  readonly isError?: boolean
  readonly text?: string
  readonly result?: unknown
  readonly context?: readonly string[]
}

const ERROR_OPEN = '<tool_use_error>'
const ERROR_CLOSE = '</tool_use_error>'

/** RefusalText: the deny, else the text, else the result as a string; without the host's one outer `<tool_use_error>`
 *  wrapper, since the host wraps the mod's `deny` again (live run s7a, PL_NEXT phase 8). */
export function refusalText(r: CallResult): string {
  const s = typeof r.deny === 'string' ? r.deny : typeof r.text === 'string' ? r.text : typeof r.result === 'string' ? r.result : String(r.result)
  return s.startsWith(ERROR_OPEN) && s.endsWith(ERROR_CLOSE) && s.length >= ERROR_OPEN.length + ERROR_CLOSE.length
    ? s.slice(ERROR_OPEN.length, s.length - ERROR_CLOSE.length)
    : s
}

const withContext = (r: CallResult, text: string): CallResult => ({ ...r, context: [...(r.context ?? []), text] })

/** Receipt (SP_NEXT_02_05). `next` runs the chain beneath; a result that is not the current step of a plan passes. */
export async function receipt(memory: Memory, e: ReceiptEvent, next: () => Promise<CallResult>, host: HostPort): Promise<CallResult> {
  sweepStale(memory, host)
  const run = runOfCurrent(memory, e.tool_use_id)
  if (run === undefined) return next()
  const r = await next()
  // another event removed the run while the step ran (the turn's end, a hook's failure): the result passes (CONC-03)
  if (!alive(memory, run)) return r
  const c = run.current
  if (c === null) return r
  if (r.deny !== undefined || (r.isError === true && c.verdict !== 'allow')) {
    const k: StopKind = r.deny !== undefined || c.verdict === 'deny' ? 'denied' : c.verdict === 'ask' ? 'asked' : 'unjudged'
    const input = stopped(memory, run, stopAt(k, 'at', c))
    return { deny: `${refusalText(r)}\n\n${returnText(input)}` }
  }
  if (run.stop !== null) {
    const input = stopped(memory, run, stopAt('person', 'after', c))
    return withContext(r, returnText(input))
  }
  const out = await settleAndAdvance(memory, run, r, host)
  return out.kind === 'done' ? withContext(r, returnText(out.input)) : r
}

/** The `.catch` of the receipt: the run of the event's agent goes (`failure`); the binding passes the event on
 *  (`next(e)` is replay-safe: a tool that already ran is not run again). */
export function receiptFailed(memory: Memory, e: ReceiptEvent, host: HostPort, err: unknown): void {
  hookFailed(memory, e.agentId, host, 'receipt', err)
}
