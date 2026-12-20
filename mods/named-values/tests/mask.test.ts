// [SP_NVAL_02_05] [SP_NVAL_DEC_03] [SP_NVAL_DEC_09] Masking: Mask and MaskText, and MaskSet with its process
// memory — the Mask rows of [SP_NVAL_05_01] and the masking rows of [SP_NVAL_05_04] of phase 4 of PL_NVAL.

import { expect, test } from 'claude-code/testing'
import { mask, maskSet, type MaskDeps, maskText, newMaskMemory, type Pair, retire } from '../hooks/mask'
import { type ResolveDeps, resolve, type SourceRun } from '../hooks/resolve'
import { flushUsed, operation, valueFile } from '../hooks/space'
import { ERROR_NO_TEXT, FAILED_RETRY_MS, LOCK_WAIT_MS, NOTES_HEAD, RESULT_AS_TEXT, RETIRED_CHARS_MAX, RETIRED_MAX, VALUE_MAX } from '../hooks/texts'
import { done, ROOT } from './fs-fixtures'
import { GLOBAL, SECRET, SID, SPACE_JSON, until, withIo, World } from './hook-fixtures'

const md = (w: World): MaskDeps => ({ st: w.st, op: operation(w.st, w.ids()), src: w.src, mm: w.mm })
const rd = (w: World): ResolveDeps => ({ op: operation(w.st, w.ids()), mem: w.st.mem, src: w.src, retire: (c, r) => retire(w.mm, c, r) })
const set = async (w: World): Promise<Record<string, string>> => Object.fromEntries(await maskSet(md(w)))

test('[SP_NVAL_05_01] Mask: маскування результату, нічого маскувати, нотатки хуків нижче, помилка з нотатками й без тексту', () => {
  const pairs: Pair[] = [[SECRET, '※GLOBAL::s']]
  // a result without error keeps its shape, every occurrence masked; `text` and `ref` go: core maps the result;
  // notes that hold nothing come back as the same array, since the host takes no change of them
  const notes = ['fine note']
  const r = { result: { stdout: `a ${SECRET} b ${SECRET}`, nested: [{ s: SECRET }], n: 1 }, text: 'x', ref: 3, context: notes }
  const m = mask(r, pairs)
  expect(m).toEqual({ result: { stdout: 'a ※GLOBAL::s b ※GLOBAL::s', nested: [{ s: '※GLOBAL::s' }], n: 1 }, context: ['fine note'] })
  expect(m.context).toBe(notes)
  const clean = { result: { stdout: 'clean' }, text: 'clean', ref: 4 }
  expect(mask(clean, pairs)).toBe(clean)
  expect(mask(r, [])).toBe(r)
  // [SP_NVAL_DEC_24] a note a hook below attached holds hidden content: `{ deny }` with RESULT_AS_TEXT, the masked
  // text and every note, masked (TD_20261219_143834: the answer `{ result, context: masked }` failed the hook)
  const noted = { result: { stdout: `out ${SECRET}` }, text: `out ${SECRET}`, ref: 5, context: ['first', `plan returned ${SECRET}`] }
  expect(mask(noted, pairs)).toEqual({ deny: [RESULT_AS_TEXT, 'out ※GLOBAL::s', NOTES_HEAD, 'first', 'plan returned ※GLOBAL::s'].join('\n') })
  // without core's text (a hook below answered with its own result): the JSON of the masked result
  expect(mask({ result: { stdout: 'clean' }, context: [`n ${SECRET}`] }, pairs)).toEqual({
    deny: [RESULT_AS_TEXT, '{"stdout":"clean"}', NOTES_HEAD, 'n ※GLOBAL::s'].join('\n'),
  })
  // an object that is not plain, which MaskDeep leaves as it is: its JSON is masked as text
  const boxed = Object.assign(Object.create({ boxed: true }), { s: SECRET })
  expect(mask({ result: boxed, context: [`n ${SECRET}`] }, pairs)).toEqual({
    deny: [RESULT_AS_TEXT, '{"s":"※GLOBAL::s"}', NOTES_HEAD, 'n ※GLOBAL::s'].join('\n'),
  })
  // an error comes back as `{ deny }`: its masked text, then every note, masked; without text — ERROR_NO_TEXT
  expect(mask({ isError: true, result: undefined, text: `failed: ${SECRET}` }, pairs)).toEqual({ deny: 'failed: ※GLOBAL::s' })
  expect(mask({ isError: true, result: undefined, text: `failed: ${SECRET}`, context: ['fine'] }, pairs)).toEqual({
    deny: ['failed: ※GLOBAL::s', NOTES_HEAD, 'fine'].join('\n'),
  })
  expect(mask({ isError: true, result: undefined, text: 'failed', context: [`hint ${SECRET}`] }, pairs)).toEqual({
    deny: ['failed', NOTES_HEAD, 'hint ※GLOBAL::s'].join('\n'),
  })
  expect(mask({ isError: true, result: undefined, context: [`hint ${SECRET}`] }, pairs)).toEqual({ deny: [ERROR_NO_TEXT, NOTES_HEAD, 'hint ※GLOBAL::s'].join('\n') })
  const err = { isError: true as const, result: undefined, text: 'failed', context: ['fine'] }
  expect(mask(err, pairs)).toBe(err)
  expect(mask({ deny: `no ${SECRET}` }, pairs)).toEqual({ deny: 'no ※GLOBAL::s' })
  // the longer content first: one that holds a shorter one keeps its own RefText
  expect(maskText(`${SECRET}XYZ and ${SECRET}`, [[`${SECRET}XYZ`, '※SESSION::long'], [SECRET, '※GLOBAL::s']])).toBe('※SESSION::long and ※GLOBAL::s')
})

test('[SP_NVAL_05_04] Обірваний StoreCapture і нечитаний `space.json`: content files without a record are masked', async () => {
  const w = new World()
  w.sessionValue('vis', 'visible-content-1')
  w.sessionValue('dir', '/tmp/x') // visible and shorter than HIDDEN_MIN
  w.sessionValue('hid', SECRET, { hidden: true })
  w.fs.put(`${ROOT}/${valueFile(SID, 'tok')}`, 'orphan-secret-1') // the content written, the record not
  w.fs.put(`${ROOT}/${valueFile(SID, 'half')}.tmp`, 'leftover-secret') // a content file's write broken off
  expect(await set(w)).toEqual({ [SECRET]: '※SESSION::hid', 'orphan-secret-1': '※SESSION::tok', 'leftover-secret': '※SESSION::half' })
  expect(await resolve(rd(w), 'tok', null)).toEqual({ kind: 'missing' }) // `tok` does not become a value
  // the longer content first: a hidden value that holds another keeps its own RefText (F5, round 17)
  w.sessionValue('outer', `PREFIX-${SECRET}`, { hidden: true })
  expect(maskText(`see PREFIX-${SECRET} and ${SECRET}`, await maskSet(md(w)))).toBe('see ※SESSION::outer and ※SESSION::hid')
  // a space.json off the schema: the snapshot is empty, so every content file is masked
  w.fs.clock += 1
  w.fs.put(SPACE_JSON, '{broken')
  const all = await set(w)
  expect([all['visible-content-1'], all[SECRET], all['orphan-secret-1']]).toEqual(['※SESSION::vis', '※SESSION::hid', '※SESSION::tok'])
  expect(all['/tmp/x']).toBeUndefined() // content under HIDDEN_MIN is never masked
})

test('[SP_NVAL_05_04] Видалене приховане значення людини, нечитаний `global.toml`', async () => {
  const w = new World()
  w.person('GLOBAL', `[tok]\nvalue = '${SECRET}'\nhidden = true\n`)
  expect(await resolve(rd(w), 'tok', null)).toMatchObject({ kind: 'found', content: SECRET }) // resolved: in `used`
  expect(await set(w)).toEqual({ [SECRET]: '※GLOBAL::tok' })
  // a broken file: the reference stays in `used`; the content stays masked
  w.person('GLOBAL', `[tok]\nvalue = '${SECRET}'\nhiden = true\n`)
  expect(await set(w)).toEqual({ [SECRET]: '※GLOBAL::tok' })
  expect(w.st.mem.used.has('※GLOBAL::tok')).toBe(true)
  // fixed: masked from the file again; then replaced: the old content from `retired`
  w.person('GLOBAL', `[tok]\nvalue = '${SECRET}'\nhidden = true\n`)
  expect(await set(w)).toEqual({ [SECRET]: '※GLOBAL::tok' })
  w.person('GLOBAL', `[tok]\nvalue = 'NEWsecretVALUE99'\nhidden = true\n`)
  expect(await set(w)).toEqual({ NEWsecretVALUE99: '※GLOBAL::tok', [SECRET]: '※GLOBAL::tok' })
  // the person deletes the record: `used` loses it now; the content stays masked while the module is loaded
  w.person('GLOBAL', '')
  expect(await set(w)).toEqual({ NEWsecretVALUE99: '※GLOBAL::tok', [SECRET]: '※GLOBAL::tok' })
  expect(w.st.mem.used.has('※GLOBAL::tok')).toBe(false)
})

test('[SP_NVAL_05_04] Видалене приховане значення сесії; перезавантаження модуля', async () => {
  const w = new World()
  w.sessionValue('tok', SECRET, { hidden: true })
  w.person('GLOBAL', "[pw]\nvalue = 'personPASSWORD1'\nhidden = true\n")
  await resolve(rd(w), 'pw', null)
  expect(await flushUsed(w.st, SID, LOCK_WAIT_MS)).toBe('written')
  expect(w.doc().used).toEqual(['GLOBAL::pw'])
  await maskSet(md(w))
  w.dropSessionValue('tok') // `delete tok`
  expect(await set(w)).toEqual({ [SECRET]: '※SESSION::tok', personPASSWORD1: '※GLOBAL::pw' })
  // a module reload: `retired` is gone; `used` comes back from space.json
  w.reload()
  expect(await set(w)).toEqual({ personPASSWORD1: '※GLOBAL::pw' })
})

test("[SP_NVAL_05_04] Пам'ять маскування переповнена; межа символів `retired`", () => {
  const mm = newMaskMemory()
  for (let i = 0; i <= RETIRED_MAX; i++) retire(mm, `old-content-${i}`, `※SESSION::v${i}`)
  expect(mm.retired.size).toBe(RETIRED_MAX)
  expect(mm.retired.has('old-content-0')).toBe(false)
  // known content again: one entry, now the newest, with the newest RefText
  retire(mm, 'old-content-1', '※SESSION::again')
  expect(mm.retired.size).toBe(RETIRED_MAX)
  expect([...mm.retired].at(-1)).toEqual(['old-content-1', { ref: '※SESSION::again', size: 13 }])
  retire(mm, 'old-content-new', '※SESSION::n')
  expect([mm.retired.has('old-content-2'), mm.retired.has('old-content-1')]).toEqual([false, true])
  // the character bound: the oldest leave until the sum fits; content under HIDDEN_MIN never enters
  const big = newMaskMemory()
  for (const c of 'abcdefghijklmnopq') retire(big, c.repeat(VALUE_MAX), `※SESSION::${c}`)
  expect(big.retiredChars <= RETIRED_CHARS_MAX).toBe(true)
  expect([big.retired.size, big.retired.has('a'.repeat(VALUE_MAX)), big.retired.has('q'.repeat(VALUE_MAX))]).toEqual([16, false, true])
  retire(big, 'short', '※SESSION::x')
  expect(big.retired.has('short')).toBe(false)
})

test('[SP_NVAL_05_04] Людина зняла `hidden`; людина повернула давніший вміст і зняла `hidden`', async () => {
  const w = new World()
  w.person('GLOBAL', `[tok]\nvalue = '${SECRET}'\nhidden = true\n`)
  await resolve(rd(w), 'tok', null)
  expect(await set(w)).toEqual({ [SECRET]: '※GLOBAL::tok' })
  w.person('GLOBAL', `[tok]\nvalue = '${SECRET}'\n`) // visible with the same content: neither masked nor retired
  expect(await set(w)).toEqual({})
  expect([w.mm.retired.size, w.st.mem.used.size]).toEqual([0, 0])

  const v = new World()
  v.person('GLOBAL', `[tok]\nvalue = '${SECRET}'\nhidden = true\n`)
  await resolve(rd(v), 'tok', null)
  await maskSet(md(v))
  v.person('GLOBAL', "[tok]\nvalue = 'BBBBBBBBsecond'\nhidden = true\n") // the old content A retires
  expect(await set(v)).toEqual({ BBBBBBBBsecond: '※GLOBAL::tok', [SECRET]: '※GLOBAL::tok' })
  v.person('GLOBAL', `[tok]\nvalue = '${SECRET}'\n`) // A again, visible: its retired entry goes; the replaced B stays
  expect(await set(v)).toEqual({ BBBBBBBBsecond: '※GLOBAL::tok' })
  // the same in the session space: a value made visible with its content is not masked
  v.sessionValue('cap', 'session-secret-9', { hidden: true })
  expect((await set(v))['session-secret-9']).toBe('※SESSION::cap')
  v.sessionValue('cap', 'session-secret-9')
  expect((await set(v))['session-secret-9']).toBeUndefined()
})

test('[SP_NVAL_05_04] Змінене джерело: one entry per value, the old hidden content masked from `retired`', async () => {
  const w = new World({ 'pass show a': done('first-secret-A\n'), 'pass show b': done('second-secret-B\n') })
  w.person('GLOBAL', "[tok]\ncommand = ['pass', 'show', 'a']\nhidden = true\n")
  await resolve(rd(w), 'tok', null)
  expect(await set(w)).toEqual({ 'first-secret-A': '※GLOBAL::tok' })
  w.person('GLOBAL', "[tok]\ncommand = ['pass', 'show', 'b']\nhidden = true\n")
  expect(await set(w)).toEqual({ 'second-secret-B': '※GLOBAL::tok', 'first-secret-A': '※GLOBAL::tok' })
  expect([w.st.mem.sources.size, w.src.runs]).toEqual([1, ['pass show a', 'pass show b']])
  // [SP_NVAL_01_10] `sources` loses an entry once the readable file no longer gives the value a source; an
  // unreadable file keeps it (F3, round 17)
  w.person('GLOBAL', "[tok]\ncommand = ['pass', 'show', 'b']\nhiden = true\n")
  await maskSet(md(w))
  expect(w.st.mem.sources.size).toBe(1)
  w.person('GLOBAL', "[other]\nvalue = 'x'\n")
  expect(await set(w)).toEqual({ 'second-secret-B': '※GLOBAL::tok', 'first-secret-A': '※GLOBAL::tok' })
  expect(w.st.mem.sources.size).toBe(0)
})

test('[SP_NVAL_02_05] Overlapping builds of the masking set run one after another: a value hidden between two listings and then deleted stays masked', async () => {
  const w = new World()
  retire(w.mm, 'zzzzzzzz-old', '※GLOBAL::z') // the retired check of a build reads global.toml
  let open = (): void => undefined
  const gate = new Promise<void>(r => (open = r))
  let stopped = false
  const gated = withIo(w.st, {
    stat: async p => {
      if (p === GLOBAL) {
        stopped = true
        await gate
      }
      return w.fs.io.stat(p)
    },
  })
  const b = maskSet({ st: gated, op: operation(gated, w.ids()), src: w.src, mm: w.mm }) // lists the folder, then waits
  await until(() => stopped)
  w.sessionValue('y', 'YYYYYYYY-content', { hidden: true }) // a parallel hidden capture
  let aDone = false
  const a = maskSet(md(w)).then(p => ((aDone = true), p))
  for (let i = 0; i < 5000 && !aDone; i++) await Promise.resolve()
  open()
  await Promise.all([a, b])
  w.dropSessionValue('y') // `delete y` before another build
  expect(maskText('out YYYYYYYY-content', await maskSet(md(w)))).toBe('out ※SESSION::y')
})

test('[SP_NVAL_02_05] The content-file cache: a rewrite of the same length is read again; another session\'s entries go', async () => {
  const w = new World()
  w.sessionValue('tok', 'AAAAAAAA-secret', { hidden: true })
  expect(await set(w)).toEqual({ 'AAAAAAAA-secret': '※SESSION::tok' })
  w.sessionValue('tok', 'BBBBBBBB-secret', { hidden: true }) // same length, new mtime
  expect((await set(w))['BBBBBBBB-secret']).toBe('※SESSION::tok')
  // the same mtime with other bytes is read again too (M4b, round 18)
  const path = `${ROOT}/${valueFile(SID, 'tok')}`
  w.fs.put(path, 'CCCCCCCC-secret-longer', w.fs.files.get(path)!.mtimeMs)
  expect((await set(w))['CCCCCCCC-secret-longer']).toBe('※SESSION::tok')
  // a build of another session keeps no cached content of this one
  await maskSet({ st: w.st, op: operation(w.st, { ...w.ids(), session: 'sess-2' }), src: w.src, mm: w.mm })
  expect([...w.mm.files.keys()].some(p => p.includes(`/${SID}/`))).toBe(false)
})

test("[SP_NVAL_02_05] A build of another session compares with nothing: none of the first session's values retire (M08, round 17)", async () => {
  const w = new World()
  w.sessionValue('tok', SECRET, { hidden: true })
  expect(await set(w)).toEqual({ [SECRET]: '※SESSION::tok' })
  const other = await maskSet({ st: w.st, op: operation(w.st, { ...w.ids(), session: 'sess-2' }), src: w.src, mm: w.mm })
  expect([other, w.mm.retired.size]).toEqual([[], 0])
})

test('[SP_NVAL_01_10] `sources` loses the entry of a value the person turned into `value = …` (M3c, round 18)', async () => {
  const w = new World({ 'pass show a': done('first-secret-A\n') })
  w.person('GLOBAL', "[tok]\ncommand = ['pass', 'show', 'a']\nhidden = true\n")
  await resolve(rd(w), 'tok', null)
  expect(w.st.mem.sources.size).toBe(1)
  w.person('GLOBAL', "[tok]\nvalue = 'plain-secret-C'\nhidden = true\n")
  await maskSet(md(w))
  expect(w.st.mem.sources.size).toBe(0)
})

test('[SP_NVAL_02_05] No source runs in the queue of builds: a build behind one that stands in a source ends first; a failed source runs again only once the file changes or FAILED_RETRY_MS has passed (N1, round 18)', async () => {
  const w = new World()
  w.person('GLOBAL', "[tok]\ncommand = ['pass', 'show']\nhidden = true\n")
  w.st.mem.used.add('※GLOBAL::tok')
  let open = (): void => undefined
  const gate = new Promise<void>(r => (open = r))
  let calls = 0
  w.src.run = async (): Promise<SourceRun> => {
    calls++
    if (calls > 1) return { kind: 'failed' }
    await gate
    return done('slow-secret-1\n')
  }
  let aDone = false
  const a = maskSet(md(w)).then(p => ((aDone = true), p))
  await until(() => calls === 1)
  let b: Pair[] | null = null
  void maskSet(md(w)).then(p => (b = p))
  await until(() => b !== null) // its own source failed; the queue held no source of the first build
  expect([aDone, b, calls]).toEqual([false, [], 2])
  await maskSet(md(w)) // the failed source is not run again while the file holds the same entry
  expect(calls).toBe(2)
  open()
  expect(Object.fromEntries(await a)).toEqual({ 'slow-secret-1': '※GLOBAL::tok' })
  expect(w.mm.failed.size).toBe(0)
  // a failing source: one run per file version
  const v = new World()
  v.person('GLOBAL', "[tok]\ncommand = ['pass', 'show']\nhidden = true\n")
  v.st.mem.used.add('※GLOBAL::tok')
  await maskSet(md(v))
  await maskSet(md(v))
  expect(v.src.runs).toEqual(['pass show'])
  v.person('GLOBAL', "[tok]\ncommand = ['pass', 'show']\nhidden = true\n") // the same text, a new file version
  await maskSet(md(v))
  expect(v.src.runs).toEqual(['pass show', 'pass show'])
  // the same file version after FAILED_RETRY_MS: retried, so a source that recovers is masked again (S2, round 19)
  v.fs.clock += FAILED_RETRY_MS
  await maskSet(md(v))
  expect(v.src.runs).toEqual(['pass show', 'pass show', 'pass show'])
})

test('[SP_NVAL_02_05] A source that recovered through Expand is masked although a build remembers its failure; `failed` keeps only references of `used` (S1, round 19)', async () => {
  const w = new World()
  w.person('GLOBAL', "[tok]\ncommand = ['pass', 'show']\nhidden = true\n")
  w.st.mem.used.add('※GLOBAL::tok')
  let calls = 0
  w.src.run = async (): Promise<SourceRun> => (++calls === 1 ? { kind: 'failed' } : done('recovered-secret\n'))
  expect(await maskSet(md(w))).toEqual([])
  expect(w.mm.failed.size).toBe(1)
  await resolve(rd(w), 'tok', null) // a call's Expand runs the source: `sources` holds the content
  expect(Object.fromEntries(await maskSet(md(w)))).toEqual({ 'recovered-secret': '※GLOBAL::tok' })
  // a remembered failure whose reference left `used` goes with the next build
  w.mm.failed.set('※GLOBAL::gone', { entry: w.mm.failed.get('※GLOBAL::tok')?.entry ?? ({} as never), at: 0 })
  await maskSet(md(w))
  expect(w.mm.failed.has('※GLOBAL::gone')).toBe(false)
})

test('[SP_NVAL_05_04] Приховане значення людини до першого вжитку: `value = …` is masked at once, a source only once the session used it (DEC_03, live run of phase 7)', async () => {
  const w = new World({ 'pass show k': done('source-secret-K\n') })
  w.person('PROJECT', `[lit]\nvalue = '${SECRET}'\nhidden = true\n[seen]\nvalue = 'visible-value-1'\n`)
  w.person('GLOBAL', "[src]\ncommand = ['pass', 'show', 'k']\nhidden = true\n")
  expect(await set(w)).toEqual({ [SECRET]: '※PROJECT::lit' })
  expect([w.src.runs, w.st.mem.used.size]).toEqual([[], 0]) // no source ran; nothing went into `used`
  await resolve(rd(w), 'src', null)
  expect(await set(w)).toEqual({ 'source-secret-K': '※GLOBAL::src', [SECRET]: '※PROJECT::lit' })
  // the person changes the literal value: the old content stays masked from `retired`
  w.person('PROJECT', "[lit]\nvalue = 'replaced-secret-L'\nhidden = true\n")
  expect(await set(w)).toEqual({ 'source-secret-K': '※GLOBAL::src', 'replaced-secret-L': '※PROJECT::lit', [SECRET]: '※PROJECT::lit' })
  // a broken PROJECT file skips that space only: a GLOBAL literal is still masked (F5, round 23)
  w.person('GLOBAL', "[src]\ncommand = ['pass', 'show', 'k']\nhidden = true\n[glit]\nvalue = 'global-literal-G'\nhidden = true\n")
  w.person('PROJECT', "[lit]\nvalue = 'replaced-secret-L'\nhiden = true\n")
  expect((await set(w))['global-literal-G']).toBe('※GLOBAL::glit')
})
