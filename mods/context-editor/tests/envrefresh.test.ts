import { expect, test } from 'claude-code/testing'
import type { CompleteResult } from '../hooks/helper'
import {
  due,
  newerHost,
  ENV_ALREADY,
  ENV_DEFERRED_MAX,
  ENV_LOCK_STALE_MS,
  ENV_NO_HOME,
  ENV_NOT_COLLECTED,
  ENV_POINTER_NONE,
  ENV_STARTED,
  ENV_USAGE,
  envCheck,
  environmentCommand,
  envMemory,
  machineDigest,
  machineFile,
  openSkill,
  parseProject,
  pointerFor,
  projectFile,
  refresh,
  refreshAndLog,
  rememberDescribed,
  sessionDigest,
  withPointer,
  type EnvIO,
  type EnvRead,
  type MachineInventory,
  type ProjectInventory,
  type SessionInventory,
} from '../hooks/environment'
import { AT, machine, project, ROOT, session } from './env-fixtures'

const DIR = '/home/u/.claude/context-editor/.environment'
const REPLY = '{"groups":[{"task":"Read files","items":[{"name":"Read","when":"a file"}]}]}'

// A machine's files and lock folders, shared by the processes of one test.
function disk() {
  return { files: new Map<string, string>(), locks: new Map<string, number>(), unreadable: new Set<string>() }
}

type Disk = ReturnType<typeof disk>

function env(d: Disk, over: Partial<EnvIO> & { replies?: CompleteResult[]; host?: string | undefined; current?: SessionInventory } = {}) {
  const logs: string[] = []
  const debugs: string[] = []
  const calls = { session: 0, machine: 0, model: 0 }
  const replies = over.replies ?? [{ text: REPLY, in: 1000, out: 200 }]
  const io: EnvIO = {
    dir: DIR,
    root: ROOT,
    files: {
      read: async p => {
        if (d.unreadable.has(p)) throw new Error('EACCES')
        return d.files.get(p) ?? null
      },
      write: async (p, t) => (d.files.set(p, t), true),
      move: async (a, b) => {
        const t = d.files.get(a)
        if (t === undefined) return false
        d.files.delete(a)
        d.unreadable.delete(a)
        d.files.set(b, t)
        return true
      },
      mkdir: async () => true,
    },
    lock: {
      lock: async p => (d.locks.has(p) ? false : (d.locks.set(p, AT), true)),
      mtime: async p => d.locks.get(p),
      rename: async (a, b) => {
        const t = d.locks.get(a)
        if (t === undefined || d.locks.has(b)) return false
        d.locks.delete(a)
        d.locks.set(b, t)
        return true
      },
      remove: async p => (d.locks.delete(p), true),
    },
    collectSession: async () => (calls.session++, { ok: over.current ?? session({ diskFreeMb: 40000 }) }),
    collectMachine: async () => (calls.machine++, { ok: machine() }),
    advice: { complete: async () => (calls.model++, replies.shift() ?? { failed: 'no more', in: 0, out: 0 }) },
    hostVersion: async () => ('host' in over ? over.host : '2.1.337'),
    log: l => logs.push(l),
    debug: l => debugs.push(l),
    now: () => AT,
    ...over,
  }
  return { io, logs, debugs, calls }
}

const ok = <T>(value: T): EnvRead<T> => ({ state: 'ok', value })
// the background refresh of the command and its line
const settle = async () => {
  for (let i = 0; i < 100; i++) await Promise.resolve()
}
const MISSING = { state: 'missing' } as const

function stored(d: Disk): ProjectInventory {
  const r = parseProject(d.files.get(projectFile(DIR, ROOT)) ?? null, ROOT)
  if (r.state !== 'ok') throw new Error(`project file ${r.state}`)
  return r.value
}

function advised(m: MachineInventory | null): ProjectInventory {
  const p = project()
  return {
    ...p,
    advice: { at: AT, host: p.host, session: sessionDigest(p), machine: machineDigest(m), groups: [{ task: 'Read files', items: [{ name: 'Read', kind: 'tool', when: 'a file' }] }] },
  }
}

// [SP_ENV_05_01] EnvCheck / Due
test('Due — усі випадки: parts missing or of another host → collect; advice missing or for other digests → advise; all equal → none', () => {
  const m = machine()
  const good = advised(m)
  expect(due(MISSING, MISSING, '2.1.337')).toEqual({ machine: true })
  expect(due(ok(good), MISSING, '2.1.337')).toEqual({ machine: true })
  expect(due(ok(good), ok({ ...m, host: '2.1.336' }), '2.1.337')).toEqual({ machine: true })
  expect(due(ok({ ...good, host: '2.1.336' }), ok(m), '2.1.337')).toEqual({ machine: false })
  expect(due(ok({ ...good, advice: null }), ok(m), '2.1.337')).toEqual({ machine: false })
  expect(due(ok(good), ok({ ...m, programs: m.programs.filter(p => p.name !== 'git') }), '2.1.337')).toEqual({ machine: false })
  expect(due(ok({ ...good, tools: good.tools.slice(1) }), ok(m), '2.1.337')).toEqual({ machine: false })
  expect(due(ok(good), ok(m), '2.1.337')).toBe(null)
  // [SP_ENV_DEC_10] an older host (the IDE's bundled one) collects nothing
  expect(due(ok(good), ok(m), '2.1.334')).toBe(null)
})

// [SP_ENV_DEC_10] NewerHost: dotted numbers part by part; another form counts when unequal
test('NewerHost — новіша версія: 2.1.340 > 2.1.337 > 2.1.99; 2.2 > 2.1.999; equal or older false; unknown ≠ 2.1.337 true', () => {
  expect(newerHost('2.1.340', '2.1.337')).toBe(true)
  expect(newerHost('2.1.337', '2.1.99')).toBe(true)
  expect(newerHost('2.2', '2.1.999')).toBe(true)
  expect(newerHost('2.1.337', '2.1.337')).toBe(false)
  expect(newerHost('2.1.337.0', '2.1.337')).toBe(false)
  expect(newerHost('2.1.334', '2.1.337')).toBe(false)
  expect(newerHost('2.1.337', 'unknown')).toBe(true)
  expect(newerHost('unknown', 'unknown')).toBe(false)
})

// [SP_ENV_05_01] Refresh: the first run; tmp + mv; the line
test('Refresh — перший збір: machine and project written through .tmp, advice bound to both digests, the updated line; Due is none after it', async () => {
  const d = disk()
  const { io, logs, calls } = env(d)
  const mem = envMemory()
  const out = await envCheck(io, mem, 's1', false)
  expect(out?.kind).toBe('updated')
  expect(calls).toEqual({ session: 1, machine: 1, model: 1 })
  expect([...d.files.keys()].sort()).toEqual([machineFile(DIR), projectFile(DIR, ROOT)].sort())
  expect(d.locks.size).toBe(0)
  const p = stored(d)
  expect(p.advice?.session).toBe(sessionDigest(p))
  expect(p.advice?.machine).toBe(machineDigest(machine()))
  expect(logs).toHaveLength(1)
  expect(logs[0]).toContain('environment overview updated for Claude Code 2.1.337: 5 tools, 3 skills and commands, 1 MCP servers, 1 plugins, 3 programs; advice in 1 groups ($0.00)')
  expect(due(ok(p), ok(machine()), '2.1.337')).toBe(null)
  // once per session in the process
  expect(await envCheck(io, mem, 's1', false)).toBe(null)
  expect(calls.session).toBe(1)
})

// [SP_ENV_05_01] Refresh: equal digests
test('Refresh — дайджести збіглися: no model call, the advice carried, fresh facts written, unchanged (a line only for the command)', async () => {
  const d = disk()
  d.files.set(machineFile(DIR), JSON.stringify(machine()))
  d.files.set(projectFile(DIR, ROOT), JSON.stringify(advised(machine())))
  const { io, logs, calls } = env(d, { current: session({ diskFreeMb: 1234 }) })
  expect(await refresh(io, envMemory(), { machine: false, force: false })).toEqual({ kind: 'unchanged', host: '2.1.337' })
  expect(calls).toEqual({ session: 1, machine: 0, model: 0 })
  expect(stored(d).diskFreeMb).toBe(1234)
  expect(stored(d).advice).toEqual(advised(machine()).advice)
  expect(logs).toEqual([])
})

// [SP_ENV_05_01] Refresh: the root's lock held; a stale one taken over
test('Refresh — замок зайнятий / покинутий: a young lock → skipped, nothing collected or written; an old one → taken, the refresh runs', async () => {
  const d = disk()
  const lock = projectFile(DIR, ROOT).replace(/\.json$/, '.lock')
  d.locks.set(lock, AT - 1000)
  const young = env(d)
  expect(await refresh(young.io, envMemory(), { machine: false, force: true })).toEqual({ kind: 'skipped' })
  expect(young.calls.session).toBe(0)
  expect(d.files.size).toBe(0)
  d.locks.set(lock, AT - ENV_LOCK_STALE_MS)
  const old = env(d)
  expect((await refresh(old.io, envMemory(), { machine: false, force: false })).kind).toBe('updated')
  expect(d.locks.size).toBe(0)
})

// [SP_ENV_05_01] Refresh: the machine's lock held
test('Refresh — замок машини зайнятий: no machine collected, advice over the machine.json there is (or none), the project file written', async () => {
  const d = disk()
  d.locks.set(`${DIR}/machine.lock`, AT - 1000)
  const bare = env(d)
  expect((await refresh(bare.io, envMemory(), { machine: true, force: false })).kind).toBe('updated')
  expect(bare.calls.machine).toBe(0)
  expect(stored(d).advice?.machine).toBe('none')
  d.files.set(machineFile(DIR), JSON.stringify(machine()))
  const there = env(d)
  await refresh(there.io, envMemory(), { machine: true, force: true })
  expect(there.calls.machine).toBe(0)
  expect(stored(d).advice?.machine).toBe(machineDigest(machine()))
})

// [SP_ENV_05_04] the helper refused; an unreadable file
test('Refresh — помічник відмовив, нечитний файл: adviceFailure with the reason and a line without advice; Due then advises; the unreadable file moved aside', async () => {
  const d = disk()
  d.files.set(projectFile(DIR, ROOT), '{"v":2}')
  const { io, logs } = env(d, { replies: [{ failed: 'timeout', in: 0, out: 0 }] })
  const out = await refreshAndLog(io, envMemory(), { machine: false, force: false })
  expect(out.kind).toBe('updated')
  const p = stored(d)
  expect(p.advice).toBe(null)
  expect(p.adviceFailure).toEqual({ at: AT, reason: 'timeout' })
  expect(logs[0]).toContain('without advice (timeout)')
  expect(d.files.get(`${projectFile(DIR, ROOT)}.bad-${AT}`)).toBe('{"v":2}')
  expect(due(ok(p), ok(machine()), '2.1.337')).toEqual({ machine: false })
  // a read that throws is unreadable too, and goes aside the same way
  d.unreadable.add(machineFile(DIR))
  d.files.set(machineFile(DIR), 'x')
  const aside = env(d)
  await refresh(aside.io, envMemory(), { machine: false, force: false })
  expect(d.files.get(`${machineFile(DIR)}.bad-${AT}`)).toBe('x')
  expect(aside.debugs).toContain('environment: machine.json unreadable (EACCES), moved aside')
  // a project file that cannot be written: failed, with a debug line that names no path
  const broken = env(d)
  const unwritable = { ...broken.io, files: { ...broken.io.files, write: async () => false } }
  expect(await refresh(unwritable, envMemory(), { machine: false, force: true })).toEqual({ kind: 'failed', reason: 'write' })
  expect(broken.debugs).toContain('environment: project file not written')
})

// [SP_ENV_05_04] two sessions of one project at once
test('Refresh — дві сесії одного проєкту: one refreshes, the other is skipped without a line; in one process the second refresh is skipped too', async () => {
  const d = disk()
  const a = env(d)
  const b = env(d)
  const [x, y] = await Promise.all([envCheck(a.io, envMemory(), 'sa', false), envCheck(b.io, envMemory(), 'sb', false)])
  expect([x?.kind, y?.kind].sort()).toEqual(['skipped', 'updated'])
  expect(a.logs.length + b.logs.length).toBe(1)
  const mem = envMemory()
  const first = refresh(a.io, mem, { machine: false, force: false })
  expect(await refresh(a.io, mem, { machine: false, force: true })).toEqual({ kind: 'skipped' })
  expect((await first).kind).toBe('unchanged')
  expect(mem.running).toBe(null)
})

// [SP_ENV_05_04] an aborted turn; host or home unknown
test('EnvCheck — перерваний хід, хост чи HOME невідомі: aborted leaves the session unchecked; no host version or no home → nothing runs', async () => {
  const d = disk()
  const mem = envMemory()
  const run = env(d)
  expect(await envCheck(run.io, mem, 's', true)).toBe(null)
  expect(mem.checked.has('s')).toBe(false)
  const nohost = env(d, { host: undefined })
  expect(await envCheck(nohost.io, mem, 's', false)).toBe(null)
  expect(nohost.calls.session).toBe(0)
  const nohome = env(d, { dir: null })
  expect(await envCheck(nohome.io, envMemory(), 's', false)).toBe(null)
  expect(await refresh(nohome.io, envMemory(), { machine: true, force: true })).toEqual({ kind: 'failed', reason: 'no home folder' })
  expect(d.files.size).toBe(0)
})

// [SP_ENV_05_01] EnvironmentCommand
test('EnvironmentCommand — аргументи, без HOME, уже йде: usage; no home; a running refresh starts nothing; otherwise it answers at once and the line follows', async () => {
  const d = disk()
  const { io, logs, calls } = env(d)
  const mem = envMemory()
  expect(environmentCommand(io, mem, 'x')).toBe(ENV_USAGE)
  expect(environmentCommand({ ...io, dir: null }, mem, '')).toBe(ENV_NO_HOME)
  expect(environmentCommand(io, mem, '')).toBe(ENV_STARTED)
  expect(environmentCommand(io, mem, '')).toBe(ENV_ALREADY)
  await settle()
  expect(calls).toEqual({ session: 1, machine: 1, model: 1 })
  expect(logs).toHaveLength(1)
  expect(environmentCommand(io, mem, ' ')).toBe(ENV_STARTED)
  await settle()
  expect(logs[1]).toContain('environment overview unchanged (Claude Code 2.1.337).')
})

// [SP_ENV_01_06] the described tools
test('rememberDescribed — сервер і межа: the server after mcp:, none for a plugin; over ENV_DEFERRED_MAX the oldest goes', () => {
  const mem = envMemory()
  rememberDescribed(mem, 'mcp__claude_ai_Figma__x', true, 'mcp:claude.ai Figma')
  rememberDescribed(mem, 'show', undefined, 'visual@claudemods')
  expect(mem.described.get('mcp__claude_ai_Figma__x')).toEqual({ deferred: true, server: 'claude.ai Figma' })
  expect(mem.described.get('show')).toEqual({ deferred: false })
  // loaded later, the host describes it again without isDeferred: it stays deferred
  rememberDescribed(mem, 'mcp__claude_ai_Figma__x', undefined, 'mcp:claude.ai Figma')
  expect(mem.described.get('mcp__claude_ai_Figma__x')).toEqual({ deferred: true, server: 'claude.ai Figma' })
  for (let i = 0; i < ENV_DEFERRED_MAX; i++) rememberDescribed(mem, `t${i}`, false, undefined)
  expect(mem.described.size).toBe(ENV_DEFERRED_MAX)
  expect(mem.described.has('mcp__claude_ai_Figma__x')).toBe(false)
  expect(mem.described.has(`t${ENV_DEFERRED_MAX - 1}`)).toBe(true)
})

// [SP_ENV_05_01] EnvPointer in the intro, SkillDelivery's text
test('EnvPointer — вступ: the intro text gets the pointer after an empty line; no intro, no pointer; no home folder, no pointer; nothing collected → ENV_POINTER_NONE', async () => {
  const d = disk()
  const { io } = env(d)
  expect(await pointerFor(io)).toBe(ENV_POINTER_NONE)
  expect(await pointerFor({ ...io, dir: null })).toBe(null)
  d.files.set(projectFile(DIR, ROOT), JSON.stringify(project()))
  const pointer = await pointerFor(io)
  expect(pointer).toContain('(Claude Code 2.1.337, collected 2026-12-06)')
  expect(withPointer('INTRO', pointer)).toBe(`INTRO\n\n${pointer}`)
  expect(withPointer(undefined, pointer)).toBe(undefined)
  expect(withPointer('INTRO', null)).toBe('INTRO')
})

test('SkillDelivery — текст при відкритті: the stored files and the lists of this moment; no home folder or no files → not collected', async () => {
  const d = disk()
  const { io } = env(d)
  const current = async () => ({ host: '2.1.337', commands: null, servers: null, plugins: null })
  expect(await openSkill({ ...io, dir: null }, current, new Map())).toContain(ENV_NOT_COLLECTED)
  expect(await openSkill(io, current, new Map())).toContain(ENV_NOT_COLLECTED)
  d.files.set(projectFile(DIR, ROOT), JSON.stringify(project()))
  d.files.set(machineFile(DIR), JSON.stringify(machine()))
  const text = await openSkill(io, async () => ({ host: '2.1.338', commands: null, servers: null, plugins: null }), new Map())
  expect(text).not.toContain(ENV_NOT_COLLECTED)
  expect(text).toContain('2.1.338')
  expect(text).not.toContain(ROOT)
})
