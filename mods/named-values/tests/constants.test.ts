// [SP_NVAL_01_06] [SP_NVAL_02_14] [SP_NVAL_02_13] [SP_NVAL_02_07] [C_NVAL_DEC_20] Phase 11 of PL_NVAL: the built-in
// constants of the host, ListConstants, the subagent line with constants, ConstantHint, and the rows of
// [SP_NVAL_05_04] about built-in names and literal content.

import { expect, test } from 'claude-code/testing'
import { onAgentSpawn, type SpawnEvent } from '../hooks/agents'
import { type CallEvent, onToolCall, valuesNext } from '../hooks/calls'
import type { CallResult } from '../hooks/mask'
import { refText } from '../hooks/refs'
import { listConstants, type ResolveDeps, resolve } from '../hooks/resolve'
import { operation } from '../hooks/space'
import { startList } from '../hooks/start'
import {
  ARROW,
  constantHint,
  constantValue,
  FALLBACK_CLOSE,
  FALLBACK_OPEN,
  HINT_COMMAND_MAX,
  HINT_REPEAT_MAX,
  MARK,
  refusal,
  SPAWN_LINE_MAX,
  spawnLine,
  spawnName,
  spawnPart,
  valuesError,
} from '../hooks/texts'
import { codePoints } from '../hooks/measure'
import { APP, bash, bashCall, OWN, recorder, SECRET, World } from './hook-fixtures'

const opOf = (w: World, agent?: string) => operation(w.st, w.ids(agent))
const rdOf = (w: World): ResolveDeps => ({ op: opOf(w), mem: w.st.mem, src: w.src, retire: () => {} })
const run = (w: World, a: Record<string, unknown>): Promise<CallResult> => valuesNext(w.call())({ tool: OWN, tool_use_id: 'tu-v', ...a })
const row = (space: 'RUNTIME' | 'SESSION' | 'PROJECT' | 'GLOBAL', name: string, content: string): string =>
  refText(space, name) + constantValue(JSON.stringify(content))
const spawned = async (w: World): Promise<string> => {
  const seen: SpawnEvent[] = []
  await onAgentSpawn(w.agents(), { prompt: 'go', description: 'd', subagentType: 'general-purpose' }, async e => seen.push(e))
  return seen[0]!.prompt
}
const hinted = (refs: string[]) => ({ ...bash('ok'), context: [constantHint(refs)] })

test('[SP_NVAL_05_01] Resolve: вбудовані константи хоста — scratchpad and git_root from the host once per operation; absent ones do not exist; the names are reserved', async () => {
  const w = new World()
  let reads = 0
  const asked: string[] = []
  w.st.host = { scratchpad: async () => (reads++, '/tmp/sp'), workingCopy: async path => (reads++, asked.push(path), { vcs: 'git', root: '/home/me/src' }), transcriptPath: async () => null, configDir: async () => null }
  const d = rdOf(w)
  expect(await resolve(d, 'scratchpad', null)).toMatchObject({ kind: 'found', content: '/tmp/sp', space: 'RUNTIME', readonly: true })
  expect(await resolve(d, 'git_root', 'RUNTIME')).toMatchObject({ kind: 'found', content: '/home/me/src' })
  await resolve(d, 'scratchpad', null)
  expect(reads).toBe(2) // each read once in an operation
  expect(asked).toEqual([APP]) // the working copy of the project root, not of the shell's folder
  w.st.host = { scratchpad: async () => null, workingCopy: async () => ({ vcs: 'hg', root: '/home/me/hg' }), transcriptPath: async () => null, configDir: async () => null }
  expect(await resolve(rdOf(w), 'git_root', 'RUNTIME')).toMatchObject({ kind: 'missing' }) // not a git working copy
  w.host(null, null)
  expect(await resolve(rdOf(w), 'git_root', 'RUNTIME')).toEqual({ kind: 'missing', reason: 'this session is not in a git repository' })
  const { seen, next } = recorder(() => bash('ok'))
  expect(await onToolCall(w.call(), bashCall(`ls ${MARK}scratchpad`), next)).toEqual({ deny: refusal(OWN, [`${MARK}scratchpad: NV_UNKNOWN_NAME (this session has no scratchpad folder)`]) })
  await onToolCall(w.call(), bashCall(`ls ${MARK}scratchpad${FALLBACK_OPEN}/tmp${FALLBACK_CLOSE}`, 'tu-2'), next)
  expect(seen[0]!.command).toBe('ls /tmp')
  expect(await run(w, { op: 'read', name: 'scratchpad' })).toEqual({ deny: valuesError('read', 'NV_NOT_FOUND', 'this session has no scratchpad folder') })
  expect(await run(w, { op: 'write', name: 'git_root', space: 'PROJECT', value: '/x' })).toEqual({ deny: valuesError('write', 'NV_RESERVED', 'git_root') })
})

test('[SP_NVAL_05_01] ListConstants: порядок і вміст — built-ins first (git_root equal to the project root left out), then the read-only values and the templates by space and name', async () => {
  const w = new World()
  w.host('/tmp/sp', `${APP}/`)
  w.sessionValue('work', '/tmp/work', { readonly: true })
  w.sessionValue('plain', '/x')
  const params = [{ name: 'a', description: 'b', default: null }]
  w.sessionValue('up', 'echo "$a"', { note: 'Uploads', params }) // a template of any rights ([SP_NVAL_02_14])
  w.person('PROJECT', `[tok]\nvalue = '${SECRET}'\nhidden = true\nreadonly = true\n[home]\nenv = 'HOME'\nreadonly = true\n[shared]\nvalue = '/p'\nreadonly = true\nnote = 'n'\n`)
  w.person('GLOBAL', "[shared]\nvalue = '/g'\nreadonly = true\n[url]\nvalue = 'https://x.example'\nreadonly = true\n")
  const c = (ref: string, content: string | null, over: object = {}) => ({ ref, builtin: false, content, source: null, note: '', shadowedBy: null, params: [], ...over })
  expect(await listConstants(opOf(w), ['SESSION', 'PROJECT', 'GLOBAL'])).toEqual([
    c(refText('RUNTIME', 'project_root'), APP, { builtin: true }),
    c(refText('RUNTIME', 'scratchpad'), '/tmp/sp', { builtin: true }),
    c(refText('SESSION', 'up'), 'echo "$a"', { note: 'Uploads', params }),
    c(refText('SESSION', 'work'), '/tmp/work'),
    c(refText('PROJECT', 'home'), null, { source: 'env' }),
    c(refText('PROJECT', 'shared'), '/p', { note: 'n' }),
    c(refText('PROJECT', 'tok'), null),
    c(refText('GLOBAL', 'shared'), '/g', { shadowedBy: 'PROJECT' }),
    c(refText('GLOBAL', 'url'), 'https://x.example'),
  ])
  // the spaces asked for only; the shadowing still sees the spaces before
  w.person('PROJECT', "[url]\nvalue = '/u'\n")
  expect((await listConstants(opOf(w), ['GLOBAL'])).map(x => [x.ref, x.shadowedBy])).toEqual([
    [refText('RUNTIME', 'project_root'), null],
    [refText('RUNTIME', 'scratchpad'), null],
    [refText('GLOBAL', 'shared'), null],
    [refText('GLOBAL', 'url'), 'PROJECT'],
  ])
})

test('[SP_NVAL_05_01] StartList: константи першими — built-ins, then the constants of PROJECT and GLOBAL with note, then the other rows of list', async () => {
  const w = new World()
  w.host('/tmp/sp', null)
  w.person('PROJECT', "[repo_dir]\nvalue = '/srv/app'\nreadonly = true\nnote = 'the repo'\n[draft]\nvalue = 'wip'\n")
  w.person('GLOBAL', "[url]\nvalue = 'https://x.example'\nreadonly = true\n")
  const lines = (await startList(w.agents(), { text: 'hi' }, new Set()))!.split('\n')
  expect(lines.slice(1)).toEqual([
    row('RUNTIME', 'project_root', APP),
    row('RUNTIME', 'scratchpad', '/tmp/sp'),
    `${row('PROJECT', 'repo_dir', '/srv/app')}  — the repo`,
    row('GLOBAL', 'url', 'https://x.example'),
    `${refText('PROJECT', 'draft')}  visible RW  3 chars  person  "wip"`,
  ])
  // empty spaces: the built-in constants only
  const e = new World()
  expect((await startList(e.agents(), { text: 'hi' }, new Set()))!.split('\n').slice(1)).toEqual([row('RUNTIME', 'project_root', APP)])
})

test('[SP_NVAL_05_01] OnAgentSpawn: константи з вмістом — constants first (hidden: (hidden), hidden content: its reference), then Other values within the bounds', async () => {
  const w = new World()
  w.host('/tmp/sp', null)
  w.sessionValue('work', '/tmp/work', { readonly: true })
  w.sessionValue('key', SECRET, { readonly: true, hidden: true })
  w.person('PROJECT', `[cfg]\nvalue = 'token=${SECRET}'\nreadonly = true\n`)
  w.person('GLOBAL', "[url]\nvalue = 'https://x.example'\n")
  for (let i = 0; i < 40; i++) w.sessionValue(`n${String(i).padStart(2, '0')}`, 'x')
  const prompt = await spawned(w)
  const cons = [
    row('RUNTIME', 'project_root', APP),
    row('RUNTIME', 'scratchpad', '/tmp/sp'),
    `${refText('SESSION', 'key')} (hidden)`,
    row('SESSION', 'work', '/tmp/work'),
    `${refText('PROJECT', 'cfg')} = ${JSON.stringify(`token=${refText('SESSION', 'key')}`)}`,
  ]
  const others = Array.from({ length: 25 }, (_, i) => spawnName('SESSION', `n${String(i).padStart(2, '0')}`, false))
  expect(prompt).toBe(`go\n\n${spawnLine(OWN, spawnPart(cons, 0), null, spawnPart(others, 16))}`) // 5 + 25 positions, 16 more
  expect(prompt.includes(SECRET)).toBe(false)
  // SPAWN_LINE_MAX cuts in the constants part: it ends with the count, and Other values is left out
  const big = new World()
  big.person('PROJECT', Array.from({ length: 20 }, (_, i) => `[c${String(i).padStart(2, '0')}]\nvalue = '${'p'.repeat(290)}'\nreadonly = true\n`).join(''))
  big.sessionValue('other', 'x')
  const cut = await spawned(big)
  expect([codePoints(cut) - 'go\n\n'.length <= SPAWN_LINE_MAX, cut.includes('Other values:'), /, \+\d+ more\. When a long path/.test(cut)]).toEqual([true, false, true])
})

test('[SP_NVAL_05_02] I2: рядок константи, обрізаний посеред прихованого вмісту — the content is masked before the CONSTANT_SHOW_MAX cut in the start list and the subagent line', async () => {
  const w = new World()
  w.person('GLOBAL', `[s]\nvalue = '${SECRET}'\nhidden = true\n`)
  w.person('PROJECT', `[long]\nvalue = '${'a'.repeat(290)}${SECRET}'\nreadonly = true\n`)
  const start = (await startList(w.agents(), { text: 'hi' }, new Set()))!
  const prompt = await spawned(w)
  expect([start.includes(SECRET.slice(0, 8)), prompt.includes(SECRET.slice(0, 8)), start.includes(refText('PROJECT', 'long'))]).toEqual([false, false, true])
})

test('[SP_NVAL_05_01] ConstantHint: буквальний вміст — a Bash command with the project root gets the hint after its result', async () => {
  const w = new World()
  w.person('PROJECT', `[root_copy]\nvalue = '${APP}'\nreadonly = true\n`) // the same content: the first constant, the built-in
  expect(await onToolCall(w.call(), bashCall(`ls ${APP}/docs`), async () => bash('ok'))).toEqual(hinted([refText('RUNTIME', 'project_root')]))
})

test('[SP_NVAL_05_01] ConstantHint: межі збігу — the start of a longer argument matches, the end of a word does not; short constants are not looked for; the longer match wins', async () => {
  const w = new World()
  w.person('PROJECT', `[test_cmd]\nvalue = 'make test-all'\nreadonly = true\n[short]\nvalue = 'ls -la'\nreadonly = true\n[docs_dir]\nvalue = '${APP}/docs'\nreadonly = true\n`)
  const call = (command: string, id: string) => onToolCall(w.call(), bashCall(command, id), async () => bash('ok'))
  expect(await call('make test-all -j4', 't1')).toEqual(hinted([refText('PROJECT', 'test_cmd')]))
  expect(await call('ls -la', 't2')).toEqual(bash('ok'))
  expect(await call('xmake test-all', 't3')).toEqual(bash('ok'))
  expect(await call(`cat ${APP}/docs/x.md`, 't4')).toEqual(hinted([refText('PROJECT', 'docs_dir')]))
  // twice: the second occurrence of the longer content is taken too, the project root inside it is not named
  expect(await call(`cat ${APP}/docs/x.md ${APP}/docs/y.md`, 't5')).toEqual(hinted([refText('PROJECT', 'docs_dir')]))
  // a sibling folder is no path under the constant: no reference spells it
  expect(await call(`ls ${APP}2/x ${APP}-old ${APP}.bak`, 't6')).toEqual(bash('ok'))
  // a longer constant at its repeat limit still takes its occurrences
  for (let i = 0; i < HINT_REPEAT_MAX - 2; i++) await call(`cat ${APP}/docs/z.md`, `t7${i}`)
  expect(await call(`cat ${APP}/docs/x.md`, 't8')).toEqual(bash('ok'))
})

test('[SP_NVAL_05_01] ConstantHint: вміст із `/` у кінці — a constant whose content ends with / matches a path under it; the project root inside it is taken', async () => {
  const w = new World()
  w.person('PROJECT', `[app_dir]\nvalue = '${APP}/'\nreadonly = true\n`)
  expect(await onToolCall(w.call(), bashCall(`cat ${APP}/docs`), async () => bash('ok'))).toEqual(hinted([refText('PROJECT', 'app_dir')]))
})

test('[SP_NVAL_05_01] ConstantHint: частота — at most HINT_REPEAT_MAX hints about one constant to one agent; another agent gets its own', async () => {
  const w = new World()
  const results = []
  for (let i = 0; i <= HINT_REPEAT_MAX; i++) results.push(await onToolCall(w.call(), bashCall(`ls ${APP}`, `t${i}`), async () => bash('ok')))
  expect(results.map(r => r.context !== undefined)).toEqual([...Array(HINT_REPEAT_MAX).fill(true), false])
  expect(await onToolCall(w.call(), bashCall(`ls ${APP}`, 'ts', 'a1'), async () => bash('ok'))).toEqual(hinted([refText('RUNTIME', 'project_root')]))
})

test('[SP_NVAL_05_01] ConstantHint: не той виклик — Read, a capture, the mod\'s refusal, the core\'s deny, a hidden constant and a command over HINT_COMMAND_MAX get no hint', async () => {
  const w = new World()
  w.person('PROJECT', `[secret]\nvalue = '${SECRET}'\nhidden = true\nreadonly = true\n`)
  const ok = async (): Promise<CallResult> => bash('ok')
  const read: CallEvent = { tool: 'Read', tool_use_id: 'r1', file_path: `${APP}/x` }
  expect(await onToolCall(w.call(), read, async () => ({ result: 'text', text: 'text' }))).toEqual({ result: 'text', text: 'text' })
  expect((await onToolCall(w.call(), bashCall(`ls ${APP} ${MARK}${ARROW}out`, 'c1'), async () => bash('a long enough result'))).context).toBeUndefined()
  expect((await onToolCall(w.call(), bashCall(`ls ${APP} ${MARK}nope`, 'c2'), ok)).context).toBeUndefined()
  expect(await onToolCall(w.call(), bashCall(`ls ${APP}`, 'c3'), async () => ({ deny: 'Permission denied' }))).toEqual({ deny: 'Permission denied' })
  expect((await onToolCall(w.call(), bashCall(`echo ${SECRET}`, 'c4'), ok)).context).toBeUndefined()
  expect((await onToolCall(w.call(), bashCall(`ls ${APP} ${'x'.repeat(HINT_COMMAND_MAX)}`, 'c5'), ok)).context).toBeUndefined()
  // the command as the model wrote it: a reference only, no literal content
  expect((await onToolCall(w.call(), bashCall(`ls ${refText('RUNTIME', 'project_root')}@sh/docs`, 'c6'), ok)).context).toBeUndefined()
})

test('[SP_NVAL_05_01] ConstantHint: збій — ListConstants throws: the result as it came and a debug line without content', async () => {
  const w = new World()
  w.st.host = { scratchpad: async () => Promise.reject(new Error('host down')), workingCopy: async () => null, transcriptPath: async () => null, configDir: async () => null }
  expect(await onToolCall(w.call(), bashCall(`ls ${APP}`), async () => bash('ok'))).toEqual(bash('ok'))
  expect(w.fs.debug.at(-1)).toBe('named-values: constant hint failed: host down')
})

test("[SP_NVAL_05_04] Ім'я, яке стало вбудованим — a value written before its name became built-in stays, RUNTIME shadows it", async () => {
  const w = new World()
  w.host('/tmp/sp', null)
  w.person('PROJECT', "[scratchpad]\nvalue = '/legacy'\n")
  w.sessionValue('git_root', '/old') // space.json still parses
  const d = rdOf(w)
  expect(await resolve(d, 'scratchpad', null)).toMatchObject({ kind: 'found', space: 'RUNTIME', content: '/tmp/sp' })
  expect(await resolve(d, 'scratchpad', 'PROJECT')).toMatchObject({ kind: 'found', space: 'PROJECT', content: '/legacy' })
  expect(await resolve(d, 'git_root', 'SESSION')).toMatchObject({ kind: 'found', content: '/old' })
  expect(await run(w, { op: 'write', name: 'scratchpad', value: '/x' })).toEqual({ deny: valuesError('write', 'NV_RESERVED', 'scratchpad') })
  const list = ((await run(w, { op: 'list' })).result as string).split('\n')
  expect(list.includes(`${refText('PROJECT', 'scratchpad')}  visible RW  7 chars  person  "/legacy"  (shadowed by RUNTIME)`)).toBe(true)
})

test('[SP_NVAL_05_04] Корінь git — корінь проєкту: git_root resolves, the start list and the subagent line leave it out, the hint names project_root', async () => {
  const w = new World()
  w.host(null, APP)
  expect(await resolve(rdOf(w), 'git_root', null)).toMatchObject({ kind: 'found', content: APP })
  expect((await startList(w.agents(), { text: 'hi' }, new Set()))!.includes('git_root')).toBe(false)
  expect((await spawned(w)).includes('git_root')).toBe(false)
  expect(await onToolCall(w.call(), bashCall(`cd ${APP}`), async () => bash('ok'))).toEqual(hinted([refText('RUNTIME', 'project_root')]))
})

test('[SP_NVAL_05_04] Сесія без теки scratchpad чи поза git: neither list, the start list nor the subagent line shows them', async () => {
  const w = new World()
  w.host(null, null)
  const list = (await run(w, { op: 'list', space: 'RUNTIME' })).result as string
  expect([list.includes('scratchpad'), list.includes('git_root'), list.includes('project_root')]).toEqual([false, false, true])
  const start = (await startList(w.agents(), { text: 'hi' }, new Set()))!
  expect([start.includes('scratchpad'), start.includes('git_root')]).toEqual([false, false])
  const line = await spawned(w)
  expect([line.includes(`${MARK}RUNTIME::scratchpad`), line.includes('git_root')]).toEqual([false, false])
})

test('[SP_NVAL_05_04] Буквальний вміст у файлі — Write with the project root in its content gets no hint: ConstantHint looks at Bash commands only', async () => {
  const w = new World()
  const e: CallEvent = { tool: 'Write', tool_use_id: 'w1', file_path: `${APP}/run.sh`, content: `cd ${APP}\n` }
  expect(await onToolCall(w.call(), e, async () => ({ result: 'ok', text: 'ok' }))).toEqual({ result: 'ok', text: 'ok' })
})
