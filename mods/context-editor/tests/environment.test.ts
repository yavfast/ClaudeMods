import { expect, test } from 'claude-code/testing'
import type { CompleteRequest, CompleteResult } from '../hooks/helper'
import {
  adviceCall,
  adviceInput,
  diffLine,
  digest,
  ENV_DEFERRED_NOTE,
  ENV_INPUT_MAX,
  ENV_ITEMS,
  ENV_NOT_COLLECTED,
  ENV_POINTER_NONE,
  ENV_TASK,
  ENV_TEXT_MAX,
  ENV_WHEN,
  envCounts,
  envLine,
  envPointer,
  envPointerText,
  envSkillText,
  parseAdvice,
  parseMachine,
  parseProject,
  verifyAdvice,
  type EnvCurrent,
  type EnvRead,
  type EnvTool,
} from '../hooks/environment'
import { AT, machine, project, ROOT, session } from './env-fixtures'

const ok = <T>(value: T): EnvRead<T> => ({ state: 'ok', value })
const NOW: EnvCurrent = {
  host: '2.1.337',
  commands: session().commands,
  servers: session().servers,
  plugins: session().plugins,
}

function io(replies: CompleteResult[]) {
  const seen: CompleteRequest[] = []
  return {
    seen,
    io: {
      complete: async (r: CompleteRequest) => {
        seen.push(r)
        return replies.shift() ?? { failed: 'no more', in: 0, out: 0 }
      },
    },
  }
}

// [SP_ENV_05_01] ReadInventory: an unreadable file; a file of another root
test('ReadInventory — нечитний файл, збіг ключів: v 2, a field of a wrong type, a broken invariant → unreadable; another root → missing', () => {
  const good = project()
  expect(parseProject(JSON.stringify({ ...good, extra: 1 }), ROOT)).toEqual({ state: 'ok', value: good })
  expect(parseProject(null, ROOT)).toEqual({ state: 'missing' })
  expect(parseProject(JSON.stringify(good), '/other')).toEqual({ state: 'missing' })
  expect(parseProject(JSON.stringify({ ...good, v: 2 }), ROOT).state).toBe('unreadable')
  expect(parseProject(JSON.stringify({ ...good, at: 'x' }), ROOT).state).toBe('unreadable')
  expect(parseProject('{not json', ROOT).state).toBe('unreadable')
  const both = { ...good, adviceFailure: { at: AT, reason: 'format' }, advice: { at: AT, host: 'h', session: 's', machine: 'none', groups: [{ task: 't', items: [{ name: 'Read', kind: 'tool', when: 'w' }] }] } }
  expect(parseProject(JSON.stringify(both), ROOT).state).toBe('unreadable')
  // a carried tool of a connected server breaks the invariant of §01_02
  const carried = { ...good, tools: [...good.tools, { name: 'mcp__x__y', provider: 'mcp', server: 'claude.ai Figma', carried: true, about: '' }] }
  expect(parseProject(JSON.stringify(carried), ROOT).state).toBe('unreadable')
  // [SP_ENV_05_02] found = false ⇒ version = null
  const m = machine()
  expect(parseMachine(JSON.stringify(m))).toEqual({ state: 'ok', value: m })
  const broken = { ...m, programs: [{ name: 'docker', group: 'build', found: false, version: '1' }] }
  expect(parseMachine(JSON.stringify(broken)).state).toBe('unreadable')
})

// the fingerprint's algorithm: a wrong mask would change every digest and
// send every session to the helper
test('digest — FNV-1a 64: the known vectors of "" and "a"', () => {
  expect(digest('')).toBe('cbf29ce484222325')
  expect(digest('a')).toBe('af63dc4c8601ec8c')
})

// [SP_ENV_05_01] ParseAdvice / VerifyAdvice: unknown names, `/`, plugin@market
test('ParseAdvice / VerifyAdvice — невідомі назви: unknown dropped, `/` taken off, a plugin by the part before @, empty groups dropped', () => {
  const reply = JSON.stringify({
    groups: [
      {
        task: 'Look at designs',
        items: [
          { name: 'mcp__claude_ai_Figma__get_screenshot', when: 'a Figma link' },
          { name: '/dev-flow', when: 'any feature' },
          { name: 'visual@market', when: 'a picture' },
          { name: 'NoSuchTool', when: 'never' },
          { name: 'dev-flow', when: 'twice' },
          { name: 'git', when: 'history' },
        ],
      },
      { task: 'Ghosts', items: [{ name: 'Nothing', when: 'x' }] },
    ],
  })
  const raw = parseAdvice('```json\n' + reply + '\n```')!
  expect(verifyAdvice(raw, session(), machine())).toEqual([
    {
      task: 'Look at designs',
      items: [
        { name: 'mcp__claude_ai_Figma__get_screenshot', kind: 'tool', when: 'a Figma link' },
        { name: 'dev-flow', kind: 'command', when: 'any feature' },
        { name: 'visual@claudemods', kind: 'plugin', when: 'a picture' },
        { name: 'git', kind: 'program', when: 'history' },
      ],
    },
  ])
  expect(parseAdvice('no object')).toBeUndefined()
  expect(parseAdvice('{"items": []}')).toBeUndefined()
})

// [SP_ENV_05_01] ParseAdvice over the limits
test('ParseAdvice — понад межі: 20 groups of 15 items with long texts are cut to the limits, no format failure', () => {
  const groups = Array.from({ length: 20 }, (_, g) => ({
    task: 'T'.repeat(200) + g,
    items: Array.from({ length: 15 }, (_, i) => ({ name: `n${g}-${i}`, when: 'W'.repeat(500) })),
  }))
  const r = parseAdvice(JSON.stringify({ groups }))!
  expect(r.reduce((n, g) => n + g.items.length, 0)).toBe(ENV_ITEMS)
  expect(r.every(g => g.items.length <= 12 && g.task.length === ENV_TASK && g.items.every(i => i.when.length === ENV_WHEN))).toBe(true)
  expect(r.length).toBe(7)
})

// [SP_ENV_05_01] AdviceCall: a format failure twice; VerifyAdvice: no item
test('AdviceCall — збій форми двічі, жодного пункту: reason format with calls 2; all names unknown → no valid items', async () => {
  const twice = io([{ text: 'not json', in: 10, out: 1 }, { text: 'still not', in: 12, out: 1 }])
  expect(await adviceCall(twice.io, session(), machine(), AT)).toEqual({ reason: 'format', calls: 2, in: 22, out: 2 })
  expect(twice.seen[0]!.model).toBe('sonnet')
  expect(twice.seen[0]!.prompt).toHaveLength(1)
  expect(twice.seen[1]!.prompt).toHaveLength(2)
  const none = io([{ text: '{"groups":[{"task":"x","items":[{"name":"Nope","when":"w"}]}]}', in: 5, out: 5 }])
  expect(await adviceCall(none.io, session(), null, AT)).toEqual({ reason: 'no valid items', calls: 1, in: 5, out: 5 })
  const good = io([{ text: '{"groups":[{"task":"Read","items":[{"name":"Read","when":"a file"}]}]}', in: 5, out: 5 }])
  expect(await adviceCall(good.io, session(), null, AT)).toEqual({
    advice: { groups: [{ task: 'Read', items: [{ name: 'Read', kind: 'tool', when: 'a file' }] }], at: AT, host: '2.1.337' },
    calls: 1,
    in: 5,
    out: 5,
  })
})

const ADVICE = {
  at: AT,
  host: '2.1.337',
  session: 's',
  machine: 'm',
  groups: [
    {
      task: 'Fetch and look',
      items: [
        { name: 'WebFetch', kind: 'tool' as const, when: 'a page by URL' },
        { name: 'Gone', kind: 'tool' as const, when: 'no longer there' },
        { name: 'git', kind: 'program' as const, when: 'history' },
      ],
    },
    { task: 'Vanished', items: [{ name: 'Gone2', kind: 'command' as const, when: 'x' }] },
  ],
}

// [SP_ENV_05_01] EnvSkillText: the full overview
test('EnvSkillText — повний огляд: header, advice with * of deferred tools, facts, machine, programs; items gone from the inventory skipped', () => {
  const text = envSkillText(ok(project({ advice: ADVICE })), ok(machine()), NOW, new Map())
  expect(text).toBe(
    [
      '# Environment',
      'Claude Code 2.1.337 · session part collected 2026-12-06 09:00 UTC · machine part collected 2026-12-06 09:01 UTC',
      '',
      '## Advice',
      `Written by a helper model from the inventory below; every name was checked against it. Check the facts before relying on a piece of advice. ${ENV_DEFERRED_NOTE}`,
      '### Fetch and look',
      '- WebFetch* — a page by URL',
      '- git — history',
      '',
      '## Tools',
      'Built-in: Read, ToolSearch, WebFetch*',
      'MCP claude.ai Figma (connected): mcp__claude_ai_Figma__get_screenshot*',
      'Plugin visual: show',
      '',
      '## Skills and commands',
      'builtin: compact',
      'user: dev-flow',
      'plugin: visual:picture-design',
      '',
      '## MCP servers',
      'claude.ai Figma (claudeai, connected)',
      'Disabled: claude.ai Gmail',
      '',
      '## Plugins',
      'visual@claudemods (managed, enabled)',
      '',
      '## Machine',
      'Manjaro Linux 25 · kernel 6.18.55 · x86_64 · shell zsh · 16 cores · 31.3 GiB RAM · 50.0 GiB free in the project folder · graphical session: yes',
      '',
      '## Programs',
      'runtimes: node 22.11.0',
      'vcs: git 2.47.1',
      'diagrams: dot',
      'Not found: docker',
    ].join('\n'),
  )
  expect(envSkillText({ state: 'missing' }, { state: 'unreadable', reason: 'x' }, NOW, new Map())).toBe(ENV_NOT_COLLECTED)
  const noAdvice = envSkillText(ok(project({ adviceFailure: { at: AT, reason: 'timeout' } })), { state: 'missing' }, NOW, new Map())
  expect(noAdvice).toContain('## Advice\nNo advice yet: timeout.')
  expect(noAdvice).not.toContain('## Machine')
})

// [SP_ENV_05_01] EnvSkillText: the deferred mark from this process's memory
test('EnvSkillText — позначка відкладеного: no stored deferred, described says deferred → * in advice and facts; described false wins over stored', () => {
  const tools: EnvTool[] = [
    { name: 'Monitor', provider: 'builtin', about: '' },
    { name: 'WebFetch', provider: 'builtin', deferred: true, about: '' },
  ]
  const advice = { ...ADVICE, groups: [{ task: 'Watch', items: [{ name: 'Monitor', kind: 'tool' as const, when: 'a long process' }] }] }
  const described = new Map([
    ['Monitor', { deferred: true }],
    ['WebFetch', { deferred: false }],
  ])
  const text = envSkillText(ok(project({ tools, advice })), { state: 'missing' }, NOW, described)
  expect(text).toContain('- Monitor* — a long process')
  expect(text).toContain('Built-in: Monitor*, WebFetch\n')
  // no ToolSearch in the inventory: no note on loading deferred tools
  expect(text).not.toContain(ENV_DEFERRED_NOTE)
})

// [SP_ENV_05_01] EnvSkillText: Fit
test('EnvSkillText — Fit: facts over ENV_TEXT_MAX are cut with "(+N more)", the advice stays whole', () => {
  const commands = Array.from({ length: 3000 }, (_, i) => ({ name: `command-number-${i}`, source: 'user', about: '' }))
  const text = envSkillText(ok(project({ commands, advice: ADVICE })), ok(machine()), { ...NOW, commands: null }, new Map())
  expect(text.length).toBeLessThanOrEqual(ENV_TEXT_MAX)
  expect(text).toContain('- WebFetch* — a page by URL')
  expect(/user: command-number-0, .* \(\+\d+ more\)/.test(text)).toBe(true)
  // the programs not found go first, whole, before the commands are cut
  expect(text).toContain('Not found: (+1 more)')
  expect(text).toContain('Built-in: Read, ToolSearch, WebFetch*')
})

// [SP_ENV_05_01] DiffLine: a new server, a skill gone
test('DiffLine — нові сервери й команди: a new MCP server and a skill gone give both parts and the /refresh-environment hint', () => {
  const p = project()
  const current: EnvCurrent = {
    host: '2.1.337',
    commands: p.commands.filter(c => c.name !== 'dev-flow'),
    servers: [...p.servers!, { name: 'context7', scope: 'plugin', state: 'connected' }],
    plugins: p.plugins,
  }
  expect(diffLine(p, current)).toBe(
    'Since this overview: new MCP servers: context7; skills and commands gone: dev-flow. The person can refresh it with /refresh-environment.',
  )
  expect(diffLine(p, NOW)).toBe(null)
  expect(diffLine(p, { ...NOW, host: '2.1.340' })).toBe(
    'Since this overview: host now 2.1.340 (overview from 2.1.337). The person can refresh it with /refresh-environment.',
  )
})

// [SP_ENV_05_01] EnvPointer
test('EnvPointer — вступ: a collected project names the host and the UTC date; none collected → ENV_POINTER_NONE', () => {
  expect(envPointer(ok(project()))).toBe(envPointerText('2.1.337', '2026-12-06'))
  expect(envPointer(ok(project()))).toContain('(Claude Code 2.1.337, collected 2026-12-06)')
  expect(envPointer({ state: 'missing' })).toBe(ENV_POINTER_NONE)
})

// [SP_ENV_05_02] the root's path stands in no text
test('Root path — шлях кореня не в текстах: overview, pointer, line and helper input name no root even when a description does', () => {
  const tools: EnvTool[] = [{ name: 'Read', provider: 'builtin', about: `Reads ${ROOT}/src and ~/notes.` }]
  const p = project({ tools })
  const texts = [
    envSkillText(ok(p), ok(machine()), NOW, new Map()),
    envPointer(ok(p)),
    adviceInput(p, machine()),
    envLine({ kind: 'updated', host: '2.1.337', counts: envCounts(p, null, machine()), advice: { groups: 3, in: 20000, out: 3000 } }, false)!,
  ]
  for (const t of texts) expect(t).not.toContain(ROOT)
  expect(texts[2]).toContain('Read [builtin] — Reads <project>/src and ~/notes.')
  expect(texts[3]).toBe(
    'environment overview updated for Claude Code 2.1.337: 1 tools, 3 skills and commands, 1 MCP servers, 1 plugins, 3 programs; advice in 3 groups ($0.07).',
  )
})

// [SP_ENV_05_04] a big MCP server
test('Big MCP server — великий MCP-сервер: 120 tools → helper input has 25 with descriptions and the rest as names; facts 25 names and (+95 more)', () => {
  const tools: EnvTool[] = Array.from({ length: 120 }, (_, i) => ({ name: `mcp__big__t${i}`, provider: 'mcp' as const, server: 'big', about: `Tool ${i}.` }))
  const servers = [{ name: 'big', scope: 'user', state: 'connected' }]
  const p = project({ tools, servers })
  const input = adviceInput(p, null)
  expect(input).toContain('mcp__big__t24 [mcp big] — Tool 24.')
  expect(input).not.toContain('Tool 25.')
  expect(input).toContain(`more tools of big: ${Array.from({ length: 95 }, (_, i) => `mcp__big__t${i + 25}`).join(', ')}`)
  const text = envSkillText(ok(p), { state: 'missing' }, { ...NOW, servers }, new Map())
  expect(text).toContain('mcp__big__t24 (+95 more)')
  expect(text).not.toContain('mcp__big__t25')
})

// [SP_ENV_05_04] the helper's input over ENV_INPUT_MAX
test('AdviceInput — понад ENV_INPUT_MAX: descriptions go from the ends of the sections, every name stays', () => {
  const tools: EnvTool[] = Array.from({ length: 400 }, (_, i) => ({ name: `tool-${i}`, provider: 'builtin' as const, about: 'D'.repeat(150) + i }))
  const commands = Array.from({ length: 400 }, (_, i) => ({ name: `cmd-${i}`, source: 'user', about: 'C'.repeat(150) + i }))
  const input = adviceInput(project({ tools, commands }), machine())
  expect(input.length).toBeLessThanOrEqual(ENV_INPUT_MAX)
  expect(tools.every(t => input.includes(`\n${t.name} [builtin]`))).toBe(true)
  expect(commands.every(c => input.includes(`\n${c.name} [user]`))).toBe(true)
  expect(input).toContain(`tool-0 [builtin] — ${'D'.repeat(150)}0`)
  expect(input).toContain(`cmd-0 [user] — ${'C'.repeat(150)}0`)
  expect(input).toContain('tool-399 [builtin]\n')
  expect(input).toContain('# Programs found\nnode 22.11.0 [runtimes]')
})
