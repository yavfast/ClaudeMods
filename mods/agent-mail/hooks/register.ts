// [PL_MAIL_P6] [SP_MAIL_02_01] The binding of the agent-mail mod: the ports over `$` and the hooks. Every decision lives
// in a module with tests (STRUCT-02). A failure of the mod takes no prompt, call or message away from the host: it
// leaves a debug line (ERR-01) and the event goes on as it came; only a triage session's rights check answers `deny`
// when it fails.

import type { EngineInterface, Register } from 'claude-code'
import { type DeclarationIO, type DeclarationReader, declarationReader } from './declaration'
import {
  checkFailed, type EventIO, type EventState, hostIdles, lightVerdict, newEventState, promptComes, received, sessionStarts, toolResulted, toolRuns, triageChecked, turnBegins, turnEnds,
} from './events'
import { type BoxLocks, boxLocks, type LockIO } from './lock'
import { type HostIO, type Inbound, type Mail, type Memory, newMemory } from './memory'
import type { Verdict } from './policy'
import { liveSessions, type RegistryIO } from './registry'
import { exeOf, hasNamedValues, inboundOf, roleOf } from './role'
import { errorText, type StoreIO } from './store'
import { INTERNAL, TOOL_SPEC } from './texts'
import type { Path } from './types'

/** The ports whose calls go through `$` of the event at hand. */
type Files = { store: StoreIO; lock: LockIO; decl: DeclarationIO }

/** What one load of the module keeps: the memory, and the pieces that must be one per process. */
type Shared = {
  mem: Memory
  st: EventState
  files: Files | null
  /** One chain of work under a mailbox lock per process (SP_MAIL_01_09). */
  locks: BoxLocks
  declaration: DeclarationReader
  /** The canonical path of each project root the process saw. */
  roots: Map<string, Path>
  /** The own session's name, as the registry last gave it. */
  name: string | null
  exe: string | null
  skills: Path[] | null
  model: string | null
}

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789'

function debugOf($: EngineInterface): (line: string) => void {
  return line => $.ui.log(line, { to: 'debug' })
}

async function ok($: EngineInterface, argv: string[], stdin?: string): Promise<boolean> {
  try {
    return (await $.process.run(argv, stdin === undefined ? undefined : { stdin })).exitCode === 0
  } catch {
    return false
  }
}

function filesOf($: EngineInterface): Files {
  const debug = debugOf($)
  const absent = <T>(path: string, fallback: T) => async (err: unknown): Promise<T> => {
    if (await $.fs.exists(path).then(e => !e, () => false)) return fallback
    throw err
  }
  const read = (path: string): Promise<string | null> => $.fs.read(path).catch(absent(path, null))
  return {
    store: {
      read,
      // whole or not at all, and the owner's alone
      // The text never goes to a process: the host's security plugin checks what a plugin hands a shell as a Bash call,
      // and refused a letter whose text holds commands (live run L3). An empty file of the owner's first, then the text
      // through `$.fs`, then the rename.
      write: async (path, text) => {
        const tmp = `${path}.tmp.${Date.now().toString(36)}${Math.floor(Math.random() * 1e9).toString(36)}`
        const made = await $.process.run(['sh', '-c', 'umask 077 && mkdir -p -- "$(dirname -- "$1")" && : > "$1"', 'sh', tmp])
        if (made.exitCode !== 0) throw new Error(made.stderr.trim() || `exit ${made.exitCode}`)
        try {
          await $.fs.write(tmp, text)
          const moved = await $.process.run(['mv', '-f', '--', tmp, path])
          if (moved.exitCode !== 0) throw new Error(moved.stderr.trim() || `exit ${moved.exitCode}`)
        } catch (e) {
          await ok($, ['rm', '-f', '--', tmp])
          throw e
        }
      },
      list: dir => $.fs.list(dir).then(es => es.map(e => e.name), absent(dir, [])),
      rename: (from, to) => ok($, ['mv', '-f', '--', from, to]),
      remove: path => ok($, ['rm', '-f', '--', path]),
      random: n => Array.from({ length: n }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join(''),
      now: () => Date.now(),
      debug,
    },
    lock: {
      lock: path => ok($, ['sh', '-c', 'umask 077 && mkdir -p -- "$(dirname -- "$1")" && mkdir -- "$1"', 'sh', path]),
      mtime: path => $.fs.stat(path).then(st => st.mtimeMs, () => undefined),
      // never over an existing `to`: mv would move into the folder
      rename: (from, to) => ok($, ['sh', '-c', '[ ! -e "$2" ] && mv -- "$1" "$2"', 'sh', from, to]),
      remove: path => ok($, ['rm', '-rf', '--', path]),
      note: async (path, text) => void (await $.fs.write(path, text).catch(() => undefined)),
      sleep: async ms => void (await ok($, ['sleep', String(ms / 1000)])),
      now: () => Date.now(),
      debug,
    },
    decl: {
      stat: path => $.fs.stat(path).then(st => ({ size: st.size, mtimeMs: st.mtimeMs }), () => null),
      read,
    },
  }
}

/** The host's registry of sessions (plugin-hooks 108): a file per process. */
function registryOf($: EngineInterface, home: string): RegistryIO {
  const dir = `${home}/.claude/sessions`
  return {
    rows: async () => {
      const names = (await $.fs.list(dir)).filter(e => e.name.endsWith('.json')).map(e => e.name)
      return Promise.all(
        names.map(async name => {
          try {
            return JSON.parse(await $.fs.read(`${dir}/${name}`)) as unknown
          } catch {
            return null
          }
        }),
      )
    },
    alive: async pids => {
      if (pids.length === 0) return new Set<number>()
      const r = await $.process.run(['sh', '-c', 'for p in "$@"; do kill -0 "$p" 2>/dev/null && echo "$p"; done; true', 'sh', ...pids.map(String)])
      if (r.exitCode !== 0) throw new Error(r.stderr.trim() || `exit ${r.exitCode}`)
      return new Set(r.stdout.split('\n').map(Number).filter(n => n > 0))
    },
    debug: debugOf($),
  }
}

async function canonical($: EngineInterface, path: string): Promise<Path | null> {
  try {
    const r = await $.process.run(['sh', '-c', 'cd -- "$1" 2>/dev/null && pwd -P', 'sh', path])
    const out = r.stdout.trim()
    return r.exitCode === 0 && out.startsWith('/') ? out : null
  } catch {
    return null
  }
}

function hostOf($: EngineInterface, shared: Shared, home: string, session: string): HostIO {
  const debug = debugOf($)
  return {
    session: () => session,
    sessionName: () => shared.name,
    live: async () => {
      const live = await liveSessions(registryOf($, home))
      if (!live.unreadable) shared.name = live.sessions.find(r => r.session === session)?.name ?? shared.name
      return live
    },
    send: async (to, text) => {
      try {
        return (await $.session.send({ to: { sessionId: to }, text })).isDelivered === true
      } catch (e) {
        debug(`agent-mail: send: ${errorText(e)}`)
        return false
      }
    },
    // [SP_MAIL_DEC_17] present, or unknown
    namedValues: async () => {
      try {
        return hasNamedValues((await $.state.get({ plugin: 'engine', key: 'plugins' })).value)
      } catch {
        return hasNamedValues(undefined)
      }
    },
    inbound: async (): Promise<Inbound | null> => {
      try {
        return inboundOf(await $.settings.read({ key: 'crossSessionInbound' }))
      } catch (e) {
        debug(`agent-mail: setting: ${errorText(e)}`)
        return null
      }
    },
    run: async argv => {
      try {
        const r = await $.process.run(argv)
        return { exitCode: r.exitCode, stderr: r.stderr }
      } catch (e) {
        return { exitCode: -1, stderr: errorText(e) }
      }
    },
    // the host's own binary: the parent of the command's shell
    exe: async () => {
      if (shared.exe !== null) return shared.exe
      try {
        const r = await $.process.run(['sh', '-c', 'readlink /proc/$PPID/exe'])
        shared.exe = exeOf(r.exitCode, r.stdout)
      } catch {
        // falls to the name on PATH
      }
      return shared.exe ?? 'claude'
    },
    folder: path => canonical($, path),
    triageModel: () => shared.model,
    log: line => $.ui.log(line),
    debug,
  }
}

/** The ports of one event; null when the home folder or the project root is unknown. */
async function mailOf($: EngineInterface, shared: Shared): Promise<Mail | null> {
  shared.files = filesOf($)
  const home = (await $.env.get('HOME'))?.replace(/\/+$/, '')
  const raw = await $.session.root()
  if (!home || !raw) return null
  let own = shared.roots.get(raw)
  if (own === undefined) {
    own = (await canonical($, raw)) ?? raw.replace(/(.)\/+$/, '$1')
    shared.roots.set(raw, own)
  }
  const session = await $.session.id()
  return { root: `${home}/.claude/agent-mail`, own, store: shared.files.store, locks: shared.locks, host: hostOf($, shared, home, session), declaration: shared.declaration, mem: shared.mem }
}

function eventsOf($: EngineInterface, shared: Shared): EventIO {
  const debug = debugOf($)
  return {
    submit: async text => (await $.prompt.submit({ text })).drop === undefined,
    after: (ms, run) => {
      $.clock.after(ms, () => void run().catch((e: unknown) => debug(`agent-mail: deferred: ${errorText(e)}`)))
    },
    idle: async () => (await $.session.info()).state?.status === 'idle',
    resumed: async () => (await $.session.messages()).length > 0,
    // the person's skills folder and where each of its skills really lies (a skill may be a link)
    skills: async () => {
      if (shared.skills !== null) return shared.skills
      const home = (await $.env.get('HOME'))?.replace(/\/+$/, '')
      const config = await $.env.get('CLAUDE_CONFIG_DIR')
      const dir = config?.startsWith('/') ? `${config.replace(/\/+$/, '')}/skills` : home ? `${home}/.claude/skills` : null
      if (dir === null) return []
      const r = await $.process.run(['sh', '-c', 'cd -- "$1" 2>/dev/null || exit 0; pwd -P; for d in */; do (cd -- "$d" 2>/dev/null && pwd -P); done; true', 'sh', dir])
      shared.skills = [...new Set(r.stdout.split('\n').filter(l => l.startsWith('/')))]
      return shared.skills
    },
  }
}

/** A step of the mod beside an event: its failure is a debug line and `undefined`. */
async function step<T>($: EngineInterface, label: string, work: () => Promise<T>): Promise<T | undefined> {
  try {
    return await work()
  } catch (err) {
    $.ui.log(`agent-mail: ${label}: ${errorText(err)}`, { to: 'debug' })
    return undefined
  }
}

export const register: Register = (on, options) => {
  const model = (options as { triageModel?: unknown }).triageModel
  const files = (): Files => {
    if (shared.files === null) throw new Error('agent-mail: no event bound the files yet')
    return shared.files
  }
  const shared: Shared = {
    mem: newMemory(),
    st: newEventState(),
    files: null,
    // the chain and the reader outlive an event, their calls go through the files of the event at hand
    locks: boxLocks({
      lock: p => files().lock.lock(p), mtime: p => files().lock.mtime(p), rename: (a, b) => files().lock.rename(a, b), remove: p => files().lock.remove(p),
      note: (p, t) => files().lock.note(p, t), sleep: ms => files().lock.sleep(ms), now: () => Date.now(), debug: line => files().lock.debug(line),
    }),
    declaration: declarationReader({ stat: p => files().decl.stat(p), read: p => files().decl.read(p) }),
    roots: new Map(),
    name: null,
    exe: null,
    skills: null,
    model: typeof model === 'string' && model.trim() !== '' ? model.trim() : null,
  }

  on('session.start', async ($, e, next) => {
    // the role first: a triage session's rights hold from here, whatever fails after (SP_MAIL_02_01)
    const launch = (await step($, 'launch variable', () => $.env.get('AGENT_MAIL_RUN'))) ?? ''
    shared.mem.role = roleOf(launch)
    await step($, 'tool', async () => void (await $.tool.register(TOOL_SPEC as never)))
    await step($, 'start', async () => {
      const mail = await mailOf($, shared)
      if (mail !== null) await sessionStarts(mail, eventsOf($, shared), shared.st, launch)
    })
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    const plan = await step($, 'prompt', async () => {
      const mail = await mailOf($, shared)
      return mail === null ? undefined : promptComes(mail, shared.st, { text: e.text, origin: e.origin.kind, starts: e.turnId === undefined })
    })
    if (plan === undefined || plan.kind === 'pass') return next(e)
    if (plan.kind === 'drop') return { drop: plan.reason }
    let entered = false
    try {
      const r = await next({ ...e, context: [...(e.context ?? []), ...plan.context] })
      entered = r.drop === undefined
      return r
    } finally {
      // a chain that failed is a prompt that did not enter: the letters and the news go back
      await step($, 'prompt settled', () => plan.settle(entered))
    }
  }).catch(($, e, next) => next(e))

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      await step($, 'turn start', async () => {
        const mail = await mailOf($, shared)
        if (mail !== null) turnBegins(mail)
      })
    }
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    if (e.agentId === undefined) {
      await step($, 'turn end', async () => {
        const mail = await mailOf($, shared)
        if (mail !== null) await turnEnds(mail, eventsOf($, shared), shared.st, { reason: e.reason, isAborted: e.isAborted, answer: e.answer })
      })
    }
    return r
  })

  // [SP_MAIL_02_01] the host is free: the letters and the news a turn left go now (plugin-hooks 139)
  on('session.state', async ($, e, next) => {
    await step($, 'state', async () => {
      const mail = await mailOf($, shared)
      if (mail !== null) hostIdles(mail, eventsOf($, shared), shared.st, e.status)
    })
    return next(e)
  })

  on('tool.check', async ($, e, next) => {
    const inner = (await next(e)) as unknown as Verdict
    const call = { tool: e.tool, input: e.input, isReadOnly: (e as { isReadOnly?: boolean }).isReadOnly }
    // a main session is judged from the verdict alone: no file is read for its calls
    const light = lightVerdict(shared.mem, call, inner)
    if (light !== null) return light as never
    const mail = await mailOf($, shared)
    return (mail === null ? checkFailed(shared.mem) ?? inner : await triageChecked(mail, eventsOf($, shared), call, inner)) as never
  }).catch(($, e, next) => (checkFailed(shared.mem) as never) ?? next(e))

  on('tool.run', { tool: 'mcp__agent-mail__mail' }, async ($, e) => {
    const answer = await step($, 'tool', async () => {
      const mail = await mailOf($, shared)
      return mail === null ? undefined : toolRuns(mail, shared.st, e, e.agentId !== undefined)
    })
    return (answer === undefined ? { result: INTERNAL, isError: true } : { result: answer.text, isError: !answer.ok }) as never
  }).catch(() => ({ result: INTERNAL, isError: true }) as never)

  // [SP_MAIL_02_08] a result of the main agent is the safe moment for the letters that came during its turn
  on('tool.call', async ($, e, next) => {
    const r = await next(e)
    if (shared.mem.deliver.length === 0) return r
    const text = await step($, 'result', async () => {
      const mail = await mailOf($, shared)
      return mail === null ? null : toolResulted(mail, { tool: e.tool, input: e, subagent: e.agentId !== undefined, denied: r.deny !== undefined })
    })
    // `toolResulted` gives no text for a refused call; the type needs the same said here
    return text === null || text === undefined || r.deny !== undefined ? r : { ...r, context: [...(r.context ?? []), text] }
  }).catch(($, e, next) => next(e))

  on('session.receive', async ($, e, next) => {
    if (e.agentId !== undefined) return next(e)
    const consumed = await step($, 'receive', async () => {
      const mail = await mailOf($, shared)
      return mail === null ? null : received(mail, eventsOf($, shared), shared.st, e.text)
    })
    return consumed === null || consumed === undefined ? next(e) : { consumed }
  })
}
