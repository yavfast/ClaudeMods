// [SP_MAIL_01_05] [SP_MAIL_03_03] The host's registry of sessions (`~/.claude/sessions/<pid>.json`, plugin-hooks 108):
// which sessions are alive, and in which project each runs. A registry the mod cannot read says "alive" for every
// session, so the mod returns no run, letter or news on a guess.

import type { Path } from './types'

/** One live session of this machine, as its registry row names it. */
export type SessionRow = {
  pid: number
  session: string
  /** The session's project: the folder it was started in. */
  project: Path
  name: string | null
  /** `idle`, `busy`, `waiting`; null when the row names none. */
  status: string | null
  socket: string | null
  /** `cli` a terminal, `sdk-cli` a windowless run, `claude-vscode` the IDE (probe H9). */
  entrypoint: string | null
}

/** The registry as the host gives it; bound in register.ts. */
export type RegistryIO = {
  /** The parsed JSON of each registry file (null for a file that is no JSON); null when the folder cannot be read. */
  rows(): Promise<unknown[] | null>
  /** Which of these processes exist. */
  alive(pids: number[]): Promise<Set<number>>
  debug(line: string): void
}

const textOrNull = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)

/** A registry row in the mod's form; null for a row no reader takes: it is skipped. */
export function parseRow(v: unknown): SessionRow | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null
  const row = v as Record<string, unknown>
  const { pid, sessionId, cwd } = row
  if (typeof pid !== 'number' || !Number.isInteger(pid) || pid <= 0 || typeof sessionId !== 'string' || sessionId === '') return null
  if (typeof cwd !== 'string' || !cwd.startsWith('/')) return null
  return {
    pid, session: sessionId, project: cwd.length > 1 && cwd.endsWith('/') ? cwd.slice(0, -1) : cwd, name: textOrNull(row.name), status: textOrNull(row.status),
    socket: textOrNull(row.messagingSocketPath), entrypoint: textOrNull(row.entrypoint),
  }
}

/** The live sessions of the machine, or `unreadable`: the registry gave nothing to decide by. */
export type Live = { unreadable: true } | { unreadable: false; sessions: SessionRow[] }

/** Reads the registry once: the rows whose process exists. */
export async function liveSessions(io: RegistryIO): Promise<Live> {
  const failed = (e: unknown): null => {
    io.debug(`agent-mail: registry: unreadable: ${e instanceof Error ? e.message : String(e)}`)
    return null
  }
  const raw = await io.rows().catch(failed)
  if (raw === null) return { unreadable: true }
  const rows = raw.flatMap(v => parseRow(v) ?? [])
  // files and not one row a reader takes: the form changed with a host update
  if (raw.length > 0 && rows.length === 0) return { unreadable: true }
  const alive = await io.alive(rows.map(r => r.pid)).catch(failed)
  if (alive === null) return { unreadable: true }
  return { unreadable: false, sessions: rows.filter(r => alive.has(r.pid)) }
}

/** [SP_MAIL_01_05] SessionAlive: the registry has a row of this session whose process exists; an unreadable registry says yes. */
export const sessionAlive = (live: Live, session: string): boolean => live.unreadable || live.sessions.some(r => r.session === session)

/** The live sessions of one project. */
export const sessionsOf = (live: Live, project: Path): SessionRow[] => (live.unreadable ? [] : live.sessions.filter(r => r.project === project))
