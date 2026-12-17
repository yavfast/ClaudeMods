// A file system, a lock folder and a clock in memory for the storage tests: SpaceIO, LockIO and SourceIO
// of named-values. Every call yields once, so two operations started together interleave.

import type { LockIO } from '../hooks/lock'
import type { SourceIO, SourceRun } from '../hooks/resolve'
import { type FileEntry, newMemory, type SpaceIO, type Store } from '../hooks/space'
import { utf8Bytes } from '../hooks/measure'

export const HOME = '/home/me'
export const ROOT = `${HOME}/.claude/named-values`
export const T0 = Date.parse('2026-12-12T12:00:00Z')

const parentOf = (p: string): string => p.slice(0, p.lastIndexOf('/'))
const tick = (): Promise<void> => Promise.resolve()

export class FakeFs {
  files = new Map<string, { text: string; mtimeMs: number }>()
  dirs = new Map<string, number>()
  clock = T0
  reads = 0
  debug: string[] = []
  mkdirs: string[] = []
  // [SP_NVAL_02_15] paths that are symbolic links: listed as `other` with isLink; `stat` says what they lead to (the
  // files put under the path), missing when nothing is there (a broken link)
  links = new Set<string>()
  // a list of a folder for which this answers true rejects (a folder the host did not read)
  failList: (path: string) => boolean = () => false
  // a stat of a path for which this answers true rejects (a link the host cannot follow)
  failStat: (path: string) => boolean = () => false
  // a write to a path for which this answers true rejects (a crash between two writes)
  failWrite: (path: string) => boolean = () => false

  put(path: string, text: string, mtimeMs = this.clock): void {
    this.files.set(path, { text, mtimeMs })
    for (let d = parentOf(path); d.length > 0; d = parentOf(d)) if (!this.dirs.has(d)) this.dirs.set(d, mtimeMs)
  }

  text(path: string): string | undefined {
    return this.files.get(path)?.text
  }

  private children(path: string): FileEntry[] {
    const out = new Map<string, FileEntry>()
    const prefix = `${path}/`
    for (const [p, f] of this.files) {
      if (!p.startsWith(prefix)) continue
      const rest = p.slice(prefix.length)
      const slash = rest.indexOf('/')
      if (slash === -1) out.set(rest, { name: rest, kind: 'file', size: utf8Bytes(f.text), mtimeMs: f.mtimeMs, isLink: false })
      else out.set(rest.slice(0, slash), { name: rest.slice(0, slash), kind: 'dir', size: 0, mtimeMs: 0, isLink: false })
    }
    for (const d of this.dirs.keys()) {
      if (!d.startsWith(prefix)) continue
      const rest = d.slice(prefix.length)
      if (!rest.includes('/')) out.set(rest, { name: rest, kind: 'dir', size: 0, mtimeMs: 0, isLink: false })
    }
    for (const l of this.links) {
      if (!l.startsWith(prefix) || l.slice(prefix.length).includes('/')) continue
      const name = l.slice(prefix.length)
      out.set(name, { name, kind: 'other', size: 0, mtimeMs: 0, isLink: true })
    }
    return [...out.values()]
  }

  private removeTree(path: string): void {
    for (const p of [...this.files.keys()]) if (p === path || p.startsWith(`${path}/`)) this.files.delete(p)
    for (const d of [...this.dirs.keys()]) if (d === path || d.startsWith(`${path}/`)) this.dirs.delete(d)
  }

  readonly io: SpaceIO = {
    read: async path => {
      await tick()
      this.reads++
      return this.files.get(path)?.text
    },
    write: async (path, text) => {
      await tick()
      if (this.failWrite(path)) throw new Error(`write failed: ${path}`)
      this.clock += 1
      this.put(path, text)
    },
    rename: async (from, to) => {
      await tick()
      const f = this.files.get(from)
      if (!f) throw new Error(`no file: ${from}`)
      this.files.delete(from)
      this.put(to, f.text, f.mtimeMs)
    },
    stat: async path => {
      await tick()
      if (this.failStat(path)) throw new Error(`ELOOP: ${path}`)
      const f = this.files.get(path)
      if (f) return { size: utf8Bytes(f.text), mtimeMs: f.mtimeMs, kind: 'file' as const }
      const d = this.dirs.get(path)
      return d === undefined ? undefined : { size: 0, mtimeMs: d, kind: 'dir' as const }
    },
    list: async path => {
      await tick()
      if (this.failList(path)) throw new Error(`EACCES: ${path}`)
      return this.children(path)
    },
    remove: async path => {
      await tick()
      this.removeTree(path)
    },
    mkdir: async dir => {
      await tick()
      this.mkdirs.push(dir)
      for (let d = dir; d.length > 0; d = parentOf(d)) if (!this.dirs.has(d)) this.dirs.set(d, this.clock)
    },
    now: () => this.clock,
    debug: line => {
      this.debug.push(line)
    },
  }

  readonly lock: LockIO = {
    lock: async path => {
      await tick()
      if (this.dirs.has(path) || this.files.has(path)) return false
      if (!this.dirs.has(parentOf(path))) return false // mkdir of a folder whose parent is missing fails
      this.dirs.set(path, this.clock)
      return true
    },
    mtime: async path => {
      await tick()
      return this.dirs.get(path) ?? this.files.get(path)?.mtimeMs
    },
    rename: async (from, to) => {
      await tick()
      const d = this.dirs.get(from)
      if (d === undefined || this.dirs.has(to)) return false
      this.dirs.delete(from)
      this.dirs.set(to, d)
      return true
    },
    remove: async path => {
      await tick()
      this.removeTree(path)
      return true
    },
    now: () => this.clock,
    sleep: async ms => {
      this.clock += ms
      await tick()
    },
    debug: line => {
      this.debug.push(line)
    },
  }
}

export const store = (fs: FakeFs, loadedAt = fs.clock): Store => ({ io: fs.io, lock: fs.lock, root: ROOT, home: HOME, mem: newMemory(loadedAt) })

// Sources by `env:<NAME>` or the argv joined by spaces; every run is counted.
export class FakeSources implements SourceIO {
  runs: string[] = []
  constructor(public answers: Record<string, SourceRun>) {}
  private answer(key: string): SourceRun {
    this.runs.push(key)
    return this.answers[key] ?? { kind: 'failed' }
  }
  async env(name: string): Promise<SourceRun> {
    return this.answer(`env:${name}`)
  }
  async run(argv: readonly string[]): Promise<SourceRun> {
    return this.answer(argv.join(' '))
  }
}

export const done = (stdout: string, exitCode = 0): SourceRun => ({ kind: 'done', exitCode, stdout, truncated: false })
