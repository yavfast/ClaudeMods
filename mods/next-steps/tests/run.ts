// [PL_NEXT_P3] A driver of the interpreter over a fake call port, for the tests: `tools.<name>(input)` and the `$`
// tag queue calls (phase 4 builds the real ones), the driver gives the head of the queue its step one at a time and
// settles it with what `respond` says, as PlanRun does (SP_NEXT_02_06).

import { parse } from '../hooks/parser'
import { advance, type AdvanceResult, type InterpPorts, settle, start, unawaited, type Unawaited } from '../hooks/interp'
import { MAX_CALLS } from '../hooks/texts'
import { ErrorValue, NativeFn, type Outcome, ScriptObject, StaticHost, type HostObject, type Value } from '../hooks/values'

export interface FakeCall {
  readonly no: number
  readonly tool: string
  readonly input: Value
  readonly command: string | null
  settled: boolean
}

export interface Run {
  readonly result: AdvanceResult
  /** Each step in order: `<tool>` or `Bash:<command>`. */
  readonly steps: string[]
  readonly logs: string[]
  readonly unawaited: Unawaited
  readonly calls: FakeCall[]
  /** The largest queue length seen. */
  readonly maxQueue: number
}

export const obj = (entries: Record<string, Value>): ScriptObject => new ScriptObject(new Map(Object.entries(entries)))

/** The default answer: a Receipt-like object for a tool, a ShellOutput-like one for Bash, a ShellError for a
 *  command that starts with `false` or ends with `exit <n>`. */
export function defaultRespond(c: FakeCall): Outcome {
  if (c.command !== null) {
    const m = /exit (\d+)$/.exec(c.command)
    const code = c.command.startsWith('false') ? 1 : m !== null ? Number(m[1]) : 0
    if (code !== 0)
      return { ok: false, error: new ErrorValue('ShellError', 'ShellError', `command failed with exit code ${code}`, new Map<string, Value>([['stdout', ''], ['exitCode', code]])) }
    return { ok: true, value: obj({ stdout: c.command.replace(/^echo /, '') + '\n', exitCode: 0 }) }
  }
  const input = c.input instanceof ScriptObject ? c.input : obj({})
  const file = input.props.get('file_path')
  return { ok: true, value: obj({ text: typeof file === 'string' ? `content of ${file}` : `${c.tool} ok`, isError: false, result: null }) }
}

export interface RunOptions {
  readonly respond?: (c: FakeCall) => Outcome
  readonly now?: () => number
  readonly globals?: ReadonlyMap<string, Value>
}

export function run(script: string, opts: RunOptions = {}): Run {
  const parsed = parse(script)
  if (!parsed.ok) throw new Error(`${parsed.code}: ${parsed.text}`)
  const calls: FakeCall[] = []
  const logs: string[] = []
  let maxQueue = 0
  const tools: HostObject = {
    host: 'tools',
    get: (name: string) =>
      new NativeFn(`tools.${name}`, (args, cx) => cx.makeCall({ tool: name, input: args[0], command: null }, null)),
  }
  const shell = new NativeFn('$', (args, cx) => {
    const strings = args[0] as Value[]
    let command = ''
    strings.forEach((s, i) => {
      command += String(s)
      if (i + 1 < strings.length) command += String(args[i + 1])
    })
    return cx.makeCall({ tool: 'Bash', input: obj({ command }), command }, null)
  })
  const globals = new Map<string, Value>([
    ['tools', tools as unknown as Value],
    ['$', shell],
  ])
  for (const [k, v] of opts.globals ?? []) globals.set(k, v)
  const ports: InterpPorts = {
    now: opts.now ?? (() => 0),
    enqueue: req => {
      if (calls.length === MAX_CALLS) return { ok: false, no: calls.length + 1 }
      const r = req as { tool: string; input: Value; command: string | null }
      const c: FakeCall = { no: calls.length + 1, tool: r.tool, input: r.input, command: r.command, settled: false }
      calls.push(c)
      maxQueue = Math.max(maxQueue, calls.filter(x => !x.settled).length)
      return { ok: true, handle: c, no: c.no }
    },
    log: line => {
      logs.push(line)
    },
    globals,
  }
  const st = start(parsed.program, ports)
  const steps: string[] = []
  const respond = opts.respond ?? defaultRespond
  let result = advance(st)
  while (result.kind === 'waiting') {
    const c = calls.find(x => !x.settled)
    if (c === undefined) throw new Error('waiting with an empty queue')
    steps.push(c.command !== null ? `Bash:${c.command}` : c.tool)
    c.settled = true
    settle(st, c, respond(c))
    result = advance(st)
  }
  return { result, steps, logs, unawaited: unawaited(st), calls, maxQueue }
}

/** `name: message` of an error value, or the value's JSON-ish text. */
export function errText(v: Value): string {
  return v instanceof ErrorValue ? `${v.name}: ${v.message}` : String(v)
}

export const host = (name: string, members: [string, Value][]): StaticHost => new StaticHost(name, new Map(members))
