// The host in memory the tests of the tools and the places share (§01_04): files by path, a clock,
// installed programs and their behaviour, the debug lines; and the context of one operation over it.

import type { RenderSurface } from 'claude-code'
import { Programs } from '../hooks/converters'
import type { ExportContext } from '../hooks/export'
import type { PageHost, ServerChunk, ServerStream } from '../hooks/places/page'
import { settleShow } from '../hooks/places/cards'
import type { PlacesIO, PlacesMemory } from '../hooks/places/port'
import { show, type ToolContext } from '../hooks/show'
import { Chains, type HostIO, openFolder, type ProcResult, type RunOptions } from '../hooks/store'

/**
 * [SP_SESS_02_12] The members of SessionIO for the page and the strip in a test that has no page: no file times, no
 * server, nothing to redraw, no timer.
 */
export const NO_PAGE = {
  mtime: async (): Promise<number | null> => null,
  page: () => ({ status: 'none' as const, dir: null, address: null }),
  redraw: (): void => undefined,
  after: (): void => undefined,
}

/**
 * [SP_SESS_01_09] An answer of `session_view` without its last line when that is the caller's state line
 * (`plan: …`, `your plan: …`): the tests of an operation's summary read it apart; the line has tests of its own.
 */
export function bare<A extends { text: string }>(answer: A): A {
  const cut = answer.text.lastIndexOf('\n')
  const last = answer.text.slice(cut + 1)
  return cut >= 0 && (last.startsWith('plan: ') || last.startsWith('your plan: ')) ? { ...answer, text: answer.text.slice(0, cut) } : answer
}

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
  /** Paths that are there but cannot be read (not `ENOENT`). */
  unreadable = new Set<string>()
  /** The session id contexts take their folder from (a `/clear` changes it). */
  session = 'sess1'
  /** The session folder's mkdir fails with this stderr. */
  mkdirFails: string | null = null

  async read(path: string, head?: number): Promise<string | null> {
    if (this.unreadable.has(path)) throw new Error(`EACCES: permission denied, open '${path}'`)
    const text = this.files.get(path)
    return text === undefined ? null : head === undefined ? text : text.slice(0, head)
  }

  /** Modification times the tests set by path; a file without one has 0. */
  mtimes = new Map<string, number>()

  async stat(path: string): Promise<{ mtime: number; size: number } | null> {
    if (this.unreadable.has(path)) throw new Error(`EACCES: permission denied, stat '${path}'`)
    const text = this.files.get(path)
    return text === undefined ? null : { mtime: this.mtimes.get(path) ?? 0, size: new TextEncoder().encode(text).length }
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
      return this.mkdirFails === null ? ok : { exitCode: 1, stdout: '', stderr: this.mkdirFails }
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
    folder: () => (folder ??= openFolder(host, HOME, host.session, shared.prepared)),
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

/** The places' port over the fake host: what it opened, submitted and filled, its timers. */
export class FakePlaces implements PlacesIO {
  readonly host = new FakeHost()
  readonly shared = new Shared()
  root_: string | undefined = ROOT
  placed: true | string = true
  submits: string[] = []
  /** The next submits wait for `release`; else they resolve at once with `drop`. */
  hold = false
  drop: string | undefined
  private held: (() => void)[] = []
  fills: string[] = []
  filled: true | string = true
  opens = 0
  /** [SP_VIS_02_17] What `copy` was given, and its answer: true, or the host's reason. */
  copies: { text: string; surface: string }[] = []
  copyAnswer: true | string = true
  /** [SP_VIS_02_17] The engine's platform, and the argv `run` was given with its answer: true, or the reason. */
  where = { platform: 'linux', hosted: false }
  runs: string[][] = []
  runAnswer: true | string = true
  timers: { at: number; fn: () => void }[] = []

  context(): ToolContext {
    return contextOf(this.host, false, this.shared)
  }
  async root() {
    return this.root_
  }
  /** [SP_VIS_02_15] What a redraw also does (the page's snapshot in register.tsx). */
  onInvalidate: (() => void) | null = null
  page: FakeServer | undefined
  /** [SP_SESS_02_16] The session view part's members, as register.tsx binds them; absent: the part is off. */
  onClients?: (count: number) => void
  session?: (event: Record<string, unknown>) => Promise<boolean>
  announce?: (address: string) => Promise<{ shown: true } | { shown: false; reason: string }>
  showStrip?: () => Promise<boolean>
  tell?: (text: string) => void
  invalidate() {
    this.onInvalidate?.()
  }
  async platform() {
    return this.where
  }
  async run(argv: string[]) {
    this.runs.push(argv)
    return this.runAnswer === true ? { ok: true as const } : { ok: false as const, reason: this.runAnswer }
  }
  async copy(text: string, surface: RenderSurface) {
    this.copies.push({ text, surface })
    return this.copyAnswer === true ? { copied: true as const } : { copied: false as const, reason: this.copyAnswer }
  }
  async openPane() {
    this.opens++
    return this.placed === true ? { placed: true as const } : { placed: false as const, reason: this.placed }
  }
  async submit(text: string) {
    this.submits.push(text)
    if (this.hold) await new Promise<void>(resolve => this.held.push(resolve))
    return this.drop === undefined ? {} : { drop: this.drop }
  }
  release() {
    for (const resolve of this.held.splice(0)) resolve()
  }
  async fill(text: string) {
    this.fills.push(text)
    return this.filled === true ? { filled: true as const } : { filled: false as const, reason: this.filled }
  }
  later(ms: number, fn: () => void) {
    this.timers.push({ at: this.host.clock + ms, fn })
  }
  /** Moves the clock and runs the timers due by then. */
  advance(ms: number) {
    this.host.clock += ms
    const due = this.timers.filter(t => t.at <= this.host.clock)
    this.timers = this.timers.filter(t => t.at > this.host.clock)
    for (const t of due) t.fn()
  }
  now() {
    return this.host.clock
  }
  debug(text: string) {
    this.host.debugs.push(text)
  }
}

/** A `show` call that settles its card in memory, as the tool's hook does. */
export async function shown(io: FakePlaces, mem: PlacesMemory, id: string, title: string, source: string) {
  const input = { title, source }
  const out = await show({ id, input }, io.context())
  settleShow(io, mem, id, input, out, false)
  io.host.clock += 60_000
  return out
}

/** Lets the writes started without waiting settle. */
export async function settle(ticks: number = 20): Promise<void> {
  for (let i = 0; i < ticks; i++) await Promise.resolve()
}

/** [SP_VIS_02_15] The page server's host: the argv of each spawn, its output pushed by the test, `return()` counted. */
export class FakeServer implements PageHost {
  readonly root = '/mod'
  argv: string[][] = []
  returned = 0
  /** The next spawn rejects its first pull with this message. */
  failStart: string | null = null
  /** [SP_VIS_02_15] The port of `session.start` the loop runs on; absent: the caller's. */
  loop?: () => PlacesIO
  private queue: ServerChunk[] = []
  private waiter: ((r: IteratorResult<ServerChunk>) => void) | null = null
  private code: number | null | undefined = undefined
  private resolveResult: (r: { code: number | null; signal: string | null }) => void = () => {}

  random(): Uint8Array {
    return new Uint8Array(16).fill(0xab)
  }

  spawn(argv: readonly string[]): ServerStream {
    this.argv.push([...argv])
    this.queue = []
    this.code = undefined
    const failure = this.failStart
    this.failStart = null
    const result = new Promise<{ code: number | null; signal: string | null }>(resolve => {
      this.resolveResult = resolve
    })
    const stream = {
      [Symbol.asyncIterator]: () => stream,
      next: (): Promise<IteratorResult<ServerChunk>> => {
        if (failure !== null) return Promise.reject(new Error(failure))
        const chunk = this.queue.shift()
        if (chunk) return Promise.resolve({ done: false, value: chunk })
        if (this.code !== undefined) return Promise.resolve({ done: true, value: undefined })
        return new Promise(resolve => {
          this.waiter = resolve
        })
      },
      return: async (): Promise<IteratorResult<ServerChunk>> => {
        this.returned++
        this.end(null)
        return { done: true, value: undefined }
      },
      result,
    }
    return stream
  }

  /** The child writes `text` to `stream`. */
  push(stream: 'stdout' | 'stderr', text: string): void {
    const waiter = this.waiter
    this.waiter = null
    if (waiter) waiter({ done: false, value: { stream, text } })
    else this.queue.push({ stream, text })
  }

  /** The child ends: with an exit code, or by a signal (null). */
  end(code: number | null): void {
    if (this.code !== undefined) return
    this.code = code
    this.resolveResult({ code, signal: code === null ? 'SIGTERM' : null })
    const waiter = this.waiter
    this.waiter = null
    if (waiter) waiter({ done: true, value: undefined })
  }
}
