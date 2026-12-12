// [SP_NVAL_02_09] TakeLock / ReleaseLock: a lock folder `<file>.lock` made by an atomic mkdir; a lock
// older than LOCK_STALE_MS is taken over by an atomic rename, so two takers never both win (the form of
// SP_ENV_02_02). The algorithm of mods/context-editor/hooks/lock.ts, copied: a plugin does not import
// another plugin's modules. `withLock` waits up to a bound and never nests (the rule of §02_09: a step
// takes its lock for its own body and releases it before it returns).

import { LOCK_POLL_MS, LOCK_STALE_MS, LOCK_SUFFIX } from './texts'

// What the lock needs from the host. Every call resolves: a failure is `undefined` or `false`, never a throw.
export interface LockIO {
  // an atomic mkdir: false when the folder exists already
  lock: (path: string) => Promise<boolean>
  // the mtime of a path; undefined when it is missing
  mtime: (path: string) => Promise<number | undefined>
  // an atomic rename: false when `from` is gone or `to` exists
  rename: (from: string, to: string) => Promise<boolean>
  // rm -rf: a missing path is no failure
  remove: (path: string) => Promise<boolean>
  now: () => number
  sleep: (ms: number) => Promise<void>
  debug: (line: string) => void
}

// A fresh mkdir, or a lock older than `staleMs` taken over by a rename, so two takers never both win.
export async function takeLock(io: LockIO, lock: string, now: number, staleMs: number): Promise<boolean> {
  if (await io.lock(lock)) return true
  const held = await io.mtime(lock)
  if (held === undefined || now - held < staleMs) return false
  const stale = `${lock}.stale-${now}-${Math.random().toString(36).slice(2, 10)}`
  if (!(await io.rename(lock, stale))) return false
  // another taker may have made a fresh lock meanwhile: then it is theirs
  const moved = await io.mtime(stale)
  if (moved === undefined || now - moved < staleMs) {
    await io.rename(stale, lock)
    return false
  }
  await io.remove(stale)
  return io.lock(lock)
}

// A failed removal leaves the lock to go stale after its time.
export async function releaseLock(io: LockIO, lock: string): Promise<void> {
  if (!(await io.remove(lock))) io.debug(`named-values: lock: not released: ${lock.slice(lock.lastIndexOf('/') + 1)}`)
}

export type Locked<T> = { kind: 'ok'; value: T } | { kind: 'locked' }

export const lockPath = (file: string): string => `${file}${LOCK_SUFFIX}`

// WITH lock(file): TakeLock within `waitMs` (0: one try), the body, ReleaseLock — after a failed body too.
export async function withLock<T>(io: LockIO, file: string, waitMs: number, body: () => Promise<T>): Promise<Locked<T>> {
  const lock = lockPath(file)
  const start = io.now()
  for (;;) {
    const now = io.now()
    if (await takeLock(io, lock, now, LOCK_STALE_MS)) break
    const left = waitMs - (io.now() - start)
    if (left <= 0) return { kind: 'locked' }
    await io.sleep(Math.min(LOCK_POLL_MS, left))
  }
  try {
    return { kind: 'ok', value: await body() }
  } finally {
    await releaseLock(io, lock)
  }
}
