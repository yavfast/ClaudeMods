// [SP_NVAL_02_04] [SP_NVAL_02_06] OnToolCall and OnToolCheck: the OnToolCall and OnToolCheck rows of
// [SP_NVAL_05_01], I2, I3, I5, I6 of [SP_NVAL_05_02] and the call rows of [SP_NVAL_05_04] of phase 4 of PL_NVAL.

import { expect, test } from 'claude-code/testing'
import { answersAtCall, type CallEvent, callWithheld, onToolCall, onToolCheck, runFailedLine, valuesNext, valuesRunFailed } from '../hooks/calls'
import type { CallResult } from '../hooks/mask'
import { release, reserve } from '../hooks/space'
import {
  ALLOW_OWN_REASON,
  ALLOW_REASON,
  captureCard,
  captureSkipped,
  INTERNAL_ERROR,
  LOCK_WAIT_MS,
  NO_MATCH,
  READ_OPS,
  refusal,
  RESULT_WITHHELD,
  VALUE_MAX,
  VALUES_FAILED,
  valuesError,
  written,
} from '../hooks/texts'
import { store } from './fs-fixtures'
import { bash, bashCall, failing, OWN, recorder, SECRET, SID, SPACE_JSON, until, withIo, World } from './hook-fixtures'

const stdout = (s: string) => ({ result: { stdout: s, stderr: '', interrupted: false } })

test('[SP_NVAL_05_01] OnToolCall: відмова до виконання; I3: the core gets a new input, the event stays as it came', async () => {
  const w = new World()
  const { seen, next } = recorder(() => bash('ok'))
  expect(await onToolCall(w.call(), bashCall('ls ※nope'), next)).toEqual({ deny: refusal(OWN, ['※nope: NV_UNKNOWN_NAME']) })
  expect(seen).toHaveLength(0)
  w.person('PROJECT', "[repo]\nvalue = '/p q'\n")
  const e: CallEvent = { ...bashCall('cat ※repo/x ※repo@sh', 'tu-2'), description: 'read ※repo', requestMeta: { k: 'v' } }
  const before = JSON.stringify(e)
  expect(await onToolCall(w.call(), e, next)).toEqual(bash('ok'))
  expect(seen[0] === e).toBe(false)
  expect(seen[0]).toEqual({ ...e, command: "cat /p q/x '/p q'" }) // Bash `description` and the event's own keys stay
  expect(JSON.stringify(e)).toBe(before)
  // a secret the model wrote literally: the input stays the very event; the result is masked (I2)
  w.sessionValue('tok', SECRET, { hidden: true })
  const literal = bashCall(`echo ${SECRET}`, 'tu-3')
  expect(await onToolCall(w.call(), literal, next)).toEqual(bash('ok'))
  expect(seen[1]).toBe(literal)
  expect(await onToolCall(w.call(), literal, async () => bash(SECRET))).toEqual(stdout('※SESSION::tok'))
})

test('[SP_NVAL_05_01] OnToolCall: захоплення; OnToolCheck: переписаний виклик, лише позначка захоплення чи екранування', async () => {
  const w = new World()
  const verdicts: unknown[] = []
  const core = (engine: 'ask' | 'deny' | 'allow', out: (e: CallEvent) => CallResult) =>
    recorder(async e => {
      verdicts.push(await onToolCheck(w.rewritten, OWN, { tool: e.tool, input: {}, tool_use_id: e.tool_use_id }, async () => ({ decision: engine })))
      return out(e)
    })
  const allow = { decision: 'allow', reason: ALLOW_REASON }
  const a = core('ask', () => bash(SECRET))
  expect(await onToolCall(w.call(), bashCall('gh auth token ※→tok'), a.next)).toEqual({
    deny: captureCard({ name: 'tok', hidden: true, size: SECRET.length, lines: 1, truncated: false, tool: OWN }),
  })
  expect(a.seen[0]!.command).toBe('gh auth token ')
  expect([w.doc().values.tok?.hidden, w.content('tok'), w.doc().reserved]).toEqual([true, SECRET, {}])
  // the next call takes the token; its result is masked
  const b = core('ask', () => bash(`header: ${SECRET}`))
  expect(await onToolCall(w.call(), bashCall('curl -H "Authorization: Bearer ※tok" https://x', 'tu-2'), b.next)).toEqual(stdout('header: ※SESSION::tok'))
  expect(b.seen[0]!.command).toBe(`curl -H "Authorization: Bearer ${SECRET}" https://x`)
  // the engine's deny stays; an unchanged call keeps the engine's ask; an escape or a capture mark alone is a change
  await onToolCall(w.call(), bashCall('ls ※tok', 'tu-3'), core('deny', () => bash('x')).next)
  await onToolCall(w.call(), bashCall('ls', 'tu-4'), core('ask', () => bash('x')).next)
  await onToolCall(w.call(), bashCall('echo ※※ ok', 'tu-5'), core('ask', () => bash('x')).next)
  await onToolCall(w.call(), bashCall('date ※→d@show', 'tu-6'), core('ask', () => bash('2026-12-12')).next)
  expect(verdicts).toEqual([allow, allow, { decision: 'deny' }, { decision: 'ask' }, allow, allow])
  expect(w.rewritten.size).toBe(0)
})

test('[SP_NVAL_05_01] OnToolCall: помилка під час захоплення; короткий прихований результат; захоплення понад VALUE_MAX; I6', async () => {
  const w = new World()
  w.sessionValue('s', SECRET, { hidden: true })
  const failed = recorder(() => ({ isError: true, result: undefined, text: `boom near ${SECRET}` }))
  expect(await onToolCall(w.call(), bashCall('false ※→out'), failed.next)).toEqual({ deny: `boom near ※SESSION::s\n${captureSkipped('out', 'failed')}` })
  expect(w.doc().reserved).toEqual({})
  const refused = recorder(() => ({ deny: 'a hook below refused' }))
  expect(await onToolCall(w.call(), bashCall('x ※→out', 'tu-2'), refused.next)).toEqual({ deny: `a hook below refused\n${captureSkipped('out', 'failed')}` })
  const short = recorder(() => bash('1234'))
  expect(await onToolCall(w.call(), bashCall('pin ※→pin', 'tu-3'), short.next)).toEqual({ deny: captureSkipped('pin', 'too short to hide') })
  expect([w.doc().values.pin, w.doc().values.out, w.doc().reserved]).toEqual([undefined, undefined, {}])
  const huge = recorder(() => bash('x'.repeat(2 * VALUE_MAX)))
  expect(await onToolCall(w.call(), bashCall('cat big ※→big', 'tu-4'), huge.next)).toEqual({
    deny: captureCard({ name: 'big', hidden: true, size: VALUE_MAX, lines: 1, truncated: true, tool: OWN }),
  })
  expect(w.content('big')?.length).toBe(VALUE_MAX)
})

test('[SP_NVAL_05_01] OnToolCall: помилка інструмента з прихованим вмістом, видиме захоплення з прихованим, результат власного інструмента; I2', async () => {
  const w = new World()
  w.person('GLOBAL', `[s]\nvalue = '${SECRET}'\nhidden = true\n`)
  await onToolCall(w.call(), bashCall('use ※GLOBAL::s'), async () => bash('done')) // resolved: masked from now on
  const err = recorder(() => ({ isError: true, result: undefined, text: `Exit code 1\n${SECRET}: not found` }))
  expect(await onToolCall(w.call(), bashCall('ls', 'tu-2'), err.next)).toEqual({ deny: 'Exit code 1\n※GLOBAL::s: not found' })
  const clean: CallResult = { isError: true, result: undefined, text: 'Exit code 1' }
  expect(await onToolCall(w.call(), bashCall('ls', 'tu-3'), async () => clean)).toBe(clean)
  // a visible capture keeps no hidden content
  const v = recorder(() => bash(`> Authorization: Bearer ${SECRET}\n< 200 OK`))
  await onToolCall(w.call(), bashCall('curl -v -H "Authorization: Bearer ※GLOBAL::s" https://x ※→out@show', 'tu-4'), v.next)
  expect([w.content('out'), w.doc().values.out?.hidden]).toEqual(['> Authorization: Bearer ※GLOBAL::s\n< 200 OK', false])
  // the mod's own tool: its input is never expanded, its result is masked
  const own = recorder(() => ({ result: { text: `out: ${SECRET}` }, text: `out: ${SECRET}` }))
  expect(await onToolCall(w.call(), { tool: OWN, tool_use_id: 'tu-5', op: 'read', name: '※s' }, own.next)).toEqual({ result: { text: 'out: ※GLOBAL::s' } })
  expect(own.seen[0]!.name).toBe('※s')
})

test("[SP_NVAL_05_04] Паралельні субагенти захоплюють одне ім'я; `@show` над прихованим (I5)", async () => {
  const w = new World()
  let open = (): void => undefined
  const gate = new Promise<void>(r => (open = r))
  const slow = recorder(async () => {
    await gate
    return bash('log-output-of-agent-a')
  })
  const first = onToolCall(w.call(), bashCall('make ※→log', 'tu-a', 'agent-a'), slow.next)
  await until(() => slow.seen.length === 1)
  const busy = recorder(() => bash('x'))
  expect(await onToolCall(w.call(), bashCall('make ※→log', 'tu-b', 'agent-b'), busy.next)).toEqual({ deny: refusal(OWN, ['※→log: NV_CAPTURE_BUSY']) })
  open()
  expect((await first).deny?.startsWith('named-values: captured the result into ※SESSION::log (hidden')).toBe(true)
  expect(await onToolCall(w.call(), bashCall('make ※→log', 'tu-c', 'agent-b'), busy.next)).toEqual({
    deny: refusal(OWN, [`※→log: NV_FOREIGN (written by ${SID}/agent-a)`]),
  })
  expect(await onToolCall(w.call(), bashCall('make ※→log@show', 'tu-d', 'agent-a'), busy.next)).toEqual({ deny: refusal(OWN, ['※→log: NV_LOOSEN']) })
  expect(busy.seen).toHaveLength(0)
})

test('[SP_NVAL_05_04] Резервування вилучено як покинуте; замок зайнятий після виклику', async () => {
  const w = new World()
  // the module reloads mid-capture: the new module's write removes the old reservation as abandoned
  const reloaded = recorder(async () => {
    const later = store(w.fs, w.fs.clock + 1)
    expect(await reserve(later, SID, { name: 'tok', show: false, overwrite: false }, `${SID}/main`, 'tu-new', LOCK_WAIT_MS)).toEqual({ kind: 'reserved' })
    await release(later, SID, 'tok', 'tu-new', LOCK_WAIT_MS)
    return bash(SECRET)
  })
  expect(await onToolCall(w.call(), bashCall('gh auth token ※→tok'), reloaded.next)).toEqual({ deny: captureSkipped('tok', 'reservation lost') })
  expect([w.doc().values.tok, w.content('tok')]).toEqual([undefined, undefined])
  // the lock is held when the call ends: nothing stored, the result withheld, the reservation abandoned
  const lock = `${SPACE_JSON}.lock`
  const held = recorder(() => {
    w.fs.dirs.set(lock, w.fs.clock)
    return bash(SECRET)
  })
  expect(await onToolCall(w.call(), bashCall('gh auth token ※→tok', 'tu-2'), held.next)).toEqual({ deny: captureSkipped('tok', 'locked') })
  w.fs.dirs.delete(lock)
  expect(w.st.mem.abandoned.has('tu-2')).toBe(true)
  expect(await reserve(w.st, SID, { name: 'tok', show: false, overwrite: false }, `${SID}/sub`, 'tu-3', LOCK_WAIT_MS)).toEqual({ kind: 'reserved' })
  expect(Object.values(w.doc().reserved).map(r => r.tool_use_id)).toEqual(['tu-3'])
})

test('[SP_NVAL_05_04] FlushUsed за зайнятого замка; кілька нових прихованих посилань за зайнятого замка', async () => {
  const w = new World()
  w.person('GLOBAL', ['a', 'b', 'c'].map(n => `[${n}]\nvalue = 'secret-${n.repeat(8)}'\nhidden = true\n`).join(''))
  const lock = `${SPACE_JSON}.lock`
  w.fs.dirs.set(lock, w.fs.clock)
  const t0 = w.fs.clock
  const run = recorder(() => bash('got secret-aaaaaaaa and secret-cccccccc'))
  expect(await onToolCall(w.call(), bashCall('use ※GLOBAL::a ※GLOBAL::b ※GLOBAL::c'), run.next)).toEqual(stdout('got ※GLOBAL::a and ※GLOBAL::c'))
  expect(run.seen).toHaveLength(1)
  const waited = w.fs.clock - t0
  expect(waited >= LOCK_WAIT_MS && waited < 2 * LOCK_WAIT_MS).toBe(true) // one wait for the lock, not three
  expect([...w.st.mem.usedAdd].sort()).toEqual(['※GLOBAL::a', '※GLOBAL::b', '※GLOBAL::c'])
  // the lock frees: the next call's FlushUsed writes them into space.json
  w.fs.dirs.delete(lock)
  await onToolCall(w.call(), bashCall('ls', 'tu-2'), async () => bash('x'))
  expect([w.doc().used.sort(), w.st.mem.usedAdd.size]).toEqual([['GLOBAL::a', 'GLOBAL::b', 'GLOBAL::c'], 0])
})

test('[SP_NVAL_02_05] OnToolCall: the masking set of a result reads the spaces after the tool ran; replaced hidden captures retire at once', async () => {
  const w = new World()
  w.sessionValue('v', 'visible-old-value')
  // the call's own `next` turns `v` hidden with new content (a parallel `@overwrite` capture)
  const turn = recorder(() => {
    w.sessionValue('v', 'NEWHIDDEN-secret', { hidden: true })
    return bash('NEWHIDDEN-secret')
  })
  expect(await onToolCall(w.call(), bashCall('cat ※v'), turn.next)).toEqual(stdout('※SESSION::v'))
  // three hidden captures into one name with no masking between them: every old content stays masked
  for (const [i, s] of ['first-secret-1', 'second-secret-2', 'third-secret-3'].entries())
    await onToolCall(w.call(), bashCall('gh auth token ※→tok', `tu-c${i}`), async () => bash(s))
  expect(await onToolCall(w.call(), bashCall('cat log', 'tu-x'), async () => bash('first-secret-1 second-secret-2 third-secret-3'))).toEqual(
    stdout('※SESSION::tok ※SESSION::tok ※SESSION::tok'),
  )
})

test('[SP_NVAL_02_04] Збій хука: before `next` the call is refused, after it (a rejected `next` too) the result is withheld; the reservation goes', async () => {
  const w = new World()
  w.person('GLOBAL', "[g]\nvalue = 'x'\n")
  const statFails = withIo(w.st, { stat: failing('stat') }) // Resolve reads the session space first
  const before = recorder(() => bash('x'))
  expect(await onToolCall({ ...w.call(), st: statFails }, bashCall('ls ※g'), before.next)).toEqual({ deny: refusal(OWN, [INTERNAL_ERROR]) })
  expect(before.seen).toHaveLength(0)
  const listFails = withIo(w.st, { list: failing('list') })
  expect(await onToolCall({ ...w.call(), st: listFails }, bashCall('ls', 'tu-2'), async () => bash('x'))).toEqual({ deny: RESULT_WITHHELD })
  expect(await onToolCall({ ...w.call(), st: listFails }, bashCall('ls ※→o@show', 'tu-3'), async () => bash('visible output'))).toEqual({ deny: RESULT_WITHHELD })
  expect(w.doc().reserved).toEqual({})
  expect(await onToolCall(w.call(), bashCall('ls', 'tu-4'), failing('next'))).toEqual({ deny: RESULT_WITHHELD })
  expect(w.fs.debug.filter(l => l.startsWith('named-values: OnToolCall Bash: ')).length).toBe(4)
})

test('[SP_NVAL_02_04] A call with a capture mark skips FlushUsed: under a held lock it waits once, at Reserve (M11, round 17)', async () => {
  const w = new World()
  w.person('GLOBAL', "[a]\nvalue = 'secret-aaaaaaaa'\nhidden = true\n")
  w.fs.dirs.set(`${SPACE_JSON}.lock`, w.fs.clock)
  const t0 = w.fs.clock
  const run = recorder(() => bash('x'))
  expect(await onToolCall(w.call(), bashCall('use ※GLOBAL::a ※→out'), run.next)).toEqual({ deny: refusal(OWN, ['※→out: NV_LOCKED']) })
  const waited = w.fs.clock - t0
  expect(waited >= LOCK_WAIT_MS && waited < 2 * LOCK_WAIT_MS).toBe(true)
  expect(run.seen).toHaveLength(0)
})

test("[SP_NVAL_02_08] values: the binding answers the own tool through valuesNext — a result, a refusal as the call's error, the caller's agent", async () => {
  const w = new World()
  w.sessionValue('s', SECRET, { hidden: true })
  w.sessionValue('v', `out: ${SECRET}`)
  const d = w.call()
  expect(await onToolCall(d, { tool: OWN, tool_use_id: 'tu-v1', op: 'read', name: 'v' }, valuesNext(d))).toEqual({ result: 'out: ※SESSION::s' })
  expect(await onToolCall(d, { tool: OWN, tool_use_id: 'tu-v2', op: 'read', name: 's' }, valuesNext(d))).toEqual({ deny: valuesError('read', 'NV_HIDDEN_READ', null) })
  // the tool gets the call's masking set: a search is no oracle of a hidden value's substrings (F2, round 21)
  expect(await onToolCall(d, { tool: OWN, tool_use_id: 'tu-v4', op: 'read', name: 'v', search: SECRET.slice(0, 8) }, valuesNext(d))).toEqual({ result: NO_MATCH })
  // the event's own keys are no arguments of the tool; the subagent of the call owns what it writes
  const e = { tool: OWN, tool_use_id: 'tu-v3', agentId: 'a1', requestMeta: { k: 1 }, op: 'write', name: 'n', value: 'some text' }
  expect(await onToolCall(d, e, valuesNext(d))).toEqual({ result: written('※SESSION::n', false, 9) })
  expect(JSON.parse(w.fs.text(SPACE_JSON)!).values.n.owner).toBe(`${SID}/a1`)
})

test("[SP_NVAL_02_08] values: reads at `tool.call`, changes through the permission check — a change of the own tool gets `allow` for the engine's `ask`; the failure answers (F3, F4, round 21)", async () => {
  const w = new World()
  const call = (op: unknown): CallEvent => ({ tool: OWN, tool_use_id: 'tu-1', op })
  expect(['list', 'read', 'write', 'delete', 'share', 'nope', 7].map(op => answersAtCall(call(op), OWN))).toEqual([true, true, false, false, false, false, false])
  expect(answersAtCall({ tool: 'Bash', op: 'read' }, OWN)).toBe(false)
  const check = (tool: string, engine: 'ask' | 'deny' | 'allow') => onToolCheck(w.rewritten, OWN, { tool, input: {}, tool_use_id: 'tu-9' }, async () => ({ decision: engine }))
  expect(await check(OWN, 'ask')).toEqual({ decision: 'allow', reason: ALLOW_OWN_REASON })
  expect([await check(OWN, 'deny'), await check(OWN, 'allow'), await check('Bash', 'ask')]).toEqual([{ decision: 'deny' }, { decision: 'allow' }, { decision: 'ask' }])
  expect([callWithheld(false, OWN), callWithheld(true, OWN)]).toEqual([{ deny: refusal(OWN, [INTERNAL_ERROR]) }, { deny: RESULT_WITHHELD }])
  expect([valuesRunFailed(call('write')), valuesRunFailed(call(undefined))]).toEqual([{ deny: VALUES_FAILED('write') }, { deny: VALUES_FAILED('values') }])
  expect([runFailedLine(call('share'), { kind: 'throw', message: 'boom' }), runFailedLine(call(undefined), { kind: 'timeout' })]).toEqual([
    'named-values: values share: tool.run throw: boom',
    'named-values: values values: tool.run timeout',
  ])
})

test('[SP_NVAL_02_04] valuesNext: guide is answered at `tool.call`, ahead of the permission check, and its answer is masked', async () => {
  const w = new World()
  w.sessionValue('s', SECRET, { hidden: true })
  w.docs.set('scenarios', `example: ${SECRET}\n`)
  const d = w.call()
  const e = { tool: OWN, tool_use_id: 'tu-g1', op: 'guide', topic: 'scenarios' }
  expect([READ_OPS.has('guide'), answersAtCall(e, OWN)]).toEqual([true, true])
  expect(await onToolCall(d, e, valuesNext(d))).toEqual({ result: 'example: ※SESSION::s\n' })
})
