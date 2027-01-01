// [SP_MAIL_02_02] [SP_MAIL_03_01] The tool `mail`: the check of its input and the operation it runs. References to
// named values are expanded before the input gets here, so every limit counts the expanded text.

import { book, type BookInput } from './book'
import type { Mail } from './memory'
import { result, RESULT_OUTCOMES, type ResultInput, type ResultOutcome } from './result'
import { send, type SendInput } from './send'
import { errorText } from './store'
import { type Answer, chars, fail, isId, LETTER_MAX, PATH_MAX, REF_MAX, SUBJECT_MAX } from './texts'
import { take } from './triage'
import type { Id, Role } from './types'

export const OPS = ['send', 'take', 'result', 'book'] as const
export type Op = { op: 'send'; input: SendInput } | { op: 'take' } | { op: 'result'; input: ResultInput } | { op: 'book'; input: BookInput }

/** The fields each operation has; any other field is BAD_INPUT. `subject` in a reply is ignored. */
const FIELDS: { readonly [op in (typeof OPS)[number]]: readonly string[] } = {
  send: ['to', 'subject', 'text', 'replyTo', 'needsReply'],
  take: [],
  result: ['request', 'outcome', 'text', 'todoRef'],
  book: ['thread', 'letter'],
}

/**
 * The input of a call out of a `tool.run` event, which carries the input's fields beside the host's own (`tool`,
 * `tool_use_id`, `agentId`): the fields the tool has, and no other.
 */
export function inputOf(event: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = Object.create(null)
  if (typeof event !== 'object' || event === null) return out
  const e = event as Record<string, unknown>
  for (const field of ['op', ...new Set(Object.values(FIELDS).flat())]) if (e[field] !== undefined) out[field] = e[field]
  return out
}

/** The outcomes of `result` that need a text. */
const NEEDS_TEXT: readonly ResultOutcome[] = ['answered', 'person', 'declined', 'done']

type Parsed = { ok: true; op: Op } | { ok: false; answer: Answer }

const bad = (field: string, rule: string): Parsed => ({ ok: false, answer: fail('BAD_INPUT', `${field}: ${rule}`) })

/** One field of the input as a string: absent, a string, or of another type. */
function textOf(input: Record<string, unknown>, field: string): { kind: 'absent' } | { kind: 'text'; value: string } | { kind: 'wrong' } {
  const v = input[field]
  if (v === undefined || v === null) return { kind: 'absent' }
  return typeof v === 'string' ? { kind: 'text', value: v } : { kind: 'wrong' }
}

/** A string field within its limit; `line`: it is one line. Over the limit a letter's text and subject are TOO_LONG. */
function limited(input: Record<string, unknown>, field: string, max: number, opts: { required: boolean; line: boolean; tooLong: boolean }): Parsed | string | null {
  const v = textOf(input, field)
  if (v.kind === 'wrong') return bad(field, 'must be a string')
  if (v.kind === 'absent') return opts.required ? bad(field, 'is required for this operation') : null
  if (v.value === '') return bad(field, 'must not be empty')
  if (opts.line && (v.value.includes('\n') || v.value.includes('\r'))) return bad(field, 'must be one line')
  const n = chars(v.value)
  if (n > max) {
    return opts.tooLong
      ? { ok: false, answer: fail('TOO_LONG', `${field} has ${n} characters, the limit is ${max}; pass large content as a path to a file. Nothing was written`) }
      : bad(field, `at most ${max} characters, got ${n}`)
  }
  return v.value
}

/** A field that names a record: absent, or an Id of the right form — no file is looked up by any other text. */
function idOf(input: Record<string, unknown>, field: string): Parsed | Id | null {
  const v = textOf(input, field)
  if (v.kind === 'absent') return null
  return v.kind === 'text' && isId(v.value) ? v.value : bad(field, 'must be an id as the mail gives it')
}

const failed = (v: Parsed | string | null): v is Parsed => typeof v === 'object' && v !== null

/** [SP_MAIL_03_01] The input of one call, checked. */
export function parseInput(raw: unknown, role: Role): Parsed {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return bad('input', 'must be an object')
  const input = raw as Record<string, unknown>
  const op = OPS.find(o => o === input.op)
  if (op === undefined) return bad('op', `one of ${OPS.join(', ')}`)
  const fields = FIELDS[op]
  for (const name of Object.keys(input)) {
    if (name !== 'op' && input[name] !== undefined && input[name] !== null && !fields.includes(name)) return bad(name, `op "${op}" has no such field`)
  }
  if (op === 'take') return { ok: true, op: { op } }
  if (op === 'book') {
    const thread = idOf(input, 'thread')
    if (failed(thread)) return thread
    const letter = idOf(input, 'letter')
    if (failed(letter)) return letter
    return { ok: true, op: { op, input: { thread, letter } } }
  }
  if (op === 'send') {
    const replyTo = idOf(input, 'replyTo')
    if (failed(replyTo)) return replyTo
    const request = replyTo === null
    const to = limited(input, 'to', PATH_MAX, { required: request, line: true, tooLong: false })
    if (failed(to)) return to
    // a reply inherits the subject of its thread: what the call gives is ignored
    const subject = request ? limited(input, 'subject', SUBJECT_MAX, { required: true, line: true, tooLong: true }) : null
    if (failed(subject)) return subject
    const text = limited(input, 'text', LETTER_MAX, { required: true, line: false, tooLong: true })
    if (failed(text)) return text
    const needsReply = input.needsReply
    if (needsReply !== undefined && needsReply !== null && typeof needsReply !== 'boolean') return bad('needsReply', 'must be true or false')
    return { ok: true, op: { op, input: { to, subject, text: text ?? '', replyTo, needsReply: needsReply ?? null } } }
  }
  const outcome = RESULT_OUTCOMES.find(o => o === input.outcome)
  if (outcome === undefined) return bad('outcome', `one of ${RESULT_OUTCOMES.join(', ')}`)
  const request = idOf(input, 'request')
  if (failed(request)) return request
  if (request === null && role === 'main') return bad('request', 'is required: the id of the request, from op "book"')
  const text = limited(input, 'text', LETTER_MAX, { required: NEEDS_TEXT.includes(outcome), line: false, tooLong: true })
  if (failed(text)) return text
  const todoRef = limited(input, 'todoRef', REF_MAX, { required: false, line: true, tooLong: false })
  if (failed(todoRef)) return todoRef
  if (todoRef !== null && outcome !== 'todo') return bad('todoRef', 'goes only with outcome "todo"')
  return { ok: true, op: { op, input: { request, outcome, text, todoRef } } }
}

/**
 * One call of the tool. A subagent is refused: letters are written and read by the session's main agent (STRUCT-05).
 * A failed write of a mailbox file is STORE_FAILED: the model never gets a partly written operation as a success.
 */
export async function runTool(mail: Mail, raw: unknown, subagent: boolean): Promise<Answer> {
  if (subagent) return fail('MAIL_MAIN_ONLY', "letters are written and read by the session's main agent; hand the matter back to it")
  const parsed = parseInput(raw, mail.mem.role)
  if (!parsed.ok) return parsed.answer
  try {
    const op = parsed.op
    if (op.op === 'send') return await send(mail, op.input)
    if (op.op === 'take') return await take(mail)
    if (op.op === 'result') return await result(mail, op.input)
    return await book(mail, op.input)
  } catch (e) {
    mail.host.debug(`agent-mail: tool: ${errorText(e)}`)
    return fail('STORE_FAILED', 'a mailbox file could not be written or read; check the state with op "book" before repeating the call')
  }
}
