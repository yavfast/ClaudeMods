// [SP_SESS_01_01] [SP_SESS_03_03] The keeper's strings: the edges trimmed, control characters (but the space)
// dropped, a line break made one space; lengths count characters (code points) after that. One pass by
// index (rule PERF-01). Also the forms of StageId and ObjectId.

import { COMMAND_NAME, COMMAND_NAME_END } from '../constants'

/** True for a control character: C0, DEL, C1. */
function isControl(code: number): boolean {
  return code < 0x20 || (code >= 0x7f && code <= 0x9f)
}

/** [SP_SESS_01_01] A keeper's string as the part keeps it: trimmed, no control characters, a line break as a space. */
export function cleanText(text: string): string {
  let out = ''
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    if (code === 0x0d) {
      // `\r\n` is one line break.
      out += ' '
      if (text.charCodeAt(i + 1) === 0x0a) i++
    } else if (code === 0x0a) {
      out += ' '
    } else if (!isControl(code)) {
      out += text[i]
    }
  }
  return out.trim()
}

/** The length of a text in characters (code points), as the limits of [SP_SESS_01_05] count them. */
export function charCount(text: string): number {
  let n = 0
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    // A high surrogate followed by a low one is one character.
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(i + 1)
      if (next >= 0xdc00 && next <= 0xdfff) i++
    }
    n++
  }
  return n
}

/** A text cut to `max` characters with `…` when longer; for the mod's own texts (hints), never the keeper's input. */
export function clipText(text: string, max: number): string {
  if (charCount(text) <= max) return text
  const chars = [...text]
  return `${chars.slice(0, max - 1).join('')}…`
}

const STAGE_ID = /^[a-z0-9][a-z0-9-]*$/
const OBJECT_ID = /^[a-z0-9][a-z0-9.-]*$/
/** [SP_SESS_01_01] The longest StageId and ObjectId. */
export const ID_MAX = 40

/** [SP_SESS_01_01] True for a StageId: `[a-z0-9][a-z0-9-]*`, ≤ 40. */
export function isStageId(id: string): boolean {
  return id.length <= ID_MAX && STAGE_ID.test(id)
}

/** Words of a refusal or a field text: `a, b or c`. */
export function orList(words: readonly string[]): string {
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}`
}

/** [SP_SESS_01_01] True for an ObjectId: `[a-z0-9][a-z0-9.-]*`, ≤ 40. */
export function isObjectId(id: string): boolean {
  return id.length <= ID_MAX && OBJECT_ID.test(id)
}

// [SP_SESS_02_04] «Запит-команда» [SP_SESS_DEC_47]: the host's markup of a command prompt in `turn.start`
// (`<command-message>…</command-message> <command-name>/name</command-name> <command-args>…</command-args>`,
// plugin-hooks 150); the one home of these literals (rule STRUCT-01), the name's pair in the core's constants.
const COMMAND_MESSAGE = '<command-message>'
const COMMAND_ARGS = '<command-args>'
const COMMAND_ARGS_END = '</command-args>'

/** [SP_SESS_02_04] A slash command a turn runs: its name without the slash and its arguments (`""` for none). */
export type CommandLine = { name: string; args: string }

/** [SP_SESS_02_04] «Запит-команда» `commandOf`: the command of a turn's text by the host's markup, or null (index scan, rule PERF-01). */
export function commandOf(text: string): CommandLine | null {
  const t = text.trim()
  if (!t.startsWith(COMMAND_MESSAGE) && !t.startsWith(COMMAND_NAME)) return null
  const nameAt = t.indexOf(COMMAND_NAME)
  if (nameAt < 0) return null
  const nameEnd = t.indexOf(COMMAND_NAME_END, nameAt + COMMAND_NAME.length)
  if (nameEnd < 0) return null
  let name = t.slice(nameAt + COMMAND_NAME.length, nameEnd).trim()
  if (name.startsWith('/')) name = name.slice(1)
  if (name === '' || /\s/.test(name)) return null
  let args = ''
  const argsAt = t.indexOf(COMMAND_ARGS, nameEnd + COMMAND_NAME_END.length)
  if (argsAt >= 0) {
    const argsEnd = t.indexOf(COMMAND_ARGS_END, argsAt + COMMAND_ARGS.length)
    if (argsEnd >= 0) args = t.slice(argsAt + COMMAND_ARGS.length, argsEnd).trim()
  }
  return { name, args }
}

/**
 * [SP_SESS_02_04] «Запит-команда» `requestOf`: a command's line without the markup, its description after the
 * arguments (so a cut from the end takes it first); any other text as it is.
 */
export function requestOf(text: string, about: string | null): string {
  const cmd = commandOf(text)
  if (cmd === null) return text
  const line = cmd.args === '' ? `/${cmd.name}` : `/${cmd.name} ${cmd.args}`
  return about === null ? line : `${line} — command: ${about}`
}
