import type { EngineInterface, RenderPropsOf, Register } from 'claude-code'
import { Programs } from './converters'
import { exportPicture, type ExportContext } from './export'
import { id8, type View } from './model'
import { cardBody, type CardHandlers, type CardKit } from './places/card'
import {
  CardMemory, type CardState, fileCard, loadCard, recordState, refusalOf, refusedCard, runningState, streamState, withView,
} from './places/cards'
import type { ActionRole } from './places/texts'
import { refusalPrefix } from './result'
import { show, type ToolContext } from './show'
import { Chains, type HostIO, openFolder, saveRecord } from './store'
import { interruptedRecord, SHOW_NAME, type StreamEntry, Streams } from './streams'
import { EXPORT_TOOL, SHOW_TOOL } from './tools'

// [PL_VIS_P6] [PL_VIS_P7] Binding only: the tools `show` (answered at `tool.call`, [SP_VIS_02_01]) and
// `export` (answered at `tool.run`, after the host's permission check, [SP_VIS_DEC_10]), the streams of
// `show` (`turn.step`, `turn.complete`, [SP_VIS_02_06]), the card under a `show` row (`ui.render`,
// [SP_VIS_02_12]), and the ports bound to `$`. The logic lives in show.ts, export.ts, converters.ts,
// store.ts, streams.ts and places/. The pane and the actions other than the views come in phase 8.

/** The module's memory: prepared session folders, installed programs, the write chains, streams, cards. */
const prepared = new Set<string>()
const programs = new Programs()
const chains = new Chains()
const streams = new Streams()
const cards = new CardMemory()

/** The props of a tool row (`ToolUse`). */
type ToolUseProps = RenderPropsOf['ToolUse']

/** [SP_VIS_01_04] The host's file system and commands as the tools use them. */
function hostIO($: EngineInterface): HostIO {
  return {
    read: path => $.fs.read(path).then(text => (typeof text === 'string' ? text : null), () => null),
    write: (path, text) => $.fs.write(path, text),
    list: dir => $.fs.list(dir).then(entries => entries.map(entry => entry.name), () => []),
    run: async (argv, options) => {
      const r = await $.process.run(argv, options)
      return { exitCode: r.exitCode, stdout: r.stdout, stderr: r.stderr }
    },
    now: () => Date.now(),
    debug: text => $.ui.log(text, { to: 'debug' }),
  }
}

/** [SP_VIS_03_03] The project root: `$.session.root()`, never the shell's cwd (rule STRUCT-03). */
async function projectRoot($: EngineInterface): Promise<string | undefined> {
  return $.session.root().catch(() => undefined)
}

/** The context of one tool call: the session folder is taken once (rule CONC-01); `signal` is the call's `next.signal`. */
function contextOf($: EngineInterface, signal: AbortSignal): ExportContext {
  const io = hostIO($)
  let folder: ReturnType<ToolContext['folder']> | null = null
  return {
    io,
    folder: () => (folder ??= (async () => openFolder(io, await $.env.get('HOME'), await $.session.id(), prepared))()
      .catch((err: unknown) => ({ reason: `the session folder is unknown: ${err instanceof Error ? err.message : String(err)}` }))),
    programs,
    chains,
    aborted: () => signal.aborted,
    root: () => projectRoot($),
  }
}

/**
 * [SP_VIS_02_12] [SP_VIS_02_18] What a card shows: memory (the call's outcome, the turn's end, a loaded
 * record), else the stream, else a refusal with no record in the row's output, else a call not resolved
 * yet (no output: running, or its input still written), else the record's file or the call's input
 * (loaded once into memory).
 */
async function cardState($: EngineInterface, props: ToolUseProps, signal: AbortSignal): Promise<CardState> {
  const id = props.tool_use_id
  const entry = cards.get(id)
  if (entry) return recordState(entry, props.isInterrupted)
  const stream = streams.get(id)
  if (stream) return streamState(stream, props.isInterrupted)
  const refusal = refusalOf(props.output)
  if (refusal !== null) {
    const refused = refusedCard(id, refusal, props.input, Date.now())
    cards.set(id, refused)
    return recordState(refused, props.isInterrupted)
  }
  if (props.isRunning) return runningState(id)
  if (props.output === undefined && !props.isInterrupted) {
    // [SP_VIS_02_18] No output and not running: a queued call, or a row a compaction returned without its result
    // after a resume. Only its file can tell; no file keeps the running state (an input drawn into memory would hide a later refusal).
    const ctx = contextOf($, signal)
    const filed = await cards.load(id, async () => fileCard(ctx, await ctx.folder(), id))
    return filed ? recordState(filed, false) : runningState(id)
  }
  const loaded = await cards.load(id, () => loadCard(contextOf($, signal), id, props.input, props.isInterrupted))
  return loaded ? recordState(loaded, props.isInterrupted) : runningState(id)
}

/** [SP_VIS_02_14] A view picked on a card: the stream keeps it for its call; a card's record is written when it is the file's. */
function pickView($: EngineInterface, id: string, view: View): void {
  const stream = streams.get(id)
  if (stream && !stream.called) {
    stream.view = view
    $.ui.invalidate('ui.render')
    return
  }
  const entry = cards.get(id)
  if (!entry) return
  const picked = withView(entry, view, Date.now())
  if (picked === entry) return
  cards.set(id, picked)
  $.ui.invalidate('ui.render')
  if (!picked.saved) return
  const ctx = contextOf($, new AbortController().signal)
  void (async () => {
    const folder = await ctx.folder()
    if ('dir' in folder) await saveRecord(ctx.io, folder.dir, picked.record, chains)
    else $.ui.log(`visual: view of vis:${id8(id)} not saved: ${folder.reason}`, { to: 'debug' })
  })().catch((err: unknown) => {
    $.ui.log(`visual: view of vis:${id8(id)} not saved: ${err instanceof Error ? err.message : String(err)}`, { to: 'debug' })
  })
}

/** [SP_VIS_02_14] The actions past the views come in phase 8 (plan): a press leaves one debug line. */
function pressAction($: EngineInterface, id: string, role: ActionRole): void {
  $.ui.log(`visual: ${role} on vis:${id8(id)} is not wired yet (plan phase 8)`, { to: 'debug' })
}

/** [SP_VIS_04_01] The end of the main agent's turn: each stream no call took becomes an `interrupted` record. */
async function endStreams($: EngineInterface, left: readonly StreamEntry[]): Promise<void> {
  if (left.length === 0) return
  const ctx = contextOf($, new AbortController().signal)
  const folder = await ctx.folder()
  if ('reason' in folder) $.ui.log(`visual: interrupted records not saved: ${folder.reason}`, { to: 'debug' })
  for (const entry of left) {
    const record = interruptedRecord(entry, Date.now())
    if (!record) continue
    cards.set(entry.id, { record, picture: entry.picture, saved: 'dir' in folder })
    if ('dir' in folder) await saveRecord(ctx.io, folder.dir, record, chains)
  }
  $.ui.invalidate('ui.render')
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    try {
      await $.tool.register(SHOW_TOOL)
      await $.tool.register(EXPORT_TOOL)
    } catch (err) {
      $.ui.log(`visual: tools not registered: ${err instanceof Error ? err.message : String(err)}`, { to: 'debug' })
    }
    return next(e)
  })

  // [SP_VIS_02_01] `show` answers itself, ahead of the permission check: it writes nothing into the project.
  on('tool.call', { tool: 'mcp__visual__show' }, async ($, e, next) => {
    const t0 = performance.now()
    const stream = streams.get(e.tool_use_id)
    if (stream) stream.called = true
    const call = { id: e.tool_use_id, input: e as Record<string, unknown>, startedAt: stream?.startedAt, view: stream?.view }
    // [SP_VIS_04_01] The stream goes whatever the call gives, a thrown `internal` too: the card then reads the output.
    try {
      const out = await show(call, contextOf($, next.signal))
      const refusal = out.record ? null : refusalOf(out.text)
      if (out.record) {
        const picture = out.drawing && out.tree ? { drawing: out.drawing, tree: out.tree, alt: out.record.alt } : null
        // An abandoned call wrote no record (§02_01): its card keeps a view change in memory only.
        cards.set(e.tool_use_id, { record: out.record, picture, saved: !next.signal.aborted })
      } else if (refusal !== null) {
        cards.set(e.tool_use_id, refusedCard(e.tool_use_id, refusal, e, Date.now()))
      }
      $.ui.log(`visual: show vis:${id8(e.tool_use_id)} ${out.record?.stage ?? 'refused'} in ${Math.round(performance.now() - t0)} ms`, { to: 'debug' })
      return { result: out.text }
    } finally {
      streams.delete(e.tool_use_id)
      $.ui.invalidate('ui.render')
    }
  }).catch(($, e, next) => ({ result: `${refusalPrefix('drawn')}internal: ${next.error.kind}` }))

  // [SP_VIS_02_06] The main agent's chunks: `show` streams are recorded; the cards draw them on a redraw.
  on('turn.step', async function* ($, e, next) {
    const stream = next(e)
    const open = new Map<number, StreamEntry>()
    for await (const chunk of stream) {
      // Recorded before the host takes the chunk, so a render of its row already finds the stream.
      const due = e.agentId === undefined && streams.chunk(open, chunk, Date.now())
      yield chunk
      if (due) $.ui.invalidate('ui.render')
    }
    return await stream.result
  })

  // [SP_VIS_04_01] A turn of the main agent ended: its streams with no call become `interrupted` records.
  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      await endStreams($, streams.endTurn()).catch((err: unknown) => {
        $.ui.log(`visual: interrupted records not saved: ${err instanceof Error ? err.message : String(err)}`, { to: 'debug' })
      })
    }
    return next(e)
  })

  // [SP_VIS_02_12] The card under a `show` row: the host's row, then the card.
  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    if (e.props.tool !== SHOW_NAME) return next(e)
    const row = await next(e)
    const state = await cardState($, e.props, next.signal)
    const handlers: CardHandlers = {
      view: view => pickView($, state.id, view),
      action: role => pressAction($, state.id, role),
    }
    let kit: CardKit
    if (e.surface === 'vscode' || e.surface === 'desktop' || e.surface === 'mobile') {
      const { Box, Text, Button, Markdown, Code, Svg } = $.ui.resolve(e)
      kit = { Box, Text, Button, Markdown, Code, Svg }
    } else {
      const { Box, Text, Button, Markdown, Code } = $.ui.resolve(e)
      kit = { Box, Text, Button, Markdown, Code }
    }
    const { Box } = kit
    return (
      <Box flexDirection="column">
        {row}
        {cardBody(kit, state, handlers)}
      </Box>
    )
  })

  // [SP_VIS_02_02] [SP_VIS_DEC_10] `export` replaces a file of the project: it answers once the call is allowed.
  on('tool.run', { tool: 'mcp__visual__export' }, async ($, e, next) => {
    const out = await exportPicture({ id: e.tool_use_id, input: e as Record<string, unknown> }, contextOf($, next.signal))
    return { result: out.text }
  }).catch(($, e, next) => ({ result: `${refusalPrefix('exported')}internal: ${next.error.kind}` }))
}
