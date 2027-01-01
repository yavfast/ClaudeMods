// [SP_MAIL_01_09] The mailbox lock: a folder made atomically, with a file `owner` inside. Every read-modify-write of a
// mailbox's files runs under it. One process never holds two mailbox locks: all its work under a lock goes through one
// chain (`boxLocks`), so work on two mailboxes runs one after the other.

import { LOCK_POLL_MS, LOCK_STALE_MS, LOCK_WAIT_MS } from './texts'
import type { Time } from './types'

/** What the lock needs from the host; bound in register.ts. Every call resolves: a failure is `undefined` or `false`. */
export type LockIO = {
  /** An atomic mkdir of the last part, its parents made first (mode 700): false when the folder exists already. */
  lock(path: string): Promise<boolean>
  /** The mtime of a path; undefined when it is missing. */
  mtime(path: string): Promise<Time | undefined>
  /** An atomic rename: false when `from` is gone or `to` exists. */
  rename(from: string, to: string): Promise<boolean>
  /** rm -rf: a missing path is no failure. */
  remove(path: string): Promise<boolean>
  /** Writes the owner note into a taken lock; a failure only loses the note. */
  note(path: string, text: string): Promise<void>
  sleep(ms: number): Promise<void>
  now(): Time
  debug(line: string): void
}

export const LOCK_DIR = 'box.lock'

/** A fresh mkdir, or a lock older than LOCK_STALE_MS taken over by a rename, so two takers never both win. */
export async function takeLock(io: LockIO, lock: string): Promise<boolean> {
  if (await io.lock(lock)) return true
  const now = io.now()
  const held = await io.mtime(lock)
  if (held === undefined || now - held < LOCK_STALE_MS) return false
  const stale = `${lock}.stale-${now}-${Math.random().toString(36).slice(2, 10)}`
  if (!(await io.rename(lock, stale))) return false
  // another taker may have made a fresh lock meanwhile: then it is theirs
  const moved = await io.mtime(stale)
  if (moved === undefined || now - moved < LOCK_STALE_MS) {
    await io.rename(stale, lock)
    return false
  }
  await io.remove(stale)
  return io.lock(lock)
}

export type Locked<T> = { ok: true; value: T } | { ok: false; reason: 'busy' }

export type BoxLocks = {
  /**
   * Runs `work` under the lock of the mailbox folder `boxDir`; `busy` when nobody released it within LOCK_WAIT_MS
   * (the tool answers BOX_BUSY, a hook puts the work off). `work` waits for file operations only, starts no process
   * and never calls `within` itself: the chain would wait for its own holder.
   */
  within<T>(boxDir: string, owner: string, work: () => Promise<T>): Promise<Locked<T>>
}

/** The locks of one process: one chain, so at most one mailbox lock is held at a time. */
export function boxLocks(io: LockIO): BoxLocks {
  let chain: Promise<unknown> = Promise.resolve()

  async function locked<T>(boxDir: string, owner: string, until: Time, work: () => Promise<T>): Promise<Locked<T>> {
    const lock = `${boxDir}/${LOCK_DIR}`
    while (!(await takeLock(io, lock))) {
      if (io.now() >= until) return { ok: false, reason: 'busy' }
      await io.sleep(LOCK_POLL_MS)
    }
    try {
      await io.note(`${lock}/owner`, `${owner} ${io.now()}\n`)
      return { ok: true, value: await work() }
    } finally {
      // a failed removal leaves the lock to go stale after its time
      if (!(await io.remove(lock))) io.debug('agent-mail: lock: not released')
    }
  }

  return {
    within: (boxDir, owner, work) => {
      // the wait is counted from the call, not from its turn on the chain (CONC-03): past it one attempt is left
      const until = io.now() + LOCK_WAIT_MS
      const run = chain.then(() => locked(boxDir, owner, until, work))
      chain = run.catch(() => undefined)
      return run
    },
  }
}
