// [SP_NVAL_02_09] [SP_NVAL_02_10] [SP_NVAL_04_02] The spaces on disk: WriteEntry into a person's file at
// the space level, the lock, the session space (Reserve, Release, StoreCapture, FlushUsed) and the rows of
// [SP_NVAL_05_02] I6 and [SP_NVAL_05_04] that phase 3 of PL_NVAL checks at the space level.

import { expect, test } from 'claude-code/testing'
import { LOCK_STALE_MS, LOCK_WAIT_MS, OTHER_ROOT, SPACE_FILE_TOO_BIG, VALUES_MAX } from '../hooks/texts'
import { withLock } from '../hooks/lock'
import {
  brokenRight,
  flushUsed,
  isoTime,
  noteUsed,
  personFile,
  readPerson,
  readSession,
  release,
  reserve,
  rootKey,
  sessionFile,
  storeCapture,
  valueFile,
  withPersonLock,
  withSession,
  writePersonEntry,
} from '../hooks/space'
import { parseSpaceFile, type PersonRecord } from '../hooks/toml'
import { FakeFs, ROOT, store } from './fs-fixtures'

const SID = 'sess-1'
const ME = `${SID}/main`
const APP = '/home/me/src/app'
const GLOBAL = `${ROOT}/global.toml`
const rec = (content: string, over: Partial<PersonRecord> = {}): PersonRecord => ({
  def: { content },
  note: '',
  hidden: false,
  readonly: false,
  owner: ME,
  origin: 'agent',
  updated: null,
  params: [],
  ...over,
})
const doc = (fs: FakeFs) => JSON.parse(fs.text(`${ROOT}/${sessionFile(SID)}`)!)

test('[SP_NVAL_05_04] `PROJECT` іншого кореня з тим самим ключем: an empty space to read, never written over', async () => {
  const fs = new FakeFs()
  const st = store(fs)
  const other = "version = 1\nroot = '/home/me/src/app'\n[x]\nvalue = 'theirs'\n"
  fs.put(`${ROOT}/${personFile('PROJECT', APP)}`, other)
  const mine = '/home/me/src-app' // the same key, another root
  expect(rootKey(mine)).toBe(rootKey(APP))
  const snap = await readPerson(st, 'PROJECT', mine)
  expect(snap.kind === 'ok' && snap.entries.size).toBe(0)
  // ReadSpace's cache by (mtime, size): an unchanged file is not read again; a changed one is (P3, round 15)
  const reads = fs.reads
  expect(await readPerson(st, 'PROJECT', mine)).toBe(snap)
  expect(fs.reads).toBe(reads)
  fs.put(`${ROOT}/${personFile('PROJECT', APP)}`, other, fs.clock + 5)
  await readPerson(st, 'PROJECT', mine)
  expect(fs.reads).toBe(reads + 1)
  const w = await writePersonEntry(st, 'PROJECT', mine, 'y', rec('mine'))
  expect(w).toEqual({ kind: 'refused', code: 'NV_SPACE_UNREADABLE', reason: `${personFile('PROJECT', APP)}: ${OTHER_ROOT}` })
  expect(fs.text(`${ROOT}/${personFile('PROJECT', APP)}`)).toBe(other)
})

test('[SP_NVAL_05_01] WriteEntry at the space level: a new file, a broken file, a file over FILE_MAX', async () => {
  const fs = new FakeFs()
  const st = store(fs)
  expect(await writePersonEntry(st, 'PROJECT', APP, 'repo_dir', rec(APP))).toEqual({ kind: 'ok' })
  const made = fs.text(`${ROOT}/${personFile('PROJECT', APP)}`)!
  expect(made.startsWith(`version = 1\nroot = '${APP}'\n`)).toBe(true)
  expect(fs.mkdirs).toContain(`${ROOT}/projects`)
  const broken = "version = 1\n[a]\nvalue = abc\n"
  fs.put(GLOBAL, broken)
  const w = await writePersonEntry(st, 'GLOBAL', APP, 'b', rec('x'))
  expect(w).toEqual({ kind: 'refused', code: 'NV_SPACE_UNREADABLE', reason: 'global.toml:3: unsupported value (strings must be quoted)' })
  expect(fs.text(GLOBAL)).toBe(broken)
  const part = 'x'.repeat(1_048_500)
  const big = `version = 1\n${[1, 2, 3, 4].map(i => `[big${i}]\nvalue = '${part}'\n`).join('')}`
  fs.put(GLOBAL, big)
  expect(await writePersonEntry(st, 'GLOBAL', APP, 'more', rec('y'.repeat(2000)))).toEqual({ kind: 'refused', code: 'NV_TOO_BIG', reason: SPACE_FILE_TOO_BIG })
  expect(fs.text(GLOBAL)).toBe(big)
})

test('[SP_NVAL_05_04] Дві сесії пишуть `GLOBAL`: both records land, the second waits for the lock', async () => {
  const fs = new FakeFs()
  const a = store(fs)
  const b = store(fs)
  const order: string[] = []
  const write = (st: typeof a, name: string) =>
    withPersonLock(st, 'GLOBAL', APP, LOCK_WAIT_MS, async () => {
      order.push(`take ${name}`)
      const w = await writePersonEntry(st, 'GLOBAL', APP, name, rec(name, { owner: `${name}/main` }))
      order.push(`done ${name}`)
      return w
    })
  const [ra, rb] = await Promise.all([write(a, 'one'), write(b, 'two')])
  expect(ra).toEqual({ kind: 'ok', value: { kind: 'ok' } })
  expect(rb).toEqual({ kind: 'ok', value: { kind: 'ok' } })
  expect(order).toEqual(['take one', 'done one', 'take two', 'done two'])
  const p = parseSpaceFile(fs.text(GLOBAL)!, 'GLOBAL')
  expect(p.kind === 'ok' && [...p.entries.keys()]).toEqual(['one', 'two'])
})

test('[SP_NVAL_05_04] Покинутий замок: a lock folder older than LOCK_STALE_MS is taken over; a fresh one waits out', async () => {
  const fs = new FakeFs()
  const st = store(fs)
  fs.dirs.set(ROOT, fs.clock)
  fs.dirs.set(`${GLOBAL}.lock`, fs.clock - LOCK_STALE_MS - 1)
  expect(await withLock(st.lock, GLOBAL, 0, async () => 'in')).toEqual({ kind: 'ok', value: 'in' })
  expect(fs.dirs.has(`${GLOBAL}.lock`)).toBe(false)
  fs.dirs.set(`${GLOBAL}.lock`, fs.clock)
  const start = fs.clock
  expect(await withLock(st.lock, GLOBAL, LOCK_WAIT_MS, async () => 'in')).toEqual({ kind: 'locked' })
  expect(fs.clock - start >= LOCK_WAIT_MS).toBe(true)
})

test('[SP_NVAL_05_02] I6: a reservation is made before the call and gone at any end, abandoned when it cannot lock', async () => {
  const fs = new FakeFs()
  const st = store(fs)
  const cap = { name: 'tok', show: false, overwrite: false }
  expect(await reserve(st, SID, cap, ME, 'tu-1', LOCK_WAIT_MS)).toEqual({ kind: 'reserved' })
  expect(Object.keys(doc(fs).reserved)).toEqual(['tok'])
  expect(await reserve(st, SID, cap, `${SID}/sub`, 'tu-2', LOCK_WAIT_MS)).toEqual({ kind: 'refused', code: 'NV_CAPTURE_BUSY' })
  expect(await release(st, SID, 'tok', 'tu-1', LOCK_WAIT_MS)).toBe('released')
  expect(doc(fs).reserved).toEqual({})
  // a held lock: Release in `.catch` does not wait; the reservation is abandoned in memory
  expect(await reserve(st, SID, cap, ME, 'tu-3', LOCK_WAIT_MS)).toEqual({ kind: 'reserved' })
  fs.dirs.set(`${ROOT}/${sessionFile(SID)}.lock`, fs.clock)
  expect(await release(st, SID, 'tok', 'tu-3', 0)).toBe('abandoned')
  expect(await storeCapture(st, SID, 'tok', 'tu-3', 'v'.repeat(20), true, ME, 0)).toEqual({ kind: 'locked' })
  fs.dirs.delete(`${ROOT}/${sessionFile(SID)}.lock`)
  // the abandoned reservation does not hold the name, and the next write removes it
  expect(await reserve(st, SID, cap, `${SID}/sub`, 'tu-4', LOCK_WAIT_MS)).toEqual({ kind: 'reserved' })
  expect(Object.values(doc(fs).reserved).map((r: any) => r.tool_use_id)).toEqual(['tu-4'])
  expect(st.mem.abandoned.has('tu-3')).toBe(false)
  expect(await reserve(st, SID, { ...cap, name: 'busy' }, ME, 'tu-5', LOCK_WAIT_MS)).toEqual({ kind: 'reserved' })
  // a Release whose write fails: abandoned in memory as well, the name free in this process (P9)
  fs.failWrite = p => p.endsWith('space.json.tmp')
  expect(await release(st, SID, 'busy', 'tu-5', LOCK_WAIT_MS)).toBe('abandoned')
  expect(fs.debug.some(l => l.startsWith('named-values: Release: write failed'))).toBe(true)
  fs.failWrite = () => false
  expect(await reserve(st, SID, { ...cap, name: 'busy' }, `${SID}/sub`, 'tu-6', LOCK_WAIT_MS)).toEqual({ kind: 'reserved' })
  expect(st.mem.abandoned.has('tu-5')).toBe(false)
  // N2 (round 16): a StoreCapture whose content write fails throws, abandons the reservation in memory, and
  // another owner reserves the name; the next write removes the old reservation and its mark
  expect(await reserve(st, SID, { name: 'vis', show: true, overwrite: false }, ME, 'tu-7', LOCK_WAIT_MS)).toEqual({ kind: 'reserved' })
  fs.failWrite = p => p.endsWith(`/${valueFile(SID, 'vis')}.tmp`)
  let threw = false
  try {
    await storeCapture(st, SID, 'vis', 'tu-7', 'visible output', false, ME, LOCK_WAIT_MS)
  } catch {
    threw = true
  }
  fs.failWrite = () => false
  expect(threw).toBe(true)
  expect(st.mem.abandoned.get('tu-7')).toBe(SID)
  expect(await reserve(st, SID, { name: 'vis', show: true, overwrite: false }, `${SID}/sub`, 'tu-8', LOCK_WAIT_MS)).toEqual({ kind: 'reserved' })
  expect(st.mem.abandoned.has('tu-7')).toBe(false)
})

test('[SP_NVAL_04_02] Reserve: a foreign value, a read-only one, `@show` over a hidden one', async () => {
  const fs = new FakeFs()
  const st = store(fs)
  const at = isoTime(fs.clock)
  const meta = (over: object) => ({ hidden: false, readonly: false, note: '', owner: `${SID}/sub`, origin: 'agent', size: 9, lines: 1, truncated: false, updated: at, ...over })
  fs.put(`${ROOT}/${sessionFile(SID)}`, JSON.stringify({ version: 1, session: SID, values: { theirs: meta({}), ro: meta({ owner: ME, readonly: true }), mine: meta({ owner: ME, hidden: true }) }, reserved: {}, used: [] }))
  const ask = (name: string, show = false, overwrite = false) => reserve(st, SID, { name, show, overwrite }, ME, `tu-${name}`, LOCK_WAIT_MS)
  expect(await ask('theirs')).toEqual({ kind: 'refused', code: 'NV_FOREIGN', owner: `${SID}/sub` })
  expect(await ask('theirs', false, true)).toEqual({ kind: 'reserved' })
  expect(await ask('ro', false, true)).toEqual({ kind: 'refused', code: 'NV_READONLY' })
  expect(await ask('mine', true)).toEqual({ kind: 'refused', code: 'NV_LOOSEN' })
  expect(await ask('mine')).toEqual({ kind: 'reserved' })
})

test('[SP_NVAL_02_08] CheckRights: the first right broken — read-only, then another writer, then a hidden value made visible', () => {
  const v = (over: object = {}) => ({ hidden: false, readonly: false, owner: ME, ...over })
  expect(brokenRight(v({ readonly: true, owner: 'x/y', hidden: true }), ME, false, false)).toBe('NV_READONLY')
  expect(brokenRight(v({ owner: 'x/y', hidden: true }), ME, false, false)).toBe('NV_FOREIGN')
  expect(brokenRight(v({ owner: 'x/y', hidden: true }), ME, true, false)).toBe('NV_LOOSEN')
  expect([brokenRight(v({ hidden: true }), ME, false), brokenRight(v({ hidden: true }), ME, false, true), brokenRight(v(), ME, false, false)]).toEqual([null, null, null])
})

test('[SP_NVAL_05_04] Паралельні захоплення на межі: the second new name over VALUES_MAX is refused before the call', async () => {
  const fs = new FakeFs()
  const st = store(fs)
  const at = isoTime(fs.clock)
  const values: Record<string, object> = {}
  for (let i = 0; i < VALUES_MAX - 1; i++) values[`v${i}`] = { hidden: false, readonly: false, note: '', owner: ME, origin: 'agent', size: 1, lines: 1, truncated: false, updated: at }
  fs.put(`${ROOT}/${sessionFile(SID)}`, JSON.stringify({ version: 1, session: SID, values, reserved: {}, used: [] }))
  const [a, b] = await Promise.all([
    reserve(st, SID, { name: 'new_a', show: false, overwrite: false }, ME, 'tu-a', LOCK_WAIT_MS),
    reserve(st, SID, { name: 'new_b', show: false, overwrite: false }, `${SID}/sub`, 'tu-b', LOCK_WAIT_MS),
  ])
  expect([a, b]).toEqual([{ kind: 'reserved' }, { kind: 'refused', code: 'NV_SPACE_FULL' }])
})

test('[SP_NVAL_05_04] Покинуте резервування: older than the module, it holds no name, counts nothing and goes with the next write', async () => {
  const fs = new FakeFs()
  const old = store(fs)
  expect(await reserve(old, SID, { name: 'tok', show: false, overwrite: false }, ME, 'tu-old', LOCK_WAIT_MS)).toEqual({ kind: 'reserved' })
  fs.clock += 60_000
  const st = store(fs) // a new process: the module loaded after the reservation
  expect(await reserve(st, SID, { name: 'tok', show: false, overwrite: false }, `${SID}/sub`, 'tu-new', LOCK_WAIT_MS)).toEqual({ kind: 'reserved' })
  expect(Object.values(doc(fs).reserved).map((r: any) => r.tool_use_id)).toEqual(['tu-new'])
  // VALUES_MAX - 1 values and an abandoned reservation of another name: a new name still fits
  const at = isoTime(fs.clock)
  const values: Record<string, object> = {}
  for (let i = 0; i < VALUES_MAX - 1; i++) values[`v${i}`] = { hidden: false, readonly: false, note: '', owner: ME, origin: 'agent', size: 1, lines: 1, truncated: false, updated: at }
  const stale = { owner: ME, tool_use_id: 'tu-stale', at: isoTime(fs.clock - 60_000, true) }
  fs.put(`${ROOT}/${sessionFile(SID)}`, JSON.stringify({ version: 1, session: SID, values, reserved: { old: stale }, used: [] }))
  expect(await reserve(st, SID, { name: 'fresh', show: false, overwrite: false }, ME, 'tu-fresh', LOCK_WAIT_MS)).toEqual({ kind: 'reserved' })
  expect(Object.keys(doc(fs).reserved)).toEqual(['fresh'])
})

test('[SP_NVAL_02_10] StoreCapture: content before the record; a lost reservation writes nothing; a capture over VALUE_MAX is cut', async () => {
  const fs = new FakeFs()
  const st = store(fs)
  await reserve(st, SID, { name: 'log', show: true, overwrite: false }, ME, 'tu-1', LOCK_WAIT_MS)
  const big = 'x'.repeat(1_048_576 + 10)
  const r = await storeCapture(st, SID, 'log', 'tu-1', big, false, ME, LOCK_WAIT_MS)
  expect(r).toEqual({ kind: 'stored', size: 1_048_576, lines: 1, truncated: true, previous: null })
  expect(fs.text(`${ROOT}/${valueFile(SID, 'log')}`)!.length).toBe(1_048_576)
  expect(doc(fs).values.log).toMatchObject({ origin: 'capture', hidden: false, truncated: true, owner: ME })
  expect(doc(fs).reserved).toEqual({})
  // [SP_NVAL_05_04] Резервування вилучено як покинуте: StoreCapture writes nothing
  await reserve(st, SID, { name: 'tok', show: false, overwrite: false }, ME, 'tu-2', LOCK_WAIT_MS)
  const before = fs.text(`${ROOT}/${sessionFile(SID)}`)
  st.mem.abandoned.set('tu-2', SID)
  expect(await storeCapture(st, SID, 'tok', 'tu-2', 'secret-value-1', true, ME, LOCK_WAIT_MS)).toEqual({ kind: 'lost' })
  expect(fs.text(`${ROOT}/${sessionFile(SID)}`)).toBe(before)
  expect(fs.text(`${ROOT}/${valueFile(SID, 'tok')}`)).toBeUndefined()
})

test('[SP_NVAL_05_04] Обірване приховане захоплення поверх власного видимого: the record is hidden before the content changes', async () => {
  const fs = new FakeFs()
  const st = store(fs)
  await reserve(st, SID, { name: 'tok', show: true, overwrite: false }, ME, 'tu-1', LOCK_WAIT_MS)
  await storeCapture(st, SID, 'tok', 'tu-1', 'visible-old-value', false, ME, LOCK_WAIT_MS)
  await reserve(st, SID, { name: 'tok', show: false, overwrite: false }, ME, 'tu-2', LOCK_WAIT_MS)
  fs.failWrite = p => p.endsWith(`values/tok.tmp`)
  let crashed = false
  try {
    await storeCapture(st, SID, 'tok', 'tu-2', 'hidden-new-value', true, ME, LOCK_WAIT_MS)
  } catch {
    crashed = true
  }
  expect(crashed).toBe(true)
  expect(doc(fs).values.tok.hidden).toBe(true)
  expect(fs.text(`${ROOT}/${valueFile(SID, 'tok')}`)).toBe('visible-old-value')
})

test('[SP_NVAL_05_04] Нечитаний `space.json`: the snapshot is empty, the next step with the lock moves it aside', async () => {
  const fs = new FakeFs()
  const st = store(fs)
  const path = `${ROOT}/${sessionFile(SID)}`
  fs.put(path, '{"version": 1, "session": ')
  const snap = await readSession(st, SID)
  expect(snap.bad).toBe(true)
  expect(snap.doc.values).toEqual({})
  expect(fs.text(path)).toBe('{"version": 1, "session": ')
  expect(await reserve(st, SID, { name: 'tok', show: false, overwrite: false }, ME, 'tu-1', LOCK_WAIT_MS)).toEqual({ kind: 'reserved' })
  const aside = [...fs.files.keys()].filter(p => p.startsWith(`${path}.bad-`))
  expect(aside.length).toBe(1)
  expect(Object.keys(doc(fs).reserved)).toEqual(['tok'])
})

test('[SP_NVAL_02_10] NoteUsed and FlushUsed: pending under a held lock, written with the next write of space.json', async () => {
  const fs = new FakeFs()
  const st = store(fs)
  noteUsed(st.mem, 'GLOBAL', 'tok')
  noteUsed(st.mem, 'GLOBAL', 'tok') // already in memory: nothing more
  expect([...st.mem.usedAdd]).toEqual(['※GLOBAL::tok'])
  fs.dirs.set(`${ROOT}/${sessionFile(SID)}.lock`, fs.clock)
  expect(await flushUsed(st, SID, LOCK_WAIT_MS)).toBe('pending')
  expect(st.mem.used.has('※GLOBAL::tok')).toBe(true)
  fs.dirs.delete(`${ROOT}/${sessionFile(SID)}.lock`)
  await reserve(st, SID, { name: 'x', show: false, overwrite: false }, ME, 'tu-1', LOCK_WAIT_MS)
  expect(doc(fs).used).toEqual(['GLOBAL::tok'])
  expect(st.mem.usedAdd.size).toBe(0)
  expect(await flushUsed(st, SID, LOCK_WAIT_MS)).toBe('none')
  // S2: a NoteUsed made inside a step's body is written by that step
  await withSession(st, SID, LOCK_WAIT_MS, async () => {
    noteUsed(st.mem, 'PROJECT', 'deploy_key')
    return { result: null, write: false }
  })
  expect(doc(fs).used).toEqual(['GLOBAL::tok', 'PROJECT::deploy_key'])
  expect(st.mem.usedAdd.size).toBe(0)
  // a new process restores `used` from the file
  const next = store(fs, fs.clock + 1)
  await readSession(next, SID)
  expect(next.mem.used.has('※GLOBAL::tok')).toBe(true)
  // P7: a `used` past 2 × VALUES_MAX does not make the file unreadable; the next write keeps the newest
  const long = Array.from({ length: 2 * VALUES_MAX + 5 }, (_, i) => `GLOBAL::u${i}`)
  fs.put(`${ROOT}/${sessionFile(SID)}`, JSON.stringify({ ...doc(fs), used: long }))
  expect((await readSession(next, SID)).bad).toBe(false)
  noteUsed(next.mem, 'GLOBAL', 'newest')
  expect(await flushUsed(next, SID, LOCK_WAIT_MS)).toBe('written')
  const used = doc(fs).used
  expect(used.length).toBe(2 * VALUES_MAX)
  expect(used[used.length - 1]).toBe('GLOBAL::newest')
})

test('[SP_NVAL_01_04] Names like `constructor`, `toString` and `__proto__` are own records of the session space', async () => {
  const fs = new FakeFs()
  const st = store(fs)
  for (const name of ['toString', '__proto__', 'constructor']) {
    expect(await reserve(st, SID, { name, show: true, overwrite: false }, ME, `tu-${name}`, LOCK_WAIT_MS)).toEqual({ kind: 'reserved' })
    expect(await storeCapture(st, SID, name, `tu-${name}`, `content of ${name}`, false, ME, LOCK_WAIT_MS)).toMatchObject({ kind: 'stored' })
  }
  expect(Object.keys(doc(fs).values).sort()).toEqual(['__proto__', 'constructor', 'toString'])
  const snap = await readSession(store(fs, fs.clock + 1), SID)
  expect(Object.keys(snap.doc.values).sort()).toEqual(['__proto__', 'constructor', 'toString'])
  expect(snap.doc.values.valueOf).toBeUndefined()
  expect(snap.doc.reserved.hasOwnProperty).toBeUndefined()
})

test("[SP_NVAL_02_10] An abandoned mark ends only by its own session's file: a write of this session keeps another session's mark (M19, round 17)", async () => {
  const fs = new FakeFs()
  const st = store(fs)
  st.mem.abandoned.set('tu-other', 'sess-2')
  st.mem.abandoned.set('tu-mine', SID)
  await withSession(st, SID, LOCK_WAIT_MS, async () => ({ result: null, write: true }))
  expect([...st.mem.abandoned.keys()]).toEqual(['tu-other'])
})
