import { expect, test } from 'claude-code/testing'
import {
  about,
  collectMachine,
  collectSession,
  currentOf,
  diskFreeOf,
  type ListedCommand,
  type ListedTool,
  type MachinePort,
  type RunResult,
  type SessionPort,
} from '../hooks/envcollect'
import { adviceInput, ENV_ABOUT, ENV_COLLECT_MS, ENV_PROGRAMS, sessionDigest, type Described, type SessionInventory } from '../hooks/environment'

const ROOT = '/home/u/proj'
const AT = Date.UTC(2026, 11, 6, 10, 0)

function sessionPort(over: Partial<SessionPort> & { listed?: ListedTool[]; servers?: unknown } = {}): SessionPort {
  const listed = over.listed ?? []
  const commands: ListedCommand[] = [
    { name: 'context-editor:context-stages', description: 'Open this for a long task. More text.', source: 'plugin', plugin: 'context-editor' },
    { name: 'compact', description: 'Clear history but keep a summary', source: 'builtin' },
  ]
  return {
    version: async () => '2.1.337',
    tools: async () => listed,
    commands: async () => commands,
    engine: async key =>
      key === 'servers'
        ? (over.servers ?? [{ name: 'claude.ai Figma', scope: 'claudeai', state: 'connected' }])
        : [{ name: 'context-editor', scope: 'managed', state: 'enabled' }],
    described: new Map(),
    home: '/home/u',
    diskFree: async () => 51_200,
    now: () => AT,
    ...over,
  }
}

function ok<T>(c: { ok: T } | { failed: string }): T {
  if ('failed' in c) throw new Error(`failed: ${c.failed}`)
  return c.ok
}

test('CollectSession — провайдер, відкладені й сервер: plugin by registeredBy, mcp with its server, builtin; deferred from described', async () => {
  const described: Described = new Map([['mcp__claude_ai_Figma__get_screenshot', { deferred: true, server: 'claude.ai Figma' }]])
  const s = ok(
    await collectSession(
      sessionPort({
        described,
        listed: [
          { name: 'mcp__context-editor__context_list', description: 'List rows.', mcp: true, registeredBy: { plugin: 'context-editor@claudemods' } },
          { name: 'mcp__claude_ai_Figma__get_screenshot', description: 'Screenshot a node', mcp: true },
          { name: 'mcp__claude_ai_Figma__whoami', description: 'Who am I', mcp: true },
          { name: 'mcp__odd', description: 'Odd shape', mcp: true },
          { name: 'Bash', description: 'Runs a command.\nMore.', mcp: false },
          { name: 'Bash', description: 'a repeat is dropped', mcp: false },
        ],
      }),
      ROOT,
      null,
    ),
  )
  expect(s.tools).toEqual([
    { name: 'mcp__context-editor__context_list', provider: 'plugin', plugin: 'context-editor', about: 'List rows.' },
    { name: 'mcp__claude_ai_Figma__get_screenshot', provider: 'mcp', server: 'claude.ai Figma', deferred: true, about: 'Screenshot a node' },
    { name: 'mcp__claude_ai_Figma__whoami', provider: 'mcp', server: 'claude.ai Figma', about: 'Who am I' },
    { name: 'mcp__odd', provider: 'mcp', server: '?', about: 'Odd shape' },
    { name: 'Bash', provider: 'builtin', about: 'Runs a command.' },
  ])
  expect(s.commands).toEqual([
    { name: 'context-editor:context-stages', source: 'plugin', plugin: 'context-editor', about: 'Open this for a long task.' },
    { name: 'compact', source: 'builtin', about: 'Clear history but keep a summary' },
  ])
  expect(s.host).toBe('2.1.337')
  expect(s.diskFreeMb).toBe(51_200)
  expect(s.plugins).toEqual([{ name: 'context-editor', scope: 'managed', state: 'enabled' }])
  expect(s.at).toBe(AT)
})

test('CollectSession / Carry — сервер pending keeps its 5 tools carried with the same SessionDigest; disabled carries nothing', async () => {
  const tool = (i: number) => ({ name: `mcp__plugin_ctx7_ctx7__t${i}`, description: `Tool ${i}`, mcp: true })
  const pendingFirst = { name: 'plugin:ctx7:ctx7', scope: 'plugin', state: 'connected' }
  const before = ok(await collectSession(sessionPort({ servers: [pendingFirst], listed: [1, 2, 3, 4, 5].map(tool) }), ROOT, null))
  expect(before.tools.map(t => t.server)).toEqual(Array(5).fill('plugin:ctx7:ctx7'))

  const pending = ok(await collectSession(sessionPort({ servers: [{ ...pendingFirst, state: 'pending' }] }), ROOT, before))
  expect(pending.tools.length).toBe(5)
  expect(pending.tools.every(t => t.carried === true)).toBe(true)
  expect(sessionDigest(pending)).toBe(sessionDigest(before))

  const disabled = ok(await collectSession(sessionPort({ servers: [{ ...pendingFirst, state: 'disabled' }] }), ROOT, before))
  expect(disabled.tools).toEqual([])
})

test('CollectSession — опис із домашньою текою: ~ for the home folder, first sentence, at most ENV_ABOUT; another user stays', () => {
  expect(about('Reads /home/u/x and /home/u. Then more.', '/home/u')).toBe('Reads ~/x and ~.')
  expect(about('Leaves /home/user2 alone', '/home/u')).toBe('Leaves /home/user2 alone')
  expect(about('\n  spaced   out\ttext.\nsecond line', null)).toBe('spaced out text.')
  expect(about('x'.repeat(500), '/home/u').length).toBe(ENV_ABOUT)
})

// [SP_ENV_05_02] a root under home never stays in a text as `~/…`
test('CollectSession — корінь під домашньою текою: the root becomes <project> before home becomes ~, in the stored text and in the helper input', async () => {
  expect(about('Opens /home/u/proj/src, /home/u/projX and /home/u/notes', '/home/u', ROOT)).toBe('Opens <project>/src, ~/projX and ~/notes')
  const s = ok(await collectSession(sessionPort({ listed: [{ name: 'Lint', description: 'Lints /home/u/proj/src files', mcp: false }] }), ROOT, null))
  expect(s.tools[0]?.about).toBe('Lints <project>/src files')
  const input = adviceInput(s, null)
  expect(input).toContain('<project>/src')
  expect(input).not.toContain('~/proj')
})

test('CollectSession — версія хоста невідома, HOME невідомий: host unknown, paths kept; a failing tool list is COLLECT_FAILED', async () => {
  const s = ok(
    await collectSession(
      sessionPort({ version: async () => undefined, home: null, listed: [{ name: 'Read', description: 'Reads /home/u/x', mcp: false }] }),
      ROOT,
      null,
    ),
  )
  expect(s.host).toBe('unknown')
  expect(s.tools[0]?.about).toBe('Reads /home/u/x')
  const broken = await collectSession(sessionPort({ tools: async () => Promise.reject(new Error('boom')), engine: async () => undefined }), ROOT, null)
  expect(broken).toEqual({ failed: 'tool list: boom' })
})

// ---- the machine

const NAMES = ENV_PROGRAMS.flatMap(g => g.programs.map(p => p.name))

type MachineScript = {
  found?: ReadonlySet<string>
  versions?: Record<string, RunResult | undefined>
  presence?: (names: readonly string[]) => RunResult | undefined
  tick?: number // ms the fake clock moves on each version call
}

function machinePort(script: MachineScript = {}): MachinePort & { calls: string[] } {
  const found = script.found ?? new Set(['git', 'java', 'zip', 'node', 'nc'])
  let now = AT
  const calls: string[] = []
  const done = (stdout: string, stderr = ''): RunResult => ({ exitCode: 0, stdout, stderr })
  return {
    calls,
    now: () => now,
    version: async () => '2.1.337',
    env: name => ({ DISPLAY: ':0', SHELL: '/usr/bin/zsh' } as Record<string, string | undefined>)[name],
    read: async path =>
      path === '/etc/os-release'
        ? 'NAME="Manjaro Linux"\nID=manjaro\nVERSION_ID=25.0\n'
        : path === '/proc/meminfo'
          ? 'MemTotal:       32768000 kB\nMemFree: 1 kB\n'
          : null,
    run: async argv => {
      const [cmd = '', ...args] = argv
      if (cmd === 'sh') {
        const names = args.slice(3)
        if (script.presence) return script.presence(names)
        return done(names.map(n => `${found.has(n) ? '+' : '-'}${n}`).join('\n') + '\n')
      }
      if (cmd === 'uname') return done({ '-s': 'Linux', '-r': '6.18.55-1-MANJARO', '-m': 'x86_64' }[args[0] ?? ''] ?? '')
      if (cmd === 'getconf') return done('16\n')
      if (cmd === 'df') return done('Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/nvme0n1p2 976000000 500000000 52428800 50% /\n')
      calls.push(cmd)
      now += script.tick ?? 0
      if (script.versions && cmd in script.versions) return script.versions[cmd]
      if (cmd === 'java') return done('', 'openjdk version "21.0.5" 2024-10-15\n')
      if (cmd === 'zip') return done('Copyright (c) 1990-2008 Info-ZIP\nThis is Zip 3.0 (July 5th 2008)\n')
      return done(`${cmd} version 1.2.3\n`)
    },
  }
}

test('CollectMachine — розбір: os-release, meminfo, df, version outputs → fields; only the version number', async () => {
  const port = machinePort()
  const m = ok(await collectMachine(port))
  expect(m.os).toEqual({ name: 'Manjaro Linux', version: '25.0', kernel: '6.18.55-1-MANJARO', arch: 'x86_64' })
  expect([m.shell, m.cores, m.memoryMb, m.graphical, m.host]).toEqual(['zsh', 16, 32000, true, '2.1.337'])
  const byName = new Map(m.programs.map(p => [p.name, p]))
  expect(m.programs.map(p => p.name)).toEqual(NAMES)
  expect(byName.get('java')).toEqual({ name: 'java', group: 'runtimes', found: true, version: '21.0.5' })
  expect(byName.get('zip')?.version).toBe('3.0')
  expect(byName.get('git')?.version).toBe('1.2.3')
  expect(byName.get('nc')).toEqual({ name: 'nc', group: 'network', found: true, version: null })
  expect(byName.get('docker')).toEqual({ name: 'docker', group: 'build', found: false, version: null })
  expect(port.calls.includes('nc')).toBe(false)
  expect(await diskFreeOf(port.run, ROOT)).toBe(51_200)
})

test('CollectMachine — програма зависла: a version call that timed out or failed leaves found true, version null', async () => {
  const m = ok(await collectMachine(machinePort({ versions: { git: undefined, node: { exitCode: 1, stdout: 'v22.1.0', stderr: '' } } })))
  const byName = new Map(m.programs.map(p => [p.name, p]))
  expect(byName.get('git')).toEqual({ name: 'git', group: 'vcs', found: true, version: null })
  expect(byName.get('node')?.version).toBe(null)
})

test('CollectMachine — загальний ліміт: no version call starts after ENV_COLLECT_MS; the rest stay null and the collection is ok', async () => {
  const found = new Set(NAMES.slice(0, 20))
  const port = machinePort({ found, tick: ENV_COLLECT_MS / 3 })
  const m = ok(await collectMachine(port))
  expect(port.calls.length).toBe(3)
  const versioned = m.programs.filter(p => p.version !== null)
  expect(versioned.length).toBe(3)
  expect(m.programs.filter(p => p.found).length).toBe(20)
})

test('CollectMachine — наявність не відповіла: a name without its line, a failed or hung check → COLLECT_FAILED presence', async () => {
  const missing = machinePort({ presence: names => ({ exitCode: 0, stdout: names.slice(1).map(n => `-${n}`).join('\n'), stderr: '' }) })
  expect(await collectMachine(missing)).toEqual({ failed: 'presence' })
  expect(await collectMachine(machinePort({ presence: () => undefined }))).toEqual({ failed: 'presence' })
  expect(await collectMachine(machinePort({ presence: () => ({ exitCode: 2, stdout: '', stderr: 'x' }) }))).toEqual({ failed: 'presence' })
})

// [SP_ENV_02_08] the lists DiffLine compares with, at the skill's opening
test('currentOf — списки при відкритті: host version, commands by name and source, servers and plugins; a list the host does not give is null', async () => {
  const c = await currentOf(sessionPort())
  expect(c.host).toBe('2.1.337')
  expect(c.commands).toEqual([
    { name: 'context-editor:context-stages', source: 'plugin' },
    { name: 'compact', source: 'builtin' },
  ])
  expect(c.servers).toEqual([{ name: 'claude.ai Figma', scope: 'claudeai', state: 'connected' }])
  expect(c.plugins).toEqual([{ name: 'context-editor', scope: 'managed', state: 'enabled' }])
  const none = await currentOf(
    sessionPort({
      version: async () => Promise.reject(new Error('no version')),
      commands: async () => Promise.reject(new Error('no list')),
      engine: async () => undefined,
    }),
  )
  expect(none).toEqual({ host: undefined, commands: null, servers: null, plugins: null })
})
