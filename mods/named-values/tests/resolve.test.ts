// [SP_NVAL_02_02] [SP_NVAL_02_08] Resolve, Lookup and ListValues: the Resolve rows of [SP_NVAL_05_01] and
// the source and file rows of [SP_NVAL_05_04] that phase 3 of PL_NVAL checks.

import { expect, test } from 'claude-code/testing'
import { SOURCE, TOML, VALUE_MAX } from '../hooks/texts'
import { listValues, lookup, type ResolveDeps, resolve, runOutcome } from '../hooks/resolve'
import { isoTime, localDate, operation, personFile, sessionFile, valueFile } from '../hooks/space'
import { done, FakeFs, FakeSources, ROOT, store } from './fs-fixtures'

const SID = 'sess-1'
const APP = '/home/me/src/app'
const GLOBAL = `${ROOT}/global.toml`
const PROJECT = `${ROOT}/${personFile('PROJECT', APP)}`

function setup(answers: Record<string, ReturnType<typeof done> | { kind: 'timeout' }> = {}) {
  const fs = new FakeFs()
  const st = store(fs)
  const src = new FakeSources(answers)
  const retired: [string, string][] = []
  const deps = (agent = 'main'): ResolveDeps => ({
    op: operation(st, { session: SID, root: APP, agent, now: fs.clock }),
    mem: st.mem,
    src,
    retire: (content, ref) => retired.push([content, ref]),
  })
  return { fs, st, src, retired, deps }
}

const sessionValue = (fs: FakeFs, name: string, content: string, over: object = {}) => {
  const path = `${ROOT}/${sessionFile(SID)}`
  const d = fs.text(path) ? JSON.parse(fs.text(path)!) : { version: 1, session: SID, values: {}, reserved: {}, used: [] }
  d.values[name] = { hidden: false, readonly: false, note: '', owner: `${SID}/main`, origin: 'agent', size: content.length, lines: 1, truncated: false, updated: isoTime(fs.clock), ...over }
  fs.put(path, JSON.stringify(d))
  fs.put(`${ROOT}/${valueFile(SID, name)}`, content)
}

test('[SP_NVAL_05_01] Resolve: затінення і вбудоване', async () => {
  const { fs, deps } = setup()
  sessionValue(fs, 'x', 'from-session')
  fs.put(PROJECT, `version = 1\nroot = '${APP}'\n[x]\nvalue = 'from-project'\n[y]\nvalue = 'only-project'\n`)
  const d = deps()
  expect(await resolve(d, 'x', null)).toMatchObject({ kind: 'found', ref: '※SESSION::x', content: 'from-session' })
  expect(await resolve(d, 'x', 'PROJECT')).toMatchObject({ kind: 'found', ref: '※PROJECT::x', content: 'from-project' })
  expect(await resolve(d, 'y', null)).toMatchObject({ kind: 'found', ref: '※PROJECT::y' })
  expect(await resolve(d, 'nope', null)).toEqual({ kind: 'missing' })
  // the built-in names: RUNTIME, before any space, for the form without a space
  const a = deps('agent-7')
  expect(await resolve(a, 'project_root', null)).toMatchObject({ kind: 'found', ref: '※RUNTIME::project_root', content: APP, readonly: true })
  expect(await resolve(a, 'date', 'RUNTIME')).toMatchObject({ content: localDate(fs.clock) })
  expect(await resolve(a, 'agent_id', null)).toMatchObject({ content: 'agent-7' })
  expect(await resolve(a, 'session_id', null)).toMatchObject({ content: SID })
  expect(await resolve(a, 'other', 'RUNTIME')).toEqual({ kind: 'missing' })
  // M1: a name of an Object.prototype member is found where it is written, and nowhere else
  fs.put(GLOBAL, "version = 1\n[constructor]\nvalue = 'from-global'\n")
  const m = deps()
  expect(await resolve(m, 'constructor', null)).toMatchObject({ kind: 'found', ref: '※GLOBAL::constructor', content: 'from-global' })
  expect(await resolve(m, 'valueOf', null)).toEqual({ kind: 'missing' })
  expect(await lookup(m.op, 'hasOwnProperty', null)).toEqual({ kind: 'error', code: 'NV_NOT_FOUND', reason: null })
})

test('[SP_NVAL_05_01] Resolve: джерело-команда', async () => {
  const { fs, src, st, deps } = setup({ 'echo token-12345': done('token-12345\n') })
  fs.put(GLOBAL, "version = 1\n[tok]\ncommand = ['echo', 'token-12345']\nhidden = true\n")
  expect(await resolve(deps(), 'tok', null)).toMatchObject({ kind: 'found', ref: '※GLOBAL::tok', content: 'token-12345', hidden: true })
  expect(await resolve(deps(), 'tok', null)).toMatchObject({ content: 'token-12345' })
  expect(src.runs).toEqual(['echo token-12345']) // the second Resolve takes `sources`
  expect([...st.mem.usedAdd]).toEqual(['※GLOBAL::tok']) // a pending change of `used`
})

test('[SP_NVAL_05_04] Файл людини з помилкою: references into it are refused with its line, the other spaces work', async () => {
  const { fs, deps } = setup()
  sessionValue(fs, 'gone', 'x')
  fs.files.delete(`${ROOT}/${valueFile(SID, 'gone')}`)
  fs.put(GLOBAL, "version = 1\n[tok]\nvalue = 'secret-value'\nhiden = true\n")
  fs.put(PROJECT, `version = 1\nroot = '${APP}'\n[repo]\nvalue = '${APP}'\n`)
  const d = deps()
  expect(await resolve(d, 'tok', 'GLOBAL')).toEqual({ kind: 'error', code: 'NV_SPACE_UNREADABLE', ref: null, reason: `global.toml:4: ${TOML.unknownKey('hiden')}` })
  expect(await resolve(d, 'nope', null)).toMatchObject({ kind: 'error', code: 'NV_SPACE_UNREADABLE' })
  expect(await resolve(d, 'repo', null)).toMatchObject({ kind: 'found', content: APP })
  // a session record without its content file is an unreadable value; a short hidden value of the person is refused
  expect(await resolve(d, 'gone', null)).toEqual({ kind: 'error', code: 'NV_SPACE_UNREADABLE', ref: '※SESSION::gone', reason: `${valueFile(SID, 'gone')}: content file missing` })
  fs.put(GLOBAL, "version = 1\n[pin]\nvalue = '1234'\nhidden = true\n")
  expect(await resolve(deps(), 'pin', 'GLOBAL')).toEqual({ kind: 'error', code: 'NV_HIDDEN_SHORT', ref: '※GLOBAL::pin', reason: null })
})

test('[SP_NVAL_05_04] Команда-джерело висить, вивід джерела понад межу, змінна не задана', async () => {
  const { fs, st, deps } = setup({
    'sleep 60': { kind: 'timeout' },
    'big out': done('x'.repeat(VALUE_MAX + 1)),
    'env:NV_EMPTY': done('\n'),
    'env:NV_UNSET': done('', 1),
  })
  fs.put(GLOBAL, "version = 1\n[slow]\ncommand = ['sleep', '60']\nhidden = true\n[big]\ncommand = ['big', 'out']\n[unset]\nenv = 'NV_UNSET'\n[empty]\nenv = 'NV_EMPTY'\n")
  const d = deps()
  expect(await resolve(d, 'slow', null)).toEqual({ kind: 'error', code: 'NV_SOURCE_FAILED', ref: '※GLOBAL::slow', reason: SOURCE.timeout })
  expect(await resolve(d, 'big', null)).toEqual({ kind: 'error', code: 'NV_SOURCE_FAILED', ref: '※GLOBAL::big', reason: 'output over VALUE_MAX' })
  expect(await resolve(d, 'unset', null)).toMatchObject({ code: 'NV_SOURCE_FAILED', reason: SOURCE.unset('NV_UNSET') })
  expect(await resolve(d, 'empty', null)).toMatchObject({ code: 'NV_SOURCE_FAILED', reason: SOURCE.empty })
  expect(st.mem.sources.size).toBe(0) // nothing kept from a failed source
})

test('[SP_NVAL_05_04] Джерело змінено людиною: the next Resolve runs the new command; one entry per value, the old hidden content retired', async () => {
  const { fs, src, st, retired, deps } = setup({ 'pass show a': done('first-secret\n'), 'pass show b': done('second-secret\n') })
  fs.put(GLOBAL, "version = 1\n[tok]\ncommand = ['pass', 'show', 'a']\nhidden = true\n")
  expect(await resolve(deps(), 'tok', null)).toMatchObject({ content: 'first-secret' })
  fs.clock += 1000
  fs.put(GLOBAL, "version = 1\n[tok]\ncommand = ['pass', 'show', 'b']\nhidden = true\n")
  expect(await resolve(deps(), 'tok', null)).toMatchObject({ content: 'second-secret' })
  expect(src.runs).toEqual(['pass show a', 'pass show b'])
  expect(st.mem.sources.size).toBe(1)
  expect(retired).toEqual([['first-secret', '※GLOBAL::tok']])
})

test('[SP_NVAL_02_08] Lookup: the definition as written; no source runs, no `used` changes', async () => {
  const { fs, src, st, deps } = setup()
  fs.put(GLOBAL, "version = 1\n[tok]\ncommand = ['gh', 'auth', 'token']\nhidden = true\n")
  sessionValue(fs, 'log', 'captured ※a', { origin: 'capture' })
  const op = deps().op
  expect(await lookup(op, 'tok', null)).toMatchObject({ kind: 'person', space: 'GLOBAL', entry: { def: { command: ['gh', 'auth', 'token'] }, hidden: true } })
  expect(await lookup(op, 'log', null)).toMatchObject({ kind: 'session', content: 'captured ※a', meta: { origin: 'capture' } })
  expect(await lookup(op, 'nope', null)).toEqual({ kind: 'error', code: 'NV_NOT_FOUND', reason: null })
  expect(await lookup(op, 'date', 'RUNTIME')).toEqual({ kind: 'error', code: 'NV_NOT_FOUND', reason: null })
  expect(src.runs).toEqual([])
  expect(st.mem.usedAdd.size).toBe(0)
})

test('[SP_NVAL_02_08] ListValues: spaces in order, names by alphabet, shadowing, previews of visible person values', async () => {
  const { fs, deps } = setup()
  sessionValue(fs, 'x', 'session-x', { hidden: true })
  fs.put(PROJECT, `version = 1\nroot = '${APP}'\n[x]\nvalue = 'project-x'\n[b]\nvalue = 'line one\nline two'\n`.replace("'line one\nline two'", "'''\nline one\nline two'''"))
  fs.put(GLOBAL, "version = 1\n[b]\nvalue = 'g'\n[tok]\nenv = 'GH_TOKEN'\nhidden = true\n")
  const { rows, unreadable } = await listValues(deps().op)
  expect(unreadable).toEqual([])
  expect(rows.map(r => `${r.space}::${r.name}${r.shadowedBy ? ` <${r.shadowedBy}` : ''}`)).toEqual([
    'SESSION::x',
    'PROJECT::b',
    'PROJECT::x <SESSION',
    'GLOBAL::b <PROJECT',
    'GLOBAL::tok',
    'RUNTIME::agent_id',
    'RUNTIME::date',
    'RUNTIME::project_root',
    'RUNTIME::session_id',
  ])
  expect(rows[1]).toMatchObject({ preview: 'line one', size: 17 })
  expect(rows[0]).toMatchObject({ hidden: true, preview: null })
  expect(rows[4]).toMatchObject({ source: 'env', size: null, preview: null })
  expect(rows[7]).toMatchObject({ preview: APP })
})

test('[SP_NVAL_02_02] A source port that rejects: NV_SOURCE_FAILED with SOURCE.start, never the error text (M20, round 17)', async () => {
  const { fs, st, src, deps } = setup()
  src.run = async (): Promise<never> => {
    throw new Error('spawn EACCES /private/path')
  }
  fs.put(GLOBAL, "version = 1\n[tok]\ncommand = ['pass', 'show']\n")
  expect(await resolve(deps(), 'tok', null)).toEqual({ kind: 'error', code: 'NV_SOURCE_FAILED', ref: '※GLOBAL::tok', reason: SOURCE.start })
  expect(st.mem.sources.size).toBe(0)
})

test('[SP_NVAL_02_02] A run the host rejected: a timeout once the time limit has passed, else a command that did not start (F4, round 21)', () => {
  expect([runOutcome(10_000, 10_000), runOutcome(12_000, 10_000), runOutcome(15, 10_000)]).toEqual([{ kind: 'timeout' }, { kind: 'timeout' }, { kind: 'failed' }])
})

test('[SP_NVAL_01_04] Шаблон сесії: параметри йдуть з Resolve і Lookup; запис, що порушує правила шаблону, — нечитаний', async () => {
  const { fs, deps } = setup()
  const params = [{ name: 'target', description: 'the host', default: null }]
  sessionValue(fs, 'up', 'echo "$target"', { note: 'Uploads', params })
  sessionValue(fs, 'bad', 'echo "$a"', { params }) // a template needs a note
  const d = deps()
  expect(await resolve(d, 'up', null)).toMatchObject({ kind: 'found', ref: '※SESSION::up', params })
  expect(await lookup(d.op, 'up', null)).toMatchObject({ kind: 'session', meta: { params } })
  const reason = `${sessionFile(SID)}: bad: a template needs a note: what it does`
  expect(await resolve(d, 'bad', null)).toEqual({ kind: 'error', code: 'NV_SPACE_UNREADABLE', ref: '※SESSION::bad', reason })
  expect(await lookup(d.op, 'bad', null)).toEqual({ kind: 'error', code: 'NV_SPACE_UNREADABLE', reason })
  // a person's template carries its parameters too; a plain value has none
  fs.put(GLOBAL, "version = 1\n[t]\nvalue = 'x'\nnote = 'n'\nparams = [{ name = 'a', description = 'b', default = 'c' }]\n[p]\nvalue = 'y'\n")
  expect(await resolve(deps(), 't', null)).toMatchObject({ params: [{ name: 'a', description: 'b', default: 'c' }] })
  expect(await resolve(deps(), 'p', null)).toMatchObject({ params: [] })
})
