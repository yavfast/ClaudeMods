// [PL_NVAL_P6] [C_NVAL_04_01] The binding of the named-values mod: the hooks of the host's capabilities, the
// tool `values` and the ports over $.fs, $.process.run and $.clock. Every decision lives in a pure module
// with tests (STRUCT-02); this file only joins them to `$`.

import type { EngineInterface, Register } from 'claude-code'
import {
  type AgentDeps,
  appendWithheld,
  onAgentReport,
  onAgentSpawn,
  onAppend,
  onReceive,
  onSubmit,
  receiveWithheld,
  reportWithheld,
  type ReportResult,
  type SubmitEvent,
  submitWithheld,
} from './agents'
import {
  answersAtCall,
  type CallDeps,
  type CallEvent,
  callWithheld,
  type CheckEvent,
  type CheckVerdict,
  onToolCall,
  onToolCheck,
  valuesNext,
  runFailedLine,
  valuesRunFailed,
} from './calls'
import { cardState, cardTree, outputText, valuesCard } from './card'
import type { LockIO } from './lock'
import { type CallResult, lastPairs, newMaskMemory } from './mask'
import { runOutcome, type SourceIO, type SourceRun } from './resolve'
import { errorText, type HostInfo, type Ids, newMemory, type SpaceIO, type Store } from './space'
import { afterSubmit, startList, withStartList } from './start'
import { sweepSessions } from './sweep'
import { cardFailed, guideFile, MAIN_AGENT, MOD_FOLDER, OWN_TOOL, TOOL_DESCRIPTION, TOOL_NAME, VALUES_SCHEMA } from './texts'

// [SP_NVAL_01_10] The process memory of this module instance: a reload of the module starts it anew.
const mem = newMemory(Date.now())
const mm = newMaskMemory()
const rewritten = new Set<string>()
const listed = new Set<string>() // [SP_NVAL_DEC_13] the sessions whose start list this module instance gave
const hinted = new Map<string, number>() // [SP_NVAL_DEC_14] the constant hints given, by session, agent and RefText
const asked = new Set<string>() // [SP_NVAL_02_20] the sessions whose first `values` call was checked for the skill
let ownTool = OWN_TOOL // the name the registration of the session answered (STRUCT-08)
let callSeq = 0
let homeOnce: Promise<string> | undefined

// The id of a capture whose call has no tool_use_id (a plugin's own call): unique in this process.
const callId = (): string => `nv-${mem.loadedAt.toString(36)}-${++callSeq}`

function debugOf($: EngineInterface): (line: string) => void {
  return line => $.ui.log(line, { to: 'debug' })
}

// [SP_NVAL_02_08] the answer of the `tool.run` hook's own failure: VALUES_FAILED with a debug line naming it
function runFailed($: EngineInterface, e: CallEvent, failure: { kind: string; message?: string }): CallResult {
  debugOf($)(runFailedLine(e, failure))
  return valuesRunFailed(e)
}

// A command that must succeed: a non-zero exit rejects.
async function mustRun($: EngineInterface, argv: readonly string[]): Promise<void> {
  const r = await $.process.run(argv)
  if (r.exitCode !== 0) throw new Error(`${argv[0]} exited ${r.exitCode}: ${r.stderr.trim().slice(0, 200)}`)
}

// A command whose exit is the answer.
function runsOk($: EngineInterface, argv: readonly string[]): Promise<boolean> {
  return $.process.run(argv).then(
    r => r.exitCode === 0,
    () => false,
  )
}

// [SP_NVAL_02_09] The files of the spaces: a missing path is undefined or empty, any other failure rejects;
// folders with their parents owner-only, the mod's folder 700 too ([SP_NVAL_01_01]).
function spaceIO($: EngineInterface, root: string): SpaceIO {
  const absent = <T>(path: string, fallback: T) => async (err: unknown): Promise<T> => {
    if (await $.fs.exists(path).then(e => !e, () => false)) return fallback
    throw err
  }
  return {
    read: path => $.fs.read(path).catch(absent(path, undefined)),
    write: async (path, text) => {
      await $.fs.write(path, text)
    },
    rename: (from, to) => $.fs.rename(from, to),
    stat: path => $.fs.stat(path).then(s => ({ size: s.size, mtimeMs: s.mtimeMs, kind: s.kind }), absent(path, undefined)),
    list: path =>
      $.fs.list(path).then(es => es.map(e => ({ name: e.name, kind: e.kind, size: e.size, mtimeMs: e.mtimeMs, isLink: e.isLink === true })), absent(path, [])),
    remove: path => mustRun($, ['rm', '-rf', '--', path]),
    mkdir: dir => mustRun($, ['sh', '-c', 'umask 077 && mkdir -p "$1" && chmod 700 "$2" "$1"', 'sh', dir, root]),
    now: () => Date.now(),
    debug: debugOf($),
  }
}

// [SP_NVAL_02_09] The lock folders: every call resolves, a failure is false or undefined.
function lockIO($: EngineInterface): LockIO {
  return {
    lock: path => runsOk($, ['mkdir', '--', path]),
    mtime: path => $.fs.stat(path).then(s => s.mtimeMs, () => undefined),
    // never over an existing `to`: mv would replace a file or move into a folder
    rename: (from, to) => runsOk($, ['sh', '-c', '[ ! -e "$2" ] && mv -- "$1" "$2"', 'sh', from, to]),
    remove: path => runsOk($, ['rm', '-rf', '--', path]),
    now: () => Date.now(),
    sleep: ms => $.clock.sleep(ms),
    debug: debugOf($),
  }
}

// [SP_NVAL_02_02] The sources of a person's values: no shell; a run the host rejects — runOutcome.
function sourceIO($: EngineInterface): SourceIO {
  const run = async (argv: readonly string[], timeoutMs: number): Promise<SourceRun> => {
    const started = Date.now()
    try {
      const r = await $.process.run(argv, { timeoutMs })
      return { kind: 'done', exitCode: r.exitCode, stdout: r.stdout, truncated: r.isStdoutTruncated === true }
    } catch {
      return runOutcome(Date.now() - started, timeoutMs)
    }
  }
  return { env: (name, timeoutMs) => run(['printenv', '--', name], timeoutMs), run }
}

// [SP_NVAL_01_01] The mod's folder under the home folder the host's environment gives; read once.
async function storeOf($: EngineInterface): Promise<Store> {
  homeOnce ??= $.env.get('HOME').then(h => {
    if (!h?.startsWith('/')) throw new Error('HOME is not an absolute path')
    return h.replace(/\/+$/, '')
  })
  const home = await homeOnce.catch(err => {
    homeOnce = undefined
    throw err
  })
  const root = `${home}/${MOD_FOLDER}`
  return { io: spaceIO($, root), lock: lockIO($), root, home, mem, host: hostInfo($) }
}

// [SP_NVAL_01_06] The host's facts behind the built-ins scratchpad, git_root, transcripts_dir and memory_dir and the
// person's skills folder: the session's scratchpad folder, the working copy of a folder the operation names (the
// project root; $.session.repo() follows a shell `cd`, plugin-hooks 186), the main conversation's transcript file
// (a subagent's event names it too) and the value of CLAUDE_CONFIG_DIR as it is. Absent or empty → null; a
// rejection or a synchronous throw (an older host) is null, with a debug line (ERR-01). Which working copy counts as
// git_root, which folder each built-in is and which config folder counts are decided in space.ts (STRUCT-02).
function hostInfo($: EngineInterface): HostInfo {
  const absent = (what: string) => (err: unknown): null => {
    debugOf($)(`named-values: host ${what}: ${errorText(err)}`)
    return null
  }
  return {
    scratchpad: () => Promise.resolve().then(() => $.session.info()).then(i => i.scratchpadDir ?? null, absent('scratchpad')),
    workingCopy: path =>
      Promise.resolve()
        .then(() => $.vcs.detect({ path }))
        .then(w => (w === null ? null : { vcs: w.vcs, root: w.root }), absent('repository')),
    transcriptPath: () =>
      Promise.resolve()
        .then(() => $.session.info())
        .then(i => (typeof i.transcriptPath === 'string' && i.transcriptPath !== '' ? i.transcriptPath : null), absent('transcript')),
    configDir: () =>
      Promise.resolve()
        .then(() => $.env.get('CLAUDE_CONFIG_DIR'))
        .then(d => (typeof d === 'string' && d !== '' ? d : null), absent('config folder')),
  }
}

// [CONC-01] The session, the root and the clock: read once per event, the same for every step of it.
async function idsOf($: EngineInterface): Promise<(agentId: string | undefined) => Ids> {
  const [session, root] = await Promise.all([$.session.id(), $.session.root()])
  const now = Date.now()
  return agentId => ({ session, root, agent: agentId ?? MAIN_AGENT, now })
}

async function callDeps($: EngineInterface): Promise<CallDeps> {
  const [st, ids] = await Promise.all([storeOf($), idsOf($)])
  // [SP_NVAL_01_11] the skill's documents from the plugin's own folder: the host would ask the person before a
  // Read outside the project (C_NVAL_DEC_16)
  return {
    st,
    src: sourceIO($),
    mm,
    rewritten,
    ownTool,
    ids,
    callId,
    hinted,
    asked,
    rows: () => $.session.messages(), // [SP_NVAL_02_20] [SP_VIS_DEC_22] the main conversation, read at the call
    guide: topic => $.fs.read(`${$.plugin.root}/${guideFile(topic)}`),
    log: line => $.ui.log(line), // [SP_NVAL_02_19] the person's log: between the call and its result (plugin-hooks 190)
  }
}

// The deps of an agent event. When the session, the root or the home folder cannot be read, `ids` throws
// inside the hook's own guard, so its failure branch answers: a subagent's prompt as it came, a report or a
// delivery withheld ([SP_NVAL_02_07]); a hook that threw would be skipped and leave them unmasked.
async function agentDeps($: EngineInterface): Promise<AgentDeps> {
  try {
    const [st, ids] = await Promise.all([storeOf($), idsOf($)])
    return { st, src: sourceIO($), mm, ownTool, ids }
  } catch (err) {
    debugOf($)(`named-values: event deps: ${errorText(err)}`)
    const dead = (): Promise<never> => Promise.reject(err) // never reached: `ids` throws first
    const io: SpaceIO = { read: dead, write: dead, rename: dead, stat: dead, list: dead, remove: dead, mkdir: dead, now: () => Date.now(), debug: debugOf($) }
    const st: Store = { io, lock: lockIO($), root: '', home: '', mem }
    return {
      st,
      src: sourceIO($),
      mm,
      ownTool,
      ids: () => {
        throw err
      },
    }
  }
}

// [SP_NVAL_02_10] SweepSessions in the background of a session start: it never rejects.
async function sweepLater($: EngineInterface): Promise<void> {
  try {
    const [st, session] = await Promise.all([storeOf($), $.session.id()])
    await sweepSessions(st.io, st.root, session)
  } catch (err) {
    debugOf($)(`named-values: sweep: ${errorText(err)}`)
  }
}

export const register: Register = on => {
  // [SP_NVAL_02_08] [SP_NVAL_02_10] the tool in the model's list of tools, then the sweep in the background
  on('session.start', async ($, e, next) => {
    try {
      const r = await $.tool.register({ name: TOOL_NAME, description: TOOL_DESCRIPTION, inputSchema: VALUES_SCHEMA, isDeferred: false })
      ownTool = r.tool
      if (r.tool !== OWN_TOOL) debugOf($)(`named-values: the tool is registered as ${r.tool}, not ${OWN_TOOL}`)
    } catch (err) {
      debugOf($)(`named-values: the tool values is not registered: ${errorText(err)}`)
    }
    void sweepLater($)
    return next(e)
  })

  // [SP_NVAL_02_04] every call of the main agent and its subagents; a read of the mod's own tool is answered here
  on('tool.call', async ($, e, next) => {
    const d = await callDeps($)
    const ev = e as unknown as CallEvent
    const go = answersAtCall(ev, d.ownTool) ? valuesNext(d) : (next as unknown as (e: CallEvent) => Promise<CallResult>)
    return (await onToolCall(d, ev, go)) as never
  }).catch(($, e, next) => callWithheld(next.called, ownTool) as never)

  // [SP_NVAL_02_08] a change of the mod's own tool, once the host's check allowed it (the matcher spells OWN_TOOL)
  on('tool.run', { tool: 'mcp__named-values__values' }, async ($, e) => (await valuesNext(await callDeps($))(e as unknown as CallEvent)) as never).catch(
    ($, e, next) => runFailed($, e as unknown as CallEvent, next.error) as never,
  )

  // [SP_NVAL_02_06] a call whose input the mod changed runs without the person's dialog where the host lets it
  on('tool.check', ($, e, next) =>
    onToolCheck(rewritten, ownTool, e as unknown as CheckEvent, next as unknown as (e: CheckEvent) => Promise<CheckVerdict>),
  ).catch(() => ({ decision: 'deny' as const }))

  // [SP_NVAL_02_07] the line of a subagent's prompt; the masking of its report, of deliveries and of the prompt
  // row that carries a subagent's message to the main conversation. Each `.catch` answers as the hook's own
  // failure branch would: a hook that threw would be skipped, and the report or the delivery would go unmasked.
  on('agent.spawn', async ($, e, next) => onAgentSpawn(await agentDeps($), e, next as never)).catch(($, e, next) => next(e))
  // a `next` already called replays what it settled to (host types, `.catch`), so a consumed report stays consumed
  on('agent.report', async ($, e, next) => (await onAgentReport(await agentDeps($), e, next as unknown as (e: unknown) => Promise<ReportResult>)) as never).catch(
    async ($, e, next) => reportWithheld((await next(e)) as unknown as ReportResult) as never,
  )
  on('session.receive', async ($, e, next) => onReceive(await agentDeps($), e, next as never)).catch(($, e, next) =>
    next.called ? next(e) : next(receiveWithheld(e as never)),
  )
  on('session.append', { door: ['prompt', 'delivery'] }, async ($, e, next) => onAppend(await agentDeps($), e as never, next as never)).catch(($, e, next) =>
    next.called ? next(e) : next(appendWithheld(e as never)),
  )
  // [SP_NVAL_02_12] [SP_NVAL_02_07] one hook: the start list in the hidden context of the prompt that starts the
  // session's first main turn, then the masking of a peer's prompt delivered into a running turn; the two never
  // meet (no turnId and no peer, against turnId and peer). The `.catch` keeps OnSubmit's answer; the list is a
  // hint, so a failure gives none.
  on('prompt.submit', async ($, e, next) => {
    const d = await agentDeps($)
    const ev = e as unknown as SubmitEvent
    const text = await startList(d, ev, listed)
    const result = await onSubmit(d, withStartList(ev, text), next as never)
    afterSubmit(d, listed, text, result)
    return result as never
  }).catch(($, e, next) => next.called ? next(e) : next(submitWithheld(e as never)))

  // [SP_NVAL_02_11] the card under each `values` call: the host's row, then the call's input for the person; the
  // row of any other tool passes untouched. A failure draws the host's row alone: the card only shows.
  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    if (e.props.tool !== ownTool) return next(e)
    const row = await next(e)
    try {
      const pairs = lastPairs(mm, await $.session.id())
      const lines = valuesCard(e.props.input, outputText(e.props.output), cardState(e.props), e.props.isExpanded === true, pairs)
      if (lines.length === 0) return row
      const { Box, Text } = $.ui.resolve(e)
      return cardTree({ Box, Text }, row, lines)
    } catch (err) {
      debugOf($)(cardFailed(errorText(err)))
      return row
    }
  })
}
