// [SP_NVAL_02_10] [SP_NVAL_DEC_08] SweepSessions: at `session.start`, at most once a day (`.sweep`), the
// folders `sessions/<id>/` where no file changed for SESSION_KEEP_DAYS days go, except the current
// session's. A failure is a debug line with its label and error (ERR-01); the session goes on. No lock:
// removing a folder twice is no harm, and the steps that take a lock are a closed list (§02_09).

import { DAY_MS, SESSION_KEEP_DAYS, SESSIONS_FOLDER, SWEEP_FILE, TMP_SUFFIX, VALUES_FOLDER } from './texts'
import { errorText, isoTime, type SpaceIO } from './space'

// The newest change of a session folder: its files and the files of values/; the folder's own time when
// it holds none. Undefined when the folder cannot be read: such a folder stays.
async function newest(io: SpaceIO, dir: string): Promise<number | undefined> {
  let latest = 0
  for (const e of await io.list(dir)) {
    if (e.kind === 'file') latest = Math.max(latest, e.mtimeMs)
    else if (e.kind === 'dir' && e.name === VALUES_FOLDER) {
      for (const v of await io.list(`${dir}/${VALUES_FOLDER}`)) if (v.kind === 'file') latest = Math.max(latest, v.mtimeMs)
    }
  }
  if (latest > 0) return latest
  return (await io.stat(dir))?.mtimeMs
}

// Returns the ids of the folders it removed.
export async function sweepSessions(io: SpaceIO, root: string, current: string): Promise<string[]> {
  const removed: string[] = []
  try {
    const now = io.now()
    const mark = `${root}/${SWEEP_FILE}`
    const last = await io.stat(mark)
    if (last && now - last.mtimeMs < DAY_MS) return removed
    await io.mkdir(root)
    await io.write(mark + TMP_SUFFIX, `${isoTime(now)}\n`)
    await io.rename(mark + TMP_SUFFIX, mark)
    const keep = SESSION_KEEP_DAYS * DAY_MS
    for (const e of await io.list(`${root}/${SESSIONS_FOLDER}`)) {
      if (e.kind !== 'dir' || e.name === current) continue
      const dir = `${root}/${SESSIONS_FOLDER}/${e.name}`
      try {
        const at = await newest(io, dir)
        if (at === undefined || now - at < keep) continue
        await io.remove(dir)
        removed.push(e.name)
      } catch (err) {
        io.debug(`named-values: sweep: ${e.name}: ${errorText(err)}`)
      }
    }
  } catch (err) {
    io.debug(`named-values: sweep: ${errorText(err)}`)
  }
  return removed
}
