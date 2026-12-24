// [PL_LIM_P4] [SP_LIM_02_01] The binding of the usage-limits mod: the port over `$` and the hooks. Every decision lives in a
// module with tests (STRUCT-02). Each hook lets the event go on: a failure of the mod takes no prompt, result or subagent
// away from the host, it leaves a debug line (ERR-01); `next(e)` of a `.catch` is replay-safe.

import type { EngineInterface, Register } from 'claude-code'
import {
  agentEnds, agentResult, agentStarts, armNow, begins, type HostPort, mainResult, measured, newMemory, promptComes, spawnRule, storeOf, toolIO, turnBegins, turnEnds,
} from './events'
import { errorText, type StateIO, sweepSessions } from './state'
import { COMMAND_FAILED, COMMAND_SPEC, INTERNAL, TOOL_SPEC, WAIT_STEP_S } from './texts'
import { ownVerdict, runCall, runCommand, type Verdict } from './tool'

const WORKING: ReadonlySet<string> = new Set(['pending', 'running', 'waiting'])

function filesOf($: EngineInterface): StateIO {
  const absent = <T>(path: string, fallback: T) => async (err: unknown): Promise<T> => {
    if (await $.fs.exists(path).then(e => !e, () => false)) return fallback
    throw err
  }
  return {
    read: path => $.fs.read(path).catch(absent(path, null)),
    // whole or not at all, and the owner's alone
    write: async (path, text) => {
      const r = await $.process.run(
        ['sh', '-c', 'umask 077 && mkdir -p "$(dirname "$1")" && cat > "$1.tmp.$$" && mv -f "$1.tmp.$$" "$1"', 'sh', path], { stdin: text })
      if (r.exitCode !== 0) throw new Error(r.stderr.trim() || `exit ${r.exitCode}`)
    },
    list: dir => $.fs.list(dir).then(es => es.filter(e => e.kind === 'file').map(e => ({ name: e.name, mtimeMs: e.mtimeMs })), absent(dir, [])),
    remove: async path => {
      await $.process.run(['rm', '-f', '--', path])
    },
    now: () => Date.now(),
    debug: line => $.ui.log(line, { to: 'debug' }),
  }
}

function hostOf($: EngineInterface): HostPort {
  const debug = (line: string): void => $.ui.log(line, { to: 'debug' })
  return {
    now: () => Date.now(),
    session: () => $.session.id(),
    root: async () => {
      const home = (await $.env.get('HOME'))?.replace(/\/+$/, '')
      return home ? `${home}/.claude/usage-limits` : null
    },
    files: filesOf($),
    usage: async () => (await $.session.usage()).rateLimits,
    agents: () =>
      $.agent.list().then(
        list => list.map(a => ({ id: a.id, name: a.name ?? null, description: a.description, working: WORKING.has(a.status) })),
        (err: unknown) => {
          debug(`usage-limits: agents: ${errorText(err)}`)
          return null
        },
      ),
    idle: async () => (await $.session.info()).state?.status === 'idle',
    submit: async text => (await $.prompt.submit({ text })).drop ?? null,
    after: (ms, run) => {
      const timer = $.clock.after(ms, run)
      return () => timer.cancel()
    },
    pause: async () => {
      await $.process.run(['sleep', String(WAIT_STEP_S)])
    },
    // [SP_LIM_01_06] the token of the process, set once, and the pid of `claude`, the parent of the command's shell
    identity: async () => {
      try {
        let token = await $.env.get('USAGE_LIMITS_HOST')
        if (!token) {
          token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
          await $.env.set('USAGE_LIMITS_HOST', token)
        }
        const ran = await $.process.run(['sh', '-c', 'echo $PPID'])
        const pid = ran.stdout.trim()
        return ran.exitCode === 0 && /^\d+$/.test(pid) ? `${token}:${pid}` : null
      } catch (err) {
        debug(`usage-limits: identity: ${errorText(err)}`)
        return null
      }
    },
    log: line => $.ui.log(line),
    debug,
  }
}

/** A step of the mod beside an event: its failure is a debug line and `undefined`. */
async function step<T>(host: HostPort, label: string, work: () => Promise<T>): Promise<T | undefined> {
  try {
    return await work()
  } catch (err) {
    host.debug(`usage-limits: ${label}: ${errorText(err)}`)
    return undefined
  }
}

export const register: Register = (on, options) => {
  // read once per load of the module (SP_LIM_02_01)
  const mem = newMemory(options.autoContinue !== false)

  on('session.start', async ($, e, next) => {
    const host = hostOf($)
    await step(host, 'tool', async () => void (await $.tool.register(TOOL_SPEC as never)))
    await step(host, 'command', async () => void (await $.command.register(COMMAND_SPEC as never)))
    mem.process.interactive = e.isInteractive
    await step(host, 'start', () => begins(mem, host))
    void step(host, 'sweep', async () => {
      const root = await host.root()
      if (root !== null) await sweepSessions(host.files, root, await host.session())
    })
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    const host = hostOf($)
    await step(host, 'measure', async () => measured(mem, host, await storeOf(mem, host), e.rateLimits))
    return next(e)
  })

  on('session.state', async ($, e, next) => {
    const host = hostOf($)
    if (e.status === 'idle') await step(host, 'idle', () => armNow(mem, host))
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    const host = hostOf($)
    const coming = await step(host, 'prompt', () => promptComes(mem, host, { origin: e.origin.kind, text: e.text, starts: e.turnId === undefined }))
    if (coming === undefined) return next(e)
    const r = await next(coming.context.length === 0 ? e : { ...e, context: [...(e.context ?? []), ...coming.context] })
    await step(host, 'prompt answered', () => coming.answered(r.drop === undefined))
    return r
  }).catch(($, e, next) => next(e))

  on('turn.start', async ($, e, next) => {
    const host = hostOf($)
    if (e.agentId === undefined) await step(host, 'turn start', () => turnBegins(mem, host, e.text))
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const host = hostOf($)
    const r = await next(e)
    const id = e.agentId
    await step(host, 'turn end', () => (id === undefined ? turnEnds(mem, host, e.reason) : agentEnds(mem, host, id)))
    return r
  })

  on('agent.spawn', async ($, e, next) => {
    const host = hostOf($)
    const rule = spawnRule(mem, e.resume !== undefined)
    const r = await next(rule === null ? e : { ...e, prompt: `${e.prompt}\n\n${rule}` })
    const id = r.agentId
    if (id !== undefined) await step(host, 'spawn', () => agentStarts(mem, host, id, { name: e.name ?? null, description: e.description }))
    return r
  }).catch(($, e, next) => next(e))

  on('agent.report', async ($, e, next) => {
    const host = hostOf($)
    await step(host, 'report', () => agentEnds(mem, host, e.agentId))
    return next(e)
  }).catch(($, e, next) => next(e))

  // [SP_LIM_02_04] [SP_LIM_02_05] a result is the safe moment to tell the agent
  on('tool.call', async ($, e, next) => {
    const host = hostOf($)
    const r = await next(e)
    if (r.deny !== undefined) return r
    const id = e.agentId
    const text = await step(host, 'result', () => (id === undefined ? mainResult(mem, host) : agentResult(mem, host, id)))
    return text === null || text === undefined ? r : { ...r, context: [...(r.context ?? []), text] }
  }).catch(($, e, next) => next(e))

  on('tool.check', { tool: 'mcp__usage-limits__limits' }, async ($, e, next) => ownVerdict((await next(e)) as Verdict) as never).catch(($, e, next) => next(e))

  on('tool.run', { tool: 'mcp__usage-limits__limits' }, async ($, e, next) => {
    const host = hostOf($)
    const text = await step(host, 'tool', async () =>
      runCall(await toolIO(mem, host), await storeOf(mem, host), e as unknown as Record<string, unknown>, () => next.signal.aborted))
    return { result: text ?? INTERNAL } as never
  }).catch(() => ({ result: INTERNAL }) as never)

  on('command.run', { command: 'limits' }, async ($, e) => {
    const host = hostOf($)
    const text = await step(host, 'command', async () => runCommand(await toolIO(mem, host), await storeOf(mem, host), e.args ?? ''))
    return { text: text ?? COMMAND_FAILED } as never
  }).catch(() => ({ text: COMMAND_FAILED }) as never)
}
