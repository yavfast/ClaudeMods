// [SP_VIS_01_12] [SP_SESS_01_10] [PL_SESS_P7] The write mechanics of a page snapshot, shared by the gallery's
// `page/state.json` (places/page.ts) and the session view's `page/session.json` (session/snapshot.ts): the
// `seq` read from the head of the file on disk, an unchanged body not written again, one write in flight and
// one more after it. What a snapshot holds, and when the server reads it, stay with each caller; session/ takes
// no value of places/, and the core none of either (PL_SESS, Technology Decisions).

import { type HostIO, writeJson } from './store'

/** [SP_VIS_01_12] Bytes of the snapshot's head that hold its `seq`, its first key (`{"seq":<n>,…`). */
export const SEQ_HEAD = 64

/** The writes of one snapshot file as this module instance made them. */
export class SnapshotQueue {
  /** The last `seq` written into `lastDir`; null: not read yet. */
  seq: number | null = null
  lastDir = ''
  /** The key of the last body written (its JSON, or what the caller compares), so an unchanged one is not written again. */
  lastBody = ''
  flight: Promise<void> | null = null
  due = false
}

/**
 * [SP_VIS_01_12] The `seq` of the snapshot on disk, read from its head only: a snapshot over FS_WRITE_MAX
 * is written by a command and `$.fs.read` takes at most 4 MiB (review of phase 10, F2). 0 when there is none
 * or its head is broken (one debug line); a head that cannot be read rejects.
 */
export async function readSeq(io: HostIO, path: string): Promise<number> {
  const head = await io.read(path, SEQ_HEAD)
  if (head === null) return 0
  const seq = /^\{"seq":(\d{1,15})[,}]/.exec(head)
  if (!seq) io.debug(`visual: snapshot head of ${path.slice(path.lastIndexOf('/') + 1)} has no seq; counting from 0`)
  return seq ? Number(seq[1]) : 0
}

/** [SP_VIS_01_12] The `seq` of the next write into `dir`: the one this queue wrote last, else the file's + 1. */
export async function nextSeq(q: SnapshotQueue, io: HostIO, dir: string, path: string): Promise<number> {
  return (q.lastDir === dir && q.seq !== null ? q.seq : await readSeq(io, path)) + 1
}

/** [SP_VIS_01_12] Records a write the caller made itself (the `stopped` snapshot of the gallery). */
export function noteWritten(q: SnapshotQueue, dir: string, seq: number, key: string): void {
  q.seq = seq
  q.lastDir = dir
  q.lastBody = key
}

/**
 * [SP_VIS_01_12] One snapshot write: `{ seq, ...body }` atomically (writeJson), skipped when `key` (the body's
 * JSON by default; a caller leaves out what changes on every build, as the session snapshot's `at`) is the
 * last one written into the same folder. `still` is asked once the `seq` is known, right before the write: a
 * run stopped meanwhile writes nothing. True when written.
 */
export async function writeSnapshotFile(
  q: SnapshotQueue,
  io: HostIO,
  dir: string,
  path: string,
  body: Record<string, unknown>,
  key: string = JSON.stringify(body),
  still: () => boolean = () => true,
): Promise<boolean> {
  if (q.lastDir === dir && key === q.lastBody) return false
  const seq = await nextSeq(q, io, dir, path)
  if (!still()) return false
  await writeJson(io, path, { seq, ...body })
  noteWritten(q, dir, seq, key)
  return true
}

/**
 * [SP_VIS_02_15] Queues a write: one in flight, one more after it (a call while one is in flight marks it due
 * and gets the flight's promise); resolves once the queue is empty. A write's failure goes to `failed`.
 */
export function queueWrite(q: SnapshotQueue, write: () => Promise<unknown>, failed: (e: unknown) => void): Promise<void> {
  if (q.flight) {
    q.due = true
    return q.flight
  }
  // The flight ends inside its own body: a call between the loop's last check and the end finds no flight and starts one.
  q.flight = (async () => {
    try {
      do {
        q.due = false
        await write().catch(failed)
      } while (q.due)
    } finally {
      q.flight = null
    }
  })()
  return q.flight
}
