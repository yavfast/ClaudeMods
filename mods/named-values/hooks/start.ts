// [SP_NVAL_02_12] StartList: the constants with their content, then the other values of the spaces PROJECT and
// GLOBAL, in the hidden context of the prompt that starts a session's first main turn in this process
// ([C_NVAL_DEC_19], [C_NVAL_DEC_20]). Pure behind the spaces, the host's facts, the sources and the masking memory.

import type { AgentDeps, SubmitEvent } from './agents'
import { maskSet, maskText } from './mask'
import { listConstants } from './resolve'
import { errorText, operation } from './space'
import { START_LIST_MAX, startHead, startTail } from './texts'
import { codePoints } from './measure'
import { templateRow } from './templates'
import { constantRow, listLines } from './tool'

const START_SPACES = ['PROJECT', 'GLOBAL'] as const

// The text of the list, or null: a prompt with a turnId (a running turn), a peer's prompt, a session this module
// instance already listed, no line at all, or a failure (a debug line). The session goes into `listed` before the
// text is built, so an empty list or a failure is not tried again ([SP_NVAL_DEC_13]). First the rows of the
// constants (ListConstants: the built-in ones the host gives, then the read-only values of PROJECT and GLOBAL, with
// note and shadowing; a command template of any rights as TemplateRow, its lines one entry), then the lines of
// `list` without the read-only values and the templates, previews masked before their cut;
// every whole line masked again (a note may hold hidden content), as OnToolCall masks the answer of `list`; whole
// masked lines while the text stays within START_LIST_MAX, the rest counted.
export async function startList(d: AgentDeps, e: SubmitEvent, listed: Set<string>): Promise<string | null> {
  if (e.turnId !== undefined || e.origin?.kind === 'peer') return null
  try {
    const ids = d.ids(undefined)
    if (listed.has(ids.session)) return null
    listed.add(ids.session)
    const op = operation(d.st, ids)
    const pairs = await maskSet({ st: d.st, op, src: d.src, mm: d.mm })
    const show = (c: string): string => maskText(c, pairs)
    const constants = (await listConstants(op, START_SPACES, show)).map(c => (c.params.length > 0 ? templateRow(c, true).join('\n') : constantRow(c, true)))
    const rest = (await listLines(op, show, START_SPACES, '', Infinity, false)).lines
    const lines = [...constants, ...rest].map(show)
    if (lines.length === 0) return null
    let text = startHead(d.ownTool)
    let size = codePoints(text)
    let shown = 0
    for (const line of lines) {
      const next = size + 1 + codePoints(line)
      if (next > START_LIST_MAX) break
      text += `\n${line}`
      size = next
      shown++
    }
    if (shown < lines.length) text += `\n${startTail(d.ownTool, lines.length - shown)}`
    return text
  } catch (err) {
    d.st.io.debug(`named-values: start list failed: ${errorText(err)}`)
    return null
  }
}

// A prompt the chain dropped never entered: the list it carried is lost, so the session leaves `listed` and the
// next prompt takes the list. An empty list or a failure stays listed (no text was carried). Only a `drop` with a
// value refuses: the host's type lets an entered prompt carry `drop: undefined`.
export function afterSubmit(d: AgentDeps, listed: Set<string>, text: string | null, result: unknown): void {
  if (text === null || typeof result !== 'object' || result === null) return
  if (typeof (result as { drop?: unknown }).drop !== 'string') return
  try {
    listed.delete(d.ids(undefined).session)
  } catch (err) {
    d.st.io.debug(`named-values: start list failed: ${errorText(err)}`)
  }
}

// The event the hook hands on: the list after the context other hooks attached, or the event as it came.
export const withStartList = <E extends SubmitEvent>(e: E, text: string | null): E =>
  text === null ? e : { ...e, context: [...(e.context ?? []), text] }
