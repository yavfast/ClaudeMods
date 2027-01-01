// [SP_MAIL_02_07] TriagePolicy: the rights of a triage session as a list of what is allowed, answered in the mod's
// `tool.check` hook over the verdict of the chain beneath it. The session and its subagents read the project, write
// only into the todo paths the project declared, run no command that changes anything, and use no other tool that is
// not a read. The verdict is kept nowhere.

import { todoPathAllowed } from './declaration'
import { type HostIO, type Mail, ownDir } from './memory'
import { readRequest } from './store'
import { DENY_FAILED, DENY_SHELL, DENY_TOOL, DENY_WRITE, PATH_MAX, TOOL } from './texts'
import type { Path } from './types'

/** A verdict of `tool.check` as the host passes it along the chain. */
export type Verdict = { decision: 'allow' | 'ask' | 'deny'; reason?: string; [field: string]: unknown }

/** What the policy reads of a call. */
export type Call = { tool: string; input: unknown; isReadOnly?: boolean }

/** What the policy knows of the session at the call. */
export type Facts = {
  /** The project of the triage session. */
  root: Path
  /** The acting patterns of the project's declaration (SP_MAIL_01_07). */
  patterns: readonly string[]
  /** The project that sent the request the session holds. */
  sender: Path | null
  /** The person's skills folders, canonical. */
  skills: readonly Path[]
}

const WRITERS: ReadonlySet<string> = new Set(['Edit', 'Write', 'NotebookEdit', 'MultiEdit'])
const SHELLS: ReadonlySet<string> = new Set(['Bash', 'PowerShell'])
/** P5: the tools whose verdict the chain beneath decides. `Agent` and `Task` are one tool under two names. */
const PASSED: ReadonlySet<string> = new Set(['Skill', 'ToolSearch', 'Agent', 'Task', 'mcp__usage-limits__limits'])

const deny = (reason: string): Verdict => ({ decision: 'deny', reason })

/** The core's own permission: `allow` and no other field. A plugin's permission carries a reason (probes a2, a3). */
export const isCore = (inner: Verdict): boolean => inner.decision === 'allow' && Object.keys(inner).length === 1

/** The path a write or a read names in its input; null when it names none, or names two. */
function pathOf(input: unknown): string | null {
  if (typeof input !== 'object' || input === null) return null
  const fields = input as Record<string, unknown>
  if (fields.file_path !== undefined && fields.notebook_path !== undefined) return null
  const path = fields.file_path ?? fields.notebook_path
  return typeof path === 'string' && path !== '' && path.length <= PATH_MAX && !path.includes('\0') ? path : null
}

/**
 * The canonical form of a file's path: links are resolved for the deepest folder of the path that exists. Null for a
 * path that is not absolute or holds a step upwards: the tool that takes the path resolves a relative one from the
 * shell's folder, may expand `~`, and steps upwards by the text, so the mod compares no such path. Null also when no
 * folder of the path exists.
 */
export async function canonical(host: Pick<HostIO, 'folder'>, path: string): Promise<Path | null> {
  if (!path.startsWith('/')) return null
  const parts = path.split('/').filter(p => p !== '')
  if (parts.includes('..')) return null
  for (let keep = parts.length - 1; keep >= 0; keep--) {
    const folder = await host.folder(`/${parts.slice(0, keep).join('/')}`)
    if (folder === null) continue
    const rest = parts.slice(keep).filter(p => p !== '.')
    if (rest.length === 0) return null
    return `${folder === '/' ? '' : folder}/${rest.join('/')}`
  }
  return null
}

const within = (folder: Path, file: Path): boolean => file.startsWith(`${folder}/`)

/**
 * The verdict of a triage session's call: the first row of P1–P6 that fits. `inner` is the verdict of the chain
 * beneath the mod (the plugins below and the core), over the input those plugins already changed.
 */
export async function triageVerdict(host: Pick<HostIO, 'folder'>, facts: Facts, call: Call, inner: Verdict): Promise<Verdict> {
  // P1
  if (call.tool === TOOL) return inner.decision === 'deny' ? inner : { decision: 'allow' }
  // P2
  if (WRITERS.has(call.tool)) {
    if (inner.decision === 'deny') return inner
    const path = pathOf(call.input)
    const file = path === null ? null : await canonical(host, path)
    return file !== null && todoPathAllowed(facts.patterns, facts.root, file) ? { decision: 'allow' } : deny(DENY_WRITE)
  }
  // P3: a permission a plugin gave is not taken, since the host may have marked the text before it was changed
  if (SHELLS.has(call.tool)) return call.isReadOnly === true && isCore(inner) ? inner : deny(DENY_SHELL)
  // P4
  if (call.tool === 'Read') {
    if (inner.decision !== 'ask') return inner
    const path = pathOf(call.input)
    const file = path === null ? null : await canonical(host, path)
    if (file === null) return inner
    const open = (facts.sender !== null && within(facts.sender, file)) || facts.skills.some(folder => within(folder, file))
    return open ? { decision: 'allow' } : inner
  }
  // P5
  if (PASSED.has(call.tool)) return inner
  // P6
  return call.isReadOnly === true ? inner : deny(DENY_TOOL)
}

/** What the `.catch` of the hook answers in a triage session: a failure of the policy allows nothing. */
export const POLICY_FAILED: Verdict = deny(DENY_FAILED)

/** The facts of the session now: the declared paths and the sender of the request in hand. */
export async function triageFacts(mail: Mail, skills: readonly Path[]): Promise<Facts> {
  const { patterns } = await mail.declaration(mail.own)
  let sender: Path | null = null
  if (mail.mem.held !== null) {
    const read = await readRequest(mail.store, ownDir(mail), mail.mem.held)
    if (read.kind === 'ok') sender = read.value.from.project
  }
  return { root: mail.own, patterns, sender, skills }
}
