// [SP_VIS_02_24] [C_VIS_DEC_24] SkillAsk: the main agent's first `show` of a session whose conversation shows no
// opening of the picture-choice skill gets one line in the `context` of its answer: open the skill before the next
// picture or, having read it, tell the person why not and what would make you. The mod checks no answer and blocks
// nothing. Pure: the rows and the session id come through a port ([SP_VIS_DEC_22]: the rows are read at the call,
// no event is tracked and nothing is kept on disk).

import { COMMAND_NAME, COMMAND_NAME_END, SKILL_ANSWER, SKILL_NAME, SKILL_TOOL } from './constants'

/** [SP_VIS_02_24] The skill as the host names it in a `Skill` call and in a command. */
export const SKILL = `visual:${SKILL_NAME}`

/** [SP_VIS_02_24] The line, verbatim in the spec. */
export const SKILL_ASK = `visual: before your next picture, open the skill ${SKILL} (which component fits, how to make a picture readable): this conversation shows no opening of it. ${SKILL_ANSWER} The mod says this once per session and blocks nothing.`

/** What SkillOpened reads of a conversation row (the host's `SessionMessage`). */
export type AskRow = { readonly role: string; readonly text?: string; readonly toolUses?: readonly { readonly tool: string; readonly input?: unknown }[] }

/** [SP_VIS_02_24] The sessions already checked in this host process, and the guard of a parallel call. */
export class SkillAskMemory {
  readonly asked = new Set<string>()
  busy = false
}

export type SkillAskPort = {
  session(): Promise<string>
  /** The rows of the main conversation. */
  rows(): Promise<readonly AskRow[]>
  debug(text: string): void
}

/** A skill's name as written in a `Skill` input or a command: trimmed, without a leading "/"; anything else gives none. */
function nameOf(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const name = value.trim()
  return name.startsWith('/') ? name.slice(1) : name
}

/**
 * The command name in a person's row, as the host writes it; an index scan (rule PERF-01). Not `commandOf` of
 * `session/text.ts`: that one reads a turn's text for the session part (the core imports no `session/` module) and
 * takes the arguments too; this one needs only the name, wherever the markup stands in the row.
 */
function commandName(text: string): string | undefined {
  const from = text.indexOf(COMMAND_NAME)
  if (from < 0) return undefined
  const to = text.indexOf(COMMAND_NAME_END, from + COMMAND_NAME.length)
  return to < 0 ? undefined : text.slice(from + COMMAND_NAME.length, to)
}

/** [SP_VIS_02_24] SkillOpened: a row of the assistant calls `Skill` with the skill, or a row of the person carries its command. */
export function skillOpened(rows: readonly AskRow[], skill: string): boolean {
  return rows.some(row => {
    if (row.role === 'assistant') {
      return (row.toolUses ?? []).some(use => use.tool === SKILL_TOOL && nameOf((use.input as { skill?: unknown } | null | undefined)?.skill) === skill)
    }
    return row.role === 'user' && typeof row.text === 'string' && nameOf(commandName(row.text)) === skill
  })
}

/**
 * [SP_VIS_02_24] SkillAsk: the line for this call, or undefined. `busy` and `asked` are set before the first wait
 * (rule CONC-03); a failure of the port leaves one debug line and gives no line (rule ERR-01).
 */
export async function skillAsk(memory: SkillAskMemory, port: SkillAskPort): Promise<string | undefined> {
  if (memory.busy) return undefined
  memory.busy = true
  try {
    const id = await port.session()
    if (memory.asked.has(id)) return undefined
    memory.asked.add(id)
    return skillOpened(await port.rows(), SKILL) ? undefined : SKILL_ASK
  } catch (err) {
    port.debug(`visual: skill ask not decided: ${err instanceof Error ? err.message : String(err)}`)
    return undefined
  } finally {
    memory.busy = false
  }
}
