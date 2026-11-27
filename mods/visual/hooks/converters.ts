// [SP_VIS_02_09] Converters of ready formats: a `Diagram` drawn by a program installed on the machine.
// Every `Diagram` of one call runs in parallel inside the call's handler, within CONVERTER_BUDGET_MS from
// the start of the call ([SP_VIS_DEC_05]); runs happen in the session folder's `tmp/`, whose files go after
// the run; the output is cached in `conv/<sha256(format + "\n" + source)>.svg`, and a cached output is taken
// without running the program. The drawing itself never runs a program (it reads `Converted`).

import { CONVERTER_BUDGET_MS } from './constants'
import type { Converted, DiagramOutcome } from './draw/draw'
import { classOf, isNode, textOf } from './draw/nodes'
import { diagramKey, PROGRAMS, svgSize } from './draw/ready'
import { clip, type VisError } from './errors'
import type { TreeNode, Value } from './notation/validate'
import { firstLine, type HostIO, type ProcResult } from './store'

/** One `Diagram` to convert, with the first node that asks for it (where its problem is reported). */
export type DiagramCall = { format: string; source: string; node: TreeNode }

/** How a format's program runs: its input file's extension, file → file or standard input → output. */
type Command = { ext: string; piped: boolean; argv(input: string, output: string): string[] }

/** [SP_VIS_02_09] The command of each format (its program is `PROGRAMS[format]`); a format without one is not converted. */
const COMMANDS: Readonly<Record<string, Command>> = {
  mermaid: { ext: 'mmd', piped: false, argv: (input, output) => ['mmdc', '-i', input, '-o', output, '-b', 'transparent'] },
  dot: { ext: 'dot', piped: false, argv: (input, output) => ['dot', '-Tsvg', input, '-o', output] },
  d2: { ext: 'd2', piped: false, argv: (input, output) => ['d2', input, output] },
  plantuml: { ext: 'puml', piped: true, argv: () => ['plantuml', '-tsvg', '-pipe'] },
}

/** [SP_VIS_02_09] Which programs are installed: `command -v`, once per module instance and program. */
export class Programs {
  private readonly known = new Map<string, Promise<boolean>>()

  available(program: string, io: Pick<HostIO, 'run'>): Promise<boolean> {
    const had = this.known.get(program)
    if (had) return had
    const check = io.run(['sh', '-c', 'command -v "$1" >/dev/null 2>&1', 'sh', program]).then(r => r.exitCode === 0)
    this.known.set(program, check)
    // A check that could not run is asked again next time.
    check.catch(() => this.known.delete(program))
    return check.catch(() => false)
  }
}

/** Every `Diagram` of the tree in tree order, each `<format>\n<source>` once. */
export function diagramsOf(tree: TreeNode): DiagramCall[] {
  const out: DiagramCall[] = []
  const seen = new Set<string>()
  const visit = (value: Value | undefined): void => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item)
      return
    }
    if (!isNode(value)) return
    if (value.component === 'Diagram' && classOf(value) === 'ready') {
      const format = textOf(value.args.format)
      const source = textOf(value.args.source)
      const key = diagramKey(format, source)
      if (!seen.has(key)) {
        seen.add(key)
        out.push({ format, source, node: value })
      }
      return
    }
    for (const arg of Object.values(value.args)) visit(arg)
  }
  visit(tree)
  return out
}

/** [SP_VIS_02_09] Hex of SHA-256 over the text's UTF-8 bytes. */
export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
}

/** What the converters gave for one call. */
export type Conversion = { converted: Converted; problems: VisError[] }

/** What a run of the converters needs besides the host. */
export type ConvertJob = {
  /** The session folder; null: none, so nothing runs. */
  dir: string | null
  /** Why there is no folder. */
  noFolder?: string
  /** The call's id: names the run files, so parallel calls never share them. */
  callId: string
  /** When the call started (the budget counts from it). */
  startedAt: number
  programs: Programs
  budgetMs?: number
  /** A redraw or a restore (a card's load): the cache only, the program never runs. */
  cacheOnly?: boolean
}

/** [SP_VIS_02_09] Why a `Diagram` of a redraw or a restore stays code: its converted copy is not in the cache. */
export const CACHE_MISS_REASON = 'no converted copy in the cache'

/**
 * [SP_VIS_02_09] Converts every `Diagram` of a call in parallel: the cache first, then the program within
 * what is left of the budget. A failure leaves the source as code (`Converted` holds its reason) and one
 * problem of source `converter`.
 */
export async function convert(io: HostIO, diagrams: readonly DiagramCall[], job: ConvertJob): Promise<Conversion> {
  const converted = new Map<string, DiagramOutcome>()
  const problems: VisError[] = []
  const budget = job.budgetMs ?? CONVERTER_BUDGET_MS
  // Results in tree order, whatever order the runs ended in.
  const results = await Promise.all(diagrams.map((d, n) => convertOne(io, d, n, job, budget)))
  results.forEach((r, n) => {
    const d = diagrams[n]!
    converted.set(diagramKey(d.format, d.source), r.outcome)
    if (r.problem) problems.push(r.problem)
  })
  return { converted, problems }
}

type One = { outcome: DiagramOutcome; problem: VisError | null }

async function convertOne(io: HostIO, d: DiagramCall, n: number, job: ConvertJob, budget: number): Promise<One> {
  const program = PROGRAMS[d.format] ?? d.format
  const command = COMMANDS[d.format]
  const problem = (code: string, severity: 'error' | 'warning', message: string): VisError => ({
    source: 'converter', code, severity, statement: d.node.statement, component: d.node.component, path: null, message: clip(message), hint: null,
  })
  const cannotRun = (why: string): One => ({ outcome: { reason: why }, problem: problem('converter-failed', 'error', `${program} cannot run: ${why}`) })
  if (!command) return cannotRun(`no converter for the format ${d.format}`)
  if (job.dir === null) return cannotRun(job.noFolder ?? 'no session folder')
  let hash: string
  try {
    hash = await sha256Hex(diagramKey(d.format, d.source))
  } catch (e) {
    return cannotRun(firstLine(e instanceof Error ? e.message : String(e)) || 'no hash of the source')
  }
  const cachePath = `${job.dir}/conv/${hash}.svg`
  const cached = await io.read(cachePath)
  if (cached !== null && svgSize(cached)) return { outcome: { svg: cached }, problem: null }
  if (job.cacheOnly) return { outcome: { reason: CACHE_MISS_REASON }, problem: null }

  if (!(await job.programs.available(program, io))) {
    return { outcome: { reason: 'not installed' }, problem: problem('converter-missing', 'warning', `${program} is not installed; the source is shown as code`) }
  }
  const timedOut = (): One => ({
    outcome: { reason: 'timed out' },
    problem: problem('converter-timeout', 'warning', `${program} did not finish within ${budget} ms; the source is shown as code`),
  })
  const left = budget - (io.now() - job.startedAt)
  if (left <= 0) return timedOut()

  const tmp = `${job.dir}/tmp`
  const input = `${tmp}/${job.callId}-${n}.${command.ext}`
  const output = `${tmp}/${job.callId}-${n}.svg`
  const { piped } = command
  const argv = command.argv(input, output)
  try {
    if (!piped) {
      try {
        await io.write(input, d.source)
      } catch (e) {
        return cannotRun(firstLine(e instanceof Error ? e.message : String(e)) || 'its input file cannot be written')
      }
    }
    const ranAt = io.now()
    let ran: ProcResult
    try {
      ran = await io.run(argv, { cwd: tmp, timeoutMs: left, ...(piped ? { stdin: d.source } : {}) })
    } catch (e) {
      if (io.now() - ranAt >= left) return timedOut()
      const why = firstLine(e instanceof Error ? e.message : String(e)) || 'it could not start'
      return { outcome: { reason: why }, problem: problem('converter-failed', 'error', `${program} failed: ${why}`) }
    }
    if (ran.exitCode !== 0) {
      const why = firstLine(ran.stderr) || `exit code ${ran.exitCode}`
      return { outcome: { reason: why }, problem: problem('converter-failed', 'error', `${program} failed: ${why}`) }
    }
    const svg = piped ? ran.stdout : await io.read(output)
    if (svg === null || !svgSize(svg)) {
      const why = 'its output is not SVG'
      return { outcome: { reason: why }, problem: problem('converter-failed', 'error', `${program} failed: ${why}`) }
    }
    // The cache is a convenience: a failed write only means the next draw runs the program again.
    await io.write(cachePath, svg).catch(() => undefined)
    return { outcome: { svg }, problem: null }
  } finally {
    const removed = await io.run(['rm', '-f', input, output]).catch((e: unknown) => ({ exitCode: -1, stdout: '', stderr: String(e) }))
    if (removed.exitCode !== 0) io.debug(`visual: run files of ${program} not removed: ${firstLine(removed.stderr) || `exit ${removed.exitCode}`}`)
  }
}
