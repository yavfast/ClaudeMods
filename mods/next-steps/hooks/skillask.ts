// [SP_NEXT_02_12] [C_NEXT_DEC_13] SkillAsk: the main agent's first accepted plan of a session whose conversation shows
// no opening of the mod's skill gets one line in the `context` of its answer: open the skill before the next plan or,
// having read it, tell the person why not and what would make you. The mod checks no answer and blocks nothing. Pure:
// the session and the rows come through a port ([SP_VIS_DEC_22]: read at the call, no event tracked; the mod keeps no
// state on disk).

import { SKILL_ASK, SKILL_NAME } from './texts'

/** The tool whose call opens a skill, and the tags the host writes a command's name in. */
const SKILL_TOOL = 'Skill'
const COMMAND_OPEN = '<command-name>'
const COMMAND_CLOSE = '</command-name>'

/** What SkillOpened reads of a conversation row (the host's `SessionMessage`). */
export interface AskRow {
  readonly role: string
  readonly text?: string
  readonly toolUses?: readonly { readonly tool: string; readonly input?: unknown }[]
}

/** The sessions already checked in this host process, and the guard of a parallel call. */
export interface SkillAskMemory {
  readonly asked: Set<string>
  busy: boolean
}

export const newSkillAsk = (): SkillAskMemory => ({ asked: new Set(), busy: false })

/** The part of HostPort SkillAsk reads. */
export interface SkillAskPort {
  readonly session: () => Promise<string>
  readonly conversation: () => Promise<readonly AskRow[]>
  readonly debug: (label: string, error: unknown) => void
}

/** A skill's name as written in a `Skill` input or a command: trimmed, without a leading "/"; anything else gives none. */
function nameOf(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const name = value.trim()
  return name.startsWith('/') ? name.slice(1) : name
}

/** The command name in a person's row, as the host writes it; an index scan (PERF-01). */
function commandName(text: string): string | undefined {
  const from = text.indexOf(COMMAND_OPEN)
  if (from < 0) return undefined
  const to = text.indexOf(COMMAND_CLOSE, from + COMMAND_OPEN.length)
  return to < 0 ? undefined : text.slice(from + COMMAND_OPEN.length, to)
}

/** SkillOpened: a row of the assistant calls `Skill` with the skill, or a row of the person carries its command. */
export function skillOpened(rows: readonly AskRow[], skill: string): boolean {
  return rows.some(row => {
    if (row.role === 'assistant') {
      return (row.toolUses ?? []).some(use => use.tool === SKILL_TOOL && nameOf((use.input as { skill?: unknown } | null | undefined)?.skill) === skill)
    }
    return row.role === 'user' && typeof row.text === 'string' && nameOf(commandName(row.text)) === skill
  })
}

/** SkillAsk: the line for this call, or undefined. `busy` and `asked` are set before the first wait (CONC-03); a
 *  failure of the port leaves one debug line and gives no line (ERR-01). */
export async function skillAsk(memory: SkillAskMemory, port: SkillAskPort): Promise<string | undefined> {
  if (memory.busy) return undefined
  memory.busy = true
  try {
    const id = await port.session()
    if (memory.asked.has(id)) return undefined
    memory.asked.add(id)
    return skillOpened(await port.conversation(), SKILL_NAME) ? undefined : SKILL_ASK
  } catch (err) {
    port.debug('skill ask', err)
    return undefined
  } finally {
    memory.busy = false
  }
}
