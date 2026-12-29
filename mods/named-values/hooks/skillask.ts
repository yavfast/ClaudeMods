// [SP_NVAL_02_20] [C_NVAL_DEC_25] SkillAsk: the main agent's first `values` call of a session whose conversation
// shows no opening of the mod's skill gets one line in the `context` of its answer: open the skill or, having read
// it, tell the person why not and what would make you. The mod checks no answer and blocks nothing. Pure: the rows
// come through a port ([SP_VIS_DEC_22]: read at the call, no event tracked, nothing kept on disk).

import { SKILL, SKILL_ASK } from './texts'

// the tool whose call opens a skill, and the tags the host writes a command's name in
const SKILL_TOOL = 'Skill'
const COMMAND_OPEN = '<command-name>'
const COMMAND_CLOSE = '</command-name>'

// What SkillOpened reads of a conversation row (the host's SessionMessage).
export interface AskRow {
  readonly role: string
  readonly text?: string
  readonly toolUses?: readonly { readonly tool: string; readonly input?: unknown }[]
}

// A skill's name as written in a `Skill` input or a command: trimmed, without a leading "/"; anything else gives none.
function nameOf(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const name = value.trim()
  return name.startsWith('/') ? name.slice(1) : name
}

// The command name in a person's row, as the host writes it; an index scan (PERF-01).
function commandName(text: string): string | undefined {
  const from = text.indexOf(COMMAND_OPEN)
  if (from < 0) return undefined
  const to = text.indexOf(COMMAND_CLOSE, from + COMMAND_OPEN.length)
  return to < 0 ? undefined : text.slice(from + COMMAND_OPEN.length, to)
}

// [SP_NVAL_02_20] SkillOpened: a row of the assistant calls `Skill` with the skill, or a row of the person carries
// its command.
export function skillOpened(rows: readonly AskRow[], skill: string): boolean {
  return rows.some(row => {
    if (row.role === 'assistant') {
      return (row.toolUses ?? []).some(use => use.tool === SKILL_TOOL && nameOf((use.input as { skill?: unknown } | null | undefined)?.skill) === skill)
    }
    return row.role === 'user' && typeof row.text === 'string' && nameOf(commandName(row.text)) === skill
  })
}

// [SP_NVAL_02_20] SkillAsk: the line for this session's call, or undefined. The session is marked before the first
// wait (CONC-03), so a parallel call of the same reply gets none; a failed read rejects, and the caller logs it.
export async function skillAskOf(asked: Set<string>, session: string, rows: () => Promise<readonly AskRow[]>): Promise<string | undefined> {
  if (asked.has(session)) return undefined
  asked.add(session)
  return skillOpened(await rows(), SKILL) ? undefined : SKILL_ASK
}
