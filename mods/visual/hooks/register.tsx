import type { EngineInterface, Register } from 'claude-code'
import { Programs } from './converters'
import { exportPicture, type ExportContext } from './export'
import { id8 } from './model'
import { show, type ToolContext } from './show'
import { Chains, type HostIO, openFolder } from './store'
import { EXPORT_TOOL, SHOW_TOOL } from './tools'

// [PL_VIS_P6] Binding only: the tools `show` (answered at `tool.call`, [SP_VIS_02_01]) and `export`
// (answered at `tool.run`, after the host's permission check, [SP_VIS_DEC_10]), and the ports bound to `$`.
// The logic lives in show.ts, export.ts, converters.ts and store.ts. The card and the pane come in phases
// 7–8; until then a call shows the host's own row with the result text.

/** The module's memory: prepared session folders, installed programs, the write chains. */
const prepared = new Set<string>()
const programs = new Programs()
const chains = new Chains()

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
    folder: () => (folder ??= (async () => openFolder(io, await $.env.get('HOME'), await $.session.id(), prepared))()),
    programs,
    chains,
    aborted: () => signal.aborted,
    root: () => projectRoot($),
  }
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
    const out = await show({ id: e.tool_use_id, input: e as Record<string, unknown> }, contextOf($, next.signal))
    $.ui.invalidate('ui.render')
    $.ui.log(`visual: show vis:${id8(e.tool_use_id)} ${out.record?.stage ?? 'refused'} in ${Math.round(performance.now() - t0)} ms`, { to: 'debug' })
    return { result: out.text }
  }).catch(($, e, next) => ({ result: `visual: nothing drawn — internal: ${next.error.kind}` }))

  // [SP_VIS_02_02] [SP_VIS_DEC_10] `export` replaces a file of the project: it answers once the call is allowed.
  on('tool.run', { tool: 'mcp__visual__export' }, async ($, e, next) => {
    const out = await exportPicture({ id: e.tool_use_id, input: e as Record<string, unknown> }, contextOf($, next.signal))
    return { result: out.text }
  }).catch(($, e, next) => ({ result: `visual: nothing exported — internal: ${next.error.kind}` }))
}
