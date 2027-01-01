// [PL_MAIL_P4] [SP_MAIL_05_01] [SP_MAIL_05_02] TriagePolicy: what a triage session may call.

import { expect, test } from 'claude-code/testing'
import { canonical, type Facts, isCore, POLICY_FAILED, triageFacts, triageVerdict, type Verdict } from '../hooks/policy'
import { send } from '../hooks/send'
import { DENY_FAILED, DENY_SHELL, DENY_TOOL, DENY_WRITE, TOOL } from '../hooks/texts'
import { claimRun, take } from '../hooks/triage'
import { A, B, runOf, World } from './world'

/** The folders of the fake machine: the name a path is given by, and where it really is. */
const FOLDERS = new Map<string, string>([
  ['/', '/'], ['/p', '/p'], ['/p/a', '/p/a'], ['/p/a/src', '/p/a/src'], ['/p/b', '/p/b'], ['/p/b/todo', '/p/b/todo'], ['/p/b/src', '/p/b/src'],
  ['/p/b/.claude', '/p/b/.claude'], ['/p/b/todo/out', '/elsewhere/out'], ['/home/u/.claude/skills/x', '/home/u/.claude/skills/x'],
])
const host = { folder: async (path: string) => FOLDERS.get(path) ?? null }
const facts: Facts = { root: '/p/b', patterns: ['todo/**'], sender: '/p/a', skills: ['/home/u/.claude/skills'] }
const ASK: Verdict = { decision: 'ask' }
const CORE: Verdict = { decision: 'allow' }
const PLUGIN: Verdict = { decision: 'allow', reason: "named-values rewrote this call's input" }
const check = (tool: string, input: unknown, inner: Verdict, isReadOnly?: boolean, f: Facts = facts) => triageVerdict(host, f, { tool, input, isReadOnly }, inner)

test('A write goes only into a declared path of the project, whatever the chain beneath allowed', async () => {
  expect(await check('Edit', { file_path: '/p/b/todo/list.md' }, ASK)).toEqual({ decision: 'allow' })
  expect(await check('Write', { file_path: '/p/b/todo/new.md' }, ASK)).toEqual({ decision: 'allow' })
  // the tool resolves these its own way (the shell's folder, the home folder): the mod compares none of them
  expect(await check('Write', { file_path: 'todo/new.md' }, ASK)).toEqual({ decision: 'deny', reason: DENY_WRITE })
  expect(await check('Write', { file_path: '~/todo/new.md' }, ASK, undefined, { ...facts, patterns: ['**'] })).toEqual({ decision: 'deny', reason: DENY_WRITE })
  expect(await check('NotebookEdit', { file_path: '/p/b/todo/a.ipynb', notebook_path: '/p/b/src/a.ipynb' }, ASK)).toEqual({ decision: 'deny', reason: DENY_WRITE })
  expect(await check('NotebookEdit', { notebook_path: '/p/b/todo/n.ipynb' }, ASK)).toEqual({ decision: 'allow' })
  const denied = { decision: 'deny', reason: DENY_WRITE }
  expect(await check('Write', { file_path: '/p/b/src/new.txt' }, ASK)).toEqual(denied)
  // the permission named-values gives a call it changed does not open another path
  expect(await check('Write', { file_path: '/p/b/src/nv.txt' }, PLUGIN)).toEqual(denied)
  expect(await check('Write', { file_path: '/p/a/todo/x.md' }, ASK)).toEqual(denied)
  expect(await check('Edit', {}, ASK)).toEqual(denied)
  expect(await check('Edit', { file_path: '/p/b/todo/list.md' }, ASK, undefined, { ...facts, patterns: [] })).toEqual(denied)
  expect(await check('Edit', { file_path: '/p/b/.claude/agent-mail.json' }, ASK, undefined, { ...facts, patterns: ['**'] })).toEqual(denied)
})

test('A path is compared in its canonical form: a link out of the project and a step upwards are refused', async () => {
  const denied = { decision: 'deny', reason: DENY_WRITE }
  expect(await check('Write', { file_path: '/p/b/todo/out/x.md' }, ASK)).toEqual(denied)
  expect(await check('Write', { file_path: '/p/b/todo/../src/x.ts' }, ASK)).toEqual(denied)
  expect(await check('Write', { file_path: '/p/b/todo/new/../../src/x.ts' }, ASK)).toEqual(denied)
  expect(await canonical(host, '/p/b/todo/new/deep/x.md')).toBe('/p/b/todo/new/deep/x.md')
  expect(await canonical(host, '/p/b/todo/out/x.md')).toBe('/elsewhere/out/x.md')
  expect(await canonical(host, '/nowhere/x')).toBe('/nowhere/x')
  expect(await canonical({ folder: async () => null }, '/x')).toBe(null)
  expect(await canonical(host, 'todo/x.md')).toBe(null)
  expect(await canonical(host, '/p/b/src/../todo/x.md')).toBe(null)
})

test('A refusal of the chain beneath stays a refusal', async () => {
  const inner: Verdict = { decision: 'deny', reason: 'a rule of the person' }
  expect(await check('Edit', { file_path: '/p/b/todo/list.md' }, inner)).toEqual(inner)
  expect(await check(TOOL, { op: 'take' }, inner)).toEqual(inner)
  expect(await check('Read', { file_path: '/p/a/src/x.ts' }, inner)).toEqual(inner)
})

test('A command runs only as a read the core itself allowed', async () => {
  expect(await check('Bash', { command: 'git status --short' }, CORE, true)).toEqual(CORE)
  const denied = { decision: 'deny', reason: DENY_SHELL }
  expect(await check('Bash', { command: 'cat x' }, PLUGIN, true)).toEqual(denied)
  expect(await check('Bash', { command: 'git commit -m x' }, ASK)).toEqual(denied)
  expect(await check('Bash', { command: 'date' }, ASK, true)).toEqual(denied)
  expect(await check('PowerShell', { command: 'rm x' }, CORE)).toEqual(denied)
  expect(isCore(CORE) && !isCore(PLUGIN) && !isCore(ASK)).toBe(true)
})

test('The mail tool is allowed, the tools of row P5 keep the verdict beneath, any other tool runs only as a read', async () => {
  expect(await check(TOOL, { op: 'take' }, ASK)).toEqual({ decision: 'allow' })
  for (const tool of ['Skill', 'ToolSearch', 'Agent', 'Task', 'mcp__usage-limits__limits']) expect(await check(tool, {}, ASK)).toEqual(ASK)
  const denied = { decision: 'deny', reason: DENY_TOOL }
  expect(await check('SendMessage', { to: 'x', message: 'y' }, CORE)).toEqual(denied)
  expect(await check('mcp__visual__session_view', { op: 'plan' }, ASK)).toEqual(denied)
  expect(await check('mcp__x__poke', {}, PLUGIN)).toEqual(denied)
  expect(await check('mcp__x__peek', {}, ASK, true)).toEqual(ASK)
  expect(await check('WebSearch', {}, CORE, true)).toEqual(CORE)
  expect(POLICY_FAILED).toEqual({ decision: 'deny', reason: DENY_FAILED })
})

test('A read outside the project is opened only in the folder of the request\'s sender and in the skills folders', async () => {
  expect(await check('Read', { file_path: '/p/b/src/app.py' }, CORE, true)).toEqual(CORE)
  expect(await check('Read', { file_path: '/p/a/src/x.ts' }, ASK, true)).toEqual({ decision: 'allow' })
  expect(await check('Read', { file_path: '/home/u/.claude/skills/x/SKILL.md' }, ASK, true)).toEqual({ decision: 'allow' })
  expect(await check('Read', { file_path: '/etc/passwd' }, ASK, true)).toEqual(ASK)
  // a folder whose name only begins as the sender's
  expect(await check('Read', { file_path: '/p/ab/x.ts' }, ASK, true)).toEqual(ASK)
  expect(await check('Read', { file_path: '/p/a/src/../../../etc/passwd' }, ASK, true)).toEqual(ASK)
  expect(await check('Read', { file_path: '/p/a/src/x.ts' }, ASK, true, { ...facts, sender: null })).toEqual(ASK)
})

test('The facts of a triage session name the declared paths and the sender of the request in hand', async () => {
  const w = new World()
  w.session('sA', A)
  const sent = await send(w.mail(A, 'sA'), { to: B, subject: 'Q', text: 'Q?', replyTo: null, needsReply: null })
  w.session('tB', B)
  const t = w.mail(B, 'tB', 'triage')
  await w.disk.write(`${B}/.claude/agent-mail.json`, '{"todoPaths":["todo/"]}')
  expect(await triageFacts(t, ['/s'])).toEqual({ root: B, patterns: ['todo/'], sender: null, skills: ['/s'] })
  await claimRun(t, runOf(sent.text), false, 7)
  await take(t)
  expect((await triageFacts(t, [])).sender).toBe(A)
})
