// Inventories shared by the environment tests [SP_ENV_05].
import type { MachineInventory, ProjectInventory, SessionInventory } from '../hooks/environment'

export const ROOT = '/home/u/proj'
export const AT = Date.UTC(2026, 11, 6, 9, 0)

export function session(over: Partial<SessionInventory> = {}): SessionInventory {
  return {
    v: 1,
    root: ROOT,
    host: '2.1.337',
    at: AT,
    tools: [
      { name: 'Read', provider: 'builtin', about: 'Reads a file.' },
      { name: 'ToolSearch', provider: 'builtin', about: 'Loads deferred tools.' },
      { name: 'WebFetch', provider: 'builtin', deferred: true, about: 'Fetches a URL.' },
      { name: 'mcp__claude_ai_Figma__get_screenshot', provider: 'mcp', server: 'claude.ai Figma', deferred: true, about: 'A screenshot of a node.' },
      { name: 'show', provider: 'plugin', plugin: 'visual', about: 'Shows a picture.' },
    ],
    commands: [
      { name: 'compact', source: 'builtin', about: 'Compacts.' },
      { name: 'dev-flow', source: 'user', about: 'The pipeline.' },
      { name: 'visual:picture-design', source: 'plugin', plugin: 'visual', about: 'Pictures.' },
    ],
    servers: [
      { name: 'claude.ai Figma', scope: 'claudeai', state: 'connected' },
      { name: 'claude.ai Gmail', scope: 'claudeai', state: 'disabled' },
    ],
    plugins: [{ name: 'visual@claudemods', scope: 'managed', state: 'enabled' }],
    diskFreeMb: 51200,
    ...over,
  }
}

export function project(over: Partial<ProjectInventory> = {}): ProjectInventory {
  return { ...session(), advice: null, adviceFailure: null, ...over }
}

export function machine(): MachineInventory {
  return {
    v: 1,
    host: '2.1.337',
    at: AT + 60_000,
    os: { name: 'Manjaro Linux', version: '25', kernel: '6.18.55', arch: 'x86_64' },
    shell: 'zsh',
    cores: 16,
    memoryMb: 32000,
    graphical: true,
    programs: [
      { name: 'node', group: 'runtimes', found: true, version: '22.11.0' },
      { name: 'git', group: 'vcs', found: true, version: '2.47.1' },
      { name: 'dot', group: 'diagrams', found: true, version: null },
      { name: 'docker', group: 'build', found: false, version: null },
    ],
  }
}
