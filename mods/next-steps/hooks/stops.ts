// [PL_NEXT_P5] [SP_NEXT_02_08] [SP_NEXT_02_09] Stops and marks from events beside the plan's own: a message of the
// person or another session delivered while the main agent's plan runs (`stop = person`; the next receipt or step
// stops the plan), an agent's turn end (any agent), a subagent's report, a subagent's mode from its spawn, and the
// mark of an agent that called REPL (Code Mode).

import { agentOf, MAIN, type Memory, stopBare, stopped } from './run'
import { STOP_FRAMES } from './texts'

/** The fields of a `session.append` event the mod reads. */
export interface AppendEvent {
  readonly door: string
  readonly agentId?: string
  readonly message: unknown
}

const OPEN_TAG = '<system-reminder'

/** The first non-empty line after the opening `<system-reminder…>` tag of a delivery's text, by an index scan
 *  (PERF-01); null when the text does not open with the tag. */
export function frameOf(text: string): string | null {
  const t = text.trimStart()
  if (!t.startsWith(OPEN_TAG)) return null
  const after = t[OPEN_TAG.length]
  if (after !== '>' && after !== ' ' && after !== '\t' && after !== '\n') return null
  const close = t.indexOf('>', OPEN_TAG.length)
  if (close < 0) return null
  let i = close + 1
  while (i < t.length) {
    let j = t.indexOf('\n', i)
    if (j < 0) j = t.length
    const line = t.slice(i, j).trim()
    if (line !== '') return line
    i = j + 1
  }
  return null
}

/** The text of a delivery row: its text blocks joined, or its string content. */
function deliveryText(message: unknown): string | null {
  if (message === null || typeof message !== 'object') return null
  const m = message as { type?: unknown; name?: unknown; content?: unknown }
  if (m.type !== 'attachment' || m.name !== 'queued_command') return null
  if (typeof m.content === 'string') return m.content
  if (!Array.isArray(m.content)) return null
  const parts: string[] = []
  for (const b of m.content) if (b !== null && typeof b === 'object' && (b as { type?: unknown }).type === 'text' && typeof (b as { text?: unknown }).text === 'string') parts.push((b as { text: string }).text)
  return parts.join('\n')
}

/** NoteDelivery: a `queued_command` delivery with a STOP_FRAMES frame to the main conversation marks the main
 *  agent's run `person`; another frame, no frame, or a delivery to a subagent changes nothing. */
export function noteDelivery(memory: Memory, e: AppendEvent): void {
  if (e.door !== 'delivery' || e.agentId !== undefined) return
  const run = memory.runs.get(MAIN)
  if (run === undefined) return
  const text = deliveryText(e.message)
  if (text === null) return
  const frame = frameOf(text)
  if (frame !== null && STOP_FRAMES.includes(frame)) run.stop = stopBare('person')
}

/** A turn's end (`turn.complete`, heard for every agent): the agent's run goes (`turn-end`, no text), a teammate's
 *  or a workflow agent's too, which raise no `agent.report`, and its last given step is forgotten; at the main turn's
 *  end the judged plans are forgotten. */
export function turnEnd(memory: Memory, agentId: string | undefined): void {
  const run = memory.runs.get(agentOf(agentId))
  if (run !== undefined) stopped(memory, run, stopBare('turn-end'))
  if (agentId === undefined) memory.judgedPlans.clear()
  // the `.catch` of a step fires before its turn ends: the last step given is no longer needed
  memory.lastYield.delete(agentOf(agentId))
}

/** A subagent's report: its run, if its turn's end left one, goes (`turn-end`), and its mode and last step are
 *  forgotten. */
export function agentEnd(memory: Memory, agentId: string): void {
  const run = memory.runs.get(agentId)
  if (run !== undefined) stopped(memory, run, stopBare('turn-end'))
  memory.agentModes.delete(agentId)
  memory.lastYield.delete(agentId)
}

/** A spawned subagent's permission mode (the parent's, which the subagent inherits), when the spawn gave both. */
export function noteSpawn(memory: Memory, agentId: string | undefined, permissionMode: unknown): void {
  if (agentId !== undefined && typeof permissionMode === 'string') memory.agentModes.set(agentId, permissionMode)
}

/** [SP_NEXT_02_09] The agent that called REPL has Code Mode: `plan` refuses it from now on. */
export function noteRepl(memory: Memory, agentId: string | undefined): void {
  memory.codeModeAgents.add(agentOf(agentId))
}
