// A fake disk for the tests: files and folders in memory, a clock the test moves, a log of every write.

import type { DeclarationIO } from '../hooks/declaration'
import type { LockIO } from '../hooks/lock'
import type { StoreIO } from '../hooks/store'

export const T0 = 1_800_000_000_000
export const ROOT = '/home/u/.claude/agent-mail'

export class FakeDisk implements StoreIO, LockIO, DeclarationIO {
  t = T0
  files = new Map<string, string>()
  /** Folders made as locks, with their mtime. */
  folders = new Map<string, number>()
  mtimes = new Map<string, number>()
  written: string[] = []
  debugs: string[] = []
  events: string[] = []
  private n = 0

  now = (): number => this.t
  debug = (line: string): void => void this.debugs.push(line)
  random = (n: number): string => (this.n++).toString(36).padStart(n, 'a').slice(-n)

  read = async (path: string): Promise<string | null> => this.files.get(path) ?? null
  write = async (path: string, text: string): Promise<void> => {
    this.files.set(path, text)
    this.mtimes.set(path, this.t)
    this.written.push(path)
  }
  list = async (dir: string): Promise<string[]> => {
    const names = new Set<string>()
    for (const path of this.files.keys()) if (path.startsWith(`${dir}/`)) names.add(path.slice(dir.length + 1).split('/')[0]!)
    return [...names]
  }
  stat = async (path: string): Promise<{ size: number; mtimeMs: number } | null> => {
    const text = this.files.get(path)
    return text === undefined ? null : { size: new TextEncoder().encode(text).length, mtimeMs: this.mtimes.get(path) ?? this.t }
  }

  lock = async (path: string): Promise<boolean> => {
    if (this.folders.has(path)) return false
    this.folders.set(path, this.t)
    this.events.push(`lock ${path}`)
    return true
  }
  mtime = async (path: string): Promise<number | undefined> => this.folders.get(path)
  rename = async (from: string, to: string): Promise<boolean> => {
    if (this.folders.has(from)) {
      if (this.folders.has(to)) return false
      this.folders.set(to, this.folders.get(from)!)
      this.folders.delete(from)
      return true
    }
    const text = this.files.get(from)
    if (text === undefined) return false
    this.files.set(to, text)
    this.files.delete(from)
    this.written.push(to)
    return true
  }
  remove = async (path: string): Promise<boolean> => {
    if (this.folders.delete(path)) this.events.push(`unlock ${path}`)
    else this.files.delete(path)
    return true
  }
  note = async (): Promise<void> => undefined
  sleep = async (ms: number): Promise<void> => {
    this.t += ms
  }
}
