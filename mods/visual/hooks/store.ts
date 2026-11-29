// [SP_VIS_01_04] The session folder of the mod: `$HOME/.claude/visual/<session_id>/`, mode 700. JSON files
// are written atomically (a sibling file, then a rename); a file that does not read as JSON or fails its
// field check counts as missing and is renamed to `<name>.bad`. The host's `$.fs` has no mkdir, rename or
// remove, so those run as commands (`HostIO.run`), as in the context-editor mod.

import { cutText } from './errors'
import { type GalleryIndex, type VisRecord, asGallery, asRecord, emptyGallery, withShown } from './model'

/** What a command gave back. */
export type ProcResult = { exitCode: number; stdout: string; stderr: string }

/** How a command runs: its folder, its standard input, its time limit (it rejects past it). */
export type RunOptions = { cwd?: string; stdin?: string; timeoutMs?: number }

/** The host as the store, the tools and the converters use it. */
export type HostIO = {
  /** A file's text; null when it is missing or cannot be read. */
  read(path: string): Promise<string | null>
  /** Writes a whole file, making its folders. */
  write(path: string, text: string): Promise<void>
  /** Names in a folder; [] when it is missing. */
  list(dir: string): Promise<string[]>
  /** Runs a command by its argument vector; rejects when it cannot start or outlives `timeoutMs`. */
  run(argv: readonly string[], options?: RunOptions): Promise<ProcResult>
  /** The host clock, ms. */
  now(): number
  /** A line of the debug log: what failed and why, never a file's content (rule ERR-01). */
  debug(text: string): void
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
 * fails the check is renamed to `<name>.bad` (an older `.bad` is replaced) and counts as missing.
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

/** [SP_VIS_01_04] Writes a JSON file atomically: the sibling `<name>.tmp`, then a rename over the file. */
export async function writeJson(io: HostIO, path: string, value: unknown): Promise<void> {
  const tmp = `${path}.tmp`
  await io.write(tmp, JSON.stringify(value))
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

/** A record by its full id; null when missing, broken or not that id's. */
export async function readRecord(io: HostIO, dir: string, id: string): Promise<VisRecord | null> {
  if (!isPlainName(id)) return null
  const rec = await readJson(io, recordPath(dir, id), asRecord)
  return rec && rec.id === id ? rec : null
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

/** The gallery; the empty one when missing or broken. */
export async function readGallery(io: HostIO, dir: string): Promise<GalleryIndex> {
  return (await readJson(io, galleryPath(dir), asGallery)) ?? emptyGallery()
}

/** [SP_VIS_01_03] Adds a shown record to the gallery: one read-modify-write on the gallery's chain. */
export async function addShown(io: HostIO, dir: string, id: string, chains: Chains, select: boolean = false): Promise<void> {
  const path = galleryPath(dir)
  await chains.run(path, async () => {
    const before = (await readJson(io, path, asGallery)) ?? emptyGallery()
    const after = withShown(before, id)
    // [SP_VIS_02_01] `target: pane`: the pane shows the gallery's selected visualization.
    await writeJson(io, path, select ? { ...after, selected: id } : after)
  })
}
