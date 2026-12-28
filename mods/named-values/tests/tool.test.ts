// [SP_NVAL_02_08] The tool `values`: the values rows of [SP_NVAL_05_01], I5 and the `share` half of I7 of
// [SP_NVAL_05_02] and the tool rows of [SP_NVAL_05_04] of phase 5 of PL_NVAL; `guide` and the texts that
// point at the skill (phase 8).

import { expect, test } from 'claude-code/testing'
import { maskSet, type MaskDeps, maskText } from '../hooks/mask'
import { expand } from '../hooks/refs'
import { resolve, type ResolveDeps } from '../hooks/resolve'
import { localDate, operation, reserve, storeCapture, valueFile } from '../hooks/space'
import { runValues, type ToolAnswer, type ToolDeps } from '../hooks/tool'
import {
  BAD_FIELD,
  BAD_LINES,
  BUILTIN_ABSENT,
  deleted,
  DESCRIPTION_MAX,
  GUIDE_FAILED,
  GUIDE_TOPICS,
  NEED,
  OPS,
  SKILL,
  SKILL_ABSENT,
  spawnLine,
  startHead,
  TOOL_DESCRIPTION,
  HIDDEN_MIN,
  LIST_MAX,
  listTail,
  LOCK_POLL_MS,
  LOCK_WAIT_MS,
  FILE_MAX,
  NAME_MAX,
  NO_MATCH,
  NOTE_MAX,
  type NvCode,
  PAST_END,
  READ_MAX,
  readCut,
  SAME_SPACE,
  SEARCH_MAX,
  searchMore,
  shared,
  TOML,
  VALUE_MAX,
  VALUES_MAX,
  VALUES_SCHEMA,
  valuesError,
  written,
  WRITTEN_BY,
} from '../hooks/texts'
import { parseSpaceFile } from '../hooks/toml'
import { done, ROOT } from './fs-fixtures'
import { APP, GLOBAL, OWN, PROJECT, SECRET, SID, SPACE_JSON, withIo, World } from './hook-fixtures'

const td = (w: World, agent?: string): ToolDeps => ({
  st: w.st,
  src: w.src,
  mm: w.mm,
  ids: w.ids(agent),
  pairs: () => maskSet({ st: w.st, op: operation(w.st, w.ids(agent)), src: w.src, mm: w.mm }),
  guide: w.guide,
})
const args = (o: Record<string, unknown>): Record<string, unknown> => Object.assign(Object.create(null) as Record<string, unknown>, o)
const run = (w: World, o: Record<string, unknown>, agent?: string): Promise<ToolAnswer> => runValues(td(w, agent), args(o))
const ok = (text: string): ToolAnswer => ({ ok: true, text })
const err = (op: string, code: NvCode, detail: string | null = null): ToolAnswer => ({ ok: false, text: valuesError(op, code, detail) })
const rd = (w: World): ResolveDeps => ({ op: operation(w.st, w.ids()), mem: w.st.mem, src: w.src, retire: () => undefined })
const md = (w: World): MaskDeps => ({ st: w.st, op: operation(w.st, w.ids()), src: w.src, mm: w.mm })
const entry = (w: World, kind: 'PROJECT' | 'GLOBAL', name: string) => {
  const f = parseSpaceFile(w.fs.text(kind === 'GLOBAL' ? GLOBAL : PROJECT)!, kind)
  return f.kind === 'ok' ? f.entries.get(name) : f
}
const ME = `${SID}/main`

test('[SP_NVAL_05_01] values: права; [SP_NVAL_05_02] I5: `write` і `share` з послабленням, `write` у `RUNTIME`', async () => {
  const w = new World()
  expect(await run(w, { op: 'write', name: 'tok', value: SECRET, hidden: true })).toEqual(ok(written('※SESSION::tok', true, SECRET.length)))
  // another agent of the session writes over it: the refusal names the owner
  expect(await run(w, { op: 'write', name: 'tok', value: 'other-content' }, 'agent-2')).toEqual(err('write', 'NV_FOREIGN', WRITTEN_BY(ME)))
  // the owner itself cannot loosen `hidden`, with `overwrite` neither
  expect(await run(w, { op: 'write', name: 'tok', value: SECRET, hidden: false, overwrite: true })).toEqual(err('write', 'NV_LOOSEN'))
  expect(await run(w, { op: 'read', name: 'tok' })).toEqual(err('read', 'NV_HIDDEN_READ'))
  // RUNTIME: never written; its names are reserved for every space
  expect(await run(w, { op: 'write', name: 'x', space: 'RUNTIME', value: 'v' })).toEqual(err('write', 'NV_READONLY'))
  expect(await run(w, { op: 'write', name: 'date', value: 'v' })).toEqual(err('write', 'NV_RESERVED', 'date'))
  // a read-only value: no write, no delete, no move — the person lifts it in the file
  expect(await run(w, { op: 'write', name: 'ro', value: 'fixed-value', readonly: true })).toEqual(ok(written('※SESSION::ro', false, 11)))
  expect(await run(w, { op: 'write', name: 'ro', value: 'changed' })).toEqual(err('write', 'NV_READONLY'))
  expect(await run(w, { op: 'delete', name: 'ro' })).toEqual(err('delete', 'NV_READONLY'))
  expect(await run(w, { op: 'share', name: 'ro', to: 'GLOBAL', move: true })).toEqual(err('share', 'NV_READONLY'))
  expect(w.fs.text(GLOBAL)).toBeUndefined() // a refused move copies nothing
  // `share` only tightens: `hidden: false` asked over a hidden source keeps the copy hidden
  expect(await run(w, { op: 'share', name: 'tok', to: 'PROJECT', hidden: false })).toEqual(ok(shared(false, '※SESSION::tok', '※PROJECT::tok')))
  expect(entry(w, 'PROJECT', 'tok')).toMatchObject({ hidden: true, owner: ME, origin: 'agent', def: { content: SECRET } })
  expect(await run(w, { op: 'write', name: 'tok', space: 'PROJECT', value: SECRET, hidden: false })).toEqual(err('write', 'NV_LOOSEN'))
})

test('[SP_NVAL_05_01] values: перелік — три простори, затінення, приховане, нечитаний простір, фільтри', async () => {
  const w = new World()
  w.person('GLOBAL', "[repo]\nvalue = '/srv/global-repo'\nnote = 'old checkout'\n[tok]\nvalue = 'global-secret-1'\nhidden = true\n[pw]\ncommand = ['pass', 'pw']\n")
  w.person('PROJECT', "[repo]\nvalue = '/home/me/src/app'\n")
  w.sessionValue('repo', '/tmp/session-repo\nsecond line')
  w.sessionValue('cap', SECRET, { hidden: true, origin: 'capture', owner: 'sess-0000-other/main' })
  expect((await run(w, { op: 'list' })).text.split('\n')).toEqual([
    '※SESSION::cap  hidden RW  19 chars  sess-000…/main (capture)',
    '※SESSION::repo  visible RW  29 chars  main  "/tmp/session-repo"',
    '※PROJECT::repo  visible RW  16 chars  person  "/home/me/src/app"  (shadowed by SESSION)',
    '※GLOBAL::pw  visible RW  command source  person',
    '※GLOBAL::repo  visible RW  16 chars  person  "/srv/global-repo"  — old checkout  (shadowed by SESSION)',
    '※GLOBAL::tok  hidden RW  15 chars  person',
    '※RUNTIME::agent_id  visible RO  4 chars  person  "main"',
    `※RUNTIME::date  visible RO  10 chars  person  "${localDate(w.fs.clock)}"`,
    `※RUNTIME::project_root  visible RO  ${APP.length} chars  person  "${APP}"`,
    '※RUNTIME::session_id  visible RO  6 chars  person  "sess-1"',
  ])
  expect(w.src.runs).toEqual([]) // a list never runs a source
  expect(await run(w, { op: 'list', space: 'GLOBAL', prefix: 're' })).toEqual(
    ok('※GLOBAL::repo  visible RW  16 chars  person  "/srv/global-repo"  — old checkout  (shadowed by SESSION)'),
  )
  expect(await run(w, { op: 'list', prefix: 'zz' })).toEqual(ok('no values'))
  w.person('PROJECT', "[repo]\nvalue = 'unterminated\n")
  const lines = (await run(w, { op: 'list', space: 'PROJECT' })).text.split('\n')
  expect([lines.length, lines[0]!.startsWith('PROJECT unreadable: projects/')]).toEqual([1, true])
})

test('[SP_NVAL_05_01] values: межі — 1001-ше значення простору, перелік 150 значень', async () => {
  const w = new World()
  const values: Record<string, object> = {}
  for (let i = 0; i < VALUES_MAX; i++) values[`v${i}`] = { hidden: false, readonly: false, note: '', owner: ME, origin: 'agent', size: 1, lines: 1, truncated: false, updated: 'x' }
  w.fs.put(SPACE_JSON, JSON.stringify({ version: 1, session: SID, values, reserved: {}, used: [] }))
  expect(await run(w, { op: 'write', name: 'one_more', value: 'x' })).toEqual(err('write', 'NV_SPACE_FULL'))
  expect(await run(w, { op: 'write', name: 'v7', value: 'replaced' })).toEqual(ok(written('※SESSION::v7', false, 8))) // an existing name still writes
  w.person('GLOBAL', Array.from({ length: VALUES_MAX }, (_, i) => `[g${i}]\nvalue = 'x'\n`).join(''))
  expect(await run(w, { op: 'write', name: 'one_more', space: 'GLOBAL', value: 'x' })).toEqual(err('write', 'NV_SPACE_FULL'))
  // a list of 150 values: LIST_MAX lines and LIST_TAIL
  const v = new World()
  v.person('GLOBAL', Array.from({ length: 150 }, (_, i) => `[g${String(i).padStart(3, '0')}]\nvalue = 'x'\n`).join(''))
  const lines = (await run(v, { op: 'list' })).text.split('\n')
  expect([lines.length, lines[LIST_MAX - 1]!.startsWith('※GLOBAL::g099 '), lines[LIST_MAX]]).toEqual([LIST_MAX + 1, true, listTail(150 + 4 - LIST_MAX)])
})

test('[SP_NVAL_05_01] values: share захопленого; [SP_NVAL_05_02] I7 — Expand після `share` у PROJECT', async () => {
  const w = new World()
  w.sessionValue('a', '/srv/target-a')
  w.sessionValue('c', '※a/sub', { origin: 'capture' })
  w.sessionValue('n', '※a/sub') // written by an agent: nested references expand
  expect(await run(w, { op: 'share', name: 'c', to: 'PROJECT' })).toEqual(ok(shared(false, '※SESSION::c', '※PROJECT::c')))
  expect(entry(w, 'PROJECT', 'c')).toMatchObject({ origin: 'capture', def: { content: '※a/sub' } })
  const x = await expand('Bash', { command: 'ls ※PROJECT::c ※SESSION::c ※n' }, { resolve: (n, s) => resolve(rd(w), n, s) }, OWN)
  expect(x).toMatchObject({ kind: 'ok', input: { command: 'ls ※a/sub ※a/sub /srv/target-a/sub' } })
})

test('[SP_NVAL_05_01] values: запис поверх джерела; прапорці за замовчуванням', async () => {
  const w = new World()
  w.person('GLOBAL', "[tok]\ncommand = ['pass', 'tok']\nhidden = true\n")
  expect(await run(w, { op: 'write', name: 'tok', space: 'GLOBAL', value: 'new-secret-value' })).toEqual(err('write', 'NV_FOREIGN', WRITTEN_BY('person')))
  expect(await run(w, { op: 'write', name: 'tok', space: 'GLOBAL', value: 'new-secret-value', overwrite: true })).toEqual(
    ok(written('※GLOBAL::tok', true, 16)),
  )
  expect(w.fs.text(GLOBAL)!.includes('command')).toBe(false)
  expect(entry(w, 'GLOBAL', 'tok')).toMatchObject({ def: { content: 'new-secret-value' }, hidden: true, owner: ME, origin: 'agent' })
  // the owner writes its hidden value again without `hidden`: it stays hidden, no NV_LOOSEN
  await run(w, { op: 'write', name: 's', value: SECRET, hidden: true, note: 'api token' })
  expect(await run(w, { op: 'write', name: 's', value: `${SECRET}-2` })).toEqual(ok(written('※SESSION::s', true, SECRET.length + 2)))
  expect(w.doc().values.s).toMatchObject({ hidden: true })
  expect((await run(w, { op: 'list', prefix: 's' })).text).toContain('— api token') // the note stays too
})

test("[SP_NVAL_05_04] Запис у захоплюване ім'я; `share` захоплюваного імені; замок не тримається під час роботи інструмента; покинуте резервування", async () => {
  const w = new World()
  await reserve(w.st, SID, { name: 'tok', show: false, overwrite: false }, ME, 'tu-cap', LOCK_WAIT_MS) // ※→tok runs
  expect(await run(w, { op: 'write', name: 'tok', value: 'x' }, 'agent-2')).toEqual(err('write', 'NV_CAPTURE_BUSY'))
  expect(await run(w, { op: 'share', name: 'tok', to: 'PROJECT' })).toEqual(err('share', 'NV_CAPTURE_BUSY'))
  expect(await run(w, { op: 'delete', name: 'tok' })).toEqual(err('delete', 'NV_CAPTURE_BUSY'))
  expect(w.fs.text(PROJECT)).toBeUndefined()
  // the call holds no lock while it runs: `write foo` takes the lock at once
  const t0 = w.fs.clock
  expect(await run(w, { op: 'write', name: 'foo', value: 'bar' })).toEqual(ok(written('※SESSION::foo', false, 3)))
  expect(w.fs.clock - t0 < LOCK_POLL_MS).toBe(true)
  expect(await storeCapture(w.st, SID, 'tok', 'tu-cap', SECRET, true, ME, LOCK_WAIT_MS)).toMatchObject({ kind: 'stored' })
  // a reservation older than the module holds no name: `write` goes, and its write removes the reservation
  await reserve(w.st, SID, { name: 'old', show: false, overwrite: false }, ME, 'tu-old', LOCK_WAIT_MS)
  w.reload()
  expect(await run(w, { op: 'write', name: 'old', value: 'free-again' })).toEqual(ok(written('※SESSION::old', false, 10)))
  expect(w.doc().reserved).toEqual({})
})

test('[SP_NVAL_05_04] Обірване приховане захоплення поверх власного видимого: `read` — NV_HIDDEN_READ', async () => {
  const w = new World()
  await run(w, { op: 'write', name: 'tok', value: 'visible-content-1' })
  await reserve(w.st, SID, { name: 'tok', show: false, overwrite: false }, ME, 'tu-1', LOCK_WAIT_MS)
  w.fs.failWrite = p => p.endsWith(`/${valueFile(SID, 'tok')}.tmp`) // the process dies before the content
  let threw = false
  await storeCapture(w.st, SID, 'tok', 'tu-1', SECRET, true, ME, LOCK_WAIT_MS).catch(() => (threw = true))
  w.fs.failWrite = () => false
  expect([threw, w.doc().values.tok?.hidden]).toEqual([true, true])
  expect(await run(w, { op: 'read', name: 'tok' })).toEqual(err('read', 'NV_HIDDEN_READ'))
})

test('[SP_NVAL_05_04] `share` прихованого значення людини з джерелом; `share` у той самий простір; `share` із `RUNTIME`; `delete` у `RUNTIME`', async () => {
  const w = new World()
  w.person('GLOBAL', "[tok]\ncommand = ['pass', 'tok']\nhidden = true\n")
  let lockAtGlobal: boolean | null = null
  const st = withIo(w.st, {
    stat: async p => {
      if (p === GLOBAL && lockAtGlobal === null) lockAtGlobal = w.fs.dirs.has(`${SPACE_JSON}.lock`)
      return w.fs.io.stat(p)
    },
  })
  expect(await runValues({ ...td(w), st }, args({ op: 'share', name: 'tok', to: 'PROJECT' }))).toEqual(ok(shared(false, '※GLOBAL::tok', '※PROJECT::tok')))
  expect([lockAtGlobal, w.src.runs, [...w.st.mem.used]]).toEqual([false, [], []]) // no source, no `used`, the session lock gone
  expect(entry(w, 'PROJECT', 'tok')).toMatchObject({ def: { command: ['pass', 'tok'] }, hidden: true, owner: ME })
  // into the same space: refused before any write, with or without `space` and `move`
  const before = w.fs.text(PROJECT)
  for (const space of [null, 'PROJECT']) {
    for (const move of [false, true]) {
      expect(await run(w, { op: 'share', name: 'tok', to: 'PROJECT', move, ...(space ? { space } : {}) })).toEqual(err('share', 'NV_BAD_OP', SAME_SPACE))
    }
  }
  expect(w.fs.text(PROJECT)).toBe(before)
  // RUNTIME: answered before any lock (the session lock is held by another process)
  w.fs.dirs.set(`${SPACE_JSON}.lock`, w.fs.clock)
  const t0 = w.fs.clock
  expect(await run(w, { op: 'share', name: 'foo', space: 'RUNTIME', to: 'GLOBAL' })).toEqual(err('share', 'NV_NOT_FOUND'))
  expect(await run(w, { op: 'delete', name: 'foo', space: 'RUNTIME' })).toEqual(err('delete', 'NV_READONLY'))
  expect(w.fs.clock).toBe(t0)
})

test('[SP_NVAL_05_04] `share` прихованого значення сесії: після перезавантаження модуля копія маскується', async () => {
  const w = new World()
  await run(w, { op: 'write', name: 'tok', value: SECRET, hidden: true })
  expect(await run(w, { op: 'share', name: 'tok', to: 'PROJECT', move: true })).toEqual(ok(shared(true, '※SESSION::tok', '※PROJECT::tok')))
  expect([w.doc().used, w.doc().values.tok, w.content('tok')]).toEqual([['PROJECT::tok'], undefined, undefined])
  w.reload()
  expect(maskText(`out ${SECRET}`, await maskSet(md(w)))).toBe('out ※PROJECT::tok')
})

test('[SP_NVAL_05_04] `share` з `move` прихованого значення людини з `used`; те саме за зайнятого замка сесії', async () => {
  const person = `[tok]\nvalue = '${SECRET}'\nhidden = true\nowner = '${ME}'\norigin = 'agent'\n`
  const w = new World()
  w.person('GLOBAL', person)
  await resolve(rd(w), 'tok', null) // the session resolved it: `used` holds ※GLOBAL::tok
  expect(await run(w, { op: 'share', name: 'tok', to: 'PROJECT', move: true })).toEqual(ok(shared(true, '※GLOBAL::tok', '※PROJECT::tok')))
  expect([w.doc().used.includes('PROJECT::tok'), entry(w, 'GLOBAL', 'tok')]).toEqual([true, undefined])
  w.reload()
  expect(maskText(`out ${SECRET}`, await maskSet(md(w)))).toBe('out ※PROJECT::tok')
  // without a reload, another process holding space.json past LOCK_WAIT_MS: the answer is a success, the
  // change of `used` is pending in memory, the output is masked (`space: GLOBAL`: with `space` null the
  // session lock comes first, and a held one refuses NV_LOCKED)
  const v = new World()
  v.person('GLOBAL', person)
  await resolve(rd(v), 'tok', null)
  v.fs.dirs.set(`${SPACE_JSON}.lock`, v.fs.clock)
  expect(await run(v, { op: 'share', name: 'tok', space: 'GLOBAL', to: 'PROJECT', move: true })).toEqual(ok(shared(true, '※GLOBAL::tok', '※PROJECT::tok')))
  expect(v.st.mem.usedAdd.has('※PROJECT::tok')).toBe(true)
  expect(maskText(`out ${SECRET}`, await maskSet(md(v)))).toBe('out ※PROJECT::tok')
  expect(await run(v, { op: 'share', name: 'tok', to: 'GLOBAL' })).toEqual(err('share', 'NV_LOCKED'))
})

test('[SP_NVAL_05_04] Дві сесії пишуть `GLOBAL`: два `write` разом, обидва записи у файлі', async () => {
  const w = new World()
  const other: ToolDeps = { ...td(w), ids: { ...w.ids(), session: 'sess-2' } }
  const [a, b] = await Promise.all([
    run(w, { op: 'write', name: 'one', space: 'GLOBAL', value: '1' }),
    runValues(other, args({ op: 'write', name: 'two', space: 'GLOBAL', value: '2' })),
  ])
  expect([a.ok, b.ok]).toEqual([true, true])
  expect([entry(w, 'GLOBAL', 'one'), entry(w, 'GLOBAL', 'two')]).toMatchObject([{ owner: ME }, { owner: 'sess-2/main' }])
})

test('[SP_NVAL_02_08] read: цілком, рядки, пошук, обрізання, вбудоване, видиме джерело', async () => {
  const w = new World({ 'cat motd': done('line one\nline two\n') })
  await run(w, { op: 'write', name: 'log', value: 'a1\nb2\na3\n' })
  expect(await run(w, { op: 'read', name: 'log' })).toEqual(ok('a1\nb2\na3\n'))
  expect(await run(w, { op: 'read', name: 'log', lines: '2-9' })).toEqual(ok('2\tb2\n3\ta3'))
  expect(await run(w, { op: 'read', name: 'log', search: 'a' })).toEqual(ok('1\ta1\n3\ta3'))
  expect(await run(w, { op: 'read', name: 'log', lines: '2-3', search: 'a' })).toEqual(ok('3\ta3'))
  expect(await run(w, { op: 'read', name: 'log', search: 'zz' })).toEqual(ok(NO_MATCH))
  expect(await run(w, { op: 'read', name: 'log', lines: '5-9' })).toEqual(err('read', 'NV_BAD_OP', PAST_END(3)))
  expect(await run(w, { op: 'read', name: 'log', lines: '3-2' })).toEqual(err('read', 'NV_BAD_OP', BAD_LINES))
  await run(w, { op: 'write', name: 'many', value: Array.from({ length: SEARCH_MAX + 7 }, (_, i) => `hit ${i}`).join('\n') })
  const found = (await run(w, { op: 'read', name: 'many', search: 'hit' })).text.split('\n')
  expect([found.length, found[SEARCH_MAX]]).toEqual([SEARCH_MAX + 1, searchMore(7)])
  await run(w, { op: 'write', name: 'big', value: 'x'.repeat(READ_MAX + 1000) })
  expect(await run(w, { op: 'read', name: 'big' })).toEqual(ok(`${'x'.repeat(READ_MAX)}\n${readCut(READ_MAX + 1000, 1)}`))
  expect(await run(w, { op: 'read', name: 'date' })).toEqual(ok(localDate(w.fs.clock)))
  w.person('GLOBAL', "[motd]\ncommand = ['cat', 'motd']\n")
  expect(await run(w, { op: 'read', name: 'motd' })).toEqual(ok('line one\nline two'))
  expect(await run(w, { op: 'read', name: 'nope' })).toEqual(err('read', 'NV_NOT_FOUND'))
})

test('[SP_NVAL_02_08] delete: затінення, права; старий прихований вміст видаленого чи заміненого значення йде в `retired` одразу', async () => {
  const w = new World()
  w.person('PROJECT', `[tok]\nvalue = 'project-secret-1'\nhidden = true\nowner = '${ME}'\n`)
  await run(w, { op: 'write', name: 'tok', value: SECRET, hidden: true })
  // shadowing: the session's value goes first; its content retires at once
  expect(await run(w, { op: 'delete', name: 'tok' })).toEqual(ok(deleted('※SESSION::tok')))
  expect(w.mm.retired.get(SECRET)?.ref).toBe('※SESSION::tok')
  expect(await run(w, { op: 'delete', name: 'tok' })).toEqual(ok(deleted('※PROJECT::tok')))
  expect(w.mm.retired.get('project-secret-1')?.ref).toBe('※PROJECT::tok')
  expect(await run(w, { op: 'delete', name: 'tok' })).toEqual(err('delete', 'NV_NOT_FOUND'))
  // a person's value: foreign without `overwrite`
  w.person('GLOBAL', "[mine]\nvalue = 'x'\n")
  expect(await run(w, { op: 'delete', name: 'mine' })).toEqual(err('delete', 'NV_FOREIGN', WRITTEN_BY('person')))
  // a hidden value replaced by `write`: the old content retires
  await run(w, { op: 'write', name: 'k', value: 'first-hidden-1', hidden: true })
  await run(w, { op: 'write', name: 'k', value: 'second-hidden-2' })
  expect(w.mm.retired.get('first-hidden-1')?.ref).toBe('※SESSION::k')
})

test('[SP_NVAL_02_08] Вхід: невідома операція, бракує поля, хибний тип, NUL у файл людини, ім\'я поза граматикою', async () => {
  const w = new World()
  expect(await run(w, { op: 'rename' })).toEqual(err('rename', 'NV_BAD_OP', 'op must be list, read, write, delete, share, guide'))
  expect(await run(w, {})).toEqual(err('values', 'NV_BAD_OP', 'op must be list, read, write, delete, share, guide'))
  expect(await run(w, { op: 'write', name: 'a' })).toEqual(err('write', 'NV_BAD_OP', 'value is required'))
  expect(await run(w, { op: 'share', name: 'a' })).toEqual(err('share', 'NV_BAD_OP', 'to is required'))
  expect(await run(w, { op: 'write', name: 'a', value: 'v', hidden: 'yes' })).toEqual(err('write', 'NV_BAD_OP', 'hidden must be true or false'))
  expect(await run(w, { op: 'write', name: 'a', value: 'v', note: 'two\nlines' })).toEqual(err('write', 'NV_BAD_OP', TOML.note))
  expect(await run(w, { op: 'write', name: 'a', space: 'GLOBAL', value: 'nul\u0000inside' })).toEqual(err('write', 'NV_BAD_OP', TOML.valueNul))
  expect(await run(w, { op: 'write', name: 'a', value: 'nul\u0000inside' })).toEqual(ok(written('※SESSION::a', false, 10))) // a session file holds any text
  expect(await run(w, { op: 'write', name: '9lives', value: 'v' })).toEqual(err('write', 'NV_BAD_NAME', '9lives'))
  expect(await run(w, { op: 'write', name: 'SESSION', value: 'v' })).toEqual(err('write', 'NV_RESERVED', 'SESSION'))
  expect(await run(w, { op: 'write', name: 'h', value: 'short', hidden: true })).toEqual(err('write', 'NV_HIDDEN_SHORT'))
  expect(await run(w, { op: 'write', name: 'b', value: 'x'.repeat(VALUE_MAX + 1) })).toEqual(err('write', 'NV_TOO_BIG'))
})

test('[SP_NVAL_02_08] STRUCT-06: the schema names every limit the tool puts on its input', () => {
  const d = (k: keyof typeof VALUES_SCHEMA.properties): string => VALUES_SCHEMA.properties[k].description
  expect([
    d('name').includes(`${NAME_MAX}`),
    d('value').includes(`${VALUE_MAX}`) && d('value').includes(`${VALUES_MAX}`) && d('value').includes(`${FILE_MAX}`) && d('value').includes('NUL'),
    d('note').includes(`${NOTE_MAX}`),
    d('hidden').includes(`${HIDDEN_MIN}`),
    d('prefix').includes(`${LIST_MAX}`),
    d('lines').includes(`${READ_MAX}`),
    d('search').includes(`${SEARCH_MAX}`),
  ]).toEqual([true, true, true, true, true, true, true])
  expect(VALUES_SCHEMA.required).toEqual(['op'])
})

test('[SP_NVAL_05_02] I2: `read` і `list` маскують вміст до рядків, пошуку, обрізання й перегляду (F1, раунд 19)', async () => {
  const w = new World()
  const pem = '-----BEGIN KEY-----\nAAAAsecretline1111\nBBBBsecretline2222\n-----END KEY-----'
  w.sessionValue('key', pem, { hidden: true })
  w.sessionValue('tok', SECRET, { hidden: true })
  w.sessionValue('conf', `name: app\n${pem}\nTOKEN=${SECRET}\n`) // a visible value that holds hidden content
  // lines and search see RefText: no line of a multi-line hidden value comes out
  expect(await run(w, { op: 'read', name: 'conf', lines: '1-9' })).toEqual(ok('1\tname: app\n2\t※SESSION::key\n3\tTOKEN=※SESSION::tok'))
  expect(await run(w, { op: 'read', name: 'conf', search: 'secretline' })).toEqual(ok(NO_MATCH))
  // a search is no oracle of a hidden value's substrings
  expect(await run(w, { op: 'read', name: 'conf', search: 'gho_SEC' })).toEqual(ok(NO_MATCH))
  expect(await run(w, { op: 'read', name: 'conf', search: 'TOKEN' })).toEqual(ok('3\tTOKEN=※SESSION::tok'))
  // the READ_MAX cut runs over the masked text: no prefix of hidden content before the cut
  w.sessionValue('long', `${'x'.repeat(READ_MAX - 5)}${SECRET}tail`)
  const cut = (await run(w, { op: 'read', name: 'long' })).text
  expect([cut.includes('gho_'), cut.startsWith(`${'x'.repeat(READ_MAX - 5)}※SESS`)]).toEqual([false, true])
  // a preview: masked before the cut and before the JSON quotes
  w.sessionValue('pw', 'pa"ss\\word-9876', { hidden: true })
  w.sessionValue('login', 'login: pa"ss\\word-9876 end')
  w.person('GLOBAL', `[far]\nvalue = '${'y'.repeat(55)}${SECRET}'\n`)
  const lines = (await run(w, { op: 'list' })).text.split('\n')
  expect(lines.find(l => l.startsWith('※SESSION::login '))).toContain('"login: ※SESSION::pw end"')
  const far = lines.find(l => l.startsWith('※GLOBAL::far '))!
  expect([far.includes('gho_'), far.includes(`${'y'.repeat(55)}※SESS`)]).toEqual([false, true])
})

test('[SP_NVAL_02_08] share: порядок замків PROJECT → GLOBAL — зустрічні `share` обидва проходять', async () => {
  const w = new World()
  w.person('PROJECT', `[a]\nvalue = 'from-project'\nowner = '${ME}'\n`)
  w.person('GLOBAL', `[b]\nvalue = 'from-global'\nowner = '${ME}'\n`)
  const [x, y] = await Promise.all([
    run(w, { op: 'share', name: 'a', space: 'PROJECT', to: 'GLOBAL', move: true }),
    run(w, { op: 'share', name: 'b', space: 'GLOBAL', to: 'PROJECT', move: true }),
  ])
  expect([x, y]).toEqual([ok(shared(true, '※PROJECT::a', '※GLOBAL::a')), ok(shared(true, '※GLOBAL::b', '※PROJECT::b'))])
})

test('[SP_NVAL_02_08] Права й перевірки, що їх ловить лише окремий тест (S1, раунд 19)', async () => {
  const w = new World({ 'pass tok': done('source-secret-1\n') })
  // a person-space write retires the replaced hidden content, a source's from `sources` too
  w.person('GLOBAL', `[own]\nvalue = 'own-hidden-old1'\nhidden = true\nowner = '${ME}'\n[src]\ncommand = ['pass', 'tok']\nhidden = true\n`)
  await run(w, { op: 'write', name: 'own', space: 'GLOBAL', value: 'own-hidden-new2' })
  expect(w.mm.retired.get('own-hidden-old1')?.ref).toBe('※GLOBAL::own')
  await resolve(rd(w), 'src', null)
  await run(w, { op: 'write', name: 'src', space: 'GLOBAL', value: 'plain-value-new', overwrite: true })
  expect(w.mm.retired.get('source-secret-1')?.ref).toBe('※GLOBAL::src')
  // NV_HIDDEN_READ for a hidden person value
  expect(await run(w, { op: 'read', name: 'own' })).toEqual(err('read', 'NV_HIDDEN_READ'))
  // `delete` with space SESSION: a missing name is NV_NOT_FOUND, the person's value stays
  w.person('PROJECT', `[p]\nvalue = 'keep-me'\nowner = '${ME}'\n`)
  expect(await run(w, { op: 'delete', name: 'p', space: 'SESSION' })).toEqual(err('delete', 'NV_NOT_FOUND'))
  expect(entry(w, 'PROJECT', 'p')).toMatchObject({ def: { content: 'keep-me' } })
  // the person path of `share`: a captured value stays opaque (I7); a moved RO or foreign value is refused, nothing copied
  w.person('GLOBAL', `[cap]\nvalue = '※p/x'\norigin = 'capture'\nowner = '${ME}'\n[ro]\nvalue = 'fixed'\nreadonly = true\nowner = '${ME}'\n[theirs]\nvalue = 'v'\n`)
  expect(await run(w, { op: 'share', name: 'cap', to: 'PROJECT' })).toEqual(ok(shared(false, '※GLOBAL::cap', '※PROJECT::cap')))
  expect(entry(w, 'PROJECT', 'cap')).toMatchObject({ origin: 'capture' })
  expect(await run(w, { op: 'share', name: 'ro', to: 'PROJECT', move: true })).toEqual(err('share', 'NV_READONLY'))
  expect(await run(w, { op: 'share', name: 'theirs', to: 'PROJECT', move: true })).toEqual(err('share', 'NV_FOREIGN', WRITTEN_BY('person')))
  expect([entry(w, 'PROJECT', 'ro'), entry(w, 'PROJECT', 'theirs')]).toEqual([undefined, undefined])
  // the session path of `share`: readonly goes with the copy; a record without its content file is refused
  await run(w, { op: 'write', name: 'sro', value: 'fixed-session', readonly: true })
  await run(w, { op: 'share', name: 'sro', to: 'PROJECT' })
  expect(entry(w, 'PROJECT', 'sro')).toMatchObject({ readonly: true })
  w.sessionValue('broken', 'gone')
  w.fs.files.delete(`${ROOT}/${valueFile(SID, 'broken')}`)
  expect((await run(w, { op: 'share', name: 'broken', to: 'PROJECT' })).text).toContain('NV_SPACE_UNREADABLE')
  // a held lock on `to`: NV_LOCKED, and `move` leaves the value where it was
  await run(w, { op: 'write', name: 'mv', value: 'move-me' })
  w.fs.dirs.set(`${GLOBAL}.lock`, w.fs.clock)
  expect(await run(w, { op: 'share', name: 'mv', to: 'GLOBAL', move: true })).toEqual(err('share', 'NV_LOCKED'))
  expect([w.doc().values.mv !== undefined, w.content('mv')]).toEqual([true, 'move-me'])
})

test('[SP_NVAL_02_08] share поверх наявного прихованого значення в `to`: старий вміст — у `retired` одразу (S3, раунд 19)', async () => {
  const w = new World()
  w.person('PROJECT', `[tok]\nvalue = 'old-project-secret'\nhidden = true\nowner = '${ME}'\n`)
  await run(w, { op: 'write', name: 'tok', value: SECRET, hidden: true })
  expect(await run(w, { op: 'share', name: 'tok', to: 'PROJECT' })).toEqual(ok(shared(false, '※SESSION::tok', '※PROJECT::tok')))
  expect(w.mm.retired.get('old-project-secret')?.ref).toBe('※PROJECT::tok')
})

test("[SP_NVAL_02_08] share між просторами людини поверх прихованого значення в `to`: старий вміст — у `retired` одразу, і для джерела `command` (N1, раунд 20)", async () => {
  const w = new World()
  w.person('PROJECT', `[tok]\nvalue = 'new-project-secret'\nhidden = true\nowner = '${ME}'\n\n[tok2]\ncommand = ['pass', 'tok2']\nhidden = true\nowner = '${ME}'\n`)
  w.person('GLOBAL', `[tok]\nvalue = 'old-global-secret'\nhidden = true\nowner = '${ME}'\n\n[tok2]\nvalue = 'old-global-two'\nhidden = true\nowner = '${ME}'\n`)
  expect(await run(w, { op: 'share', name: 'tok', space: 'PROJECT', to: 'GLOBAL' })).toEqual(ok(shared(false, '※PROJECT::tok', '※GLOBAL::tok')))
  expect(w.mm.retired.get('old-global-secret')?.ref).toBe('※GLOBAL::tok')
  // a source: the new content is unknown until it runs, the old one goes into `retired` all the same
  expect(await run(w, { op: 'share', name: 'tok2', space: 'PROJECT', to: 'GLOBAL' })).toEqual(ok(shared(false, '※PROJECT::tok2', '※GLOBAL::tok2')))
  expect([w.mm.retired.get('old-global-two')?.ref, w.src.runs]).toEqual(['※GLOBAL::tok2', []])
  expect(entry(w, 'GLOBAL', 'tok2')).toMatchObject({ def: { command: ['pass', 'tok2'] }, hidden: true })
})

test('[SP_NVAL_05_02] I2: перегляд вбудованого значення маскується до обрізання PREVIEW_MAX (N2, раунд 20)', async () => {
  const w = new World()
  const root = `/home/me/${'p'.repeat(40)}/secret-part-xyz/app` // the hidden content crosses the cut at 60
  w.ids = (agentId?: string) => ({ session: SID, root, agent: agentId ?? 'main', now: w.fs.clock })
  w.sessionValue('s', 'secret-part-xyz', { hidden: true })
  const row = (await run(w, { op: 'list' })).text.split('\n').find(l => l.startsWith('※RUNTIME::project_root '))!
  expect([row.includes('secret'), row.includes(`${'p'.repeat(40)}/※SESSION::`)]).toEqual([false, true])
})

test('[SP_NVAL_02_08] values: guide gives a document of the skill whole, read through the port on every call', async () => {
  const w = new World()
  w.docs.set('scenarios', '# Scenarios\n\nName a value that repeats.\n')
  expect(await run(w, { op: 'guide', topic: 'scenarios' })).toEqual(ok('# Scenarios\n\nName a value that repeats.\n'))
  expect(await run(w, { op: 'guide', topic: 'reference' })).toEqual(ok('# Reference\n'))
  w.docs.set('reference', '# Reference, edited\n') // an edit of the document works without a restart
  expect(await run(w, { op: 'guide', topic: 'reference' })).toEqual(ok('# Reference, edited\n'))
})

test('[SP_NVAL_02_08] values: guide without a topic or with one outside GUIDE_TOPICS is NV_BAD_OP', async () => {
  const w = new World()
  expect(await run(w, { op: 'guide' })).toEqual(err('guide', 'NV_BAD_OP', NEED('topic')))
  expect(await run(w, { op: 'guide', topic: 'faq' })).toEqual(err('guide', 'NV_BAD_OP', BAD_FIELD('topic', 'scenarios, reference or templates')))
  expect(await run(w, { op: 'guide', topic: 5 })).toEqual(err('guide', 'NV_BAD_OP', BAD_FIELD('topic', 'a string')))
})

test('[SP_NVAL_02_08] values: an unreadable document is GUIDE_FAILED naming the topic, a debug line names the file; the other ops work', async () => {
  const w = new World()
  w.docs.delete('reference')
  expect(await run(w, { op: 'guide', topic: 'reference' })).toEqual({ ok: false, text: GUIDE_FAILED('reference') })
  expect(w.fs.debug.at(-1)).toBe('named-values: values guide: skills/using-values/reference.md: ENOENT: no such file reference.md')
  expect((await run(w, { op: 'list' })).ok).toBe(true)
})

test('[SP_NVAL_05_01] Тексти: вбудовані константи й файли; теки навичок і сесії — the tool description, the subagent line, the start list, the schema and the reasons', () => {
  const line = spawnLine(OWN, 'c', null, 'o')
  expect([TOOL_DESCRIPTION.includes(SKILL), line.includes(SKILL), spawnLine(OWN, 'c', null, null).includes(SKILL)]).toEqual([true, true, true])
  // [C_NVAL_DEC_20] the developer's mandatory alias protocol with the aims of an alias (TD_20261213_150346)
  expect(
    [
      'an alias says what a value means, to you and to the person reading your calls',
      'a command alias with its arguments is checked once',
      'a long file path, a command with its arguments, a complex identifier (UUID, hash, database ID), a URL',
      'named by what it means',
      '3. One source',
      'Names: [A-Za-z_][A-Za-z0-9_]*.', // a name cut at another character captures or expands under a wrong one
      'project_root, scratchpad',
      'git_root',
      'a file path too',
      'Write file_path',
      'in its run command',
      'a hidden value never goes into documentation',
      'write the folder as a constant and name it in the brief',
      'transcripts_dir', // [C_NVAL_DEC_21] the built-ins of the session's and the skills' folders
      'memory_dir',
      'skill_<name>',
      'skill_dev_flow for dev-flow',
      "Not expanded: an Agent call's prompt and description, a subagent's final report, Bash's description, this tool's input", // UNEXPANDED_FIELDS
    ].filter(s => !TOOL_DESCRIPTION.includes(s)),
  ).toEqual([])
  expect([BUILTIN_ABSENT.transcripts_dir, BUILTIN_ABSENT.memory_dir, SKILL_ABSENT]).toEqual([
    'this session keeps no transcript on this machine',
    'this project has no memory folder',
    'no skill folder gives this name',
  ])
  expect(TOOL_DESCRIPTION.length).toBe(4092) // tool §02_08 Purpose names the length
  expect(TOOL_DESCRIPTION.length <= DESCRIPTION_MAX).toBe(true) // the host cuts the rest off (plugin-hooks 14)
  expect([
    line.includes('write the reference instead of the path or command'),
    line.includes('named by what it means'),
    line.includes('Other values: o.'),
    spawnLine(OWN, 'c', null, null).includes('Other values'),
    startHead(OWN).includes("Write a constant's reference instead of its path or command in any tool field"),
  ]).toEqual([true, true, true, false, true])
  expect(SKILL).toBe('named-values:using-values')
  expect([...VALUES_SCHEMA.properties.op.enum]).toEqual([...OPS])
  expect(OPS.includes('guide')).toBe(true)
  expect([...VALUES_SCHEMA.properties.topic.enum]).toEqual([...GUIDE_TOPICS])
  expect(GUIDE_TOPICS.every(t => VALUES_SCHEMA.properties.topic.description.includes(t))).toBe(true)
})
