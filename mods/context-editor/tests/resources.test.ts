import type { SessionMessage } from 'claude-code'
import { expect, test } from 'claude-code/testing'
import type { HostRowRecord } from '../hooks/hostrows'
import {
  addResource,
  checkName,
  emptyResources,
  inContext,
  isResourceRequest,
  NAME_EXAMPLE,
  pairsOf,
  RESOURCE_PATH_MAX,
  wholeText,
  withWhole,
  reopenedBy,
  parseResources,
  reloadHint,
  reloadOf,
  reloadText,
  RESOURCE_HOW_MAX,
  type NameIO,
  type ResourceEntry,
  type ResourceRegister,
} from '../hooks/resources'
import { SKILL_FRAME, SUMMARIZED } from '../hooks/rows'
import { renewOf } from '../hooks/store'
import { memStore, missingRead, prompt, reply, result, use } from './row-fixtures'

const ROOT = '/p'
const big = (n: number) => 'x'.repeat(n)
const read = (id: string, path: string, part: { offset?: number; limit?: number } = {}) => use(id, 'Read', undefined, { file_path: path, ...part })
const skillRecord = (id: string, name: string, after: string, chars = 21_400): HostRowRecord => ({
  id,
  kind: 'skill',
  after,
  afterKind: 'response',
  afterHead: 'your call Skill',
  text: `${SKILL_FRAME}/home/u/.claude/skills/${name}\n\n# ${name}`,
  chars,
  name,
})

function register(rows: readonly SessionMessage[], start: ResourceRegister = emptyResources()) {
  const mem = memStore<ResourceRegister>(missingRead(start), emptyResources, parseResources)
  const io: NameIO = { renew: renewOf(mem.store), pairs: () => pairsOf(rows, ROOT), root: ROOT, ref: ref => (ref === 'c7' ? 'a' : undefined), now: () => 5 }
  const entries = () => (mem.log.file.state === 'unreadable' ? [] : mem.log.file.value.entries)
  return { io, entries }
}

// Keep reason: spec ([SP_CTX_RELOAD_05] row ResourceName, keep).
test('ResourceName — форми: a name is exactly one of call, path and other; a field of another form, an empty or too long text and a bad "lines" are refused with the field named', async () => {
  expect(checkName({ call: 'c7', how: 'the build log' })).toEqual({ call: 'c7', how: 'the build log' })
  expect(checkName({ path: 'docs/rules.md', lines: '10-40' })).toEqual({ path: 'docs/rules.md', lines: { from: 10, to: 40 } })
  expect(checkName({ other: 'the ticket\n  PROJ-12: ask the tracker' })).toEqual({ other: 'the ticket PROJ-12: ask the tracker' })
  const refused = (raw: unknown, word: string) => {
    const out = checkName(raw)
    expect('error' in out && out.error.startsWith('RESOURCE_FORM') && out.error.includes(word)).toBe(true)
  }
  refused({ call: 'c7', path: 'a.md' }, 'exactly one')
  refused({}, 'exactly one')
  refused({ path: 'a.md', how: 'x' }, '"how"')
  refused({ other: 'x', lines: '1-2' }, '"lines"')
  refused({ other: '   ' }, '"other" is empty')
  refused({ other: big(RESOURCE_HOW_MAX + 1) }, `longer than ${RESOURCE_HOW_MAX}`)
  for (const lines of ['0-3', '5-2', 'a-b', 7]) refused({ path: 'a.md', lines }, '"lines"')
  // a line break in a path is refused, never turned into a space of another file's name
  refused({ path: 'a\nb.md' }, 'line break')
  // a long run of blanks around line breaks is flattened in linear time
  expect(checkName({ other: `a${' '.repeat(50_000)}\n${' '.repeat(50_000)}b` })).toEqual({ other: 'a b' })
  // the limit of a path holds for the path the register keeps: a relative one within the limit, too long with the root before it, is refused and nothing is written
  const { io, entries } = register([])
  const long = await addResource(io, { path: big(RESOURCE_PATH_MAX - 1) })
  expect(long.ok).toBe(false)
  expect(long.line.startsWith('RESOURCE_FORM')).toBe(true)
  expect(entries()).toEqual([])
})

// Keep reason: complex (path normalization gives one key), and the spec's keep row of AddResource.
test('AddResource — один файл різними шляхами: a file named by a relative path, by an absolute one and by the Read call that read it is one entry; a part of it is another', async () => {
  const rows = [read('a', '/p/docs/../docs/./rules.md'), result('a', big(3000)), read('b', 'docs/rules.md', { offset: 10, limit: 31 }), result('b', big(900))]
  const { io, entries } = register(rows)
  expect((await addResource(io, { path: 'docs/rules.md' })).line).toBe('resource r1: file docs/rules.md')
  expect((await addResource(io, { path: '/p/docs/rules.md' })).line).toBe('resource r1: already named (file docs/rules.md)')
  // the alias c7 names the call a: a Read of the whole file
  expect((await addResource(io, { call: 'c7' })).line).toBe('resource r1: already named (file docs/rules.md)')
  expect((await addResource(io, { call: 'b' })).line).toBe('resource r2: file docs/rules.md lines 10–40')
  expect((await addResource(io, { path: './docs/rules.md', lines: '10-40' })).line).toBe('resource r2: already named (file docs/rules.md lines 10–40)')
  expect(entries().map(e => (e.kind === 'file' ? [e.id, e.path, e.lines] : e.id))).toEqual([
    ['r1', '/p/docs/rules.md', undefined],
    ['r2', '/p/docs/rules.md', { from: 10, to: 40 }],
  ])
})

// Keep reason: complex (ranges of a part against the reads that cover it), and the spec's keep row of InContext.
test("InContext — частина файла: a named part stands in the context while a read that covers it stands with its real result; a narrower read, a result the mod replaced and a failed read do not hold it", async () => {
  const part: ResourceEntry = { id: 'r1', kind: 'file', path: '/p/a.md', lines: { from: 10, to: 40 }, at: 1 }
  const holds = (rows: SessionMessage[]) => inContext(part, pairsOf(rows, ROOT)) !== undefined
  expect(holds([read('a', 'a.md', { offset: 1, limit: 100 }), result('a')])).toBe(true)
  expect(holds([read('a', 'a.md', { offset: 20, limit: 11 }), result('a')])).toBe(false)
  expect(holds([read('a', '/p/a.md'), result('a')])).toBe(true)
  // offset alone reads to the end of the file
  expect(holds([read('a', 'a.md', { offset: 5 }), result('a')])).toBe(true)
  expect(holds([read('a', 'a.md', { offset: 11 }), result('a')])).toBe(false)
  expect(holds([read('a', 'a.md'), result('a', `${SUMMARIZED}: the rules`)])).toBe(false)
  expect(holds([read('a', 'a.md'), result('a', 'no such file', undefined, true)])).toBe(false)
  expect(holds([read('a', 'a.md')])).toBe(false)
  // a file named whole is held by any read of it, a part too, and such a read opens it again
  const whole: ResourceEntry = { id: 'r2', kind: 'file', path: '/p/a.md', at: 1 }
  expect(inContext(whole, pairsOf([read('a', 'a.md', { offset: 1, limit: 100 }), result('a')], ROOT))?.id).toBe('a')
  expect(inContext(whole, pairsOf([read('a', 'a.md'), result('a')], ROOT))?.id).toBe('a')
  expect(inContext(whole, pairsOf([read('a', 'b.md'), result('a')], ROOT))).toBe(undefined)
  const listed: ResourceRegister = { entries: [whole], next: 3, listed: [{ key: 'r2', at: 1 }] }
  expect(reopenedBy(listed, { tool: 'Read', input: { file_path: 'a.md', offset: 1, limit: 2000 } }, ROOT)?.keys).toEqual(['r2'])
})

// Keep reason: regression (review round 1: a second compaction before the first prompt lost the list that waited).
test('WholeReload — друге стискання до промпту: the skills of a list still waiting stay in it when another compaction comes before the prompt, with and without named resources', async () => {
  const record = (name: string, chars: number): HostRowRecord => ({ id: 'h1', kind: 'skill', after: 'u', afterKind: 'response', afterHead: 'x', text: `${SKILL_FRAME}/s/${name}\n\nbody`, chars, name })
  const first = withWhole(emptyResources(), [record('dev-flow', 30_000)], 1)!
  expect(first.whole).toEqual({ at: 1, skills: [{ name: 'dev-flow', chars: 30_000 }] })
  // the host row records went with the first compaction
  const second = withWhole(first, [], 2)!
  expect(second.whole).toEqual({ at: 2, skills: [{ name: 'dev-flow', chars: 30_000 }] })
  const entry: ResourceEntry = { id: 'r1', kind: 'other', how: 'ask the tracker', at: 1 }
  const third = withWhole({ ...first, entries: [entry], next: 2 }, [record('rl50', 900)], 3)!
  expect(third.whole?.skills.map(s => s.name)).toEqual(['dev-flow', 'rl50'])
  expect(wholeText(third, ROOT)).toContain('Skills opened before it: dev-flow, rl50')
})

// Keep reason: spec ([SP_CTX_RELOAD_05] row ReloadHint, keep): the selection of what the hint names.
test('ReloadHint — що називає підказка: of the reads a collapse takes only the one that is neither small, nor of a file the agent wrote later, nor read again outside the edit; the skill opened in its rows is named, and the example is a context_tag input', async () => {
  const rows = [
    prompt('go'),
    use('s', 'Skill', undefined, { skill: 'dev-flow' }),
    result('s', 'Launching skill: dev-flow'),
    read('rule', '/p/.dev_flow/rules/docs.md'),
    result('rule', big(3100)),
    read('code', '/p/src/a.ts'),
    result('code', big(5000)),
    read('small', '/p/src/b.ts'),
    result('small', big(200)),
    read('again', '/p/docs/spec.md'),
    result('again', big(4000)),
    reply('done with the stage'),
    // outside the collapse: the agent changed a.ts and read the spec once more
    use('w', 'Edit', undefined, { file_path: '/p/src/a.ts', old_string: 'a', new_string: 'b' }),
    result('w'),
    read('again2', 'docs/spec.md'),
    result('again2', big(4000)),
  ]
  const taken = { rows: new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]), ids: new Set(['s', 'rule', 'code', 'small', 'again']) }
  const none = { rows: new Set<number>(), ids: new Set<string>() }
  const text = reloadHint({ rows, taken, queued: none, entries: [], records: [skillRecord('h1', 'dev-flow', 'u1')], root: ROOT, alias: id => (id === 'rule' ? 'c41' : id) })
  expect(text).toBe(
    'Resources in the rows these edits take. Skills opened in these rows (the apply report gives the call to open each again): dev-flow (~21400 chars). ' +
      `File reads not named: c41 .dev_flow/rules/docs.md (~3100 chars). If one still governs your work, name it before the turn ends: ${NAME_EXAMPLE}`,
  )
  const input = JSON.parse(NAME_EXAMPLE.slice(NAME_EXAMPLE.indexOf('{'))) as { tags: unknown[] }
  expect(isResourceRequest(input.tags[0])).toBe(true)
  // a read already named is among the named, not the reads; nothing to say: no text
  const named: ResourceEntry = { id: 'r1', kind: 'file', path: '/p/.dev_flow/rules/docs.md', at: 1 }
  expect(reloadHint({ rows, taken, queued: none, entries: [named], records: [], root: ROOT, alias: id => id })).toBe('Resources in the rows these edits take. Named: r1 file .dev_flow/rules/docs.md — the apply report will list them.')
  expect(reloadHint({ rows, taken: { rows: new Set([7, 8]), ids: new Set(['small']) }, queued: none, entries: [], records: [], root: ROOT, alias: id => id })).toBe('')
})

// Keep reason: spec ([SP_CTX_RELOAD_05] row ReloadList, keep): what an apply took.
test("ReloadList — що забрало застосування: a named file is listed when its only read went and not while another read of it stays; a skill is listed when its last host row goes and not while a newer one stays", async () => {
  const rules: ResourceEntry = { id: 'r2', kind: 'file', path: '/p/rules.md', lines: { from: 1, to: 80 }, at: 1 }
  const other: ResourceEntry = { id: 'r3', kind: 'other', how: 'ask the tracker for PROJ-12', at: 1 }
  const before = [prompt('go'), read('a', 'rules.md', { limit: 80 }), result('a', big(3100)), read('b', '/p/rules.md'), result('b', big(9000)), reply('ok')]
  const collapsed = [prompt('go'), reply('record of the stage')]
  const oneLeft = [prompt('go'), read('b', '/p/rules.md'), result('b', big(9000)), reply('ok')]
  const gone = [skillRecord('h1', 'dev-flow', 'u1')]
  const list = reloadOf([rules, other], before, collapsed, gone, [], ROOT)
  expect(list?.keys).toEqual(['r2', 'skill:dev-flow'])
  expect(reloadText(list, 'compaction')).toBe(
    [
      'Resources that went with the compressed rows — open again what the next step needs before going on:',
      '- r2 file rules.md lines 1–80 (~9000 chars): Read {"file_path":"/p/rules.md","offset":1,"limit":80}',
      '- skill dev-flow (~21400 chars): Skill {"skill":"dev-flow"}',
    ].join('\n'),
  )
  // the whole-file read still holds the part; the newer row of the skill still stands
  expect(reloadOf([rules, other], before, oneLeft, gone, [skillRecord('h2', 'dev-flow', '#3')], ROOT)).toBe(undefined)
  // nothing named and no skill row: no list, so the report is as before the change
  expect(reloadOf([], before, collapsed, [], [], ROOT)).toBe(undefined)
  expect(reloadText(undefined, 'compaction')).toBe('')
})
