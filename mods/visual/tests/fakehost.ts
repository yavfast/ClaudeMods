// The host in memory the tests of the tools and the places share (§01_04): files by path, a clock,
// installed programs and their behaviour, the debug lines; and the context of one operation over it.

import { Programs } from '../hooks/converters'
import type { ExportContext } from '../hooks/export'
import { Chains, type HostIO, openFolder, type ProcResult, type RunOptions } from '../hooks/store'

export const HOME = '/home/u'
export const DIR = `${HOME}/.claude/visual/sess1`
export const ROOT = '/proj'
export const SMALL_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20"/></svg>'

/** How a fake converter program behaves: its exit, its output file or standard output, its run time. */
export type Behaviour = { exitCode?: number; stdout?: string; stderr?: string; output?: string; takesMs?: number }

/** The host in memory: files by path, a clock, installed programs and their behaviour. */
export class FakeHost implements HostIO {
  files = new Map<string, string>()
  clock = 1_000_000
  installed = new Set<string>()
  behaviour: Record<string, Behaviour> = {}
  runs: string[][] = []
  /** `timeoutMs` of each converter run. */
  limits: number[] = []
  debugs: string[] = []
  /** Time the session folder's mkdir takes. */
  folderMs = 0
  /** Writes under this prefix reject. */
  refuseWrites: string | null = null

  async read(path: string): Promise<string | null> {
    return this.files.get(path) ?? null
  }

  async write(path: string, text: string): Promise<void> {
    if (this.refuseWrites !== null && path.startsWith(this.refuseWrites)) throw new Error(`EACCES: permission denied, open '${path}'`)
    this.files.set(path, text)
  }

  async list(dir: string): Promise<string[]> {
    const prefix = `${dir}/`
    return [...this.files.keys()].filter(p => p.startsWith(prefix) && !p.slice(prefix.length).includes('/')).map(p => p.slice(prefix.length))
  }

  async run(argv: readonly string[], options?: RunOptions): Promise<ProcResult> {
    this.runs.push([...argv])
    const ok = { exitCode: 0, stdout: '', stderr: '' }
    const [cmd] = argv
    if (cmd === 'sh' && argv[2]!.startsWith('umask')) {
      this.clock += this.folderMs
      return ok
    }
    if (cmd === 'sh' && argv[2]!.startsWith('command -v')) return { ...ok, exitCode: this.installed.has(argv[4]!) ? 0 : 1 }
    if (cmd === 'mv') {
      const text = this.files.get(argv[2]!)
      if (text === undefined) return { exitCode: 1, stdout: '', stderr: 'mv: cannot stat' }
      this.files.delete(argv[2]!)
      this.files.set(argv[3]!, text)
      return ok
    }
    if (cmd === 'rm') {
      for (const p of argv.slice(2)) this.files.delete(p)
      return ok
    }
    const b = this.behaviour[cmd!]
    if (!b) throw new Error(`cannot start ${cmd}`)
    const limit = options?.timeoutMs ?? 30_000
    this.limits.push(limit)
    this.clock += Math.min(b.takesMs ?? 10, limit)
    if ((b.takesMs ?? 10) > limit) throw new Error('the command timed out')
    const o = argv.indexOf('-o')
    const out = o > 0 ? argv[o + 1] : cmd === 'd2' ? argv[2] : cmd === 'mmdc' ? argv[4] : undefined
    if (b.output !== undefined && out) this.files.set(out, b.output)
    return { exitCode: b.exitCode ?? 0, stdout: b.stdout ?? '', stderr: b.stderr ?? '' }
  }

  now(): number {
    return this.clock
  }

  debug(text: string): void {
    this.debugs.push(text)
  }

  count(program: string): number {
    return this.runs.filter(r => r[0] === program).length
  }
}

/**
 * The context of one operation over the fake host; `shared` gives the module's memory (chains, programs,
 * prepared folders) that several operations share, as register.tsx does.
 */
export function contextOf(host: FakeHost, aborted = false, shared: Shared = new Shared()): ExportContext {
  let folder: ReturnType<ExportContext['folder']> | null = null
  return {
    io: host,
    folder: () => (folder ??= openFolder(host, HOME, 'sess1', shared.prepared)),
    programs: shared.programs,
    chains: shared.chains,
    aborted: () => aborted,
    root: async () => ROOT,
  }
}

/** The module's memory several contexts share. */
export class Shared {
  readonly prepared = new Set<string>()
  readonly programs = new Programs()
  readonly chains = new Chains()
}

export function gallery(host: FakeHost): string[] {
  const text = host.files.get(`${DIR}/gallery.json`)
  return text ? (JSON.parse(text) as { order: string[] }).order : []
}
