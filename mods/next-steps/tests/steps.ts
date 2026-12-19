// [PL_NEXT_P4] A driver of the interpreter over the mod's own calls (calls.ts) and outcomes (settle.ts), for the tests:
// the port queues each StepCall as PlanRun does (enqueueStep), the driver gives the head of the queue its step with
// the verdict `allow` and settles it with SettledValue of what `respond` says the step returned (SP_NEXT_02_05).

import { advance, type AdvanceResult, settle, start, unawaited, type Unawaited } from '../hooks/interp'
import { callGlobals, enqueueStep, StepCall } from '../hooks/calls'
import { parse } from '../hooks/parser'
import { settledValue, type StepResult } from '../hooks/settle'

export interface StepRun {
  readonly result: AdvanceResult
  /** Each call the script made, in order. */
  readonly calls: StepCall[]
  /** The JSON of each call's input as its step gave it. */
  readonly inputs: string[]
  readonly logs: string[]
  readonly unawaited: Unawaited
}

/** A Bash result without an error (the shape of plugin-hooks 198): `stdout`, an empty `stderr`, the key
 *  `returnCodeInterpretation` with no value unless `interpretation` is given. */
export const bashOk = (stdout: string, interpretation?: string): StepResult => ({
  text: stdout,
  isError: false,
  result: { stdout, stderr: '', interrupted: false, returnCodeInterpretation: interpretation },
})

/** A Bash result with a non-zero exit: only the text `Exit code <n>\n<output>`. */
export const bashExit = (code: number, output: string): StepResult => ({
  text: `Exit code ${code}\n${output}`,
  isError: true,
  result: `Error: Exit code ${code}\n${output}`,
})

/** A Read result: the numbered text and `result.file` with the content. */
export function readOk(path: string, content: string, part?: { readonly startLine: number; readonly numLines: number }): StepResult {
  const lines = content.split('\n')
  const text = lines.map((l, i) => `${i + 1}\t${l}`).join('\n')
  return {
    text,
    isError: false,
    result: {
      type: 'text',
      file: { filePath: path, content, numLines: part?.numLines ?? lines.length, startLine: part?.startLine ?? 1, totalLines: lines.length },
    },
  }
}

export function runSteps(script: string, respond: (c: StepCall) => StepResult, root = '/proj'): StepRun {
  const parsed = parse(script)
  if (!parsed.ok) throw new Error(`${parsed.code}: ${parsed.text}`)
  const queue: StepCall[] = []
  const calls: StepCall[] = []
  const inputs: string[] = []
  const logs: string[] = []
  let given = 0
  const st = start(parsed.program, {
    now: () => 0,
    enqueue: req => {
      const r = enqueueStep(queue, given, req)
      if (r.ok) calls.push(req as StepCall)
      return r
    },
    log: line => {
      logs.push(line)
    },
    globals: callGlobals({ root }),
  })
  let result = advance(st)
  while (result.kind === 'waiting') {
    const c = queue.shift()
    if (c === undefined) throw new Error('waiting with an empty queue')
    given++
    c.id = `toolu_test${c.no}`
    c.verdict = 'allow'
    inputs.push(JSON.stringify(c.input))
    settle(st, c, settledValue(c, respond(c)))
    result = advance(st)
  }
  return { result, calls, inputs, logs, unawaited: unawaited(st) }
}

export { StepCall }
