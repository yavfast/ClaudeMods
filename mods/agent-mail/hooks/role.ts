// [SP_MAIL_02_01] [SP_MAIL_02_02] The small decisions of the binding that need no mailbox: the role of a session, the
// verdict for the mod's own tool, the mod's own live send among the calls its hooks see, and what counts as a person's
// prompt and as an answered turn.

import type { Inbound, Memory } from './memory'
import type { Verdict } from './policy'
import { TOOL } from './texts'
import type { Role } from './types'

/** The environment variable a triage launch carries (SP_MAIL_02_04); any non-empty value makes the session a triage. */
export const roleOf = (launch: string | null | undefined): Role => (typeof launch === 'string' && launch !== '' ? 'triage' : 'main')

export const ALLOW_OWN = 'agent-mail: the mail tool of this session'

/**
 * [SP_MAIL_02_02] A main session: the mod's own tool goes without the person when the mode alone asks — a verdict with
 * no rule, setting, hook, plugin or ceiling behind it. Any other verdict, and any other tool, stays as it came.
 */
export function mainVerdict(tool: string, inner: Verdict): Verdict {
  if (tool !== TOOL || inner.decision !== 'ask') return inner
  const bare = inner.rule === undefined && inner.setting === undefined && inner.hook === undefined && inner.plugin === undefined && inner.ceiling === undefined
  return bare ? { decision: 'allow', reason: ALLOW_OWN } : inner
}

const MARK = '\u203B'

/**
 * [SP_MAIL_02_02] The mod's own `$.session.send` as its hooks see it: a SendMessage whose input carries the text being
 * sent, as written or as named-values left it (a doubled mark is one). Such a call passes the hooks unchanged.
 */
export function isOwnSend(mem: Pick<Memory, 'sending'>, tool: string, input: unknown): boolean {
  const text = mem.sending
  if (text === null || tool !== 'SendMessage' || typeof input !== 'object' || input === null) return false
  const single = text.split(MARK + MARK).join(MARK)
  return Object.values(input as Record<string, unknown>).some(v => v === text || v === single)
}

/** The origins of a prompt a person wrote (SP_MAIL_02_01; a script's `sdk` prompt reads the same, SP_MAIL_DEC_09). */
const PERSON: ReadonlySet<string> = new Set(['composer', 'bridge', 'sdk'])
export const isPerson = (origin: string): boolean => PERSON.has(origin)

/** [SP_MAIL_02_09] The model answered the turn: the host's reason `answer`, not aborted, a text that is not empty (probe H10). */
export const answered = (e: { reason: string; isAborted?: boolean; answer?: string }): boolean =>
  e.reason === 'answer' && e.isAborted !== true && typeof e.answer === 'string' && e.answer.trim() !== ''

/** [SP_MAIL_02_08] The host setting `crossSessionInbound` as read: not set is `accept`; null for a value the mod does not know. */
export function inboundOf(value: unknown): Inbound | null {
  if (value === 'hold' || value === 'refuse' || value === 'accept') return value
  return value === undefined || value === null || value === '' ? 'accept' : null
}

/** [SP_MAIL_DEC_17] The session has named-values, by the engine's list of plugins; a list that is none counts as present. */
export const hasNamedValues = (plugins: unknown): boolean => !Array.isArray(plugins) || JSON.stringify(plugins).includes('named-values')

/** [SP_MAIL_02_04] The host's executable from `readlink /proc/$PPID/exe`: null when the link is not a path or the file was replaced. */
export function exeOf(exitCode: number, stdout: string): string | null {
  const out = stdout.trim()
  return exitCode === 0 && out.startsWith('/') && !out.endsWith(' (deleted)') ? out : null
}
