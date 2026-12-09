// [SP_SESS_02_30] [C_SESS_DEC_29] The action notes: one short note the mod gives every tool call of every agent
// (but `session_view`), from the call's own description or the mod's label of tool and file; its end when the
// call returned, and the close of an agent's open notes at its turn's end, its report or a reload. Pure over the
// measurement; the measurement (measure.ts) calls these at its points — this module imports none of it.

import { ACTION_ARG_MAX, ACTION_MAX, ACTION_TRAIL, ACTIONS_KEPT } from './constants'
import { cleanText, clipText } from './text'
import type { ActionMark, AgentId, MeasureState, StageId, Time } from './types'

/** The tools whose label names the file of the call, and the input field that holds its path. */
const PATH_FIELD: Record<string, string> = { Read: 'file_path', Edit: 'file_path', Write: 'file_path', NotebookEdit: 'notebook_path' }
/** The tools whose label names the call's search pattern. */
const PATTERN_TOOLS = new Set(['Grep', 'Glob'])

/** A string field of the input, cleaned ([SP_SESS_01_01]); empty when missing or blank. */
function field(input: Record<string, unknown>, name: string): string {
  const v = input[name]
  return typeof v === 'string' ? cleanText(v) : ''
}

/** The last segment of a path: never the folders above it ([SP_SESS_02_30] «Межі»). */
function lastSegment(path: string): string {
  const parts = path.split(/[\\/]/).filter(p => p !== '')
  return parts[parts.length - 1] ?? ''
}

/**
 * [SP_SESS_02_30] The text of a call's action note: the description the agent gave the call, else the mod's
 * label — the tool's name (an MCP tool's part after its last `__`) with the file's name or the search pattern.
 */
export function actionText(tool: string, input: Record<string, unknown>): { text: string; from: 'call' | 'mod' } {
  const description = field(input, 'description')
  if (description !== '') return { text: clipText(description, ACTION_MAX), from: 'call' }
  const name = labelName(tool)
  let arg = ''
  const pathField = PATH_FIELD[tool]
  if (pathField !== undefined) arg = lastSegment(field(input, pathField))
  else if (PATTERN_TOOLS.has(tool)) arg = clipText(field(input, 'pattern'), ACTION_ARG_MAX)
  return { text: clipText(arg !== '' ? `${name}: ${arg}` : name, ACTION_MAX), from: 'mod' }
}

/** The tool's name in the mod's label: an MCP tool's part after its last `__`. */
function labelName(tool: string): string {
  return tool.startsWith('mcp__') ? tool.slice(tool.lastIndexOf('__') + 2) : tool
}

/** [SP_SESS_DEC_39] The mod's label with the tool's name alone says nothing the blinking dot does not. */
function isBareLabel(a: ActionMark): boolean {
  return a.from === 'mod' && a.text === clipText(labelName(a.tool), ACTION_MAX)
}

/** [SP_SESS_02_30] «on call»: a call's note, in the attempt the measurement gives the call; the oldest go past ACTIONS_KEPT. */
export function addAction(
  m: MeasureState, agent: AgentId, tool: string, input: Record<string, unknown>, where: { stageId: StageId; attempt: number } | null, now: Time,
): ActionMark {
  const { text, from } = actionText(tool, input)
  const id = typeof input.tool_use_id === 'string' ? input.tool_use_id : ''
  const mark: ActionMark = { id, agent, tool, text, from, stageId: where?.stageId ?? null, attempt: where?.attempt ?? null, at: now, endedAt: null, failed: false }
  const actions = m.actions ?? (m.actions = [])
  actions.push(mark)
  if (actions.length > ACTIONS_KEPT) actions.splice(0, actions.length - ACTIONS_KEPT)
  return mark
}

/**
 * [SP_SESS_02_30] «on end»: the open note of the agent's call — by its id, else the newest open one of the same
 * tool — ends; a refusal or an error marks it failed. False when there is none (closed at the turn's end, or gone).
 */
export function endAction(m: MeasureState, agent: AgentId, id: string, tool: string, failed: boolean, now: Time): boolean {
  const actions = m.actions ?? []
  for (let i = actions.length - 1; i >= 0; i--) {
    const a = actions[i]!
    if (a.agent !== agent || a.endedAt !== null) continue
    if (id !== '' ? a.id !== id : a.tool !== tool) continue
    a.endedAt = now
    a.failed = failed
    return true
  }
  return false
}

/** [SP_SESS_02_30] «закрити»: every open note of the agent (of every agent for null) ends, not failed. True when one did. */
export function closeActions(m: MeasureState, agent: AgentId | null, now: Time): boolean {
  let closed = false
  for (const a of m.actions ?? []) {
    if (a.endedAt !== null || (agent !== null && a.agent !== agent)) continue
    a.endedAt = now
    closed = true
  }
  return closed
}

/**
 * [SP_SESS_02_30] [SP_SESS_DEC_39] The agent's current action while its node runs, from its notes of the current turn
 * (from the node's `turnAt`) but a bare label of the tool's name: an open note wins, the newest begun; with none open,
 * the one that ended last (on a tie the newer) — between calls the agent thinks and writes, and the page keeps what it
 * did last; none otherwise.
 */
export function currentAction(m: MeasureState, agent: AgentId): ActionMark | undefined {
  const node = m.agents.find(a => a.id === agent)
  if (node?.status !== 'running') return undefined
  const since = node.turnAt ?? -Infinity
  let open: ActionMark | undefined
  let ended: ActionMark | undefined
  for (const a of m.actions ?? []) {
    if (a.agent !== agent || a.at < since || isBareLabel(a)) continue
    if (a.endedAt === null) {
      if (!open || a.at >= open.at) open = a
    } else if (!ended || a.endedAt > ended.endedAt! || (a.endedAt === ended.endedAt && a.at >= ended.at)) ended = a
  }
  return open ?? ended
}

/** [SP_SESS_02_30] The trail of the running stage's current attempt: its newest ACTION_TRAIL notes of any agent, in time order. */
export function trailOf(m: MeasureState, active: { id: StageId; attempt: number } | null): ActionMark[] {
  if (!active) return []
  const marks = (m.actions ?? []).filter(a => a.stageId === active.id && a.attempt === active.attempt)
  marks.sort((x, y) => x.at - y.at)
  return marks.slice(-ACTION_TRAIL)
}

/**
 * [SP_SESS_02_04] [SP_SESS_DEC_44] «Подія дій»: the action notes of `agent` after `since` (null: every note of the
 * journal) — their count, and their texts in time order: the mod's bare labels left out, each text once (its
 * newest case), the newest `max`.
 */
export function activitySince(m: MeasureState, agent: AgentId, since: Time | null, max: number): { count: number; texts: string[] } {
  const marks = (m.actions ?? []).filter(a => a.agent === agent && (since === null || a.at > since))
  const seen = new Set<string>()
  const texts: string[] = []
  for (let i = marks.length - 1; i >= 0 && texts.length < max; i--) {
    const mark = marks[i]!
    if (isBareLabel(mark) || seen.has(mark.text)) continue
    seen.add(mark.text)
    texts.push(mark.text)
  }
  return { count: marks.length, texts: texts.reverse() }
}
