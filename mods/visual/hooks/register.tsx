import type { EngineInterface, Register, ResolveInput } from 'claude-code'
import { Programs } from './converters'
import { exportPicture, type ExportContext } from './export'
import { id8 } from './model'
import { act, resumePage, visualCommand } from './places/actions'
import { cardBody, type CardKit } from './places/card'
import { cardState, endTurn, settleShow } from './places/cards'
import { paneState } from './places/gallery'
import { refreshPage } from './places/page'
import { paneBody } from './places/pane'
import { PlacesMemory, type PlacesIO } from './places/port'
import { COMMAND, PANE_ID, PANE_TITLE } from './places/texts'
import { refusalPrefix } from './result'
import type { SessionIO } from './session/port'
import { SessionMemory } from './session/state'
import { internalText, runOp, SESSION_TOOL } from './session/tool'
import { show } from './show'
import { Chains, firstLine, type Folder, type HostIO, messageOf, openFolder, readOrMissing } from './store'
import { SHOW_NAME, type StreamEntry } from './streams'
import { EXPORT_TOOL, SHOW_TOOL } from './tools'

// [PL_VIS_P6] [PL_VIS_P7] [PL_VIS_P8] [PL_VIS_P9] Binding only: the tools `show` (answered at `tool.call`,
// [SP_VIS_02_01]) and `export` (answered at `tool.run`, after the host's permission check,
// [SP_VIS_DEC_10]), the streams of `show` (`turn.step`, `turn.complete`, [SP_VIS_02_06]), the card under a
// `show` row and the pane (`ui.render`, [SP_VIS_02_12], [SP_VIS_02_13]), the command `/visual`
// ([SP_VIS_02_17]), the page server's process and session check ([SP_VIS_02_15], [SP_VIS_02_18]), and the
// ports bound to `$`. The logic lives in show.ts, export.ts, converters.ts, store.ts, streams.ts and places/
// (rule STRUCT-02).
// [PL_SESS_P1] [SP_SESS_01_03] The session view part, when `userConfig.sessionView` is on: the tool
// `session_view` (registered at `session.start`, answered at `tool.call`) and the loading of the session's
// state; its logic lives in session/.

/** The module's memory: prepared session folders, installed programs, the write chains, the places' memory. */
const prepared = new Set<string>()
const programs = new Programs()
const chains = new Chains()
const mem = new PlacesMemory()
/** [SP_SESS_01_08] The session view part's memory: the loaded session's state, its chain and write queues. */
const sess = new SessionMemory()
/** [SP_VIS_02_15] The places' port of `session.start`: the page server's loop lives on it (PageHost.loop). */
let lifePlaces: PlacesIO | null = null

/** [SP_VIS_01_04] The host's file system and commands as the tools use them. */
function hostIO($: EngineInterface): HostIO {
  return {
    read: (path, head) => readOrMissing(
      () => (head === undefined ? $.fs.read(path) : $.fs.read(path, { length: head })).then(text => (typeof text === 'string' ? text : null)),
      () => $.fs.exists(path),
    ),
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

/** The context of one operation: the session folder is taken once (rule CONC-01); `signal` is a tool call's `next.signal`. */
function contextOf($: EngineInterface, signal: AbortSignal): ExportContext {
  const io = hostIO($)
  let folder: ReturnType<ExportContext['folder']> | null = null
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

/** [PL_SESS_P1] The session view part's port: the host and the session folder, taken once per operation (rule CONC-01). */
function sessionIO($: EngineInterface): SessionIO {
  let folder: Promise<Folder> | null = null
  const io = hostIO($)
  return {
    host: io,
    folder: () => (folder ??= (async () => openFolder(io, await $.env.get('HOME'), await $.session.id(), prepared))()
      .catch((err: unknown) => ({ reason: `the session folder is unknown: ${err instanceof Error ? err.message : String(err)}` }))),
  }
}

/** [SP_SESS_02_06] Reads the session's state on a session start or switch; a failure leaves one debug line (rule ERR-01). */
function loadSession($: EngineInterface): void {
  const io = sessionIO($)
  io.folder()
    .then(folder => ('dir' in folder
      ? sess.chain(() => sess.ready(io.host, folder.dir))
      : $.ui.log(`visual: session view state not loaded: ${folder.reason}`, { to: 'debug' })))
    .catch((err: unknown) => {
      $.ui.log(`visual: session view state not loaded: ${err instanceof Error ? err.message : String(err)}`, { to: 'debug' })
    })
}

/** [SP_VIS_02_14] The places' port bound to `$`; a redraw also queues the page's snapshot ([SP_VIS_02_15]). */
function placesIO($: EngineInterface): PlacesIO {
  const io: PlacesIO = {
    context: signal => contextOf($, signal ?? new AbortController().signal),
    root: () => projectRoot($),
    invalidate: () => {
      $.ui.invalidate('ui.render')
      refreshPage(io, mem).catch((err: unknown) => {
        $.ui.log(`visual: page snapshot not saved: ${err instanceof Error ? err.message : String(err)}`, { to: 'debug' })
      })
    },
    openPane: async () => {
      // A rejection (the pane held by another mod, review of phase 8, F4) is the port's `placed: false`.
      try {
        const opened = await $.ui.open({ id: PANE_ID, title: PANE_TITLE })
        return opened.isPlaced ? { placed: true } : { placed: false, reason: opened.reason }
      } catch (err) {
        return { placed: false, reason: firstLine(messageOf(err)) || 'the host refused' }
      }
    },
    submit: async text => {
      const r = await $.prompt.submit({ text })
      return r.drop === undefined ? {} : { drop: r.drop }
    },
    fill: async text => {
      const r = await $.prompt.fill({ text, mode: 'append' })
      return r.isFilled ? { filled: true } : { filled: false, reason: r.refusal ?? 'the prompt box did not take the draft' }
    },
    later: (ms, fn) => {
      $.clock.after(ms, fn)
    },
    now: () => Date.now(),
    debug: text => $.ui.log(text, { to: 'debug' }),
    page: {
      spawn: argv => $.process.spawn({ argv }),
      root: $.plugin.root,
      random: () => crypto.getRandomValues(new Uint8Array(16)),
      loop: () => lifePlaces ?? io,
    },
  }
  return io
}

/** [SP_VIS_02_18] The page's session check; a failure leaves one debug line (rule ERR-01). */
function checkPage($: EngineInterface): void {
  resumePage(placesIO($), mem).catch((err: unknown) => {
    $.ui.log(`visual: page session check failed: ${err instanceof Error ? err.message : String(err)}`, { to: 'debug' })
  })
}

/** [SP_VIS_02_11] The elements a card and the pane draw with: `Svg` only where the surface draws it. */
function kitOf($: EngineInterface, e: ResolveInput): CardKit {
  if (e.surface === 'vscode' || e.surface === 'desktop' || e.surface === 'mobile') {
    const { Box, Text, Button, Markdown, Code, Input, Select, Svg } = $.ui.resolve(e)
    return { Box, Text, Button, Markdown, Code, Input, Select, Svg }
  }
  const { Box, Text, Button, Markdown, Code, Input, Select } = $.ui.resolve(e)
  return { Box, Text, Button, Markdown, Code, Input, Select, terminal: e.surface === 'terminal' }
}

/** [SP_VIS_02_14] A press: the work starts and the handler returns; a failure leaves one debug line (rule ERR-01). */
function pressOf($: EngineInterface): (action: Parameters<typeof act>[2]) => void {
  const io = placesIO($)
  return action => {
    act(io, mem, action).catch((err: unknown) => {
      $.ui.log(`visual: ${action.kind} failed: ${err instanceof Error ? err.message : String(err)}`, { to: 'debug' })
    })
  }
}

export const register: Register = (on, options) => {
  // [SP_SESS_01_03] Read once per load of the module; off, the part registers nothing and writes nothing.
  const sessionOn = options.sessionView === true

  on('session.start', async ($, e, next) => {
    lifePlaces = placesIO($)
    try {
      await $.tool.register(SHOW_TOOL)
      await $.tool.register(EXPORT_TOOL)
      await $.command.register({ ...COMMAND })
      if (sessionOn) await $.tool.register(SESSION_TOOL)
    } catch (err) {
      $.ui.log(`visual: tools or command not registered: ${err instanceof Error ? err.message : String(err)}`, { to: 'debug' })
    }
    checkPage($)
    if (sessionOn) loadSession($)
    return next(e)
  })

  // [SP_VIS_02_18] [SP_SESS_02_06] `/clear` and `/resume` raise no `session.start`: the main agent's turn checks the session.
  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      checkPage($)
      if (sessionOn) loadSession($)
    }
    return next(e)
  })

  // [SP_SESS_02_01] `session_view` answers itself, ahead of the permission check, as `show` does: it writes only
  // into the mod's session folder, nothing into the project ([SP_VIS_DEC_10]). A refusal is an error result.
  if (sessionOn) {
    on('tool.call', { tool: 'mcp__visual__session_view' }, async ($, e, next) => {
      const out = await runOp(sessionIO($), sess, e as Record<string, unknown>, () => next.signal.aborted)
      return out.refused ? { deny: out.text } : { result: out.text }
    }).catch(($, e, next) => ({ deny: internalText(e, next.error.kind) }))
  }

  // [SP_VIS_02_01] `show` answers itself, ahead of the permission check: it writes nothing into the project.
  on('tool.call', { tool: 'mcp__visual__show' }, async ($, e, next) => {
    const t0 = performance.now()
    const io = placesIO($)
    const stream = mem.streams.get(e.tool_use_id)
    if (stream) stream.called = true
    const input = e as Record<string, unknown>
    // [SP_VIS_04_01] The stream goes whatever the call gives, a thrown `internal` too: the card then reads the output.
    try {
      const out = await show({ id: e.tool_use_id, input, startedAt: stream?.startedAt, view: stream?.view, openPane: () => io.openPane() }, io.context(next.signal))
      settleShow(io, mem, e.tool_use_id, input, out, next.signal.aborted)
      $.ui.log(`visual: show vis:${id8(e.tool_use_id)} ${out.record?.stage ?? 'refused'} in ${Math.round(performance.now() - t0)} ms`, { to: 'debug' })
      return { result: out.text }
    } finally {
      mem.streams.delete(e.tool_use_id)
      io.invalidate()
    }
  }).catch(($, e, next) => ({ result: `${refusalPrefix('drawn')}internal: ${next.error.kind}` }))

  // [SP_VIS_02_06] The main agent's chunks: `show` streams are recorded; the cards draw them on a redraw.
  on('turn.step', async function* ($, e, next) {
    const stream = next(e)
    const open = new Map<number, StreamEntry>()
    for await (const chunk of stream) {
      // Recorded before the host takes the chunk, so a render of its row already finds the stream.
      const due = e.agentId === undefined && mem.streams.chunk(open, chunk, Date.now())
      yield chunk
      if (due) $.ui.invalidate('ui.render')
    }
    return await stream.result
  })

  // [SP_VIS_04_01] A turn of the main agent ended: its streams with no call become `interrupted` records.
  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      await endTurn(placesIO($), mem).catch((err: unknown) => {
        $.ui.log(`visual: interrupted records not saved: ${err instanceof Error ? err.message : String(err)}`, { to: 'debug' })
      })
    }
    return next(e)
  })

  // [SP_VIS_02_12] The card under a `show` row: the host's row, then the card.
  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    if (e.props.tool !== SHOW_NAME) return next(e)
    const row = await next(e)
    const state = await cardState(placesIO($), mem, e.props, next.signal)
    const kit = kitOf($, e)
    const { Box } = kit
    return (
      <Box flexDirection="column">
        {row}
        {cardBody(kit, state, { act: pressOf($), place: 'card' })}
      </Box>
    )
  })

  // [SP_VIS_02_13] The pane `Visualizations`.
  on('ui.render', { component: 'Pane', requestId: PANE_ID }, async ($, e, next) => {
    const state = await paneState(placesIO($), mem)
    return paneBody(kitOf($, e), state, { act: pressOf($), place: 'pane' })
  })

  // [SP_VIS_02_17] `/visual [page | stop]`.
  on('command.run', { command: 'visual' }, async ($, e, next) => ({ text: await visualCommand(placesIO($), mem, e.args) }))

  // [SP_VIS_02_02] [SP_VIS_DEC_10] `export` replaces a file of the project: it answers once the call is allowed.
  on('tool.run', { tool: 'mcp__visual__export' }, async ($, e, next) => {
    const out = await exportPicture({ id: e.tool_use_id, input: e as Record<string, unknown> }, contextOf($, next.signal))
    return { result: out.text }
  }).catch(($, e, next) => ({ result: `${refusalPrefix('exported')}internal: ${next.error.kind}` }))
}
