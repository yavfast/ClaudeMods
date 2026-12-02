// [SP_VIS_01_04] The session folder of the mod: `$HOME/.claude/visual/<session_id>/`, mode 700. JSON files
// are written atomically (a sibling file, then a rename); a file that does not read as JSON or fails its
// field check counts as missing and is renamed to `<name>.bad`. A file that is there but cannot be read
// (not `ENOENT`) is never written over: a write that needs it fails, a view takes it as missing. The host's
// `$.fs` has no mkdir, rename or remove and writes at most FS_WRITE_MAX bytes, so those run as commands
// (`HostIO.run`), as in the context-editor mod.

import { FS_WRITE_MAX } from './constants'
import { cutText } from './errors'
import { type GalleryIndex, type VisRecord, asGallery, asRecord, emptyGallery, withShown } from './model'

/** What a command gave back. */
/** A finished command; `truncated` — the host kept only the head of its standard output. */
export type ProcResult = { exitCode: number; stdout: string; stderr: string; truncated?: boolean }

/** How a command runs: its folder, its standard input, its time limit (it rejects past it). */
export type RunOptions = { cwd?: string; stdin?: string; timeoutMs?: number }

/** The host as the store, the tools and the converters use it. */
export type HostIO = {
  /**
   * A file's text, or its first `head` bytes; null when it is missing; rejects when it is there but cannot be
   * read (bound through `readOrMissing`).
   */
  read(path: string, head?: number): Promise<string | null>
  /** Writes a whole file, making its folders. */
  write(path: string, text: string): Promise<void>
  /**
   * [SP_VIS_02_21] A file's modification time (ms) and size in bytes, following a symbolic link; null when it is
   * missing; rejects when it is there but cannot be asked (bound through `orMissing`).
   */
  stat(path: string): Promise<{ mtime: number; size: number } | null>
  /** Names in a folder; [] when it is missing. */
  list(dir: string): Promise<string[]>
  /** Runs a command by its argument vector; rejects when it cannot start or outlives `timeoutMs`. */
  run(argv: readonly string[], options?: RunOptions): Promise<ProcResult>
  /** The host clock, ms. */
  now(): number
  /** A line of the debug log: what failed and why, never a file's content (rule ERR-01). */
  debug(text: string): void
}

/** [SP_VIS_01_04] True for the host's error of a path that is not there (`ENOENT`), the only read error that means missing. */
export function isMissing(e: unknown): boolean {
  if (typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'ENOENT') return true
  return /\bENOENT\b/.test(e instanceof Error ? e.message : String(e))
}

/**
 * [SP_VIS_01_04] A read where only a missing file is null: a rejection the host words as `ENOENT` is missing;
 * any other one is missing only when the path is not there (`exists`), so the storage never depends on the
 * wording of the host's error (review of phase 10, F3). A file that is there but cannot be read rejects.
 */
export function readOrMissing(read: () => Promise<string | null>, exists: () => Promise<boolean>): Promise<string | null> {
  return orMissing(read, exists)
}

/** [SP_VIS_01_04] [SP_VIS_02_21] The rule of `readOrMissing` for any file operation (a read, a stat): only a missing path is null. */
export async function orMissing<T>(op: () => Promise<T>, exists: () => Promise<boolean>): Promise<T | null> {
  try {
    return await op()
  } catch (e) {
    if (isMissing(e)) return null
    if (!(await exists().catch(() => true))) return null
    throw e
  }
}

/** The message of a thrown value, for a debug line or a reason. */
export function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

/** The session folder, or why there is none. */
export type Folder = { dir: string } | { reason: string }

/** A name the mod may use as a path segment: a session id, a call id. */
const PLAIN_NAME = /^[A-Za-z0-9_-]{1,128}$/

/** True for a name that is one plain path segment. */
export function isPlainName(name: string): boolean {
  return PLAIN_NAME.test(name)
}

/** The first line of a text, cut to `max` characters. */
export function firstLine(text: string, max: number = 200): string {
  return cutText(text.trim().split(/\r?\n/, 1)[0] ?? '', max)
}

/** [SP_VIS_01_04] The path of the session folder from HOME and the session id. */
export function sessionDir(home: string | undefined, sessionId: string): Folder {
  if (!home) return { reason: 'HOME is not set' }
  if (!home.startsWith('/')) return { reason: 'HOME is not an absolute path' }
  if (!isPlainName(sessionId)) return { reason: 'the session id is not a plain name' }
  return { dir: `${home.replace(/\/+$/, '')}/.claude/visual/${sessionId}` }
}

/**
 * [SP_VIS_01_04] The session folder, made with mode 700 and its subfolders `vis`, `conv`, `tmp`, `page` once per
 * folder in `prepared` (the module's memory).
 */
export async function openFolder(io: HostIO, home: string | undefined, sessionId: string, prepared: Set<string>): Promise<Folder> {
  const folder = sessionDir(home, sessionId)
  if (!('dir' in folder) || prepared.has(folder.dir)) return folder
  const made = await io.run(['sh', '-c', 'umask 077 && mkdir -p "$1/vis" "$1/conv" "$1/tmp" "$1/page"', 'sh', folder.dir])
    .catch((e: unknown) => ({ exitCode: -1, stdout: '', stderr: e instanceof Error ? e.message : String(e) }))
  if (made.exitCode !== 0) return { reason: `the session folder cannot be made: ${firstLine(made.stderr) || `exit ${made.exitCode}`}` }
  prepared.add(folder.dir)
  return folder
}

/** One chain per key: work on the same file runs one after another, so a read-modify-write loses nothing. */
export class Chains {
  private readonly tails = new Map<string, Promise<unknown>>()

  run<T>(key: string, work: () => Promise<T>): Promise<T> {
    const before = this.tails.get(key) ?? Promise.resolve()
    const result = before.then(work, work)
    const tail = result.then(() => undefined, () => undefined)
    this.tails.set(key, tail)
    void tail.then(() => {
      if (this.tails.get(key) === tail) this.tails.delete(key)
    })
    return result
  }
}

/** Throws the command's first line of stderr when it failed. */
async function mustRun(io: HostIO, argv: readonly string[]): Promise<void> {
  const r = await io.run(argv)
  if (r.exitCode !== 0) throw new Error(firstLine(r.stderr) || `${argv[0]} exited with ${r.exitCode}`)
}

/**
 * [SP_VIS_01_04] A JSON file through its field check; null when missing. A file that does not parse or
 * fails the check is renamed to `<name>.bad` (an older `.bad` is replaced) and counts as missing; a file
 * that cannot be read rejects (the caller decides: a write fails, a view takes it as missing).
 */
export async function readJson<T>(io: HostIO, path: string, check: (value: unknown) => T | null): Promise<T | null> {
  const text = await io.read(path)
  if (text === null) return null
  let value: T | null = null
  try {
    value = check(JSON.parse(text))
  } catch {
    value = null
  }
  if (value !== null) return value
  // The broken content is kept for the person; when the rename fails, the next write replaces it.
  const moved = await io.run(['mv', '-f', path, `${path}.bad`]).catch((e: unknown) => ({ exitCode: -1, stdout: '', stderr: String(e) }))
  if (moved.exitCode !== 0) io.debug(`visual: ${path} not renamed to .bad: ${firstLine(moved.stderr) || `exit ${moved.exitCode}`}`)
  return null
}

/**
 * [SP_VIS_01_04] Writes a whole text file: through `$.fs.write` up to FS_WRITE_MAX bytes, a larger one by a
 * command reading its standard input (`private`: mode 600 under umask 077, for the session folder). Both
 * make the file's folders.
 */
export async function writeText(io: HostIO, path: string, text: string, options: { private?: boolean } = {}): Promise<void> {
  if (new TextEncoder().encode(text).length <= FS_WRITE_MAX) return io.write(path, text)
  const script = `${options.private ? 'umask 077 && ' : ''}mkdir -p "$(dirname "$1")" && cat > "$1"`
  const r = await io.run(['sh', '-c', script, 'sh', path], { stdin: text })
  if (r.exitCode !== 0) throw new Error(firstLine(r.stderr) || `the file was not written: exit ${r.exitCode}`)
}

/** [SP_VIS_01_04] Writes a JSON file atomically: the sibling `<name>.tmp`, then a rename over the file. */
export async function writeJson(io: HostIO, path: string, value: unknown): Promise<void> {
  const tmp = `${path}.tmp`
  await writeText(io, tmp, JSON.stringify(value), { private: true })
  await mustRun(io, ['mv', '-f', tmp, path])
}

/** Path of a record's file. */
export function recordPath(dir: string, id: string): string {
  return `${dir}/vis/${id}.json`
}

/** Path of the gallery. */
export function galleryPath(dir: string): string {
  return `${dir}/gallery.json`
}

/** A record by its full id for a view; null when missing, broken, unreadable (one debug line) or not that id's. */
export async function readRecord(io: HostIO, dir: string, id: string): Promise<VisRecord | null> {
  if (!isPlainName(id)) return null
  try {
    const rec = await readJson(io, recordPath(dir, id), asRecord)
    return rec && rec.id === id ? rec : null
  } catch (e) {
    io.debug(`visual: record ${id} unreadable: ${firstLine(messageOf(e))}`)
    return null
  }
}

/** Saves a record; its id must be a plain name. */
export async function saveRecord(io: HostIO, dir: string, rec: VisRecord, chains: Chains): Promise<void> {
  if (!isPlainName(rec.id)) throw new Error('the call id is not a plain name')
  const path = recordPath(dir, rec.id)
  await chains.run(path, () => writeJson(io, path, rec))
}

/** The ids of every record file in the folder, in name order. */
export async function recordIds(io: HostIO, dir: string): Promise<string[]> {
  const names = await io.list(`${dir}/vis`)
  return names.filter(n => n.endsWith('.json')).map(n => n.slice(0, -'.json'.length)).filter(isPlainName).sort()
}

/** The gallery for a view; the empty one when missing, broken or unreadable (one debug line). */
export async function readGallery(io: HostIO, dir: string): Promise<GalleryIndex> {
  try {
    return (await readJson(io, galleryPath(dir), asGallery)) ?? emptyGallery()
  } catch (e) {
    io.debug(`visual: gallery unreadable: ${firstLine(messageOf(e))}`)
    return emptyGallery()
  }
}

/**
 * [SP_VIS_01_03] One change of the gallery on its chain: read, change, write when it changed. True when it
 * was written; the change returns the same object for none. An unreadable gallery rejects and stays as it is.
 */
export async function changeGallery(io: HostIO, chains: Chains, dir: string, change: (gallery: GalleryIndex) => GalleryIndex): Promise<boolean> {
  const path = galleryPath(dir)
  return chains.run(path, async () => {
    const before = (await readJson(io, path, asGallery)) ?? emptyGallery()
    const after = change(before)
    if (after === before) return false
    await writeJson(io, path, after)
    return true
  })
}

/** A call's place in the gallery's order: `add` runs its addition when the place comes up; `release` gives it up. */
export type GalleryPlace = { add(work: () => Promise<void>): Promise<void>; release(): void }

/** The chain the places of the gallery's order queue on (not a file path). */
const ORDER_CHAIN = 'gallery-order'

/**
 * [SP_VIS_02_01] Takes a place in the gallery's order, synchronously (call it before the call's first wait):
 * additions run in the order of the places, so parallel calls of one message stand in the gallery in the
 * order of the calls (§05_04). A place is held until its call adds or releases; `release` after `add` does
 * nothing, so a call releases in `finally`.
 */
export function galleryPlace(chains: Chains): GalleryPlace {
  let open = (): void => {}
  const turn = new Promise<void>(resolve => {
    open = resolve
  })
  let settle = (): void => {}
  const settled = new Promise<void>(resolve => {
    settle = resolve
  })
  void chains.run(ORDER_CHAIN, async () => {
    open()
    await settled
  })
  let used = false
  return {
    async add(work) {
      if (used) return
      used = true
      await turn
      try {
        await work()
      } finally {
        settle()
      }
    },
    release() {
      if (used) return
      used = true
      settle()
    },
  }
}

/** [SP_VIS_01_03] Adds a shown record to the gallery; `select` (`target: pane`, §02_01) also selects it. */
export async function addShown(io: HostIO, dir: string, id: string, chains: Chains, select: boolean = false): Promise<void> {
  await changeGallery(io, chains, dir, before => {
    const after = withShown(before, id)
    return select ? { ...after, selected: id } : after
  })
}
