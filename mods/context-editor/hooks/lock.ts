// A machine-wide lock over an atomic mkdir, with a stale lock taken over by an
// atomic rename. Shared by the sweep of old sessions [SP_CTX_02_50] and the
// environment refresh [SP_ENV_02_02].

// What the lock needs from the host. Every call resolves: a failure is
// `undefined` or `false`, never a throw.
export type LockIO = {
  // an atomic mkdir: false when the folder exists already
  lock: (path: string) => Promise<boolean>
  // the mtime of a path; undefined when it is missing
  mtime: (path: string) => Promise<number | undefined>
  // an atomic rename: false when `from` is gone or `to` exists
  rename: (from: string, to: string) => Promise<boolean>
  // rm -rf: a missing path is no failure
  remove: (path: string) => Promise<boolean>
}

// A fresh mkdir, or a lock older than `staleMs` taken over by a rename, so two
// takers never both win.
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
export async function releaseLock(io: LockIO, lock: string, debug?: (line: string) => void): Promise<void> {
  if (!(await io.remove(lock))) debug?.(`lock: not released: ${lock.slice(lock.lastIndexOf('/') + 1)}`)
}
