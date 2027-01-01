// [SP_MAIL_01_01] A project is a folder: the key of its mailbox, its short name, and ResolveProject, which turns the
// address an agent wrote (a path or a short name) into a project.

import { KEY_NAME_MAX } from './texts'
import type { Key, Path } from './types'

/** The last part of a path, as it is: the project's short name. */
export const shortName = (path: Path): string => path.slice(path.lastIndexOf('/') + 1) || '/'

const KEY_CHAR = /[^A-Za-z0-9._-]/g

/** FNV-1a, 32 bits, over the UTF-8 bytes of a text: 8 hex digits. */
export function fnv1a(text: string): string {
  let h = 0x811c9dc5
  for (const byte of new TextEncoder().encode(text)) {
    h ^= byte
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}

/**
 * [SP_MAIL_01_01] The key of a project's mailbox: the short name with every character outside `[A-Za-z0-9._-]` turned
 * into `-`, cut to KEY_NAME_MAX, then `-` and the digest of the whole path. Two folders of one name get two keys.
 */
export const keyOf = (path: Path): Key => `${shortName(path).replace(KEY_CHAR, '-').slice(0, KEY_NAME_MAX)}-${fnv1a(path)}`

/** What ResolveProject needs; bound in register.ts over the host, the registry and the store. */
export type ResolveIO = {
  /** The canonical path of an existing folder (links resolved, no trailing slash); null for anything else. */
  folder(path: string): Promise<Path | null>
  /** The projects a short name may mean: of live sessions, of the mailboxes on disk, of the own journal of sent letters. */
  known(): Promise<Path[]>
}

export type Resolved = { ok: true; project: Path } | { ok: false; code: 'NO_PROJECT' } | { ok: false; code: 'AMBIGUOUS'; candidates: Path[] }

/**
 * [SP_MAIL_02_03] ResolveProject: a text with a slash is a path (a relative one from the own project) and must be an
 * existing folder; a text without one is a short name among the known projects: one candidate is it, several paths
 * are AMBIGUOUS, none is NO_PROJECT. A folder no session ran in yet is an ordinary address.
 */
export async function resolveProject(io: ResolveIO, to: string, own: Path): Promise<Resolved> {
  if (to === '') return { ok: false, code: 'NO_PROJECT' }
  if (to.includes('/')) {
    const project = await io.folder(to.startsWith('/') ? to : `${own}/${to}`)
    return project === null ? { ok: false, code: 'NO_PROJECT' } : { ok: true, project }
  }
  const candidates = [...new Set((await io.known()).filter(path => shortName(path) === to))].sort()
  if (candidates.length === 1) return { ok: true, project: candidates[0]! }
  return candidates.length === 0 ? { ok: false, code: 'NO_PROJECT' } : { ok: false, code: 'AMBIGUOUS', candidates }
}
