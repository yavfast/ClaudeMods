// [SP_ENV_02_03] [SP_ENV_02_04] Collecting the environment: the session's part
// from the host's lists, the machine's part from local processes bounded in
// time. Pure behind two ports; register.ts binds them to `$`.
import { errorText } from './rows'
import {
  ENV_ABOUT,
  ENV_COLLECT_MS,
  ENV_FORMAT,
  ENV_OS_FIELD,
  ENV_PARALLEL,
  ENV_PRESENCE_MS,
  ENV_PROGRAMS,
  ENV_PROGRAM_MS,
  ENV_REASON,
  ROOT_MARK,
  type Described,
  type EnvCommand,
  type EnvCurrent,
  type EnvOs,
  type EnvPlugin,
  type EnvProgram,
  type EnvServer,
  type EnvTool,
  type MachineInventory,
  type SessionInventory,
} from './environment'

// a collection's outcome: the inventory, or COLLECT_FAILED with its reason
export type Collected<T> = { ok: T } | { failed: string }

// what the host's lists give (ToolInfo, CommandInfo), as far as the mod reads them
export type ListedTool = { name: string; description: string; mcp: boolean; registeredBy?: { plugin: string } }
export type ListedCommand = { name: string; description: string; source: string; plugin?: string }

// [SP_ENV_02_03] everything CollectSession takes from the host
export type SessionPort = {
  version(): Promise<string | undefined>
  tools(): Promise<readonly ListedTool[]>
  commands(): Promise<readonly ListedCommand[]>
  // the value of an engine state key, undefined when the host has none
  engine(key: 'servers' | 'plugins'): Promise<unknown>
  described: Described
  home: string | null
  diskFree(root: string): Promise<number | null>
  now(): number
}

// About: the first sentence of a description (to the first `. `, `.\n` or the
// end of its first line), the project root written ROOT_MARK, then the home
// folder written `~` (so a root under home never stays as `~/…`), spaces
// squashed, at most ENV_ABOUT chars
export function about(text: string, home: string | null, root: string | null = null): string {
  const start = text.trimStart()
  const end = start.indexOf('\n')
  const line = end < 0 ? start : start.slice(0, end)
  const dot = line.indexOf('. ')
  const sentence = dot < 0 ? line : line.slice(0, dot + 1)
  const plain = replacePath(replacePath(sentence, root, ROOT_MARK), home, '~')
  const squashed = plain.split(/\s+/).filter(Boolean).join(' ')
  return squashed.length > ENV_ABOUT ? squashed.slice(0, ENV_ABOUT) : squashed
}

const PATH_CHAR = /[A-Za-z0-9._-]/

// does the char at `j` go on with the same path segment? a `.` does only
// before another path char (`/home/u.cfg`), not at a sentence's end (`/home/u.`)
function goesOn(text: string, j: number): boolean {
  const c = text[j]
  if (c === undefined || !PATH_CHAR.test(c)) return false
  if (c !== '.') return true
  const next = text[j + 1]
  return next !== undefined && PATH_CHAR.test(next)
}

// every occurrence of a folder that ends a path segment becomes `by`
// (home: `/home/u/x` → `~/x`, `/home/user2` stays); a folder of `/` or none
// replaces nothing
function replacePath(text: string, folder: string | null, by: string): string {
  const h = folder ? folder.replace(/\/+$/, '') : ''
  if (h.length < 2) return text
  let out = ''
  let from = 0
  for (let i = text.indexOf(h); i >= 0; i = text.indexOf(h, i + h.length)) {
    if (goesOn(text, i + h.length)) continue
    out += `${text.slice(from, i)}${by}`
    from = i + h.length
  }
  return out + text.slice(from)
}

// PluginName: the part before the first `@` (`context-editor@claudemods` → `context-editor`)
export function pluginName(plugin: string): string {
  const at = plugin.indexOf('@')
  return at < 0 ? plugin : plugin.slice(0, at)
}

// an MCP tool name's server part: between `mcp__` and the next `__`
function mcpPart(name: string): string | null {
  if (!name.startsWith('mcp__')) return null
  const end = name.indexOf('__', 5)
  return end > 5 ? name.slice(5, end) : null
}

// a server name as the host spells it inside a tool name
function toolSpelling(server: string): string {
  return server.replace(/[^A-Za-z0-9_-]/g, '_')
}

// ServerOf: the server tool.describe named, else the engine server whose
// spelling matches the tool name's part, else that part (`?` for another shape)
export function serverOf(name: string, spelled: ReadonlyMap<string, string>, described: Described): string {
  const known = described.get(name)?.server
  if (known) return known
  const part = mcpPart(name)
  if (part === null) return '?'
  return spelled.get(part) ?? part
}

// an engine state list (`servers`, `plugins`): entries with a string name,
// scope and state; another value is null (the host has no list)
function engineList(value: unknown): EnvServer[] | null {
  if (!Array.isArray(value)) return null
  const seen = new Set<string>()
  const out: EnvServer[] = []
  for (const x of value) {
    if (typeof x !== 'object' || x === null) continue
    const { name, scope, state } = x as Record<string, unknown>
    if (typeof name !== 'string' || typeof scope !== 'string' || typeof state !== 'string' || seen.has(name)) continue
    seen.add(name)
    out.push({ name, scope, state })
  }
  return out
}

// Carry: a server that is neither connected nor disabled and lends no tool now
// keeps its tools from the previous inventory, marked `carried`
export function carry(tools: readonly EnvTool[], servers: readonly EnvServer[] | null, previous: SessionInventory | null): EnvTool[] {
  if (servers === null || previous === null) return [...tools]
  const lending = new Set<string>()
  for (const t of tools) if (t.server !== undefined) lending.add(t.server)
  const names = new Set(tools.map(t => t.name))
  const out = [...tools]
  for (const s of servers) {
    if (s.state === 'connected' || s.state === 'disabled' || lending.has(s.name)) continue
    for (const t of previous.tools) {
      if (t.provider !== 'mcp' || t.server !== s.name || names.has(t.name)) continue
      names.add(t.name)
      out.push({ ...t, carried: true })
    }
  }
  return out
}

async function settle<T>(work: Promise<T>): Promise<T | undefined> {
  return work.catch(() => undefined)
}

// [SP_ENV_02_03] CollectSession: the session's part for a root
export async function collectSession(port: SessionPort, root: string, previous: SessionInventory | null): Promise<Collected<SessionInventory>> {
  const host = (await settle(port.version())) ?? 'unknown'
  const servers = engineList(await settle(port.engine('servers')))
  let listed: readonly ListedTool[]
  try {
    listed = await port.tools()
  } catch (err) {
    return { failed: `tool list: ${errorText(err)}`.slice(0, ENV_REASON) }
  }
  const spelled = new Map<string, string>()
  for (const s of servers ?? []) if (!spelled.has(toolSpelling(s.name))) spelled.set(toolSpelling(s.name), s.name)
  const named = new Set<string>()
  const tools: EnvTool[] = []
  for (const t of listed) {
    if (named.has(t.name)) continue
    named.add(t.name)
    const provider = t.registeredBy ? 'plugin' : t.mcp ? 'mcp' : 'builtin'
    tools.push({
      name: t.name,
      provider,
      ...(t.registeredBy ? { plugin: pluginName(t.registeredBy.plugin) } : {}),
      ...(provider === 'mcp' ? { server: serverOf(t.name, spelled, port.described) } : {}),
      ...(port.described.get(t.name)?.deferred ? { deferred: true as const } : {}),
      about: about(t.description, port.home, root),
    })
  }
  let listedCommands: readonly ListedCommand[]
  try {
    listedCommands = await port.commands()
  } catch (err) {
    return { failed: `command list: ${errorText(err)}`.slice(0, ENV_REASON) }
  }
  const keyed = new Set<string>()
  const commands: EnvCommand[] = []
  for (const c of listedCommands) {
    const key = `${c.source}:${c.name}`
    if (keyed.has(key)) continue
    keyed.add(key)
    commands.push({ name: c.name, source: c.source, ...(c.plugin ? { plugin: pluginName(c.plugin) } : {}), about: about(c.description, port.home, root) })
  }
  const plugins: EnvPlugin[] | null = engineList(await settle(port.engine('plugins')))
  const diskFreeMb = (await settle(port.diskFree(root))) ?? null
  return {
    ok: {
      v: ENV_FORMAT,
      root,
      host,
      at: port.now(),
      tools: carry(tools, servers, previous),
      commands,
      servers,
      plugins,
      diskFreeMb,
    },
  }
}

// [SP_ENV_02_08] The session's lists as they stand when the skill opens, for
// DiffLine: a list the host does not give is null, the version undefined.
export async function currentOf(port: Pick<SessionPort, 'version' | 'commands' | 'engine'>): Promise<EnvCurrent> {
  const [host, commands, servers, plugins] = await Promise.all([
    settle(port.version()),
    settle(port.commands()),
    settle(port.engine('servers')),
    settle(port.engine('plugins')),
  ])
  return {
    host,
    commands: commands ? commands.map(c => ({ name: c.name, source: c.source })) : null,
    servers: engineList(servers),
    plugins: engineList(plugins),
  }
}

// ---- the machine [SP_ENV_02_04]

export type RunResult = { exitCode: number; stdout: string; stderr: string }

// processes, files and variables of the machine; `run` is undefined when the
// command could not start or outlived its time
export type MachinePort = {
  run(argv: readonly string[], timeoutMs: number): Promise<RunResult | undefined>
  read(path: string): Promise<string | null>
  env(name: 'DISPLAY' | 'WAYLAND_DISPLAY' | 'SHELL'): string | undefined
  version(): Promise<string | undefined>
  now(): number
}

// one shell answers for every program: `+name` found, `-name` not
export const ENV_PRESENCE_SCRIPT =
  'for p in "$@"; do if command -v "$p" >/dev/null 2>&1; then echo "+$p"; else echo "-$p"; fi; done'

// the presence of each name, or null when a name has no line
export function parsePresence(stdout: string, names: readonly string[]): Map<string, boolean> | null {
  const told = new Map<string, boolean>()
  for (const line of stdout.split('\n')) {
    const sign = line[0]
    if (sign === '+' || sign === '-') told.set(line.slice(1).trimEnd(), sign === '+')
  }
  for (const n of names) if (!told.has(n)) return null
  return told
}

const DOTTED = /\d+(\.\d+)+/
const NUMBER = /\d+/

// only the version number from a program's output: the first dotted number in
// its first 400 chars (`Zip 3.0` after `Copyright (c) 1990-2008`), else the first number
export function versionOf(output: string): string | null {
  const head = output.slice(0, 400)
  const found = DOTTED.exec(head) ?? NUMBER.exec(head)
  return found ? found[0] : null
}

function unquote(value: string): string {
  const v = value.trim()
  const q = v[0]
  return (q === '"' || q === "'") && v.endsWith(q) && v.length >= 2 ? v.slice(1, -1) : v
}

// `/etc/os-release`: NAME and VERSION_ID
export function parseOsRelease(text: string | null): { name: string | null; version: string | null } {
  let name: string | null = null
  let version: string | null = null
  for (const line of (text ?? '').split('\n')) {
    const eq = line.indexOf('=')
    if (eq < 0) continue
    const key = line.slice(0, eq).trim()
    if (key === 'NAME') name = unquote(line.slice(eq + 1)) || null
    else if (key === 'VERSION_ID') version = unquote(line.slice(eq + 1)) || null
  }
  return { name, version }
}

// `/proc/meminfo`: MemTotal in MiB
export function parseMeminfo(text: string | null): number | null {
  for (const line of (text ?? '').split('\n')) {
    if (!line.startsWith('MemTotal:')) continue
    const kb = Number(line.slice(9).trim().split(/\s+/)[0])
    return Number.isFinite(kb) && kb >= 1024 ? Math.floor(kb / 1024) : null
  }
  return null
}

// `df -Pk -- <root>`: the fourth field of the second line (KiB available) in MiB
export function parseDf(stdout: string): number | null {
  const lines = stdout.split('\n').filter(l => l.trim() !== '')
  if (lines.length < 2) return null
  const kb = Number((lines[1] ?? '').trim().split(/\s+/)[3])
  return Number.isFinite(kb) && kb >= 0 ? Math.floor(kb / 1024) : null
}

// DiskFree of the session part, through the machine's `run`
export async function diskFreeOf(run: MachinePort['run'], root: string): Promise<number | null> {
  const r = await run(['df', '-Pk', '--', root], ENV_PROGRAM_MS)
  return r && r.exitCode === 0 ? parseDf(r.stdout) : null
}

// the first line of a successful run, null otherwise
async function lineOf(port: MachinePort, argv: readonly string[]): Promise<string | null> {
  const r = await settle(port.run(argv, ENV_PROGRAM_MS))
  if (!r || r.exitCode !== 0) return null
  const line = r.stdout.trim().split('\n')[0]?.trim() ?? ''
  return line || null
}

function osField(x: string | null): string | null {
  return x === null ? null : x.slice(0, ENV_OS_FIELD)
}

type MachineFields = Pick<MachineInventory, 'os' | 'shell' | 'cores' | 'memoryMb' | 'graphical'>

// the fields of the machine besides its programs; each failure is null for its field
async function machineFields(port: MachinePort): Promise<MachineFields> {
  const [system, kernel, arch, coresText] = await Promise.all([
    lineOf(port, ['uname', '-s']),
    lineOf(port, ['uname', '-r']),
    lineOf(port, ['uname', '-m']),
    lineOf(port, ['getconf', '_NPROCESSORS_ONLN']),
  ])
  let os: EnvOs = { name: system, version: null, kernel, arch }
  let memoryMb: number | null = null
  let graphical: boolean | null = null
  if (system === 'Linux') {
    const [release, meminfo] = await Promise.all([settle(port.read('/etc/os-release')), settle(port.read('/proc/meminfo'))])
    const r = parseOsRelease(release ?? null)
    os = { name: r.name, version: r.version, kernel, arch }
    memoryMb = parseMeminfo(meminfo ?? null)
    graphical = Boolean(port.env('DISPLAY') || port.env('WAYLAND_DISPLAY'))
  } else if (system === 'Darwin') {
    const [name, version, bytes] = await Promise.all([
      lineOf(port, ['sw_vers', '-productName']),
      lineOf(port, ['sw_vers', '-productVersion']),
      lineOf(port, ['sysctl', '-n', 'hw.memsize']),
    ])
    os = { name, version, kernel, arch }
    const b = Number(bytes)
    memoryMb = bytes !== null && Number.isFinite(b) && b >= 2 ** 20 ? Math.floor(b / 2 ** 20) : null
    graphical = true
  }
  const cores = Number(coresText)
  const shellPath = port.env('SHELL')
  const shell = shellPath ? shellPath.slice(shellPath.lastIndexOf('/') + 1) || null : null
  return {
    os: { name: osField(os.name), version: osField(os.version), kernel: osField(os.kernel), arch: osField(os.arch) },
    shell,
    cores: coresText !== null && Number.isInteger(cores) && cores >= 1 ? cores : null,
    memoryMb,
    graphical,
  }
}

// [SP_ENV_02_04] CollectMachine: one presence check, then the versions of the
// found programs by ENV_PARALLEL workers within ENV_COLLECT_MS from the start
export async function collectMachine(port: MachinePort): Promise<Collected<MachineInventory>> {
  const start = port.now()
  const specs = ENV_PROGRAMS.flatMap(g => g.programs.map(p => ({ name: p.name, args: p.args, group: g.group })))
  const names = specs.map(s => s.name)
  const told = await settle(port.run(['sh', '-c', ENV_PRESENCE_SCRIPT, 'sh', ...names], ENV_PRESENCE_MS))
  const presence = told && told.exitCode === 0 ? parsePresence(told.stdout, names) : null
  if (!presence) return { failed: 'presence' }
  const queue = specs.filter(s => presence.get(s.name) && s.args !== null)
  const versions = new Map<string, string>()
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < queue.length && port.now() - start < ENV_COLLECT_MS) {
      const s = queue[next++]
      if (s === undefined) break
      const r = await settle(port.run([s.name, ...(s.args ?? [])], ENV_PROGRAM_MS))
      const v = r && r.exitCode === 0 ? versionOf(r.stdout + r.stderr) : null
      if (v !== null) versions.set(s.name, v)
    }
  }
  const [fields] = await Promise.all([
    machineFields(port),
    ...Array.from({ length: Math.min(ENV_PARALLEL, queue.length) }, worker),
  ])
  const programs: EnvProgram[] = specs.map(s => {
    const found = presence.get(s.name) === true
    return { name: s.name, group: s.group, found, version: found ? versions.get(s.name) ?? null : null }
  })
  return {
    ok: {
      v: ENV_FORMAT,
      host: (await settle(port.version())) ?? 'unknown',
      at: port.now(),
      ...fields,
      programs,
    },
  }
}
