// [SP_NVAL_02_12] StartList: the values of the spaces PROJECT and GLOBAL in the hidden context of the prompt that
// starts a session's first main turn in this process ([C_NVAL_DEC_19]). Pure behind the spaces, the sources and
// the masking memory.

import type { AgentDeps, SubmitEvent } from './agents'
import { maskSet, maskText } from './mask'
import { errorText, operation } from './space'
import { START_LIST_MAX, startHead, startTail } from './texts'
import { codePoints } from './toml'
import { listLines } from './tool'

const START_SPACES = ['PROJECT', 'GLOBAL'] as const

// The text of the list, or null: a prompt with a turnId (a running turn), a peer's prompt, a session this module
// instance already listed, no line in the two spaces, or a failure (a debug line). The session goes into `listed`
// before the text is built, so an empty list or a failure is not tried again ([SP_NVAL_DEC_13]). The lines are
// those of `list`, previews masked before their cut and every whole line masked again (a note may hold hidden
// content), as OnToolCall masks the answer of `list`; whole masked lines while the text stays within
// START_LIST_MAX, the rest counted.
export async function startList(d: AgentDeps, e: SubmitEvent, listed: Set<string>): Promise<string | null> {
  if (e.turnId !== undefined || e.origin?.kind === 'peer') return null
  try {
    const ids = d.ids(undefined)
    if (listed.has(ids.session)) return null
    listed.add(ids.session)
    const op = operation(d.st, ids)
    const pairs = await maskSet({ st: d.st, op, src: d.src, mm: d.mm })
    const lines = (await listLines(op, c => maskText(c, pairs), START_SPACES, '', Infinity)).lines.map(l => maskText(l, pairs))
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
// next prompt takes the list. An empty list or a failure stays listed (no text was carried).
export function afterSubmit(d: AgentDeps, listed: Set<string>, text: string | null, result: unknown): void {
  if (text === null || typeof result !== 'object' || result === null || !('drop' in result)) return
  try {
    listed.delete(d.ids(undefined).session)
  } catch (err) {
    d.st.io.debug(`named-values: start list failed: ${errorText(err)}`)
  }
}

// The event the hook hands on: the list after the context other hooks attached, or the event as it came.
export const withStartList = <E extends SubmitEvent>(e: E, text: string | null): E =>
  text === null ? e : { ...e, context: [...(e.context ?? []), text] }
